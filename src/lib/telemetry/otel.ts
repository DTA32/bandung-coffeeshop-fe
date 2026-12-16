import {
  ROOT_CONTEXT,
  SpanKind,
  SpanStatusCode,
  TraceFlags,
  trace,
} from '@opentelemetry/api'
import type { Attributes, Span, Tracer } from '@opentelemetry/api'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import {
  detectResources,
  envDetector,
  resourceFromAttributes,
} from '@opentelemetry/resources'
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions'
import { getRequestContext } from './context'
import type { RequestContext } from './context'

// OpenTelemetry tracing, server side only. On when OTEL_EXPORTER_OTLP_ENDPOINT
// is set (OTLP/HTTP; in the cluster that's Alloy, which forwards to Tempo),
// otherwise every helper here is a no-op and request ids stay the locally
// minted ones from ./context.ts.
//
// Spans are set up by hand rather than with auto-instrumentations-node: the
// server runs on Bun, where those Node module patches mostly don't apply.
// The active span rides in the request's AsyncLocalStorage context
// (./context.ts), so no OTel context manager is registered.

const SERVICE_NAME = 'bandung-coffeeshop-fe'

let tracer: Tracer | null | undefined

function getTracer(): Tracer | null {
  if (tracer !== undefined) return tracer
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
  if (!endpoint) return (tracer = null)

  // OTEL_SERVICE_NAME / OTEL_RESOURCE_ATTRIBUTES override the defaults.
  const resource = resourceFromAttributes({
    [ATTR_SERVICE_NAME]: SERVICE_NAME,
  }).merge(detectResources({ detectors: [envDetector] }))
  const exporter = new OTLPTraceExporter({
    url: `${endpoint.replace(/\/+$/, '')}/v1/traces`,
  })
  const provider = new TracerProvider({
    resource,
    spanProcessors: [new BatchSpanProcessor({ exporter })],
  })
  // server.ts calls this on SIGTERM, after draining requests, so the last
  // batch of spans is exported instead of lost.
  ;(globalThis as Record<symbol, unknown>)[
    Symbol.for('bdgcafe.telemetry.shutdown')
  ] = () => provider.shutdown()
  tracer = provider.getTracer(SERVICE_NAME)
  return tracer
}

function contextFromSpan(span: Span, base?: RequestContext): RequestContext {
  const sc = span.spanContext()
  return {
    ...base,
    traceId: sc.traceId,
    spanId: sc.spanId,
    sampled: (sc.traceFlags & TraceFlags.SAMPLED) === TraceFlags.SAMPLED,
    span,
  }
}

// startServerSpan opens the span for one inbound request, continuing the
// caller's trace when it sent a traceparent. Returns the request context to run
// the handler in, carrying the span; with tracing off, `inbound` unchanged.
export function startServerSpan(
  name: string,
  inbound: RequestContext,
  attributes: Attributes,
): RequestContext {
  const t = getTracer()
  if (!t) return inbound
  const parent = inbound.parentSpanId
    ? trace.setSpanContext(ROOT_CONTEXT, {
        traceId: inbound.traceId,
        spanId: inbound.parentSpanId,
        traceFlags: inbound.sampled ? TraceFlags.SAMPLED : TraceFlags.NONE,
        isRemote: true,
      })
    : ROOT_CONTEXT
  const span = t.startSpan(name, { kind: SpanKind.SERVER, attributes }, parent)
  return contextFromSpan(span)
}

// startChildSpan opens a span under the current request's span. Returns the
// context to run the child in, or undefined when tracing is off.
export function startChildSpan(
  name: string,
  kind: SpanKind,
  attributes: Attributes,
): RequestContext | undefined {
  const t = getTracer()
  if (!t) return undefined
  const current = getRequestContext()
  const parent = current?.span
    ? trace.setSpan(ROOT_CONTEXT, current.span)
    : ROOT_CONTEXT
  const span = t.startSpan(name, { kind, attributes }, parent)
  return contextFromSpan(span, current)
}

// endSpan closes a span, marking it failed for an error or a 5xx status.
export function endSpan(
  span: Span | undefined,
  outcome: { status?: number; error?: unknown } = {},
): void {
  if (!span) return
  if (outcome.status !== undefined) {
    span.setAttribute('http.response.status_code', outcome.status)
  }
  if (outcome.error !== undefined) {
    const error =
      outcome.error instanceof Error
        ? outcome.error
        : new Error(String(outcome.error))
    span.recordException(error)
    span.setStatus({ code: SpanStatusCode.ERROR, message: error.message })
  } else if (outcome.status !== undefined && outcome.status >= 500) {
    span.setStatus({ code: SpanStatusCode.ERROR })
  }
  span.end()
}
