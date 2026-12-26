// The app screen (milestone M3): search, the track playing now, the pathway
// bar, results, the set history and settings.
//
// Rendering is plain template strings. Every piece of catalog text goes
// through esc() first, because an imported CSV could contain anything.

import { DEFAULT_PATHWAYS, recommend } from '../engine/recommend';
import { tracksInKey, type KeyTrack } from '../engine/browse';
import { compatibleKeys, type KeyMove } from '../engine/camelot';
import { displayGenres } from '../engine/genres';
import type { KeyRelationship, PathwayId, Recommendation, Track } from '../engine/types';
import { addManualTrack, familyFor, importCsv, knownFamilies, loadCatalog, store, type LoadedCatalog } from './data';
import {
  DEFAULT_SETTINGS,
  EMPTY_STATE,
  chooseKey,
  choosePathway,
  engineSettings,
  play,
  restoreState,
  searchTracks,
  serializeState,
  undo,
  unresolvedIds,
  type AppState,
  type UiSettings,
} from './session';
import { LOGO_SVG } from './logo';
import { keyColor, keyName, wheelReferenceSvg, wheelSvg } from './wheel';

// The direction buttons. Best next is not one: it shows until a direction is picked.
type ButtonPathway = Exclude<PathwayId, 'best_next'>;
const PATHWAY_ORDER: ButtonPathway[] = ['energy_up', 'maintain_pace', 'pull_back', 'singalong', 'genre_switch'];
const PATHWAY_SHORT: Record<ButtonPathway, string> = {
  energy_up: 'Energy up',
  maintain_pace: 'Maintain',
  pull_back: 'Pull back',
  singalong: 'Singalong',
  genre_switch: 'Genre switch',
};
// Line icons for the direction buttons: SVG paths on a 20 by 20 grid.
const PATHWAY_GLYPH: Record<ButtonPathway, string> = {
  energy_up: 'M10 16V4M5 9l5-5 5 5',
  maintain_pace: 'M4 7.5h12M4 12.5h12',
  pull_back: 'M10 4v12M5 11l5 5 5-5',
  singalong: 'M7.5 4.5a2.5 2.5 0 0 1 5 0v4a2.5 2.5 0 0 1-5 0zM4.5 8.5a5.5 5.5 0 0 0 11 0M10 14v3',
  genre_switch: 'M4 7h12M13 4l3 3-3 3M16 13H4M7 10l-3 3 3 3',
};

/** Short names for key moves, to fit a pad. Screen readers get the full label. */
function shortMove(move: string): string {
  return move === 'relative' ? 'rel' : move.replace(' diag', '');
}

const KEY_SUMMARY: Record<KeyRelationship, string> = {
  same: 'Same key',
  adjacent: 'Adjacent key',
  relative: 'Relative key',
  energy_boost: 'Energy-boost key',
  diagonal: 'Diagonal key',
  other: 'Clashing key',
};

/** Whether the service worker has saved the app on this device (M4). */
function offlineStatus(): string {
  if (!('serviceWorker' in navigator)) return 'This browser cannot save the app for offline use.';
  return navigator.serviceWorker.controller
    ? 'Saved on this device: works with no signal.'
    : 'Not saved for offline use yet. Open the app once with a connection, then reload.';
}

function esc(s: string | number): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function fmtBpm(n: number): string {
  return String(Math.round(n * 10) / 10);
}

function signed(n: number): string {
  const r = Math.round(n * 10) / 10;
  return r > 0 ? `+${r}` : r === 0 ? '0' : `${r}`;
}

/** "same energy", "energy +1", or nothing when the two tracks share no genre (stars are rated within each genre). */
function energyText(change: number | null): string {
  if (change === null) return '';
  return change === 0 ? 'same energy' : `energy ${signed(change)}`;
}

function energyPips(e: number, label = true): string {
  const pips = [1, 2, 3, 4, 5].map((i) => `<span class="pip${i <= e ? ' on' : ''}"></span>`).join('');
  return `<span class="pips" ${label ? `role="img" aria-label="Energy ${e} of 5"` : 'aria-hidden="true"'}>${pips}</span>`;
}

function keyChip(code: string): string {
  return `<span class="chip" style="--k:${keyColor(code)}" title="${esc(keyName(code))}">${esc(code)}</span>`;
}

function trackLine(t: Track): string {
  return `${esc(t.artist)}${t.version ? ` <span class="version">${esc(t.version)}</span>` : ''}`;
}

export async function startApp(root: HTMLElement): Promise<void> {
  let settings: UiSettings = store.loadSettings();
  let catalog: LoadedCatalog = await loadCatalog(settings.catalogSource);
  let byId = new Map(catalog.tracks.map((t) => [t.id, t]));
  let stored = store.loadSession(settings.catalogSource);
  let state: AppState = restoreState(stored, byId);
  // Played ids this catalog does not have, kept so saving does not drop them.
  let unresolved = unresolvedIds(stored, byId);
  let importMessage = '';

  root.innerHTML = `
  <header class="top">
    <h1 class="brand">${LOGO_SVG}Next Track</h1>
    <div class="top-actions">
      <button type="button" class="ghost" data-action="open-history">Set <span class="count" id="set-count"></span></button>
      <button type="button" class="ghost" data-action="open-settings">Settings</button>
    </div>
  </header>
  <div class="search" role="search">
    <label for="q" class="sr-only">Search your tracks by title or artist</label>
    <input id="q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="go">
    <ul id="hits" class="hits" hidden></ul>
  </div>
  <main>
    <section id="now" aria-label="Playing now"></section>
    <section id="results" aria-live="polite"></section>
  </main>
  <nav id="pathways" class="pathways" aria-label="Where to take the room next"></nav>
  <dialog id="settings-dialog" class="sheet" aria-labelledby="settings-title"></dialog>
  <dialog id="history-dialog" class="sheet" aria-labelledby="history-title"></dialog>
  <dialog id="manual-dialog" class="sheet" aria-labelledby="manual-title"></dialog>`;

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const q = $<HTMLInputElement>('#q');
  const hits = $<HTMLUListElement>('#hits');
  const settingsDialog = $<HTMLDialogElement>('#settings-dialog');
  const historyDialog = $<HTMLDialogElement>('#history-dialog');
  const manualDialog = $<HTMLDialogElement>('#manual-dialog');

  function commit(next: AppState) {
    state = next;
    store.saveSession(settings.catalogSource, serializeState(state, unresolved));
    render();
  }

  // ---------- Playing now ----------
  function renderNow() {
    const t = state.current;
    if (!t) {
      $('#now').innerHTML = `
      <div class="empty">
        <h2 class="empty-lead">Search for the track that's playing</h2>
        <p>You get your best next tracks, and every key that mixes with it.</p>
        <button type="button" class="ghost" data-action="open-manual">Not in your catalog? Add it by hand</button>
        ${wheelReferenceSvg()}
      </div>`;
      return;
    }
    $('#now').innerHTML = `
    <article class="card">
      <p class="card-label">Playing now</p>
      <h2 class="title">${esc(t.title)}</h2>
      <p class="artist">${trackLine(t)}</p>
      <div class="card-body">
        ${wheelSvg(t.key_camelot, settings.keyStrictness)}
        <dl class="stats">
          <div class="bpm"><dt class="sr-only">BPM</dt><dd><span class="bpm-num">${fmtBpm(t.bpm)}</span><span class="unit">BPM</span></dd></div>
          <div><dt class="sr-only">Key</dt><dd class="keyname">${esc(keyName(t.key_camelot))}</dd></div>
          <div><dt class="sr-only">Energy</dt><dd>${energyPips(t.energy)}</dd></div>
          <div><dt class="sr-only">Genre</dt><dd>${esc(displayGenres(t))}</dd></div>
          <div><dt class="sr-only">Checked</dt><dd class="verify">${t.verified ? 'BPM and key verified' : 'BPM and key not verified'}</dd></div>
        </dl>
      </div>
      ${keyOptions(t)}
    </article>`;
  }

  // ---------- Compatible keys ----------
  // Every key worth mixing into, with how many unplayed tracks sit in it.
  // Tapping one lists those tracks; the DJ makes the call.
  function keyOptions(t: Track): string {
    const moves = compatibleKeys(t.key_camelot);
    if (!moves.length) return '';
    const button = (m: KeyMove) => {
      const count = tracksInKey(t, catalog.tracks, m.code, state.history).length;
      const on = state.keyFilter === m.code;
      const name = keyName(m.code);
      return `<button type="button" class="key-opt${on ? ' on' : ''}" style="--k:${keyColor(m.code)}" data-action="key" data-key="${esc(m.code)}" aria-pressed="${on}" title="${esc(`${m.code} ${name}: ${m.label}`)}" aria-label="${esc(`${m.code}, ${name}, ${m.label}, ${count} track${count === 1 ? '' : 's'}`)}">
        <span class="key-code">${esc(m.code)}</span><span class="key-count">${count}</span><span class="key-move">${esc(shortMove(m.move))}</span>
      </button>`;
    };
    // Five pads to a row: the main mixes, then the two diagonals beside the owner's three moves.
    const isDiagonal = (m: KeyMove) => m.move.endsWith('diag');
    const pads = (list: KeyMove[]) => list.map(button).join('');
    return `<div class="keys" role="group" aria-label="Compatible keys">
      <p class="keys-label keys-label-all">Mixes</p>
      ${pads(moves.filter((m) => m.group === 'classic' && !isDiagonal(m)))}
      <p class="keys-label keys-label-2">Diagonals</p><p class="keys-label keys-label-3">Your moves</p>
      ${pads(moves.filter(isDiagonal))}${pads(moves.filter((m) => m.group === 'owner'))}
    </div>`;
  }

  // ---------- Pathway bar ----------
  function renderPathways() {
    const disabled = state.current ? '' : 'disabled';
    $('#pathways').innerHTML = PATHWAY_ORDER.map((p) => {
      const on = state.pathway === p;
      return `<button type="button" class="path${on ? ' on' : ''}" data-action="pathway" data-pathway="${p}" aria-pressed="${on}" ${disabled}>
        <svg class="glyph" viewBox="0 0 20 20" aria-hidden="true"><path d="${PATHWAY_GLYPH[p]}"/></svg><span class="path-label">${PATHWAY_SHORT[p]}</span>
      </button>`;
    }).join('');
  }

  // ---------- Results ----------
  // One line a DJ can read at a glance: "Adjacent key, +1 BPM, same energy".
  function summary(r: Recommendation): string {
    const d = r.deltas;
    const key = KEY_SUMMARY[d.keyRelationship];
    const roundedBpm = Math.round(d.bpm * 10) / 10;
    const bpm = d.tempoMode !== 'normal' ? `${d.tempoMode} time` : roundedBpm === 0 ? 'same BPM' : `${signed(d.bpm)} BPM`;
    return [key, bpm, energyText(d.energy)].filter(Boolean).join(', ');
  }

  function renderResults() {
    const el = $('#results');
    if (!state.current) {
      el.innerHTML = '';
      return;
    }
    if (state.keyFilter) {
      renderKeyTracks(el, state.current, state.keyFilter);
      return;
    }
    // No direction picked yet: show Best next, ranked across all genres.
    const pathway: PathwayId = state.pathway ?? 'best_next';
    const result = recommend(state.current, catalog.tracks, pathway, {
      history: state.history,
      settings: engineSettings(settings),
    });
    const all = result.recommendations;
    const shown = all.slice(0, state.expanded ? 10 : 3);
    const label = DEFAULT_PATHWAYS[pathway].label;
    const items = shown
      .map(
        (r) => `
      <li class="rec">
        ${recHead(r.track)}
        <p class="rec-why">${esc(summary(r))}</p>
        <div class="rec-foot">
          <details>
            <summary>Why this track</summary>
            <ul class="reasons">${r.reasons.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
          </details>
          ${playButton(r.track)}
        </div>
      </li>`,
      )
      .join('');
    const more =
      !state.expanded && all.length > 3
        ? `<button type="button" class="ghost wide" data-action="expand">Show ${all.length} options</button>`
        : '';
    const hint = result.hint && shown.length === all.length ? `<p class="hint">${esc(result.hint)}</p>` : '';
    const note =
      pathway === 'best_next'
        ? `<p class="results-note">Any genre, closer genres rank higher</p>`
        : '';
    el.innerHTML = `
      <h2 class="results-title">${esc(label)}</h2>
      ${note}
      ${shown.length ? `<ol class="recs">${items}</ol>` : ''}
      ${hint}${more}`;
  }

  function recHead(t: Track): string {
    return `<div class="rec-head">
          ${keyChip(t.key_camelot)}
          <div class="rec-names">
            <h3 class="rec-title">${esc(t.title)}</h3>
            <p class="rec-artist">${trackLine(t)}</p>
          </div>
          <div class="rec-bpm"><span>${fmtBpm(t.bpm)}</span><span class="unit">BPM</span>${energyPips(t.energy)}</div>
        </div>`;
  }

  function playButton(t: Track): string {
    return `<button type="button" class="primary" data-action="play" data-id="${esc(t.id)}" aria-label="Played this: ${esc(t.title)}">Played this</button>`;
  }

  // Tracks in a tapped key: no ranking, closest tempo first, gaps shown.
  function keyTrackLine(k: KeyTrack): string {
    const gap = Math.round(k.bpmGap * 10) / 10;
    const bpm = k.tempoMode !== 'normal' ? `${k.tempoMode} time, gap ${gap} BPM` : gap === 0 ? 'same BPM' : `${signed(k.track.bpm - (state.current?.bpm ?? 0))} BPM`;
    return [bpm, energyText(k.energyChange), displayGenres(k.track)].filter(Boolean).join(', ');
  }

  function renderKeyTracks(el: HTMLElement, current: Track, key: string) {
    const all = tracksInKey(current, catalog.tracks, key, state.history);
    const shown = state.expanded ? all : all.slice(0, 10);
    const items = shown
      .map(
        (k) => `
      <li class="rec">
        ${recHead(k.track)}
        <p class="rec-why">${esc(keyTrackLine(k))}</p>
        <div class="rec-foot rec-foot-end">${playButton(k.track)}</div>
      </li>`,
      )
      .join('');
    const more =
      !state.expanded && all.length > shown.length
        ? `<button type="button" class="ghost wide" data-action="expand">Show all ${all.length}</button>`
        : '';
    el.innerHTML = `
      <h2 class="results-title">Tracks in ${esc(key)} <span class="results-sub">${esc(keyName(key))}</span></h2>
      <p class="results-note">${all.length} unplayed, closest BPM first</p>
      ${all.length ? `<ol class="recs">${items}</ol>` : `<p class="hint">None of your unplayed tracks are in ${esc(key)}.</p>`}
      ${more}`;
  }

  // ---------- Search ----------
  function renderHits() {
    const found = searchTracks(catalog.tracks, q.value);
    if (!q.value.trim()) {
      hits.hidden = true;
      hits.innerHTML = '';
      return;
    }
    hits.hidden = false;
    hits.innerHTML = found.length
      ? found
          .map(
            (t) => `<li><button type="button" class="hit" data-action="pick" data-id="${esc(t.id)}">
              ${keyChip(t.key_camelot)}
              <span class="hit-names"><span class="hit-title">${esc(t.title)}</span><span class="hit-artist">${trackLine(t)}</span></span>
              <span class="hit-bpm">${fmtBpm(t.bpm)}</span>
            </button></li>`,
          )
          .join('')
      : `<li class="no-hits">No track matches "${esc(q.value.trim())}". <button type="button" class="link" data-action="open-manual">Add it by hand</button></li>`;
  }

  // ---------- History sheet ----------
  function renderHistory() {
    const played = [...state.history].reverse();
    historyDialog.innerHTML = `
      <div class="sheet-head"><h2 id="history-title">This set</h2><button type="button" class="ghost" data-action="close">Close</button></div>
      ${
        played.length || state.current
          ? `<ol class="set">
              ${state.current ? `<li class="set-now">${keyChip(state.current.key_camelot)}<span><strong>${esc(state.current.title)}</strong> ${esc(state.current.artist)}</span><span class="set-tag">Now</span></li>` : ''}
              ${played.map((t) => `<li>${keyChip(t.key_camelot)}<span><strong>${esc(t.title)}</strong> ${esc(t.artist)}</span><span class="set-bpm">${fmtBpm(t.bpm)}</span></li>`).join('')}
            </ol>
            <div class="sheet-actions">
              <button type="button" class="ghost" data-action="undo" ${state.current ? '' : 'disabled'}>Undo last track</button>
              <button type="button" class="ghost danger" data-action="clear-set">Start a new set</button>
            </div>`
          : `<p class="muted">Nothing played yet. Tracks you mark as played show here and are not suggested again.</p>`
      }`;
    $('#set-count').textContent = String(state.history.length + (state.current ? 1 : 0));
  }

  // ---------- Settings sheet ----------
  function renderSettings() {
    const s = settings;
    const imported = store.importedCatalog() !== null;
    const w = s.weights;
    settingsDialog.innerHTML = `
      <div class="sheet-head"><h2 id="settings-title">Settings</h2><button type="button" class="ghost" data-action="close">Close</button></div>
      <form id="settings-form" class="settings">
        <fieldset>
          <legend>Key matching</legend>
          <div class="seg">
            <label><input type="radio" name="keyStrictness" value="strict" ${s.keyStrictness === 'strict' ? 'checked' : ''}><span>Strict</span></label>
            <label><input type="radio" name="keyStrictness" value="relaxed" ${s.keyStrictness === 'relaxed' ? 'checked' : ''}><span>Relaxed</span></label>
          </div>
          <p class="help">Strict: same key, one step around the wheel, or relative major/minor. Relaxed also allows +2 energy-boost steps and diagonals.</p>
        </fieldset>
        <fieldset>
          <legend>BPM range</legend>
          <label class="range"><span>Same genre</span><input type="range" name="bpmToleranceSameGenre" min="1" max="12" step="1" value="${s.bpmToleranceSameGenre}"><output>${s.bpmToleranceSameGenre} BPM</output></label>
          <label class="range"><span>Genre switch</span><input type="range" name="bpmToleranceSwitch" min="1" max="16" step="1" value="${s.bpmToleranceSwitch}"><output>${s.bpmToleranceSwitch} BPM</output></label>
        </fieldset>
        <details class="advanced">
          <summary>Score weights</summary>
          <p class="help">How much each part counts when ranking. Defaults: key 0.35, BPM 0.25, energy 0.25, pathway 0.15.</p>
          <div class="weights">
            ${(['key', 'bpm', 'energy', 'path'] as const)
              .map((k) => `<label><span>${k === 'path' ? 'Pathway' : k === 'bpm' ? 'BPM' : k[0].toUpperCase() + k.slice(1)}</span><input type="number" name="w-${k}" min="0" max="1" step="0.05" value="${w[k]}" inputmode="decimal"></label>`)
              .join('')}
          </div>
          <button type="button" class="ghost" data-action="reset-weights">Reset weights</button>
        </details>
        <fieldset>
          <legend>Tracks</legend>
          <div class="seg">
            <label><input type="radio" name="catalogSource" value="mine" ${s.catalogSource === 'mine' ? 'checked' : ''}><span>My catalog</span></label>
            <label><input type="radio" name="catalogSource" value="demo" ${s.catalogSource === 'demo' ? 'checked' : ''}><span>Demo</span></label>
          </div>
          <p class="help">${catalog.tracks.length.toLocaleString()} tracks loaded. ${esc(catalog.origin)}.</p>
          <p class="help" id="offline-status">${offlineStatus()}</p>
          <label class="file ghost"><input type="file" accept=".csv,text/csv" data-action="import"><span>Import a catalog CSV from this device</span></label>
          ${imported ? `<button type="button" class="ghost" data-action="clear-import">Remove imported catalog</button>` : ''}
          ${importMessage ? `<div class="import-msg" role="status">${importMessage}</div>` : ''}
          <button type="button" class="ghost" data-action="open-manual">Add a track by hand</button>
        </fieldset>
      </form>
      <footer class="credits">
        <p>BPM and key checked against <a href="https://getsongbpm.com" target="_blank" rel="noopener">GetSongBPM</a>. Familiarity suggested from <a href="https://www.last.fm" target="_blank" rel="noopener">Last.fm</a> listener counts.</p>
      </footer>`;
  }

  // ---------- Manual entry sheet ----------
  function renderManual(prefillTitle = '') {
    const keys: string[] = [];
    for (let n = 1; n <= 12; n++) keys.push(`${n}A`, `${n}B`);
    manualDialog.innerHTML = `
      <div class="sheet-head"><h2 id="manual-title">Add a track</h2><button type="button" class="ghost" data-action="close">Close</button></div>
      <form id="manual-form" class="settings" novalidate>
        <label class="field"><span>Title</span><input name="title" required value="${esc(prefillTitle)}"></label>
        <label class="field"><span>Artist</span><input name="artist" required></label>
        <div class="two">
          <label class="field"><span>BPM</span><input name="bpm" type="number" min="30" max="300" step="1" inputmode="numeric" required></label>
          <label class="field"><span>Key</span><select name="key" required><option value="">Choose</option>${keys.map((k) => `<option value="${k}">${k} ${keyName(k)}</option>`).join('')}</select></label>
        </div>
        <fieldset><legend>Energy</legend><div class="seg five">${[1, 2, 3, 4, 5].map((e) => `<label><input type="radio" name="energy" value="${e}" ${e === 3 ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div></fieldset>
        <label class="field"><span>Genres</span><input name="genres" placeholder="Tech House, EDM" required></label>
        <label class="field"><span>Genre family</span><select name="family" required><option value="">Choose</option>${knownFamilies().map((f) => `<option>${esc(f)}</option>`).join('')}</select></label>
        <label class="field"><span>Familiarity (for singalong)</span><select name="familiarity"><option value="">Not rated</option>${[1, 2, 3, 4, 5].map((f) => `<option>${f}</option>`).join('')}</select></label>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="primary wide">Add and play now</button>
      </form>`;
  }

  function render() {
    renderNow();
    renderPathways();
    renderResults();
    renderHistory();
    q.placeholder = `Search ${catalog.tracks.length.toLocaleString()} tracks`;
  }

  async function reloadCatalog() {
    catalog = await loadCatalog(settings.catalogSource);
    byId = new Map(catalog.tracks.map((t) => [t.id, t]));
    // Read the set back from storage: each catalog keeps its own, so a switch
    // to the demo and back finds the real set as it was.
    stored = store.loadSession(settings.catalogSource);
    state = restoreState(stored, byId);
    unresolved = unresolvedIds(stored, byId);
    render();
    renderSettings();
  }

  function saveSettings(next: UiSettings) {
    settings = next;
    store.saveSettings(settings);
    render();
  }

  // ---------- Events ----------
  q.addEventListener('input', renderHits);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      q.value = '';
      renderHits();
    } else if (e.key === 'Enter') {
      const first = hits.querySelector<HTMLButtonElement>('[data-action="pick"]');
      first?.click();
    }
  });

  root.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    switch (action) {
      case 'pick': {
        const t = byId.get(target.dataset.id!);
        if (t) commit(play(state, t));
        q.value = '';
        renderHits();
        $('#now').scrollIntoView({ block: 'start' });
        break;
      }
      case 'play': {
        const t = byId.get(target.dataset.id!);
        if (t) {
          commit(play(state, t));
          window.scrollTo({ top: 0 });
        }
        break;
      }
      case 'pathway':
        commit(choosePathway(state, target.dataset.pathway as PathwayId));
        $('#results').scrollIntoView({ block: 'nearest' });
        break;
      case 'key':
        commit(chooseKey(state, target.dataset.key!));
        $('#results').scrollIntoView({ block: 'nearest' });
        break;
      case 'expand':
        commit({ ...state, expanded: true });
        break;
      case 'undo':
        commit(undo(state));
        break;
      case 'clear-set':
        if (confirm('Start a new set? The played list is cleared, so those tracks can be suggested again.')) {
          unresolved = [];
          commit(EMPTY_STATE);
        }
        break;
      case 'open-history':
        renderHistory();
        historyDialog.showModal();
        break;
      case 'open-settings':
        renderSettings();
        settingsDialog.showModal();
        break;
      case 'open-manual':
        renderManual(q.value.trim());
        settingsDialog.close();
        manualDialog.showModal();
        break;
      case 'close':
        target.closest('dialog')?.close();
        break;
      case 'reset-weights':
        saveSettings({ ...settings, weights: { ...DEFAULT_SETTINGS.weights } });
        renderSettings();
        settingsDialog.querySelector('details')?.setAttribute('open', '');
        break;
      case 'clear-import':
        store.clearImported();
        importMessage = 'Imported catalog removed.';
        void reloadCatalog();
        break;
    }
  });

  settingsDialog.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.type === 'range') {
      const out = el.parentElement?.querySelector('output');
      if (out) out.textContent = `${el.value} BPM`;
    }
  });

  settingsDialog.addEventListener('change', async (e) => {
    const el = e.target as HTMLInputElement;
    if (el.dataset.action === 'import' && el.files?.[0]) {
      const text = await el.files[0].text();
      const r = importCsv(text);
      if (r.errors.length) {
        importMessage = `<p><strong>Not imported: ${r.errors.length} problem${r.errors.length === 1 ? '' : 's'}.</strong> Fix ${r.errors.length === 1 ? 'it' : 'them'} in the CSV and import again.</p><ul>${r.errors
          .slice(0, 5)
          .map((x) => `<li>Row ${x.row}${x.column ? `, ${esc(x.column)}` : ''}: ${esc(x.message)}</li>`)
          .join('')}</ul>`;
      } else if (r.tracks.length === 0) {
        importMessage = '<p><strong>Not imported:</strong> the CSV has no usable tracks.</p>';
      } else if (!r.saved) {
        importMessage = `<p><strong>Not imported:</strong> this browser has no room to keep ${r.tracks.length.toLocaleString()} tracks. The catalog in use is unchanged. Try a smaller CSV, or use the catalog built into the app.</p>`;
      } else {
        importMessage = `<p><strong>Imported ${r.tracks.length.toLocaleString()} tracks.</strong>${r.heldBack.length ? ` ${r.heldBack.length} held back (no star rating, genre or genre family).` : ''}</p>`;
        settings = { ...settings, catalogSource: 'mine' };
        store.saveSettings(settings);
      }
      await reloadCatalog();
      return;
    }
    const form = settingsDialog.querySelector<HTMLFormElement>('#settings-form')!;
    const f = new FormData(form);
    const n = (name: string, fallback: number) => {
      const v = Number(f.get(name));
      return Number.isFinite(v) ? v : fallback;
    };
    const next: UiSettings = {
      keyStrictness: f.get('keyStrictness') === 'relaxed' ? 'relaxed' : 'strict',
      bpmToleranceSameGenre: n('bpmToleranceSameGenre', settings.bpmToleranceSameGenre),
      bpmToleranceSwitch: n('bpmToleranceSwitch', settings.bpmToleranceSwitch),
      weights: {
        key: Math.min(1, Math.max(0, n('w-key', settings.weights.key))),
        bpm: Math.min(1, Math.max(0, n('w-bpm', settings.weights.bpm))),
        energy: Math.min(1, Math.max(0, n('w-energy', settings.weights.energy))),
        path: Math.min(1, Math.max(0, n('w-path', settings.weights.path))),
      },
      catalogSource: f.get('catalogSource') === 'demo' ? 'demo' : 'mine',
    };
    const sourceChanged = next.catalogSource !== settings.catalogSource;
    saveSettings(next);
    if (sourceChanged) {
      importMessage = '';
      await reloadCatalog();
    }
  });

  manualDialog.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name === 'genres') {
      const family = el.value
        .split(/[/,;]/)
        .map((g) => familyFor(g))
        .find(Boolean);
      const select = manualDialog.querySelector<HTMLSelectElement>('select[name="family"]');
      if (family && select && !select.value) select.value = family;
    }
  });

  manualDialog.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const bpm = Number(text('bpm'));
    const problems: string[] = [];
    if (!text('title')) problems.push('a title');
    if (!text('artist')) problems.push('an artist');
    if (!(bpm >= 30 && bpm <= 300)) problems.push('a BPM between 30 and 300');
    if (!text('key')) problems.push('a key');
    if (!text('genres')) problems.push('at least one genre');
    if (!text('family')) problems.push('a genre family');
    const err = form.querySelector<HTMLElement>('.form-error')!;
    if (problems.length) {
      err.hidden = false;
      err.textContent = `Add ${problems.join(', ')}.`;
      return;
    }
    const track = addManualTrack({
      title: text('title'),
      artist: text('artist'),
      bpm,
      key: text('key'),
      energy: Number(text('energy')) || 3,
      genres: text('genres').split(/[/,;]/).map((g) => g.trim()).filter(Boolean),
      families: [text('family')],
      familiarity: text('familiarity') ? Number(text('familiarity')) : null,
    });
    catalog = { ...catalog, tracks: [...catalog.tracks, track] };
    byId.set(track.id, track);
    manualDialog.close();
    q.value = '';
    renderHits();
    commit(play(state, track));
  });

  // Close a sheet by tapping the dimmed area around it.
  for (const d of [settingsDialog, historyDialog, manualDialog]) {
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close();
    });
  }

  render();
}
