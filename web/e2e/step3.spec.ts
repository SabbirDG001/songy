import { expect } from '@playwright/test'
import { add, audio, checkScreen, mini, row, test } from './helpers'
import type { Page } from '@playwright/test'

const openRelease = async (page: Page) => {
  await page.goto('./')
  await page.getByRole('link', { name: 'Find free music' }).click()
  await page.getByRole('searchbox').fill('tide')
  await expect(page.getByRole('list', { name: 'Free music' }).getByRole('listitem')).toHaveCount(1)
  await page.getByRole('link', { name: /Slow Tide Sessions/ }).click()
  await expect(page.getByRole('heading', { name: 'Slow Tide Sessions' })).toBeVisible()
}
/** Holds song files back until the test lets them go. */
const hold = async (page: Page) => {
  let go = () => {}
  const wait = new Promise<void>((ok) => { go = ok })
  await page.context().route(/archive\.org\/(cors|download)\/.*mp3/, async (r) => { await wait; await r.fallback().catch(() => {}) })
  return go
}

test('finds free music, plays it online, keeps it, and plays it with no connection', async ({ page, context }) => {
  await openRelease(page)
  await expect(page.getByRole('link', { name: 'Licence: CC BY-NC-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-nc-sa/4.0/')
  await row(page, 'Low Water').click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
  await expect(row(page, 'Low Water')).toContainText('Online')
  await page.getByRole('button', { name: 'Download Low Water' }).click()
  await expect(row(page, 'Low Water')).toContainText('Saved')
  expect((await audio(page)).paused).toBe(false)
  await expect(page.getByText('Saved “Low Water”')).toBeVisible()
  await expect(row(page, 'High Water')).toContainText('Online')
  await page.getByRole('button', { name: /^Download( all)? \(/ }).click()
  await expect(page.getByText('All saved on this device')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.goto('./')
  await page.getByRole('link', { name: 'Library' }).click()
  await expect(page.locator('.song')).toHaveCount(2)
  await row(page, 'High Water').click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
  await page.getByRole('button', { name: 'Options for High Water' }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Internet Archive page' })).toHaveAttribute('href', 'https://archive.org/details/tide')
})

test('a download shows progress, can be cancelled, and leaves nothing behind', async ({ page }) => {
  const go = await hold(page)
  await openRelease(page)
  await page.getByRole('button', { name: /^Download( all)? \(/ }).click()
  await expect(row(page, 'Low Water')).toContainText('Downloading')
  await expect(row(page, 'High Water')).toContainText('Waiting')
  await expect(page.getByText('Downloading 2 songs. Keep Songy open.')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel 2 downloads' }).click()
  go()
  await expect(row(page, 'Low Water')).toContainText('Online')
  await page.getByRole('link', { name: 'Library' }).click()
  await expect(page.getByText('Add your first songs')).toBeVisible()
})

test('a failed download says so and works when tapped again', async ({ page }) => {
  await openRelease(page)
  await page.context().route(/archive\.org\/(cors|download)\/.*mp3/, (r) => r.abort(), { times: 2 })
  await page.getByRole('button', { name: 'Download Low Water' }).click()
  await expect(row(page, 'Low Water')).toContainText('Failed, tap to retry')
  await row(page, 'Low Water').click()
  await expect(row(page, 'Low Water')).toContainText('Saved')
})

test('a full phone keeps what is saved and says so', async ({ page }) => {
  await add(page)
  await page.evaluate(() => { navigator.storage.estimate = async () => ({ usage: 100, quota: 101 }) })
  await page.getByRole('link', { name: 'Search' }).click()
  await page.getByRole('link', { name: /Slow Tide Sessions/ }).click()
  await page.getByRole('button', { name: 'Download Low Water' }).click()
  await expect(page.getByText('Not enough space for 1 song. Your saved songs are safe.')).toBeVisible()
  await expect(row(page, 'Low Water')).toContainText('Not enough space, tap to retry')
  await page.getByRole('link', { name: 'Library' }).click()
  await expect(row(page, 'Harbour Lights')).toBeVisible()
})

test('without a connection saved songs are found and free music says what it needs', async ({ page, context }) => {
  await add(page)
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Search' }).click()
  await page.getByRole('searchbox').fill('harbour')
  await expect(row(page, 'Harbour Lights')).toBeVisible()
  await expect(page.getByText('Free music needs a connection')).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('Nothing free matches')).toBeVisible()
})

test('empty and offline, it says to connect once', async ({ page, context }) => {
  await page.goto('./')
  await context.setOffline(true)
  await expect(page.getByText('Connect once to find free music')).toBeVisible()
})

test('when the catalogue is down, trying again works', async ({ page }) => {
  await page.context().route('https://archive.org/advancedsearch.php**', (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' } }), { times: 2 })
  await page.goto('./#/search')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('list', { name: 'New releases' })).toBeVisible()
  await expect(row(page, 'Moon Letters EP')).toContainText('Ada, Bo')
  await expect(page.getByText('Someone Else’s Album')).toHaveCount(0)
})

test('a release without a licence is refused even by its address', async ({ page }) => {
  await page.goto('./#/free/nolicence')
  await expect(page.getByRole('heading', { name: 'Not available' })).toBeVisible()
})

test('an online song in the full player offers a download, not a like', async ({ page }) => {
  await openRelease(page)
  await row(page, 'Low Water').click()
  await mini(page).getByRole('button', { name: /Open player/ }).click()
  const player = page.getByRole('dialog', { name: 'Player' })
  await expect(player.getByRole('button', { name: 'Like this song' })).toHaveCount(0)
  await player.getByRole('button', { name: 'Options for Low Water' }).click()
  await expect(page.getByRole('button', { name: 'Download to this device' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await player.getByRole('button', { name: 'Download Low Water' }).click()
  await expect(player.getByRole('button', { name: 'Like this song' })).toBeVisible()
  await player.getByRole('button', { name: 'Low Water', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Slow Tide Sessions' })).toBeVisible()
})

for (const [name, size, scheme] of [['phone dark', [390, 844], 'dark'], ['phone light', [390, 844], 'light'], ['sideways', [844, 390], 'dark'], ['tablet', [820, 1180], 'light']] as const) {
  test(`free music screens fit and can be used by everyone: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: size[0], height: size[1] })
    await page.emulateMedia({ colorScheme: scheme })
    const go = await hold(page)
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Free music to keep' })).toBeVisible()
    await checkScreen(page, 'empty home')
    await page.goto('./#/search')
    await expect(row(page, 'Moon Letters EP')).toBeVisible()
    await checkScreen(page, 'search')
    await row(page, 'Slow Tide Sessions').click()
    await page.getByRole('button', { name: 'Download Low Water' }).click()
    await row(page, 'High Water').click()
    await expect(mini(page)).toBeVisible()
    await checkScreen(page, 'release')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name.replace(' ', '-')}.png` })
    await page.getByRole('button', { name: 'Options for High Water' }).or(mini(page).getByRole('button', { name: /Open player/ })).first().click()
    await page.getByRole('dialog', { name: 'Player' }).getByRole('button', { name: 'Options for High Water' }).click()
    await checkScreen(page, 'online options')
    go()
  })
}
