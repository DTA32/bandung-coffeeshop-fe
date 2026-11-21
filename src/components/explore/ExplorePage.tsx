import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useRouteContext } from '@tanstack/react-router'
import { LayoutGrid, List, Map } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SearchBox from '@/components/SearchBox'
import { CafeCard, CafeListItem } from '@/components/cafe'
import ExplorePanel from '@/components/explore/ExplorePanel'
import ExploreContent from '@/components/explore/ExploreContent'
import LocationDescendants, {
  hasPoiDescendants,
} from '@/components/explore/LocationDescendants'
import Pagination from '@/components/explore/Pagination'
import WeatherBanner from '@/components/explore/WeatherBanner'
import { useExploreNavigation } from '@/components/explore/useExploreNavigation'
import LocaleLink from '@/components/LocaleLink'
import type { SrpContent } from '@/lib/srp'
import type { FilterOptions } from '@/lib/api/filters'
import { buildExploreH1, srpLocationClause } from '@/lib/seoTemplate'
import type {
  ExploreSearch,
  SearchCafesData,
  SearchCafesParams,
} from '@/lib/api/search'
import { cleanExploreSearch } from '@/lib/api/search'
import { useCafeMarkers } from '@/lib/hooks/useCafeMarkers'
import { useLocale } from '@/lib/locale'
import { exploreFilterParams, trackEvent } from '@/lib/analytics'
import type { LocationData } from '@/lib/api/location'
import { cn } from '@/lib/cn'
import { parseWeather, WEATHER_CURRENT, weatherPhrase } from '@/lib/explore'

// Shared error UI for both explore routes.
export function ExploreError() {
  const { t } = useTranslation()
  return (
    <main className="flex flex-1 flex-col items-center gap-4 justify-center text-xl text-moss-dark text-center">
      <p>{t('errors.exploreLoadFailedTitle')}</p>
      <p className="text-lg">{t('errors.exploreLoadFailedBody')}</p>
      <LocaleLink
        to="/{-$locale}"
        className="py-4 px-8 text-sm bg-forest text-cream rounded-lg"
      >
        {t('errors.backToHome')}
      </LocaleLink>
    </main>
  )
}

// Shown when the focused location doesn't exist (unknown slug, or an invalid
// path depth) — distinct from a generic fetch failure.
export function ExploreNotFound() {
  const { t } = useTranslation()
  return (
    <main className="flex flex-1 flex-col items-center gap-4 justify-center text-xl text-moss-dark text-center">
      <p>{t('errors.notFoundTitle')}</p>
      <p className="text-lg">{t('errors.notFoundBody')}</p>
      <LocaleLink
        to="/{-$locale}/explore"
        className="py-4 px-8 text-sm bg-forest text-cream rounded-lg"
      >
        {t('explore.browseAllCafes')}
      </LocaleLink>
    </main>
  )
}

// Explore cards slide up one after another. They start at 0.4 opacity rather
// than 0, because an above-the-fold card image is likely the LCP element and
// doesn't count as painted while fully transparent.
const CARD_ENTER =
  'motion-safe:animate-slide-up [--slide-up-from:12px] [--slide-up-opacity:0.4]'
const cardEnterDelay = (index: number): CSSProperties => ({
  animationDelay: `${Math.min(index * 40, 280)}ms`,
})

// Grid / List / Show-Map view toggle bar.
// Rendered above the results on mobile and inline with the header controls on desktop.
function ViewToggle({
  mobile,
  view,
  mapView,
  showMap,
  onGoTo,
}: {
  mobile: boolean
  view: 'grid' | 'list'
  mapView: boolean
  showMap: boolean | undefined
  onGoTo: (update: ExploreSearch) => void
}) {
  const { t } = useTranslation()

  // When the location has a dedicated map (show_map), the toggle is only
  // relevant on mobile while the map is already open; otherwise show it
  // whenever the map isn't shown (desktop) or always on mobile.
  const showMapToggle = showMap ? mobile && mapView : mobile || !mapView

  const toggleBtnBase = mobile
    ? 'flex rounded-lg cursor-pointer items-center gap-1.5 px-3 py-1.5 text-sm transition border border-grove-light'
    : 'flex rounded-lg cursor-pointer items-center gap-1.5 border-none px-3 py-1.5 text-sm transition'
  const toggleBtnClass = (active: boolean) =>
    cn(
      toggleBtnBase,
      active
        ? 'bg-forest text-cream'
        : 'bg-transparent text-forest hover:bg-grove-light',
    )

  return (
    <div
      className={
        mobile
          ? cn(
              'flex items-center gap-2 w-full bg-surface justify-between px-4 py-2 border-b border-grove-light/50',
              showMapToggle && 'flex-row-reverse',
            )
          : 'flex items-center gap-2'
      }
    >
      {showMapToggle && (
        <button
          onClick={() => {
            // Turning the map off clears `view`, which falls back to grid.
            trackEvent('explore_view_change', {
              view: mapView ? 'grid' : 'map',
            })
            onGoTo({
              map_view: mapView ? undefined : true,
              view: mapView ? undefined : 'list',
            })
          }}
          aria-pressed={mapView}
          className={cn(
            'flex cursor-pointer items-center gap-1.5 text-sm rounded-lg transition',
            mobile
              ? cn(
                  'px-3 py-1.5 border border-grove-light',
                  mapView
                    ? 'bg-forest text-cream'
                    : 'bg-surface text-forest hover:bg-grove-light',
                )
              : 'px-4 py-2.5 bg-surface text-forest hover:bg-grove-light',
          )}
        >
          <Map size={14} aria-hidden="true" />
          {mobile ? t('explore.map') : t('explore.showMap')}
        </button>
      )}
      <div
        className={
          mobile
            ? 'flex overflow-hidden rounded-lg bg-surface gap-2'
            : 'flex overflow-hidden rounded-lg border border-surface bg-surface p-1 '
        }
      >
        <button
          onClick={() => {
            trackEvent('explore_view_change', { view: 'grid' })
            onGoTo({ view: 'grid' })
          }}
          aria-pressed={view === 'grid'}
          className={toggleBtnClass(view === 'grid')}
        >
          <LayoutGrid size={14} aria-hidden="true" />
          {t('explore.grid')}
        </button>
        <button
          onClick={() => {
            trackEvent('explore_view_change', { view: 'list' })
            onGoTo({ view: 'list' })
          }}
          aria-pressed={view === 'list'}
          className={toggleBtnClass(view === 'list')}
        >
          <List size={14} aria-hidden="true" />
          {t('explore.list')}
        </button>
      </div>
    </div>
  )
}

export default function ExplorePage({
  data,
  markerParams,
  search,
  location,
  appliedFilters,
  srpContent,
  locationSplat,
  filterOptions,
}: {
  data: SearchCafesData
  // The list's filters + focus without page/size/sort/order; drives the pins.
  markerParams?: SearchCafesParams
  search: ExploreSearch
  location?: LocationData
  appliedFilters?: Partial<ExploreSearch>
  srpContent?: SrpContent
  locationSplat?: string
  filterOptions?: FilterOptions
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { ua } = useRouteContext({ from: '__root__' })
  const isMobile = ua.isMobile

  const { goTo, applyFilters, placeMarker, marker, sortOptions, activeSort } =
    useExploreNavigation({ search, locationSplat })

  // Resolved values with defaults applied
  const page = search.page ?? 1
  const view = search.view ?? 'grid'
  const mapView = search.map_view === true
  // A map is on screen in the full map view, or as the minimized preview a
  // non-POI location with show_map renders (ExplorePanel → LocationHero).
  const mapShown = mapView || (!!location?.show_map && location.type !== 'poi')
  const cafeMarkers = useCafeMarkers(markerParams, mapShown, locale)
  const totalPages = Math.ceil(data.total / (search.size ?? 8))
  // Keys the cards container on the search the shown data was loaded with, so
  // it remounts and the cards replay their enter animation on a page, filter,
  // sort or grid/list change. Toggling the map doesn't replay it. Path filters
  // live in the splat, not in `search`, so it is part of the key too.
  const cardsKey = JSON.stringify([
    locationSplat,
    { ...search, map_view: undefined },
  ])

  // Turning the map on slides it in; a direct load of a map_view=true URL
  // (or the map staying on across navigations) doesn't animate.
  const [mapToggledOn, setMapToggledOn] = useState(false)
  const goToView = (update: ExploreSearch) => {
    if ('map_view' in update) setMapToggledOn(update.map_view === true)
    goTo(update)
  }
  const expandMap = () => {
    trackEvent('explore_map_toggle', { action: 'expand' })
    goToView({ map_view: true, view: 'list' })
  }
  const hideMap = () => {
    trackEvent('explore_map_toggle', { action: 'hide' })
    goToView({ map_view: undefined, view: undefined })
  }

  // Path-encoded filters (pretty URL) merged onto the query-string search. Used
  // ONLY for display: the filter button's count and the modal's pre-selection.
  // Relative navigation (goTo/Pagination) must keep using the raw `search`, or
  // path filters would double up as query params under the unchanged path.
  const effectiveSearch: ExploreSearch = { ...search, ...appliedFilters }

  // Zero results: once per result set, keyed on the splat + search minus the
  // layout params (view/map_view don't change the results), so re-renders and
  // grid/list/map switches don't refire it.
  const resultsKey = JSON.stringify([
    locationSplat,
    { ...search, view: undefined, map_view: undefined },
  ])
  useEffect(() => {
    if (data.total !== 0) return
    trackEvent('search_no_results', {
      surface: 'explore',
      ...exploreFilterParams(effectiveSearch, locationSplat),
    })
  }, [resultsKey])

  // Weather filter → results-header phrasing ("12 cafes match rainy weather").
  // "current" reads the condition the backend resolved; explicit picks are
  // joined as an "or" list ("cloudy or rainy").
  const weatherValues = parseWeather(search.weather)
  const isCurrentWeather = weatherValues[0] === WEATHER_CURRENT
  const weatherConditions = isCurrentWeather
    ? data.weather
      ? [data.weather.condition]
      : []
    : weatherValues
  const weatherLabel =
    weatherConditions.length > 0 ? weatherPhrase(weatherConditions, t) : null

  const locationClause = srpLocationClause(data.formatted_location_name, t)
  const h1 = buildExploreH1(srpContent?.crumbs ?? [], locationClause, t, locale)

  return (
    <main className="flex flex-col bg-cream flex-1">
      <SearchBox
        variant="srp"
        initialQuery={data.location_name}
        search={effectiveSearch}
        onApplyFilters={applyFilters}
        filterOptions={filterOptions}
      />
      {isMobile && (
        <ViewToggle
          mobile={true}
          view={view}
          mapView={mapView}
          showMap={location?.show_map}
          onGoTo={goToView}
        />
      )}
      {isMobile && (
        <ExplorePanel
          mapView={mapView}
          isMobile={isMobile}
          location={location}
          marker={marker}
          cafes={cafeMarkers}
          onPlace={placeMarker}
          onHideMap={hideMap}
          onExpandMap={expandMap}
          animateMapIn={mapToggledOn}
        />
      )}

      <div className="mx-auto flex-1 w-full px-6 md:px-16 py-6 flex gap-6 lg:justify-center flex-col lg:flex-row min-h-[85vh]">
        {!isMobile && (
          <ExplorePanel
            mapView={mapView}
            isMobile={isMobile}
            location={location}
            marker={marker}
            cafes={cafeMarkers}
            onPlace={placeMarker}
            onHideMap={hideMap}
            onExpandMap={expandMap}
            animateMapIn={mapToggledOn}
          />
        )}
        <div className="flex flex-col w-full max-w-screen-2xl">
          <h1 className="text-bark mb-4 font-medium">{h1}</h1>
          {isCurrentWeather && data.weather && (
            <WeatherBanner weather={data.weather} />
          )}
          <div className="mb-6 flex items-center justify-between gap-2 md:text-center">
            {!isMobile && (
              <ViewToggle
                mobile={false}
                view={view}
                mapView={mapView}
                showMap={location?.show_map}
                onGoTo={goToView}
              />
            )}

            <h2 className="text-sm text-bark">
              {weatherLabel
                ? t('explore.cafesMatchWeather', {
                    count: data.total,
                    weather: weatherLabel,
                  })
                : t('explore.cafesFound', { count: data.total })}
            </h2>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="sort-select" className="text-sm text-bark">
                {t('explore.sortBy')}
              </label>
              <select
                id="sort-select"
                value={activeSort}
                onChange={(e) => {
                  trackEvent('explore_sort', { sort: e.target.value })
                  goTo({ sort: e.target.value, page: 1 })
                }}
                className="cursor-pointer rounded-md py-1.5 text-sm text-moss focus:outline-none w-fit field-sizing-content pe-2"
              >
                {sortOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {t(`explore.sortOptions.${opt.value}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            {data.cafes.length === 0 ? (
              <div className="flex h-128 items-center justify-center text-lg text-bark">
                {t('explore.noCafesFound')}
              </div>
            ) : view === 'grid' ? (
              <div
                key={cardsKey}
                className={cn(
                  'grid gap-6 grid-cols-1',
                  mapView || (location && location.type !== 'poi')
                    ? 'md:grid-cols-2 xl:grid-cols-3'
                    : 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
                )}
              >
                {data.cafes.map((cafe, i) => (
                  <CafeCard
                    key={cafe.id}
                    cafe={cafe}
                    source="explore_grid"
                    position={i}
                    small={false}
                    className={CARD_ENTER}
                    style={cardEnterDelay(i)}
                    imageSizes={
                      mapView || (location && location.type !== 'poi')
                        ? '(min-width: 1280px) 33vw, (min-width: 768px) 50vw, 100vw'
                        : undefined
                    }
                  />
                ))}
              </div>
            ) : (
              <div key={cardsKey} className="flex flex-col gap-4">
                {data.cafes.map((cafe, i) => (
                  <CafeListItem
                    key={cafe.id}
                    cafe={cafe}
                    source="explore_list"
                    position={i}
                    className={CARD_ENTER}
                    style={cardEnterDelay(i)}
                  />
                ))}
              </div>
            )}

            <Pagination
              page={page}
              totalPages={totalPages}
              searchForPage={(p) => cleanExploreSearch({ ...search, page: p })}
            />
          </div>
        </div>
      </div>
      {location && isMobile && hasPoiDescendants(location) && (
        <LocationDescendants location={location} className="mb-6" />
      )}

      {srpContent && <ExploreContent content={srpContent} locale={locale} />}
    </main>
  )
}
