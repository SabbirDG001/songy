import { Icon } from './bits'

export function Install() {
  return (
    <main class="install">
      <img src="./icon.svg" alt="" width="88" height="88" />
      <h1>Put Songy on your Home Screen</h1>
      <p>Then it opens like any other app and plays your music without a connection.</p>
      <ol>
        <li><span class="step"><Icon name="share" size={26} /></span><span>Tap <b>Share</b> in Safari’s toolbar. If you don’t see it, tap <b>•••</b> first.</span></li>
        <li><span class="step"><Icon name="addbox" size={26} /></span><span>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</span></li>
        <li><span class="step"><img src="./icon.svg" alt="" width="30" height="30" /></span><span>Open <b>Songy</b> from your Home Screen and add your music there.</span></li>
      </ol>
      <p class="quiet">You add music in the installed app, because songs added in Safari don’t carry over to it.</p>
    </main>
  )
}
