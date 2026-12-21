import { HeadContent, Link, Scripts, createRootRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import appCss from '../styles.css?url'
import { syncPush, useLoc, useNewVersion, useSettings } from '../lib/client'
import { Mark, NavAdhkar, NavQibla, NavQuran, NavSettings, NavTimes } from '../components/icons'
import { t } from '../lib/i18n'
import { LANGS } from '../lib/prayer'

// Runs before the first paint: the HTML is rendered in English, and flipping to RTL only after hydration shifts the
// whole page. Same rule as useSettings (saved language, else detectLang).
const BOOT = `try{var d=document.documentElement,l=(JSON.parse(localStorage.getItem('salat.settings'))||{}).lang||${JSON.stringify(LANGS)}.find(function(x){return navigator.language.toLowerCase().indexOf(x)===0})||'en';d.lang=l;d.dir=l==='ar'?'rtl':'ltr'}catch(e){}`

/** Reloads into the new version: drops this build's copy of the page so the service worker waits for the network. */
async function reloadFresh() {
  try {
    const c = await caches.open(`salat-${import.meta.env.VITE_BUILD_ID}`)
    await c.delete(location.pathname, { ignoreSearch: true })
  } catch {}
  location.reload()
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'theme-color', content: '#06402a' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
      { name: 'apple-mobile-web-app-title', content: 'Salat' },
      { name: 'description', content: 'Prayer times, reminders, Qibla, Quran and adhkar.' },
      { title: 'Salat' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'icon', href: '/icon-192.png', type: 'image/png' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <HeadContent />
      </head>
      <body>
        <Shell>{children}</Shell>
        <Scripts />
      </body>
    </html>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  const [{ lang }] = useSettings()
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])
  useEffect(() => {
    // On a first visit, wait: installing downloads the whole app and would compete with the page being opened.
    const id = 'serviceWorker' in navigator && !import.meta.env.DEV ? setTimeout(() => {
      navigator.serviceWorker.register(`/sw.js?v=${import.meta.env.VITE_BUILD_ID}`).catch(err => console.error('sw', err))
    }, navigator.serviceWorker.controller ? 0 : 3000) : undefined
    // Re-send this device's location/tz/settings/endpoint on every open, so a missed sync, a time zone
    // change or a rotated push subscription heals itself.
    syncPush().catch(() => {})
    return () => clearTimeout(id)
  }, [])
  const loc = useLoc()
  const stale = useNewVersion()
  let place = loc?.city ?? ''
  try { if (!place && loc?.country) place = new Intl.DisplayNames([lang], { type: 'region' }).of(loc.country) ?? '' } catch {}
  const flag = loc?.country ? String.fromCodePoint(...[...loc.country].map(c => 0x1f1a5 + c.charCodeAt(0))) : ''
  return (
    <>
      <div className="scroller" data-scroll-restoration-id="page">
      <header className="topbar">
        <span className="brand"><Mark className="brand-mark" />Salat</span>
        {place && <span className="chip"><span aria-hidden="true">{flag}</span>{place}</span>}
      </header>
      <main className="app">{children}</main>
      </div>
      {stale && (
        <div className="update-banner" role="status">
          <span>{t(lang, 'newVersion')}</span>
          <button className="btn btn-solid" onClick={reloadFresh}>{t(lang, 'reload')}</button>
        </div>
      )}
      <nav className="tabs" aria-label="Salat">
        <Link to="/"><NavTimes className="tab-icon" /><span>{t(lang, 'times')}</span></Link>
        <Link to="/quran"><NavQuran className="tab-icon" /><span>{t(lang, 'quran')}</span></Link>
        <Link to="/adhkar"><NavAdhkar className="tab-icon" /><span>{t(lang, 'adhkar')}</span></Link>
        <Link to="/qibla"><NavQibla className="tab-icon" /><span>{t(lang, 'qibla')}</span></Link>
        <Link to="/settings"><NavSettings className="tab-icon" /><span>{t(lang, 'settings')}</span></Link>
      </nav>
    </>
  )
}
