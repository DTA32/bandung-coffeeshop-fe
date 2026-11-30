import type { ExploreSearch } from '@/lib/api/search'
import { parseRatingIds, parseTags, parseWeather } from '@/lib/explore'

declare global {
  interface Window {
    gtag?: (...args: Array<unknown>) => void
  }
}

// Where a cafe card / list item / map pin was clicked from (select_content).
export type CafeClickSource =
  | 'home_featured'
  | 'home_surprise'
  | 'explore_grid'
  | 'explore_list'
  | 'explore_map'
  | 'cafe_nearby'
  | 'closed_cafes'
  | 'mitm_list'
  | 'mitm_map'

export type SearchVariant = 'hero' | 'srp'

// Picked from ExploreSearch so the event params follow the URL filters' types.
export type ExploreFilterParams = Pick<
  ExploreSearch,
  'tags' | 'ratings' | 'price_min' | 'price_max' | 'open_hour' | 'weather'
> & {
  filter_count: number
  location?: string
}

export interface MitmSearchParams {
  midpoint_lat: number
  midpoint_lng: number
  marker_count: number
  radius_km: number
  sort?: string
  result_count: number
  trigger: 'search' | 'sort'
}

// Every GA4 event we send, with its params. GA4 recommended events (search,
// share, select_content) keep their recommended names and param keys.
export interface AnalyticsEvents {
  mitm_search: MitmSearchParams
  explore_filter_apply: ExploreFilterParams
  explore_sort: { sort: string }
  explore_view_change: { view: 'grid' | 'list' | 'map' }
  explore_map_toggle: { action: 'hide' | 'expand' }
  explore_find_nearby: { success: boolean }
  hero_shortcut_click: { shortcut: string }
  open_maps: { cafe_id: string; place_id: string }
  click_instagram: { cafe_id: string; handle: string }
  click_menu: { cafe_id: string; menu_type: 'external' | 'internal' }
  gallery_open: {
    cafe_id: string
    source: 'hero' | 'latest_updates'
    index: number
  }
  click_latest_update: { cafe_id: string; link: string }
  click_review_link: { cafe_id: string; review_id: string }
  select_content: {
    content_type: 'cafe'
    content_id: string
    source: CafeClickSource
    position?: number
  }
  select_search_result: {
    result_type: 'cafe' | 'poi' | 'area' | 'district' | 'filter'
    result_id?: string
    slug?: string
    position: number
    search_term: string
    result_count: number
    variant: SearchVariant
  }
  search: { search_term: string; variant: SearchVariant }
  search_no_results:
    | { surface: 'quick_search'; search_term: string }
    | ({ surface: 'explore' } & ExploreFilterParams)
    | ({ surface: 'mitm' } & MitmSearchParams)
  share: {
    method: 'clipboard'
    content_type: 'cafe'
    item_id: string
    success: boolean
  }
}

export type AnalyticsEventName = keyof AnalyticsEvents

/**
 * The single way to send a GA4 event. gtag is only loaded in PROD (see the
 * snippet in __root.tsx), so this is a no-op during SSR and in dev, where the
 * event is logged with console.debug instead so it can be checked locally.
 * Undefined params are dropped so GA doesn't record them as empty values.
 */
export function trackEvent<TName extends AnalyticsEventName>(
  name: TName,
  params: AnalyticsEvents[TName],
): void {
  if (typeof window === 'undefined') return
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined),
  )
  if (import.meta.env.DEV) {
    console.debug('[analytics]', name, clean)
    return
  }
  if (typeof window.gtag !== 'function') return
  window.gtag('event', name, clean)
}

// Rounds a coordinate to 3 decimals (~100 m) so we never send exact positions.
export function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000
}

// The explore filter params shared by explore_filter_apply and the explore
// search_no_results event. filter_count counts every selected value (each tag,
// rating and weather pick, plus one for the price range and one for open hour).
export function exploreFilterParams(
  search: Partial<ExploreSearch>,
  location: string | undefined,
): ExploreFilterParams {
  const hasPrice =
    search.price_min !== undefined || search.price_max !== undefined
  const filterCount =
    parseTags(search.tags).length +
    parseRatingIds(search.ratings).length +
    parseWeather(search.weather).length +
    (hasPrice ? 1 : 0) +
    (search.open_hour ? 1 : 0)
  return {
    tags: search.tags,
    ratings: search.ratings,
    price_min: search.price_min,
    price_max: search.price_max,
    open_hour: search.open_hour,
    weather: search.weather,
    filter_count: filterCount,
    location: location || undefined,
  }
}
