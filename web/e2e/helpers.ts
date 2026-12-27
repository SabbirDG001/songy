import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Page } from '@playwright/test'

/** Every test also fails if the page throws an error. */
export const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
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
