import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { useI18n } from '../i18n'
import { platformNoticeText } from '../modules/admin/platform-notice'
import './PlatformNotice.css'

const adminService = getAppServices().admin
const CLOSED_KEY = 'mina_notice_closed'

function readClosed() {
  try {
    return localStorage.getItem(CLOSED_KEY) || ''
  } catch {
    return ''
  }
}

// Admin → Setări: the maintenance notice and the message for all photographers.
export default function PlatformNotice() {
  const { t, lang } = useI18n()
  const [settings, setSettings] = useState(null)
  const [closed, setClosed] = useState(readClosed)

  useEffect(() => adminService.watchPlatformSettings(setSettings, () => setSettings(null)), [])

  const message = platformNoticeText(settings, lang)
  // Remembered by text, so a new message shows up again.
  const closeKey = String(settings?.globalMessage || '').trim()
  const close = () => {
    setClosed(closeKey)
    try {
      localStorage.setItem(CLOSED_KEY, closeKey)
    } catch {
      // Private mode: it stays closed until the page reloads.
    }
  }

  return (
    <>
      {settings?.maintenanceMode === true && (
        <div className="platform-notice platform-notice--maintenance" role="status">
          <span>{t('dash.notice_maintenance')}</span>
        </div>
      )}
      {message && closed !== closeKey && (
        <div className="platform-notice" role="status">
          <span><strong>{t('dash.notice_label')}</strong>{message}</span>
          <button type="button" onClick={close} aria-label={t('dash.notice_close')}><X size={16} /></button>
        </div>
      )}
    </>
  )
}
