import { createIsomorphicFn } from '@tanstack/react-start'
import type { Locale } from '@/i18n'

export const PUBLIC_API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'

export const apiBase = createIsomorphicFn()
  .server(() => process.env.API_INTERNAL_URL || PUBLIC_API_BASE)
  .client(() => PUBLIC_API_BASE)

// The session cookie only exists in the browser, so only client requests send
// credentials; SSR fetches stay anonymous.
// SSR calls go through tracedFetch (client span + traceparent, so the BE's
// spans join the request's trace); the browser uses plain fetch. Imported
// lazily so the OTel/AsyncLocalStorage code stays out of the client bundle.
const doFetch = createIsomorphicFn()
  .server(async (url: string, init: RequestInit): Promise<Response> => {
    const { tracedFetch } = await import('@/lib/telemetry/tracing')
    return tracedFetch(url, init)
  })
  .client((url: string, init: RequestInit) => fetch(url, init))

const apiCredentials = createIsomorphicFn()
  .server((): RequestCredentials | undefined => undefined)
  .client((): RequestCredentials | undefined => 'include')

// langHeaders builds the request headers carrying the active locale to the
// backend for content negotiation. Locale is sent via the Accept-Language
// header (not a query param). Omitting it lets the backend apply its default.
export function langHeaders(lang?: Locale): HeadersInit | undefined {
  return lang ? { 'Accept-Language': lang } : undefined
}

export interface ApiFetchInit extends RequestInit {
  lang?: Locale
  params?: URLSearchParams
}

// apiFetch is the single entry point for backend calls: it resolves the
// runtime-appropriate origin and attaches the locale header. `path` is the
// API path (e.g. '/v1/filters'); `params` is appended as the query string.
export function apiFetch(
  path: string,
  { lang, params, headers, ...init }: ApiFetchInit = {},
): Promise<Response> {
  const query = params?.toString()
  const url = `${apiBase()}${path}${query ? `?${query}` : ''}`
  return doFetch(url, {
    credentials: apiCredentials(),
    ...init,
    headers: { ...langHeaders(lang), ...headers },
  })
}
