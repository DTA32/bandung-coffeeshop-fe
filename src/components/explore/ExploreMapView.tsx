import { ClientOnly } from '@tanstack/react-router'
import type { GeoJsonObject } from 'geojson'
import L from 'leaflet'
import type { LatLngExpression } from 'leaflet'
import { Info, Locate, Map } from 'lucide-react'
import 'leaflet/dist/leaflet.css'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MapView, queryMarkerIcon } from '@/components/map'
import { trackEvent } from '@/lib/analytics'
import type { CafeMarker } from '@/lib/api/search'
import { cn } from '@/lib/cn'
import Toast from '@/components/shared/Toast'

type MapMarker = { lat: number; lng: number }

type Props = {
  marker: MapMarker | null
  cafes: CafeMarker[]
  onPlace: (lat: number, lng: number, opts?: { replace?: boolean }) => void
  onHideMap: () => void
  isMobile: boolean
  polygon?: GeoJsonObject | null
  // When the location renders a minimized map preview, hiding returns to that
  // preview rather than removing the map — so the control reads "Minimize Map".
  showMap?: boolean
}

export default function ExploreMapView({
  marker,
  cafes,
  onPlace,
  onHideMap,
  isMobile,
  polygon = null,
  showMap = false,
}: Props) {
  const { t } = useTranslation()
  const [focusCenter, setFocusCenter] = useState<LatLngExpression | null>(null)
  const [alert, setAlert] = useState<string>('')

  function findNearby() {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        trackEvent('explore_find_nearby', { success: true })
        const { latitude, longitude } = pos.coords
        onPlace(latitude, longitude)
        setFocusCenter([latitude, longitude])
      },
      (err) => {
        trackEvent('explore_find_nearby', { success: false })
        console.error('Geolocation error:', err)
        setAlert(t('explore.geolocationError'))
        setTimeout(() => setAlert(''), 3000)
      },
    )
  }

  // A POI search returns a Point geometry; an area search returns a polygon.
  const isPointPolygon = polygon?.type === 'Point'

  const geoCenter = polygon ? L.geoJson(polygon).getBounds().getCenter() : null
  const polygonCenter: LatLngExpression | null = geoCenter
    ? [geoCenter.lat, geoCenter.lng]
    : null

  const position: LatLngExpression | null = marker
    ? [marker.lat, marker.lng]
    : isPointPolygon
      ? polygonCenter
      : null

  const radiusM = marker ? 1500 : position ? 2000 : 0

  return (
    <div
      className={cn(
        'relative h-full w-full overflow-hidden',
        !isMobile && 'rounded-2xl',
      )}
    >
      <ClientOnly
        fallback={
          <div className="flex h-full items-center justify-center bg-grove-light/30 text-lg text-forest">
            {t('mitm.loadingMap')}
          </div>
        }
      >
        {alert && (
          <Toast tone="warning" className="absolute top-4 z-20">
            {alert}
          </Toast>
        )}
        <MapView
          source="explore_map"
          markers={
            marker
              ? [
                  {
                    id: 'query',
                    lat: marker.lat,
                    lng: marker.lng,
                    name: '',
                    color: '',
                  },
                ]
              : []
          }
          midpoint={null}
          cafes={cafes}
          resultsRadiusKm={0}
          onAddMarker={(lat, lng) => onPlace(lat, lng)}
          onMoveMarker={(_id, lat, lng) => onPlace(lat, lng, { replace: true })}
          zoomControlPosition="topright"
          zoom={14}
          center={polygonCenter ?? position ?? undefined}
          markerIcon={() => queryMarkerIcon}
          circleCenter={position}
          circleRadiusM={radiusM}
          focusCenter={focusCenter}
          polygon={polygon && !isPointPolygon ? polygon : undefined}
        />
      </ClientOnly>
      <div className="flex flex-col absolute left-4 top-4 z-10 gap-2">
        {!isMobile && (
          <button
            onClick={onHideMap}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-forest px-3.5 py-2 text-sm text-cream shadow-md transition-colors hover:bg-moss w-fit"
          >
            <Map size={14} />
            {showMap ? t('explore.minimize') : t('explore.hideMap')}
          </button>
        )}

        <button
          onClick={findNearby}
          className="flex cursor-pointer items-center gap-2 rounded-lg bg-surface px-2 py-2 text-sm text-bark shadow-md transition-colors hover:bg-surface/80 w-fit"
        >
          <Locate size={14} />
          {t('explore.findNearby')}
        </button>
      </div>
      {!marker && (
        <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1.5 rounded-xl bg-surface/80 px-2 py-1 text-[11px] text-moss-dark shadow-sm">
          <Info size={12} />
          {t('explore.clickToFindNearby')}
        </div>
      )}
    </div>
  )
}
