import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type BrowserContext, type Page } from '@playwright/test'

const licenseurl = 'http://creativecommons.org/licenses/by-nc-sa/4.0/'
export const RELEASES = [
  { identifier: 'tide', title: 'Slow Tide Sessions', creator: 'Mara Quill', year: 2012, licenseurl },
  { identifier: 'moon', title: 'Moon Letters EP', creator: ['Ada', 'Bo'], licenseurl: 'http://creativecommons.org/publicdomain/zero/1.0/' },
  { identifier: 'fresh', title: 'Paper Lanterns', creator: 'Ines Vale', year: 2026, licenseurl, subject: 'jazz', fresh: true },
  { identifier: 'nolicence', title: 'Someone Else’s Album', creator: 'X' },
]
/** Stands in for the Internet Archive, so tests never use the internet. */
export async function fakeArchive(context: BrowserContext) {
  const headers = { 'access-control-allow-origin': '*' }
  await context.route('https://archive.org/**', async (route) => {
    const u = new URL(route.request().url()), [, kind, id] = u.pathname.split('/')
    if (kind === 'advancedsearch.php') {
      const q = u.searchParams.get('q')!, word = /title:([^ (]+) OR/.exec(q)?.[1], style = /subject:\((?!podcast)([^)]+)\)/.exec(q)?.[1], isNew = u.searchParams.get('sort[]') === 'publicdate desc'
      return route.fulfill({ headers, json: { response: { docs: RELEASES.filter((r) => (word ? true : isNew === !!r.fresh || !!style) && (!isNew || r.fresh) && (!style || r.subject === style)).filter((r) => !word || JSON.stringify(r).toLowerCase().includes(word)) } } })
    }
    if (kind === 'metadata') {
      const song = (n: number, name: string) => ({ name: `${n} ${name}.mp3`, title: name, track: `${n}/2`, format: 'VBR MP3', source: 'original', size: '90000', length: '00:20' })
      return route.fulfill({ headers, json: { metadata: RELEASES.find((r) => r.identifier === id), files: [song(1, 'Low Water'), song(2, 'High Water')] } })
    }
    if (kind === 'cors' || kind === 'download') return route.fulfill({ headers, contentType: 'audio/mpeg', path: u.pathname.includes('High') ? f('paper.mp3') : f('harbour.mp3') })
    return route.fulfill({ headers, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="180" height="180" fill="#357"/></svg>' })
  })
}

/** Every test also fails if the page throws an error. */
export const test = base.extend<{ clean: void }>({
  clean: [async ({ page, context }, use) => {
    await fakeArchive(context)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await use()
    expect(errors).toEqual([])
  }, { auto: true }],
})
export const f = (n: string) => `e2e/fixtures/${n}`
export const ALL = ['harbour.mp3', 'paper.mp3', 'akash.mp3', 'untitled demo.wav'].map(f)
export const add = async (page: Page, files = ALL) => {
  await page.goto('./')
  await page.getByTestId('files').setInputFiles(files)
  await expect(page.getByText(/^Added \d+ song/)).toBeVisible()
}
export const row = (page: Page, title: string) => page.locator('.song .open', { hasText: title })
export const mini = (page: Page) => page.getByRole('region', { name: 'Now playing' })
export const audio = (page: Page) => page.evaluate(() => { const a = document.querySelector('audio')!; return { paused: a.paused, t: a.currentTime } })

/** No sideways scroll, no small targets, no accessibility violations. */
export const checkScreen = async (page: Page, where: string) => {
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scroll on ${where}`).toBeLessThanOrEqual(0)
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, nav a, .shelf a, a.pill, a.by, summary, select')]
    .filter((e) => e.checkVisibility() && !e.closest('[inert]')).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5 }).map((e) => e.outerHTML.slice(0, 90)))
  expect(small, `small targets on ${where}`).toEqual([])
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.failureSummary).join(' | ')}`), where).toEqual([])
}
