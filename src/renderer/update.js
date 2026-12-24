// "New update available". On Windows the app downloads and installs it; on a phone it links to the new version.
/* global VERSION */
const REPO = 'jsescohen/mapmania';
export const version = VERSION;
const phone = location.protocol === 'capacitor:';
const banner = document.createElement('div');
banner.className = 'update';
banner.setAttribute('role', 'status');
let asked = false; // the player pressed "Check for updates", so also say when there is none
let report = () => {};

const button = (text, onclick, main) => Object.assign(document.createElement('button'), { textContent: text, onclick, className: main ? 'main' : '' });
const hide = () => banner.remove();
function show(text, ...buttons) {
  const label = document.createElement('span');
  label.textContent = text;
  banner.replaceChildren(label, ...buttons);
  if (!banner.isConnected) document.body.append(banner);
}
/** info: { state, version, percent } */
export function onUpdate({ state, version: next, percent }) {
  if (state === 'available') {
    show(`New update available: ${next}`, button('Later', hide), button('Update app', phone
      ? () => window.open(`https://github.com/${REPO}/releases/latest`, '_blank')
      : () => { show('Downloading the update…'); window.desktop.download(); }, true));
    report('');
  } else if (state === 'downloading') show(`Downloading the update… ${Math.round(percent)}%`);
  else if (state === 'ready') show('The update is ready', button('Later', hide), button('Restart now', () => window.desktop.install(), true));
  else if (state === 'failed') show("The update didn't download", button('Close', hide), button('Try again', () => { show('Downloading the update…'); window.desktop.download(); }, true));
  else if (asked) report({ none: 'You have the newest version', error: "Couldn't check. Are you online?", dev: 'Updates only work in the installed app' }[state]);
  asked = false;
}
export const isNewer = (a, b) => { const [x, y] = [a, b].map((v) => v.replace(/^v/, '').split('.').map(Number)); const i = x.findIndex((n, k) => n !== (y[k] ?? 0)); return i >= 0 && x[i] > (y[i] ?? 0); };

export async function check(say) {
  if (say) { asked = true; report = say; say('Checking…'); }
  if (window.desktop) return window.desktop.check();
  if (!phone) return onUpdate({ state: 'dev' });
  try {
    const reply = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { signal: AbortSignal.timeout(10000) });
    if (!reply.ok) throw new Error(reply.status);
    const { tag_name: tag, assets } = await reply.json(), next = tag.replace(/^v/, '');
    // The iPhone file can arrive a while after the Windows one.
    onUpdate(isNewer(next, version) && assets.some((f) => f.name.endsWith('.ipa')) ? { state: 'available', version: next } : { state: 'none' });
  } catch { onUpdate({ state: 'error' }); }
}
window.desktop?.onUpdate(onUpdate);
