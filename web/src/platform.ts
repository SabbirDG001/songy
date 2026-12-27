const n = navigator as Navigator & { standalone?: boolean }
/** iPhone or iPad. An iPad calls itself a Mac, but no Mac has a touch screen. */
export const isIOS = /iPhone|iPad|iPod/.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1)
export const isInstalled = n.standalone === true || matchMedia('(display-mode: standalone)').matches
/** Safari and an installed app keep separate storage, so music added in a tab would seem lost after installing. */
export const mustInstall = isIOS && !isInstalled

export const protectStorage = async () => (await n.storage?.persist?.().catch(() => false)) ?? false
export const isProtected = async () => (await n.storage?.persisted?.().catch(() => false)) ?? false
export const freeSpace = async () => {
  const e = await n.storage?.estimate?.().catch(() => undefined)
  return e?.quota ? e.quota - (e.usage ?? 0) : null
}
export const worksOffline = async () => 'caches' in window && !!(await caches.match('index.html').catch(() => undefined))
