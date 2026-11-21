import { ArrowUpDown, Search } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { LatLng, LatLngExpression } from 'leaflet'
import Breadcrumb from '@/components/Breadcrumb'
import { CafeListItem, SkeletonCafeListItem } from '@/components/cafe'
import { MapView } from '@/components/map'
import type { UserMarker } from '@/components/map'
import MarkerListItem from './MarkerListItem'
import ResultsListFooter from './ResultsListFooter'
import SortSelect from './SortSelect'
import type { SearchCafesData, CafeMarker } from '@/lib/api/search'
import { useLocale } from '@/lib/locale'
import { mitmCrumbs } from '@/lib/seo'
import { cn } from '@/lib/cn'
import Toast from '@/components/shared/Toast'

// Placeholder rows shown on the first search, before any results exist.
const SKELETON_ROWS = [0, 1, 2, 3]

type Props = {
  markers: UserMarker[]
  midpoint: LatLng | null
  midpointPosition: LatLngExpression | null
  radiusKm: number
  onChangeRadius: (km: number) => void
  results: SearchCafesData | null
  cafeMarkers: CafeMarker[]
  resultsRadiusKm: number
  sort: string
  onChangeSort: (sort: string) => void
  editingId: string | null
  onStartEdit: (id: string) => void
  onCancelEdit: () => void
  onRenameMarker: (id: string, name: string) => void
  onRemoveMarker: (id: string) => void
  onAddMarker: (lat: number, lng: number) => void
  onMoveMarker: (id: string, lat: number, lng: number) => void
  loading: boolean
  alert: string
  onSearch: () => void
  hasMore: boolean
  loadingMore: boolean
  loadMoreFailed: boolean
  onLoadMore: () => void
}

export default function DesktopLayout({
  markers,
  midpoint,
  midpointPosition,
  radiusKm,
  onChangeRadius,
  results,
  cafeMarkers,
  resultsRadiusKm,
  sort,
  onChangeSort,
  editingId,
  onStartEdit,
  onCancelEdit,
  onRenameMarker,
  onRemoveMarker,
  onAddMarker,
  onMoveMarker,
  loading,
  alert,
  onSearch,
  hasMore,
  loadingMore,
  loadMoreFailed,
  onLoadMore,
}: Props) {
  const { t } = useTranslation()
  const locale = useLocale()
  const listRef = useRef<HTMLDivElement>(null)
  return (
    <main className="w-screen h-[95vh] relative">
      {alert && (
        <Toast tone="warning" className="fixed top-16 z-20">
          {alert}
        </Toast>
      )}
      <MapView
        markers={markers}
        source="mitm_map"
        midpoint={midpointPosition}
        cafes={cafeMarkers}
        resultsRadiusKm={resultsRadiusKm}
        showResultsCircle={results !== null}
        onAddMarker={onAddMarker}
        onMoveMarker={onMoveMarker}
        zoomControlPosition="bottomleft"
      />
      <div className="absolute top-10 left-8 flex flex-col z-10 max-w-sm">
        <div className="flex flex-col rounded-t-2xl border border-grove-light bg-surface/90 shadow-lg p-5 w-full gap-4">
          <div className="flex flex-col pt-2 px-2 mb-4">
            <Breadcrumb items={mitmCrumbs(t, locale)} className="mb-1" />
            <h1 className="text-2xl font-bold text-forest">
              {t('mitm.title')}
            </h1>
            <h2 className="text-moss-dark">{t('mitm.subtitle')}</h2>
          </div>
          <div className="flex flex-col">
            <p className="text-forest font-semibold">{t('mitm.yourMarkers')}</p>
            <p className="text-bark text-sm">{t('mitm.dropHint')}</p>
          </div>
          <div className="flex flex-col gap-3 max-h-60 overflow-y-auto">
            {markers.map((m) => (
              <MarkerListItem
                key={m.id}
                marker={m}
                isEditing={editingId === m.id}
                onStartEdit={() => onStartEdit(m.id)}
                onCancelEdit={onCancelEdit}
                onRename={(name) => onRenameMarker(m.id, name)}
                onRemove={() => onRemoveMarker(m.id)}
              />
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex w-full justify-between text-forest font-semibold">
              <p>{t('mitm.searchRadius')}</p>
              <span>{radiusKm.toFixed(1)} km</span>
            </div>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.5"
              value={radiusKm}
              onChange={(e) => onChangeRadius(parseFloat(e.target.value))}
              className="w-full h-2 bg-grove-light accent-forest rounded-lg appearance-none cursor-pointer mt-2"
            />
            <div className="flex justify-between">
              <span className="text-xs text-bark">0.5 km</span>
              <span className="text-xs text-bark">3.0 km</span>
            </div>
          </div>
          {midpoint && (
            <div className="flex w-full justify-between mt-4 rounded-lg">
              <div className="flex items-center gap-4">
                <span className="w-3 h-3 rounded-full shrink-0 bg-forest" />
                <div className="flex flex-col text-sm">
                  <span className="font-semibold text-forest">
                    {t('mitm.midpointCalculated')}
                  </span>
                  <span className="text-bark text-xs">
                    {midpoint.lat.toFixed(4)}, {midpoint.lng.toFixed(4)}{' '}
                    {results?.location_name &&
                      `- ${t('mitm.inArea', { location: results.location_name })}`}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
        <button
          disabled={!midpoint || loading}
          onClick={onSearch}
          className="flex items-center justify-center gap-2 font-semibold w-full bg-forest text-cream py-3 rounded-b-lg hover:bg-moss cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Search size={16} />
          <span>
            {loading ? t('mitm.searching') : t('mitm.findMeetingSpots')}
          </span>
        </button>
      </div>
      {/* One panel from the first search on: it slides in from the right once with the
          placeholder rows inside and stays mounted while they're swapped for
          results, so re-searches, sort changes and more pages don't replay it. */}
      {(loading || results) && (
        <div className="absolute top-10 right-8 flex flex-col z-10 max-w-sm border border-grove-light rounded-2xl bg-surface/90 shadow-lg w-sm motion-safe:animate-slide-in-right">
          {!results ? (
            <div aria-busy="true" className="flex flex-col p-5 gap-2">
              {SKELETON_ROWS.map((i) => (
                <SkeletonCafeListItem key={i} />
              ))}
            </div>
          ) : results.total === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 h-48 p-4 text-center">
              <p className="text-forest font-semibold">
                {t('mitm.noCafesFound')}
              </p>
              <p className="text-sm text-moss-dark">{t('mitm.tryAdjust')}</p>
            </div>
          ) : (
            <div className="flex flex-col p-5 w-full gap-4">
              <div className="flex flex-col">
                <p className="font-bold text-forest">
                  {t('mitm.cafesFound', { count: results.total })}
                </p>
                <p className="text-sm text-moss-dark">
                  {t('mitm.withinMidpoint', {
                    km: resultsRadiusKm.toFixed(1),
                  })}
                </p>
              </div>
              <div
                ref={listRef}
                aria-busy={loading}
                className={cn(
                  'flex flex-col gap-2 max-h-[60vh] overflow-y-auto transition-opacity',
                  loading && 'opacity-50',
                )}
              >
                {results.cafes.map((cafe, i) => (
                  <CafeListItem
                    key={cafe.id}
                    cafe={cafe}
                    source="mitm_list"
                    position={i}
                  />
                ))}
                <ResultsListFooter
                  hasMore={hasMore}
                  loadingMore={loadingMore}
                  loadMoreFailed={loadMoreFailed}
                  onLoadMore={onLoadMore}
                  rootRef={listRef}
                />
              </div>
              <div className="flex gap-2 justify-center items-center w-full">
                <ArrowUpDown size={16} className="text-bark" />
                <div className="flex items-center gap-2">
                  <span className="text-sm text-bark">{t('mitm.sortBy')}</span>
                  <SortSelect
                    value={sort}
                    onChange={onChangeSort}
                    className="cursor-pointer rounded-md py-1.5 text-sm text-moss focus:outline-none w-fit field-sizing-content pe-2"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  )
}
