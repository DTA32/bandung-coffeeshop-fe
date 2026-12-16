import { SpanKind } from '@opentelemetry/api'
import { formatTraceparent, runWithContext } from './context'
import { logger } from './logger'
import { endSpan, startChildSpan } from './otel'

// Span helper. The signature mirrors `tracer.startActiveSpan(name, fn)`. With
// tracing on (see ./otel.ts) `fn` runs inside a real child span of the current
// request, so logs and nested spans inside it carry the child's ids; either
// way it times `fn` and emits a structured "span" log.

export type SpanAttributes = Record<string, string | number | boolean>

export async function withSpan<T>(
  name: string,
  attributes: SpanAttributes,
  fn: () => Promise<T> | T,
): Promise<T> {
  const child = startChildSpan(name, SpanKind.INTERNAL, attributes)
  const run = async () => {
    const start = performance.now()
    try {
      const result = await fn()
      logger.debug('span', {
        'span.name': name,
        'span.status': 'ok',
        duration_ms: Math.round(performance.now() - start),
        ...attributes,
      })
      endSpan(child?.span)
      return result
    } catch (error) {
      logger.error('span', {
        'span.name': name,
        'span.status': 'error',
        duration_ms: Math.round(performance.now() - start),
        error: error instanceof Error ? error.message : String(error),
        ...attributes,
      })
      endSpan(child?.span, { error })
      throw error
    }
  }
  return child ? runWithContext(child, run) : run()
}

// tracedFetch is fetch with a client span and an outgoing traceparent, so the
// backend's spans join this request's trace. Server side only: from the
// browser the extra header would need a CORS preflight the API doesn't allow.
export async function tracedFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  const { origin, pathname } = new URL(url)
  const child = startChildSpan(`${method} ${pathname}`, SpanKind.CLIENT, {
    'http.request.method': method,
    'url.full': url,
    'server.address': origin,
  })
  if (!child) return fetch(url, init)

  const headers = new Headers(init.headers)
  headers.set('traceparent', formatTraceparent(child))
  try {
    const response = await fetch(url, { ...init, headers })
    endSpan(child.span, { status: response.status })
    return response
  } catch (error) {
    endSpan(child.span, { error })
    throw error
  }
}
