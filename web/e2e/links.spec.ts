import { expect, type Page } from '@playwright/test'
import { audio, checkScreen, f, mini, row, test } from './helpers'

const FEED = (n: number) => `<?xml version="1.0"?><rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>Night &amp; Tide</title><itunes:author>Mara Quill</itunes:author><itunes:image href="https://pod.example/art.svg"/>
${Array.from({ length: n }, (_, i) => `<item><title><![CDATA[Episode <${n - i}>]]></title><link>https://pod.example/e/${n - i}</link><enclosure url="http://pod.example/${i % 2 ? 'paper' : 'harbour'}.mp3?e=${n - i}" type="audio/mpeg" length="90000"/><itunes:duration>1:02:03</itunes:duration></item>`).join('')}
<item><title>Only text</title></item></channel></rss>`
const serve = async (page: Page, episodes = 3) => {
  const headers = { 'access-control-allow-origin': '*' }
  await page.context().route(/^https:\/\/[a-z]+\.example\//, (r) => {
    const u = new URL(r.request().url())
    if (u.hostname === 'closed.example') return r.fulfill({ headers: { 'access-control-allow-origin': 'https://other.example' }, contentType: 'audio/mpeg', path: f('harbour.mp3') })
    if (u.pathname.endsWith('.mp3')) return r.fulfill({ headers, contentType: 'audio/mpeg', path: u.pathname.includes('paper') ? f('paper.mp3') : f('harbour.mp3') })
    if (u.pathname === '/feed') return r.fulfill({ headers, contentType: 'text/xml', body: FEED(episodes) })
    if (u.pathname.endsWith('.svg')) return r.fulfill({ headers, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' })
    return r.fulfill({ headers, contentType: 'text/html', body: '<html>hello</html>' })
  })
}
const open = async (page: Page, links: string) => {
  await page.goto('./#/link')
  await page.getByRole('textbox', { name: 'Links' }).fill(links)
  await page.getByRole('button', { name: /^Open/ }).click()
}

test('several links at once: download all, names from the files, plays with no connection', async ({ page, context }) => {
  await serve(page)
  await open(page, 'https://songs.example/harbour.mp3\nhttps://songs.example/paper.mp3\nhttps://www.youtube.com/watch?v=abc\nhttps://songs.example/page')
  await expect(page.getByText('YouTube only lets its own app save music')).toBeVisible()
  await expect(page.getByText('There’s no audio at this address')).toBeVisible()
  await page.getByRole('button', { name: 'Download all' }).click()
  await expect(page.getByText('All saved on this device')).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.goto('./#/library')
  await row(page, 'Harbour Lights').click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
  await expect(row(page, 'Paper Boats')).toBeVisible()
  await page.getByRole('button', { name: 'Options for Harbour Lights' }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'From songs.example' })).toBeVisible()
})

test('podcast: play one, tick two, and only those are saved', async ({ page }) => {
  await serve(page)
  await page.goto('./#/search')
  await page.getByRole('searchbox').fill('pod.example/feed')
  await page.getByRole('button', { name: 'Open this link' }).click()
  await expect(page.getByRole('heading', { name: 'Night & Tide' })).toBeVisible()
  await expect(page.locator('.song')).toHaveCount(3)
  await expect(row(page, 'Episode <3>')).toContainText(/^3/)
  await row(page, 'Episode <2>').click()
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
  await page.getByRole('button', { name: 'Select' }).click()
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Select all 3' }).click()
  await page.getByRole('checkbox', { name: /Episode <3>/ }).uncheck()
  await page.getByRole('button', { name: /^Download 2/ }).click()
  await expect(row(page, 'Episode <1>')).toContainText('Saved')
  await expect(row(page, 'Episode <2>')).toContainText('Saved')
  await expect(row(page, 'Episode <3>')).toContainText('Online')
  expect((await audio(page)).paused).toBe(false)
  await mini(page).getByRole('button', { name: /Open player/ }).click()
  await expect(page.getByRole('dialog', { name: 'Player' })).toContainText('Mara Quill')
})

test('a website that lets nobody read its files: the song says so and offers the browser', async ({ page }) => {
  await serve(page)
  await open(page, 'https://closed.example/harbour.mp3')
  await page.getByRole('button', { name: 'Download harbour' }).click()
  await expect(row(page, 'harbour')).toContainText('Website doesn’t allow saving')
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Open harbour in the browser' })).toHaveAttribute('href', 'https://closed.example/harbour.mp3')
  await row(page, 'harbour').click() // playing is still allowed
  await expect.poll(async () => (await audio(page)).t).toBeGreaterThan(0.2)
})

test('no answer: says both reasons, and a song can be retried or opened in the browser', async ({ page }) => {
  await serve(page)
  let down = true
  await page.context().route(/^https:\/\/down\.example\//, (r) => (down ? r.abort() : r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'audio/mpeg', path: f('harbour.mp3') })))
  await open(page, 'https://down.example/feed https://down.example/harbour.mp3')
  await expect(page.getByText('No answer from down.example')).toBeVisible()
  await page.getByRole('button', { name: 'Download harbour' }).click()
  await expect(row(page, 'harbour')).toContainText('Failed, tap to retry')
  await expect(page.getByRole('link', { name: 'Open harbour in the browser' })).toBeVisible()
  down = false
  await row(page, 'harbour').click()
  await expect(row(page, 'harbour')).toContainText('Saved')
})

test('a long podcast shows part, and select all takes every episode', async ({ page }) => {
  await serve(page, 120)
  await open(page, 'https://pod.example/feed')
  await expect(page.locator('.song')).toHaveCount(50)
  await expect(page.getByRole('button', { name: /^Download all/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Select' }).click()
  await page.getByRole('button', { name: 'Select all 120' }).click()
  await expect(page.getByRole('button', { name: /^Download 120/ })).toBeVisible()
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(100)
})

test('ticks also work on a free album', async ({ page }) => {
  await page.goto('./#/free/tide')
  await page.getByRole('button', { name: 'Select' }).click()
  await page.getByRole('checkbox', { name: /High Water/ }).check()
  await page.getByRole('button', { name: /^Download 1/ }).click()
  await expect(row(page, 'High Water')).toContainText('Saved')
  await expect(row(page, 'Low Water')).toContainText('Online')
})

for (const [w, h, scheme] of [[390, 844, 'dark'], [390, 844, 'light'], [320, 568, 'dark'], [844, 390, 'dark'], [820, 1180, 'light']] as const)
  test(`link screens fit at ${w}x${h}, ${scheme}`, async ({ page }) => {
    await serve(page)
    await page.setViewportSize({ width: w, height: h })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.goto('./#/search'); await checkScreen(page, 'search')
    await page.goto('./#/link'); await checkScreen(page, 'empty')
    await open(page, 'https://closed.example/harbour.mp3 https://pod.example/feed https://youtu.be/abc')
    await expect(page.locator('.song')).toHaveCount(4)
    await page.getByRole('button', { name: 'Download harbour' }).click()
    await expect(row(page, 'harbour')).toContainText('allow saving')
    await checkScreen(page, 'results')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${w}-${scheme}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.getByRole('checkbox').first().check()
    await checkScreen(page, 'ticks')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${w}-${scheme}-t.png`, fullPage: true })
  })
