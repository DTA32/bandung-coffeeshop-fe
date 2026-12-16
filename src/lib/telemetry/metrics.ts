import {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client'

// Single Prometheus registry shared by the metrics route and the request
// middleware. prom-client handles the histogram bucketing and exposition
// format, which is fiddly to get right by hand.

export const registry = new Registry()

// Process/runtime metrics: CPU, resident memory, event-loop lag, GC, etc.
collectDefaultMetrics({ register: registry })

const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests handled by the server.',
  labelNames: ['method', 'route', 'status'] as const,
  registers: [registry],
})

const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds.',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [registry],
})

export interface HttpMetric {
  method: string
  route: string
  status: number
  durationMs: number
}

export function recordHttp({
  method,
  route,
  status,
  durationMs,
}: HttpMetric): void {
  const labels = { method, route, status: String(status) }
  httpRequestsTotal.inc(labels)
  httpRequestDuration.observe(labels, durationMs / 1000)
}

// The `route` label must come from a fixed set, never the raw path: every distinct
// value is a new series (x11 with the histogram buckets) that prom-client keeps in
// memory for the life of the process. Explore slugs, cafe ids, hashed assets and bot
// probes (/wp-admin/...) are all unbounded, so map each pathname onto its TanStack
// route template (see fullPaths in routeTree.gen.ts) and send everything else to
// `unmatched`. Keep this list in step with src/routes.
const STATIC_ROUTES = new Set([
  '/sitemap.xml',
  '/health',
  '/metrics',
  '/ready',
  '/telemetry/error',
  '/telemetry/nav',
  '/telemetry/vitals',
])

const LOCALE_ROUTES = new Set([
  '/about',
  '/closed-cafes',
  '/meet-in-the-middle',
  '/privacy-policy',
])

export function normalizeRoute(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (STATIC_ROUTES.has(path)) return path
  if (path.startsWith('/assets/')) return '/assets/*'

  // `{-$locale}` is optional: English is under /en, Indonesian is the bare path.
  const rest =
    path === '/en' ? '/' : path.startsWith('/en/') ? path.slice(3) : path
  if (rest === '/') return '/{-$locale}/'
  if (LOCALE_ROUTES.has(rest)) return `/{-$locale}${rest}`
  if (rest === '/explore') return '/{-$locale}/explore/'
  if (rest.startsWith('/explore/')) return '/{-$locale}/explore/$'
  if (/^\/cafe\/[^/]+$/.test(rest)) return '/{-$locale}/cafe/$cafeId'
  return 'unmatched'
}

export async function renderMetrics(): Promise<{
  body: string
  contentType: string
}> {
  return { body: await registry.metrics(), contentType: registry.contentType }
}
