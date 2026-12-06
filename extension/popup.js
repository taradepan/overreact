// Popup: the master switch, a switch and preview per meme, and a status line for diagnosing a real call.

import { EFFECTS } from '../src/effects.js';
import { loadPacks } from '../src/packs.js';
import { DEFAULTS, NONE, isOn, toggled, arranged, matches } from '../src/switches.js';
import { describeStatus } from '../src/status.js';

const $ = (id) => document.getElementById(id);
const say = (message) => chrome.runtime.sendMessage(message).catch(() => undefined);   // no Meet tab open: nobody listening

let lastStatus = '';
// Text only, since error text can come from the page.
function render(headline, tone, detail, error) {
  const key = [headline, tone, detail, error].join('\n');
  if (key === lastStatus) return;   // an unchanged line is not rewritten, so a screen reader does not repeat it every second
  lastStatus = key;
  const dot = document.createElement('span');
  dot.className = `dot ${tone}`;
  const strong = document.createElement('b');
  strong.textContent = headline;
  $('status').replaceChildren(dot, strong, ` ${detail}`);
  if (error) {
    const line = document.createElement('span');
    line.className = 'error';
    line.textContent = `Last error: ${error}`;
    $('status').append(line);
  }
}

let packs;
try {
  packs = await loadPacks(EFFECTS);
} catch (err) {
  render('Memes failed to load.', 'bad', 'Close and reopen this popup. If it keeps failing, reinstall the extension.', err?.message ?? String(err));
  throw err;   // nothing below can work without the memes
}
const names = new Map(packs.map((pack) => [pack.id, pack.name]));
const stored = await chrome.storage.local.get(['enabled', 'off', 'on', 'only', 'undo']);
let state = { off: stored.off ?? [], on: stored.on ?? [], only: stored.only ?? false };
// The switches before the last All Off or Defaults. Stored, because the popup closes on any outside click.
let undo = stored.undo ?? null;
let onCount = 0;

// Memes that are on come first when the popup opens. Rows then stay put, so a flipped switch stays under the pointer.
const rows = arranged(packs, state).map((pack) => {
  const row = $('row').content.firstElementChild.cloneNode(true);
  const [name, hint] = row.querySelectorAll('span');
  const box = row.querySelector('input');
  name.textContent = name.title = pack.name;   // the title shows a name too long for its line in full
  hint.textContent = pack.hint;
  name.id = `name-${pack.id}`;
  hint.id = `hint-${pack.id}`;
  box.id = `switch-${pack.id}`;
  row.querySelector('label').htmlFor = box.id;
  box.setAttribute('aria-labelledby', name.id);
  box.setAttribute('aria-describedby', hint.id);
  box.onchange = () => apply(toggled(state, pack.id, box.checked));
  const preview = row.querySelector('button');
  preview.title = `Preview ${pack.name}`;   // tooltip and accessible name in one
  preview.setAttribute('aria-label', preview.title);
  preview.onclick = () => say({ memecam: 'force', id: pack.id }).then(refresh);
  $('packs').append(row);
  return { pack, row, box, preview };
});

function showEnabled() {
  const on = $('enabled').checked;
  $('packs').classList.toggle('paused', !on);
  for (const { preview } of rows) preview.disabled = !on;
}
$('enabled').checked = stored.enabled ?? true;
showEnabled();
$('enabled').onchange = () => { chrome.storage.local.set({ enabled: $('enabled').checked }); showEnabled(); refresh(); };
$('stop').onclick = () => say({ memecam: 'stop' }).then(refresh);

function show() {
  const query = $('search').value;
  let shown = 0;
  onCount = 0;
  for (const { pack, row, box } of rows) {
    box.checked = isOn(pack, state);
    onCount += box.checked;
    row.hidden = !matches(pack, query);
    shown += !row.hidden;
  }
  $('count').textContent = `${onCount} of ${packs.length} on`;
  $('undo').hidden = !undo;
  $('packs').hidden = shown === 0;
  $('empty').hidden = shown > 0;
  $('term').textContent = query.trim();
}

// Switches to "next". "before" is the state Undo goes back to; a switch flipped by hand offers none.
function apply(next, before = null) {
  state = next;
  undo = before;
  chrome.storage.local.set({ ...state, undo });
  show();
  refresh();
}

// A second All Off or Defaults keeps the first snapshot, so Undo returns to the switches as set by hand.
$('none').onclick = () => apply(NONE, undo ?? state);
$('defaults').onclick = () => apply(DEFAULTS, undo ?? state);
$('undo').onclick = () => { apply(undo); $('none').focus(); };   // Undo hides itself: keep the keyboard's place
$('search').oninput = show;
$('clear').onclick = () => { $('search').value = ''; show(); $('search').focus(); };
show();

async function refresh() {
  const s = await say({ memecam: 'status' });
  $('stop').disabled = !s?.active;
  render(...describeStatus(s, Date.now(), onCount, (id) => names.get(id)));
}
refresh();
setInterval(refresh, 1000);
