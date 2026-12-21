import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const src = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
const load = (search: string) => runInNewContext(`${src}; ({ assetRefs, CACHE })`, {
  self: { addEventListener() {} }, location: { href: `https://salat.example/sw.js${search}`, origin: 'https://salat.example' }, URL, atob,
}) as { assetRefs: (t: string) => string[]; CACHE: string }

describe('service worker', () => {
  it('names its cache after the build id', () => {
    expect(load('?v=abc123').CACHE).toBe('salat-abc123')
    expect(load('').CACHE).toBe('salat-dev')
  })
  it('finds route chunks (absolute and relative), data and woff2 fonts, but not .woff', () => {
    const js = 'import("./quran-Da8pPDqI.js");<script src="/assets/quran-C0QccwWz.js">const u="/assets/quran-Dtdzucj6.json";url(/assets/amiri-arabic-400-normal-D0NIBXga.woff2) url(/assets/amiri-arabic-400-normal-C_1DQziU.woff)'
    expect(load('').assetRefs(js).sort()).toEqual(['/assets/amiri-arabic-400-normal-D0NIBXga.woff2', '/assets/quran-C0QccwWz.js', '/assets/quran-Da8pPDqI.js', '/assets/quran-Dtdzucj6.json'])
  })

  // Opens a page with a saved copy, through the real fetch handler.
  const open = async (net: () => Promise<Response>, saved: Response | undefined) => {
    const on: Record<string, (e: unknown) => void> = {}
    const put: unknown[] = []
    const cache = { match: async () => saved, put: async (...a: unknown[]) => { put.push(a) } }
    runInNewContext(src.replace('PAGE_WAIT = 800', 'PAGE_WAIT = 20'), {
      self: { addEventListener: (k: string, f: (e: unknown) => void) => { on[k] = f } }, location: { href: 'https://salat.example/sw.js?v=1', origin: 'https://salat.example' },
      URL, atob, Response, setTimeout, fetch: net, caches: { open: async () => cache },
    })
    let res!: Promise<Response>
    on.fetch({ request: { url: 'https://salat.example/quran?s=2', method: 'GET', mode: 'navigate' }, respondWith: (r: Promise<Response>) => { res = r } })
    return { text: await (await res).text(), put }
  }
  const later = (ms: number) => () => new Promise<Response>(r => setTimeout(() => r(new Response('new')), ms))

  it('opens pages from the network, or the saved copy when it is slow or offline', async () => {
    const fast = await open(later(0), new Response('saved'))
    expect(fast.text).toBe('new')
    const slow = await open(later(80), new Response('saved'))
    expect(slow.text).toBe('saved')
    await new Promise(r => setTimeout(r, 100))
    expect(slow.put).toHaveLength(0) // the late response is not saved
    expect((await open(() => Promise.reject(new Error('offline')), new Response('saved'))).text).toBe('saved')
    expect((await open(later(80), undefined)).text).toBe('new') // nothing saved: wait
  })
})
