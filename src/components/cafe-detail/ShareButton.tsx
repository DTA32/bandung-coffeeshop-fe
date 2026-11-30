import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClientOnly, useRouteContext } from '@tanstack/react-router'
import { useLocale, localePrefix } from '@/lib/locale'
import Toast from '@/components/shared/Toast'
import { trackEvent } from '@/lib/analytics'

function ShareButtonInternal({
  id,
  hideOnMobile,
}: {
  id: string
  hideOnMobile: boolean
}) {
  const { ua } = useRouteContext({ from: '__root__' })
  const { t } = useTranslation()
  const locale = useLocale()
  const isMobile = ua.isMobile
  const [showAlert, setShowAlert] = useState(false)

  function shareCafe({ cafeId }: { cafeId: string }) {
    const url =
      window.location.origin + localePrefix(locale) + '/cafe/' + cafeId
    const shareParams = {
      method: 'clipboard',
      content_type: 'cafe',
      item_id: cafeId,
    } as const
    navigator.clipboard
      .writeText(url)
      .then(() => {
        trackEvent('share', { ...shareParams, success: true })
        setShowAlert(true)
        setTimeout(() => setShowAlert(false), 2000)
      })
      .catch((err) => {
        trackEvent('share', { ...shareParams, success: false })
        console.error('Failed to copy URL: ', err)
      })
  }

  if (hideOnMobile && isMobile) return null
  else if (!hideOnMobile && !isMobile) return null

  return (
    <>
      {showAlert && (
        <Toast className="fixed top-16 z-50">{t('cafe.urlCopied')}</Toast>
      )}
      <button
        className="text-xs font-semibold text-forest hover:underline cursor-pointer"
        onClick={() => shareCafe({ cafeId: id })}
      >
        <div className="flex items-center gap-1 bg-grove-light rounded-md px-3 py-1.5">
          <span className="text-xs font-semibold text-moss">
            {t('cafe.share')}
          </span>
          <Share2 size={12} className="shrink-0 text-moss" />
        </div>
      </button>
    </>
  )
}

export default function ShareButton({
  id,
  hideOnMobile,
}: {
  id: string
  hideOnMobile: boolean
}) {
  return (
    <ClientOnly fallback={<span></span>}>
      <ShareButtonInternal id={id} hideOnMobile={hideOnMobile} />
    </ClientOnly>
  )
}
