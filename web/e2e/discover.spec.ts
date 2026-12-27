import { expect } from '@playwright/test'
import { checkScreen, row, test } from './helpers'

test('styles filter new and popular music, also on See all, and stay chosen on the way back', async ({ page }) => {
  await page.goto('./#/search')
  const fresh = page.getByRole('list', { name: 'New releases' })
  await expect(fresh.getByRole('link', { name: /Paper Lanterns/ })).toBeVisible()
  await expect(row(page, 'Slow Tide Sessions')).toBeVisible()
  await page.getByRole('button', { name: 'Jazz' }).click()
  await expect(page.getByRole('heading', { name: 'Popular free music: Jazz' })).toBeVisible()
  await expect(row(page, 'Slow Tide Sessions')).toHaveCount(0)
  await page.getByRole('link', { name: 'See all new releases' }).click()
  await expect(page.getByRole('heading', { name: 'New releases', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Jazz' })).toHaveAttribute('aria-pressed', 'true')
  await row(page, 'Paper Lanterns').click()
  await expect(page.getByRole('button', { name: /^Download all/ })).toBeVisible()
  await page.goBack()
  await page.getByRole('button', { name: 'Reggae' }).click()
  await expect(page.getByText('Nothing new in this style lately')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('list', { name: 'New releases' })).toHaveCount(0) // none in Reggae
  await expect(page.getByRole('button', { name: 'Reggae' })).toBeInViewport()
  await page.getByRole('searchbox').fill('moon')
  await expect(row(page, 'Moon Letters EP')).toBeVisible() // a search looks in every style
  await expect(page.getByRole('group', { name: 'Style' })).toHaveCount(0)
})

test('with no connection the styles step aside', async ({ page, context }) => {
  await page.goto('./#/library')
  await context.setOffline(true)
  await page.goto('./#/search')
  await expect(page.getByText('Free music needs a connection')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Style' })).toHaveCount(0)
})

for (const [w, h, scheme] of [[390, 844, 'dark'], [390, 844, 'light'], [320, 568, 'dark'], [844, 390, 'dark'], [820, 1180, 'light']] as const)
  test(`new releases fit at ${w}x${h}, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    await page.goto('./#/search')
    await expect(page.getByRole('list', { name: 'New releases' })).toBeVisible()
    await page.getByRole('button', { name: 'Jazz' }).click()
    await expect(row(page, 'Paper Lanterns')).toBeVisible()
    await checkScreen(page, 'search')
    await page.goto('./#/new'); await expect(row(page, 'Paper Lanterns')).toBeVisible(); await checkScreen(page, 'new')
  })
