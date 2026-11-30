import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import LocaleLink from '@/components/LocaleLink'
import OpeningHours, { dayHoursText } from './OpeningHours'
import type { CafeTags, DayHours } from '@/lib/api/cafe'
import { exploreSplat } from '@/lib/explore'
import { menuKind } from '@/lib/menu'
import { trackEvent } from '@/lib/analytics'
import type { Location } from '@/lib/type'

interface QuickFactsProps {
  cafeId: string
  instagram: string | null
  menu?: string | null
  locations: Location[]
  tags: CafeTags[]
  hours: DayHours[] // 7 days starting today
}

// Renders the deepest location (district/area) as a link. Callers gate this on
// `hasLastLocation`, which owns the "only district + area for now" length rule.
function LastLocation({ locations }: { locations: Location[] }) {
  const { t } = useTranslation()
  const lastLocation = locations.at(-1)
  if (lastLocation === undefined) return null
  return (
    <div className="col-span-2 grid grid-cols-subgrid items-center">
      <dt className="text-xs text-bark whitespace-nowrap">
        {t(`explore.locationTypes.${lastLocation.type}`)}
      </dt>
      <dd className="text-xs font-semibold text-forest text-right m-0">
        <LocaleLink
          to="/{-$locale}/explore/$"
          params={{ _splat: exploreSplat(locations) }}
          className="hover:underline"
        >
          {lastLocation.name}
        </LocaleLink>
      </dd>
    </div>
  )
}

export default function QuickFacts({
  cafeId,
  instagram,
  menu,
  locations,
  tags,
  hours,
}: QuickFactsProps) {
  const { t } = useTranslation()
  // Today's hours; '' (row hidden) when unknown.
  const today = hours.at(0)
  const todayText = today ? dayHoursText(today, t) : ''
  const menuType = menuKind(menu)
  const hasLastLocation = locations.length >= 1 && locations.length <= 2

  return (
    <div className="bg-surface rounded-2xl p-5 flex flex-col gap-3">
      <h2 className="text-base font-bold text-forest m-0">
        {t('cafe.quickFacts')}
      </h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-3 m-0">
        {instagram && (
          <div className="col-span-2 grid grid-cols-subgrid items-center">
            <dt className="text-xs text-bark whitespace-nowrap">
              {t('cafe.instagram')}
            </dt>
            <dd className="text-xs font-semibold text-forest text-right m-0">
              <a
                href={`https://www.instagram.com/${instagram}`}
                onClick={() =>
                  trackEvent('click_instagram', {
                    cafe_id: cafeId,
                    handle: instagram,
                  })
                }
                className="hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                @{instagram}
              </a>
            </dd>
          </div>
        )}
        {menu && menuType !== null && (
          <div className="col-span-2 grid grid-cols-subgrid items-center">
            <dt className="text-xs text-bark whitespace-nowrap">
              {t('cafe.menu')}
            </dt>
            <dd className="text-xs font-semibold text-forest text-right m-0">
              {menuType === 'external' ? (
                <a
                  href={menu}
                  onClick={() =>
                    trackEvent('click_menu', {
                      cafe_id: cafeId,
                      menu_type: 'external',
                    })
                  }
                  className="hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('cafe.seeMenu')}
                </a>
              ) : (
                <a
                  href={menu}
                  onClick={() =>
                    trackEvent('click_menu', {
                      cafe_id: cafeId,
                      menu_type: 'internal',
                    })
                  }
                  className="hover:underline"
                >
                  {t('cafe.seeMenu')}
                </a>
              )}
            </dd>
          </div>
        )}
        {hasLastLocation && <LastLocation locations={locations} />}
        {tags.length > 0 && (
          <div className="col-span-2 grid grid-cols-subgrid items-start">
            <dt className="text-xs text-bark">{t('cafe.tags')}</dt>
            <dd className="m-0 flex items-start flex-wrap justify-end">
              {tags.map((tag, index) => (
                <Fragment key={`tag-${index}`}>
                  {tag.slug ? (
                    <LocaleLink
                      to="/{-$locale}/explore/$"
                      params={{ _splat: tag.slug }}
                      className="text-xs font-semibold text-forest hover:underline"
                    >
                      {tag.name}
                    </LocaleLink>
                  ) : (
                    <span className="text-xs font-semibold text-forest">
                      {tag.name}
                    </span>
                  )}
                  {index < tags.length - 1 && (
                    <span className="text-xs text-forest font-semibold">
                      ,&nbsp;
                    </span>
                  )}
                </Fragment>
              ))}
            </dd>
          </div>
        )}
        {todayText !== '' && (
          <div className="relative col-span-2 grid grid-cols-subgrid items-center">
            <dt className="text-xs text-bark whitespace-nowrap">
              {t('cafe.openingHours')}
            </dt>
            <OpeningHours hours={hours} todayText={todayText} />
          </div>
        )}
      </dl>
      {!instagram &&
        menuType === null &&
        !hasLastLocation &&
        tags.length === 0 &&
        todayText === '' && (
          <div className="flex justify-center items-center h-16">
            <span className="text-xs text-bark">{t('cafe.noQuickFacts')}</span>
          </div>
        )}
    </div>
  )
}
