import AxeBuilder from '@axe-core/playwright'
import { devices, expect, test, type Page } from '@playwright/test'

const f = (n: string) => `e2e/fixtures/${n}`
const ALL = ['harbour.mp3', 'paper.mp3', 'akash.mp3', 'untitled demo.wav'].map(f)
const add = async (page: Page, files = ALL) => {
  await page.goto('./')
  await page.getByTestId('files').setInputFiles(files)
  await expect(page.getByText(/^Added \d+ song/)).toBeVisible()
}
const row = (page: Page, title: string) => page.locator('.song .open', { hasText: title })
const mini = (page: Page) => page.getByRole('region', { name: 'Now playing' })
const audio = (page: Page) => page.evaluate(() => { const a = document.querySelector('audio')!; return { paused: a.paused, t: a.currentTime } })
const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push(e.message)) })
test.afterEach(() => { expect(errors).toEqual([]) })

test('adds files, plays, moves on and pauses', async ({ page }) => {
  await add(page)
  await expect(page.locator('.song')).toHaveCount(4)
  await expect(row(page, 'untitled demo')).toContainText('Unknown artist')
  await page.getByRole('link', { name: 'Library' }).click()
  await page.getByRole('button', { name: 'Albums' }).click()
  await page.getByRole('link', { name: /Slow Tide/ }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).first().click()
  await expect(mini(page)).toContainText('Harbour Lights')
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.3)
  await page.getByRole('button', { name: 'Next song' }).click()
  await expect(mini(page)).toContainText('Paper Boats')
  await expect.poll(async () => (await audio(page)).paused).toBe(false)
  expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe('Paper Boats')
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata?.artwork.length)).toBe(1)
  await mini(page).getByRole('button', { name: 'Pause' }).click()
  expect((await audio(page)).paused).toBe(true)
})

test('opens and plays with no connection, where it left off', async ({ page, context }) => {
  await add(page)
  await row(page, 'Harbour Lights').click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
  await page.getByRole('button', { name: /Open player/ }).click()
  await page.getByRole('slider', { name: 'Seek' }).fill('12')
  await page.getByRole('button', { name: 'Pause' }).last().click()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.goto('./')
  await expect(mini(page)).toContainText('Harbour Lights')
  expect((await audio(page)).paused).toBe(true)
  await mini(page).getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(12)
  await row(page, 'একলা আকাশ').click()
  await expect(mini(page)).toContainText('একলা আকাশ')
  await expect.poll(async () => (await audio(page)).paused).toBe(false)
})

test('uses its own typeface', async ({ page }) => {
  await page.goto('./')
  await expect.poll(() => page.evaluate(() => [...document.fonts].some((x) => x.family === 'Outfit' && x.status === 'loaded'))).toBe(true)
})

test('names a broken file, skips duplicates, keeps the good one', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('files').setInputFiles([f('broken.mp3'), f('paper.mp3')])
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('broken.mp3')
  await sheet.getByRole('button', { name: 'OK' }).click()
  await expect(page.locator('.song')).toHaveCount(1)
  await page.getByTestId('files').setInputFiles([f('paper.mp3')])
  await expect(page.getByText('already in your library')).toBeVisible()
  await expect(page.locator('.song')).toHaveCount(1)
})

test('removes a song and undoes it', async ({ page }) => {
  await add(page)
  await page.getByRole('button', { name: 'Options for Paper Boats' }).click()
  await page.getByRole('button', { name: 'Remove from this device' }).click()
  await expect(row(page, 'Paper Boats')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(row(page, 'Paper Boats')).toHaveCount(1)
  await page.reload()
  await expect(row(page, 'Paper Boats')).toHaveCount(1)
})

test('storage full: says so and keeps earlier songs', async ({ page }) => {
  await add(page, [f('harbour.mp3')])
  // This Chromium ignores quota overrides, so the storage error itself is simulated.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...a) {
      if (this.name === 'audio') throw new DOMException('full', 'QuotaExceededError')
      return put.apply(this, a)
    }
  })
  await page.getByTestId('files').setInputFiles([f('paper.mp3')])
  await expect(page.getByRole('dialog')).toContainText('enough space')
  await page.getByRole('button', { name: 'OK' }).click()
  await expect(page.locator('.song')).toHaveCount(1)
  await row(page, 'Harbour Lights').click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
})

test('Back closes the sheet, then the player, then the screen', async ({ page }) => {
  await add(page)
  await page.getByRole('link', { name: 'Library' }).click()
  await row(page, 'Harbour Lights').click()
  await page.getByRole('button', { name: /Open player/ }).click()
  const player = page.getByRole('dialog', { name: 'Player' })
  await player.getByRole('button', { name: /Options for/ }).click()
  await expect(page.locator('dialog[open]')).toBeVisible()
  await page.goBack()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(player).toBeVisible()
  await page.goBack()
  await expect(player).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Recently added' })).toBeVisible()
  // From the player to an album: Back returns to where the player was opened.
  await page.getByRole('button', { name: /Open player/ }).click()
  await player.getByRole('button', { name: 'Harbour Lights', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Slow Tide' })).toBeVisible()
  await page.goBack()
  await expect(player).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Recently added' })).toBeVisible()
})

test('keyboard: opens the player, closes with Escape, focus returns', async ({ page }) => {
  await add(page)
  await row(page, 'Harbour Lights').click()
  const open = page.getByRole('button', { name: /Open player/ })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Player' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Player' })).toHaveCount(0)
  await expect(open).toBeFocused()
})

test('search and delete everything', async ({ page }) => {
  await add(page)
  await page.getByRole('link', { name: 'Search' }).click()
  await page.getByRole('searchbox').fill('mira')
  await expect(page.locator('.song')).toHaveCount(2)
  await page.getByRole('searchbox').fill('zzz')
  await expect(page.getByText('No saved song matches')).toBeVisible()
  await page.getByRole('link', { name: 'Home' }).click()
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.locator('.pane').first()).toContainText('4 songs')
  await page.getByRole('button', { name: 'Delete all music' }).click()
  await page.locator('dialog').getByRole('button', { name: 'Delete all music' }).click()
  await expect(page.getByText('0 songs')).toBeVisible()
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Add your first songs' })).toBeVisible()
})

const { defaultBrowserType: _, ...iphone } = devices['iPhone 15']!
test.describe('iPhone Safari tab', () => {
  test.use(iphone)
  test('shows how to install and no way to add music', async ({ page }) => {
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Put Songy on your Home Screen' })).toBeVisible()
    await expect(page.getByTestId('files')).toHaveCount(0)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  })
})

for (const [w, h] of [[390, 844], [844, 390], [820, 1180], [320, 568]] as const)
  for (const scheme of ['dark', 'light'] as const)
    test(`fits and is accessible at ${w}x${h}, ${scheme}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      const check = async (where: string) => {
        await page.waitForTimeout(200)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `sideways scroll on ${where}`).toBeLessThanOrEqual(0)
        const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, nav a, .shelf a, a.pill, a.by, summary, select')]
          .filter((e) => e.checkVisibility() && !e.closest('[inert]')).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5 }).map((e) => e.outerHTML.slice(0, 90)))
        expect(small, `small targets on ${where}`).toEqual([])
        const r = await new AxeBuilder({ page }).analyze()
        expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + n.failureSummary).join(' | ')}`), where).toEqual([])
      }
      await page.goto('./')
      await check('empty home')
      await add(page)
      await row(page, 'Harbour Lights').click()
      await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.1)
      await check('home')
      await page.getByRole('link', { name: 'Library' }).click(); await check('library')
      await page.getByRole('button', { name: 'Albums' }).click(); await check('albums')
      await page.getByRole('link', { name: /Slow Tide/ }).click(); await check('album')
      await page.getByRole('link', { name: 'Mira Sol' }).first().click(); await check('artist')
      await page.goto('./#/settings'); await check('settings')
      await page.getByRole('button', { name: /Open player/ }).click()
      await check('player')
      for (const name of ['Previous song', 'Next song']) await expect(page.locator('.player').getByRole('button', { name })).toBeInViewport({ ratio: 1 })
      await page.locator('.player').getByRole('button', { name: /Options/ }).click(); await check('sheet')
    })

test('200% text still fits', async ({ page }) => {
  await add(page)
  await row(page, 'Harbour Lights').click()
  await page.addStyleTag({ content: 'html{font-size:200%}' })
  for (const go of ['Home', 'Search', 'Library']) {
    await page.getByRole('link', { name: go }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), go).toBeLessThanOrEqual(0)
  }
  await page.getByRole('button', { name: /Open player/ }).click()
  const now = page.locator('.player')
  expect(await now.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)
  await now.getByRole('button', { name: 'Next song' }).scrollIntoViewIfNeeded()
  await expect(now.getByRole('button', { name: 'Next song' })).toBeInViewport()
})
