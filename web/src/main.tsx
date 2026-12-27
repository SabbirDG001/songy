import { render } from 'preact'
import './style.css'
import { App } from './app'
import { loadCollections } from './collections'
import { loadLibrary } from './library'
import { isIOS, mustInstall } from './platform'
import { attach, remember, restore, slept, woke } from './player'
import { blur, setBlur } from './ui/actions'
import { Install } from './ui/install'

const root = document.getElementById('root')!
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})

if (mustInstall) render(<Install />, root)
else {
  setBlur(blur.value)
  const audio = document.createElement('audio')
  document.body.append(audio)
  attach(audio, isIOS ? document.createElement('audio') : null)
  document.addEventListener('visibilitychange', () => { if (document.hidden) { slept(); void remember() } else woke() })
  try {
    await loadLibrary()
    await loadCollections()
    await restore()
    render(<App />, root)
  } catch (e) {
    console.error(e)
    render(
      <main class="install"><h1>Songy can’t open its music storage</h1>
        <p>Private browsing or a full device can cause this. Close Songy fully, free up some space, then open it again. Your songs haven’t been deleted.</p>
        <button class="pill solid" onClick={() => location.reload()}>Try again</button></main>, root)
  }
}
