import { expect, type Page } from '@playwright/test'
import { add, checkScreen, f, mini, row, test } from './helpers'

/** A playlist with every song on the device, opened. */
const listOfAll = async (page: Page) => {
  await add(page)
  await page.evaluate(() => new Promise<void>((ok) => {
    const open = indexedDB.open('songy')
    open.onsuccess = () => {
      const t = open.result.transaction(['tracks', 'playlists'], 'readwrite'), all = t.objectStore('tracks').getAllKeys()
      all.onsuccess = () => t.objectStore('playlists').put({ id: 'mix', name: 'Mix', songs: all.result, updatedAt: 1 })
      t.oncomplete = () => { open.result.close(); ok() }
    }
  }))
  await page.goto('./#/playlist/mix')
  await page.reload()
}
const titles = (page: Page, rows: string) => page.locator(`${rows} .names b`).allTextContents()
const drag = async (page: Page, from: number, to: number, drop = true) => {
  const grip = page.getByTestId('grip'), a = (await grip.nth(from).boundingBox())!, b = (await grip.nth(to).boundingBox())!
  await page.mouse.move(a.x + 20, a.y + 25)
  await page.mouse.down()
  await page.mouse.move(a.x + 20, b.y + 25 + (to > from ? 12 : -12), { steps: 8 })
  await page.waitForTimeout(100)
  if (drop) await page.mouse.up()
}

test('playlist: drag a song, move one with the keyboard, and it stays so', async ({ page }) => {
  await listOfAll(page)
  const start = await titles(page, '.song'), n = start.length
  expect(n).toBeGreaterThan(2)
  await page.getByRole('button', { name: 'Reorder' }).click()
  await drag(page, 0, n - 1)
  const moved = [...start.slice(1), start[0]!]
  await expect.poll(() => titles(page, '.sort li')).toEqual(moved)
  const up = page.getByRole('button', { name: `Move ${start[0]} up` })
  await up.focus()
  for (let i = 1; i < n; i++) await page.keyboard.press('Enter') // quicker than saving
  await expect.poll(() => titles(page, '.sort li')).toEqual(start)
  await expect(up).toBeFocused()
  await expect(up).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByText(`${start[0]}, 1 of ${n}`)).toBeAttached()
  await page.getByRole('button', { name: `Move ${start[0]} down` }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  const last = [start[1]!, start[0]!, ...start.slice(2)]
  await expect.poll(() => titles(page, '.song')).toEqual(last)
  await page.reload()
  await expect.poll(() => titles(page, '.song')).toEqual(last)
})

test('queue: a dragged song plays next', async ({ page }) => {
  await listOfAll(page)
  await page.locator('.song .open').first().click()
  await mini(page).getByRole('button', { name: /Open player/ }).click()
  await page.getByRole('button', { name: 'Queue' }).click()
  const coming = await titles(page, '.queued')
  await page.locator('dialog').getByRole('button', { name: 'Reorder' }).click()
  await drag(page, coming.length - 1, 0)
  await expect.poll(() => titles(page, '.sort li')).toEqual([coming.at(-1), ...coming.slice(0, -1)])
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('dialog', { name: 'Player' }).getByRole('button', { name: 'Next song' }).click()
  await expect(page.getByRole('dialog', { name: 'Player' })).toContainText(coming.at(-1)!)
})

test('one song needs no reordering', async ({ page }) => {
  await add(page, [f('harbour.mp3')])
  await row(page, 'Harbour Lights').click()
  await mini(page).getByRole('button', { name: /Open player/ }).click()
  await page.getByRole('button', { name: 'Queue' }).click()
  await expect(page.getByText('Nothing after this')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reorder' })).toHaveCount(0)
})

test.describe('with touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 500 } })
  test('a finger drags the song, not the page, and the edge scrolls along', async ({ page }) => {
    await listOfAll(page)
    const start = await titles(page, '.song')
    await page.getByRole('button', { name: 'Reorder' }).tap()
    await page.getByTestId('grip').first().scrollIntoViewIfNeeded()
    const b = (await page.getByTestId('grip').first().boundingBox())!, cdp = await page.context().newCDPSession(page)
    const touch = (type: string, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: y === undefined ? [] : [{ x: b.x + 20, y }] })
    await touch('touchStart', b.y + 25)
    for (let y = b.y + 25; y < 470; y += 15) await touch('touchMove', y)
    await touch('touchMove', 470)
    await page.waitForTimeout(1200)
    await touch('touchEnd')
    await expect.poll(() => titles(page, '.sort li')).toEqual([...start.slice(1), start[0]])
  })
})

for (const [w, h, scheme] of [[390, 844, 'dark'], [390, 844, 'light'], [320, 568, 'dark'], [844, 390, 'dark'], [820, 1180, 'light']] as const)
  test(`reordering fits at ${w}x${h}, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await listOfAll(page)
    await page.locator('.song .open').first().click()
    await page.getByRole('button', { name: 'Reorder' }).click()
    await checkScreen(page, 'playlist')
    if (process.env.SHOTS) { await page.getByTestId('grip').last().scrollIntoViewIfNeeded(); await drag(page, 0, 1, false); await page.screenshot({ path: `${process.env.SHOTS}/${w}-${scheme}.png` }); await page.mouse.up() }
    await mini(page).getByRole('button', { name: /Open player/ }).click()
    await page.getByRole('button', { name: 'Queue' }).click()
    await page.locator('dialog').getByRole('button', { name: 'Reorder' }).click()
    await checkScreen(page, 'queue')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${w}-${scheme}-queue.png` })
  })
