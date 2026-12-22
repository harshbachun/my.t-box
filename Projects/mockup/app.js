/* my.t Dashboard interactive mockup: plain JS, no dependencies, no network calls. */
(() => {
  'use strict';

  // ---------------------------------------------------------------- data
  // 2.0: the apps' real Android TV art, taken from the APKs installed on the box (assets/apps/).
  // A TV banner (320x180) fills the landscape card; an app with only a square icon (Netflix) gets it centred on the card.
  const bannerArt = src => `<div class="card art-banner"><img src="${src}" alt=""></div>`;
  const iconArt = src => `<div class="card art-icon"><img src="${src}" alt=""></div>`;
  const letterArt = name => `<div class="card art-icon"><span class="initial">${String(name).trim().charAt(0).toUpperCase()}</span></div>`;
  // No picture file (the public repo leaves the apps' logos out): show the file name's first letter, as the TV app does.
  document.addEventListener('error', e => {
    const m = e.target.tagName === 'IMG' && /assets\/apps\/(\w)/.exec(e.target.src);
    if (m) e.target.outerHTML = `<span class="initial">${m[1].toUpperCase()}</span>`;
  }, true);
  const APPS = [
    // my.t: Skiptv's own TV banner (res/drawable/itv.png, its android:banner), read from the box 2026-11-13.
    { id: 'myt', name: 'my.t Live TV', art: bannerArt('assets/apps/myt.png') },
    { id: 'youtube', name: 'YouTube', pkg: 'com.google.android.youtube.tv', art: bannerArt('assets/apps/youtube.png') },
    { id: 'netflix', name: 'Netflix', pkg: 'com.netflix.mediaclient', art: iconArt('assets/apps/netflix.webp') },
    { id: 'appletv', name: 'Apple TV', pkg: 'com.apple.atve.androidtv.appletv', art: bannerArt('assets/apps/appletv.png') },
  ];
  // Browser preview of the app drawer: the apps the box lists (2026-11-12), in the same A-Z order the TV uses.
  // On the TV the drawer is built live from the box instead (MytTv.listApps()).
  const DEMO_DRAWER = [
    { label: 'Apple TV', pkg: 'com.apple.atve.androidtv.appletv', art: bannerArt('assets/apps/appletv.png'), action: 'launch:appletv' },
    { label: 'Google Play Store', pkg: 'com.android.vending', art: bannerArt('assets/apps/playstore.webp'), action: 'demo:Google Play Store' },
    { label: 'Live Channels', pkg: 'com.google.android.tv', art: bannerArt('assets/apps/livechannels.png'), action: 'demo:Live Channels' },
    { label: 'Netflix', pkg: 'com.netflix.mediaclient', art: iconArt('assets/apps/netflix.webp'), action: 'launch:netflix' },
    { label: 'TrafficWatch', pkg: 'mu.mt.trafficwatchtvapp', art: letterArt('TrafficWatch'), action: 'demo:TrafficWatch' }, // its art can't be read off the box
    { label: 'YouTube', pkg: 'com.google.android.youtube.tv', art: bannerArt('assets/apps/youtube.png'), action: 'launch:youtube' },
  ];
  const SELF_PKG = 'mu.harsh.myt.mockup';
  const MYT_PKG = 'com.skyworth.iptv';
  const APP = Object.fromEntries(APPS.map(a => [a.id, a]));

  // Fictional demo channels; colours are just static backdrops.
  const CHANNELS = [
    { num: 101, name: 'Demo One',      bg: ['#173a6b', '#08121f'], shows: ['Morning Lagoon', 'Demo News Hour', 'Cooking Coast', 'Island Drama', 'Late Show Demo'] },
    { num: 102, name: 'Island News',   bg: ['#5a1a1a', '#140606'], shows: ['Headlines (demo)', 'Weather Watch', 'Business Brief', 'Evening Report'] },
    { num: 103, name: 'Sport Demo',    bg: ['#11502f', '#04140b'], shows: ['Football Classics', 'Match Replay', 'Rugby Roundup', 'Sports Desk'] },
    { num: 104, name: 'Kids Demo',     bg: ['#6b4b10', '#1a1204'], shows: ['Cartoon Island', 'Science Kids', 'Story Time', 'Puzzle Club'] },
    { num: 105, name: 'Cinema Demo',   bg: ['#3d1a5c', '#0e0617'], shows: ['Feature Film (demo)', 'Behind the Scenes', 'Classic Matinee'] },
    { num: 106, name: 'Music Demo',    bg: ['#0f5157', '#031416'], shows: ['Top Tracks', 'Séga Session', 'Live Lounge (demo)', 'Night Mix'] },
    { num: 107, name: 'Docs Demo',     bg: ['#4a4a12', '#121204'], shows: ['Reef Life', 'Mountains of the South', 'History Files'] },
    { num: 108, name: 'Culture Demo',  bg: ['#5c2a46', '#160811'], shows: ['Arts Weekly', 'Market Stories', 'Festival Notes'] },
  ];
  const SLOT_MIN = 30;

  // ---------------------------------------------------------------- state
  // TV mode: inside the Android test app (bridge object present) or forced with ?tv=1.
  const TVAPP = window.MytTv || null;
  const TV_MODE = !!TVAPP || new URLSearchParams(location.search).has('tv');
  if (TV_MODE) document.documentElement.classList.add('tvmode');
  // TV app: lay the page out 1920 CSS px wide (the TV's real pixels), so the canvas needs no scale transform.
  if (TVAPP) document.querySelector('meta[name=viewport]')
    .setAttribute('content', 'width=1920, initial-scale=0.5, minimum-scale=0.5, maximum-scale=0.5, user-scalable=no');

  const PREF_KEY = 'mytMockupPrefs';
  const prefs = Object.assign(
    // 2026-11-13 (from the CleanYourTV checklist): greeting name, stats line, wallpaper, frosted glass (off by
    // default), reduced motion (back), tiles per row.
    { clockMode: 'system', sound: true, greet: true, greetName: 'Guest',
      stats: false, statCpu: true, statMem: true, statStorage: true,
      wall: 'default', frost: false, reducedMotion: false, cols: 4 },
    safeParse(localStorage.getItem(PREF_KEY)));

  const state = {
    // The dashboard is the bottom screen: it is the Home screen (the preview shows it that way too).
    stack: ['dash'],
    focus: { dash: 'dash:card:myt',
             settings: 'settings:clock', library: 'library:0', app: 'app:back' },
    lastCard: 'dash:card:myt',                       // TV app: restored from localStorage below
    player: { ch: 0, guide: false, sel: 0 },
  };

  delete prefs.clock24;                                  // replaced by clockMode in 1.3
  // Clock: "system" follows the box's own 12/24-hour setting in the TV app (24-hour in a browser).
  const use24 = () => prefs.clockMode === 'system'
    ? (TVAPP && TVAPP.is24Hour ? !!TVAPP.is24Hour() : true)
    : prefs.clockMode === '24';

  // TV app: reopen on the card you last launched (my.t if none yet).
  const LAST_KEY = 'mytLastCard';
  if (TVAPP) {
    const saved = localStorage.getItem(LAST_KEY) || '';
    if (/^dash:card:[\w.]+$/.test(saved)) { state.focus.dash = saved; state.lastCard = saved; } // checked again in buildRow()
  }

  // Main row pins and hidden apps (app menu: Add to / Remove from main row, Hide from All apps). Stored on this
  // device (localStorage). Pins are APPS ids (myt, youtube, ...) or package names for any other app; my.t is always first.
  const PIN_KEY = 'mytPins', HIDE_KEY = 'mytHidden';
  const DEFAULT_PINS = APPS.map(a => a.id);
  let pins = (() => {
    try { const p = JSON.parse(localStorage.getItem(PIN_KEY)); if (Array.isArray(p)) return ['myt', ...p.filter(x => typeof x === 'string' && x !== 'myt')]; } catch {}
    return [...DEFAULT_PINS];
  })();
  const hidden = safeParse(localStorage.getItem(HIDE_KEY));   // { package: label }
  const savePins = () => localStorage.setItem(PIN_KEY, JSON.stringify(pins));
  const saveHidden = () => localStorage.setItem(HIDE_KEY, JSON.stringify(hidden));
  const pinIdForPkg = pkg => (APPS.find(a => a.pkg === pkg) || {}).id || pkg;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const tv = $('#tv');
  const stage = $('#stage');

  function safeParse(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }

  // ---------------------------------------------------------------- build
  const row = $('[data-row]');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let rowItems = [];                                 // the cards on the main row, in order
  // A pin -> card: the built-in four use their own art; any other app takes its art from the All apps list.
  function pinInfo(id) {
    const a = APP[id];
    if (a) return { id, name: a.name, art: a.art, pkg: a.id === 'myt' ? MYT_PKG : a.pkg, action: `launch:${id}` };
    const it = allItems.find(x => x.pkg === id);
    return it ? { id, name: it.label, art: it.art, pkg: it.pkg, action: it.action } : null;  // not installed (or list not read yet)
  }
  // Continue button: the last app opened from the dashboard (a pin id: "youtube", or a package name). Hidden when
  // there is none yet, or when that app is no longer installed.
  const CONT_KEY = 'mytLastApp';
  let contItem = null;
  const rememberApp = id => { try { localStorage.setItem(CONT_KEY, id); } catch {} };
  function renderContinue() {
    let id = null; try { id = localStorage.getItem(CONT_KEY); } catch {}
    contItem = id ? pinInfo(id) : null;
    const b = $('[data-continue]');
    b.hidden = !contItem;
    if (contItem) {
      $('[data-cont-art]').innerHTML = contItem.art;
      $('[data-cont-name]').textContent = contItem.name;
      b.setAttribute('aria-label', `Continue ${contItem.name}`);
    } else if (state.focus.dash === 'dash:continue') state.focus.dash = state.lastCard;
  }
  function buildRow() {
    const curKey = state.focus.dash;
    const oldIds = rowItems.map(r => r.id);
    rowItems = pins.map(pinInfo).filter(Boolean);
    // Ring goes on the card itself (rounded) rather than the button.
    row.innerHTML = rowItems.map(a =>
      `<button class="focusable cardwrap" data-focus="dash:card:${esc(a.id)}" data-action="${esc(a.action)}" aria-label="${esc(a.name)}" style="border-radius:var(--card-r)">${a.art}</button>`).join('');
    // Fit the row on screen: 4 cards fit at full size (336 px); with more, shrink them (row width 1696, padding 2x28,
    // gaps 32). Never below 70 %; past that the row scrolls with the focus.
    const n = Math.max(1, rowItems.length);
    row.style.setProperty('--row-zoom', Math.max(.7, Math.min(1, (1696 - 59 - (n - 1) * 32) / n / 336)).toFixed(4));   // 59 = padding 56 + border 3
    const ids = rowItems.map(r => r.id);
    const valid = k => k.startsWith('dash:card:') && ids.includes(k.slice(10));
    // A removed card: focus moves to the card that took its place (or the one before it).
    const fallback = k => { const i = Math.max(0, oldIds.indexOf(k.slice(10))); return `dash:card:${ids[Math.min(i, ids.length - 1)]}`; };
    if (!valid(state.lastCard)) state.lastCard = fallback(state.lastCard);
    if (curKey.startsWith('dash:card:') && !valid(curKey)) state.focus.dash = fallback(curKey);
  }

  // 2.0 App drawer: lives under the main row on the dashboard itself (focus keys dash:app:<i>).
  // Down from the main row slides the dashboard up to reveal it; Up from its top row or Back slides it away.
  // Browser: DEMO_DRAWER. TV app: the apps actually installed on the box, with their real banners/icons.
  const dashEl = $('[data-screen="dash"]');
  const grid = $('[data-grid]');
  let GRID_COLS = 4;                                 // Dashboard settings › All apps: tiles per row (4 to 7)
  let gridItems = [], allItems = [], appsDirty = true;   // allItems: every app; gridItems: minus the hidden ones
  const drawerIndex = key => String(key).startsWith('dash:app:') ? +String(key).split(':')[2] : -1;
  function loadGridItems() {
    if (!TVAPP) return DEMO_DRAWER;
    let list = [];
    appsSeen = appsVersion();
    try { list = JSON.parse(TVAPP.listApps()); } catch { list = []; }
    return list.filter(a => a.pkg !== SELF_PKG).map(a => ({
      label: a.label, pkg: a.pkg, action: `pkg:${a.pkg}`,
      art: a.banner ? bannerArt(a.banner) : a.icon ? iconArt(a.icon) : letterArt(a.label),
    }));
  }
  // 'check' (after every return from another app): rebuild only if an app was added, removed or updated.
  let appsSeen = null;
  const appsVersion = () => (TVAPP && TVAPP.appsVersion ? TVAPP.appsVersion() : null);
  function refreshGrid() {
    if (appsDirty === 'check' && appsSeen !== null && appsSeen === appsVersion()) appsDirty = false;
    if (appsDirty || !allItems.length) buildGrid();
  }
  function buildGrid() {
    const cur = drawerIndex(state.focus.dash);
    const keepPkg = cur >= 0 ? gridItems[cur]?.pkg : null, wasLib = cur >= 0 && !!gridItems[cur]?.lib;
    allItems = loadGridItems();
    // The last tile opens the App library (every installed app, removed ones included).
    gridItems = [...allItems.filter(it => !(it.pkg in hidden)),
      { label: 'App library', lib: true, action: 'open-library',
        art: '<div class="card art-lib"><span class="initial">⊞</span></div>' }];
    appsDirty = false;
    if (pins.some(id => !APP[id])) buildRow();       // pinned apps take their art from this list
    renderContinue();                                // so does the Continue button
    grid.innerHTML = gridItems.map((it, i) =>
      `<button class="tile" data-focus="dash:app:${i}" data-action="${esc(it.action)}">
         <span class="focusable cardwrap" style="border-radius:var(--card-r)">${it.art}</span><span class="tile-label">${esc(it.label)}</span></button>`).join('')
      || '<p class="hint" style="position:static">No apps found</p>';
    if (cur < 0) return;                             // drawer closed: focus stays on the main row
    if (!gridItems.length) { state.focus.dash = state.lastCard; return; }
    const keep = wasLib ? gridItems.length - 1 : keepPkg ? gridItems.findIndex(it => it.pkg === keepPkg) : -1;
    state.focus.dash = `dash:app:${keep >= 0 ? keep : Math.min(cur, gridItems.length - 1)}`;
  }
  // TV: build the list in idle time (it renders every app's banner), so the first Down doesn't wait for it.
  let gridTimer = 0;
  const buildGridSoon = () => { clearTimeout(gridTimer); gridTimer = setTimeout(refreshGrid, 1500); };

  // ---------------------------------------------------------------- navigation graph
  // Explicit neighbours: [left, right, up, down]. null = stay put (edges never wrap or jump diagonally).
  // "Use as Home screen" exists only inside the TV app (it switches the app's own HOME entry).
  const SETTINGS_LIST = ['clock', 'sound', 'greet', 'stats', 'wall', 'frost', 'motion', 'cols', 'order',
    ...(TVAPP ? ['home'] : []), 'library', 'system'];
  const STATS_LIST = ['on', 'cpu', 'mem', 'storage'];
  const homeLaunch = () => !!(TVAPP && TVAPP.isHomeLaunch && TVAPP.isHomeLaunch());
  function neighbours(key) {
    const [scr, a, b] = key.split(':');
    if (scr === 'dash') {
      if (a === 'card') {
        const ids = rowItems.map(r => r.id), i = ids.indexOf(b);
        return [i > 0 ? `dash:card:${ids[i - 1]}` : null, i < ids.length - 1 ? `dash:card:${ids[i + 1]}` : null,
                contItem ? 'dash:continue' : 'dash:settings', gridItems.length ? `dash:app:${Math.min(i, GRID_COLS - 1, gridItems.length - 1)}` : null];
      }
      if (a === 'continue') return [null, null, 'dash:settings', state.lastCard];
      const below = contItem ? 'dash:continue' : state.lastCard;
      if (a === 'net') return [null, 'dash:settings', null, below];
      if (a === 'settings') return ['dash:net', null, null, below];
      if (a === 'app') {
        // Drawer grid of GRID_COLS columns: left/right stay in the row, up/down stay in the column (no diagonals).
        // Up from the top row goes back to the main row (the drawer slides away).
        const i = +b, n = gridItems.length, col = i % GRID_COLS, k = j => `dash:app:${j}`;
        return [col > 0 ? k(i - 1) : null,
                col < GRID_COLS - 1 && i + 1 < n ? k(i + 1) : null,
                i - GRID_COLS >= 0 ? k(i - GRID_COLS) : state.lastCard,
                i + GRID_COLS < n ? k(i + GRID_COLS) : null];
      }
    }
    if (scr === 'settings') {
      const list = SETTINGS_LIST, i = list.indexOf(a);
      return [null, null, i > 0 ? `settings:${list[i - 1]}` : null, i < list.length - 1 ? `settings:${list[i + 1]}` : null];
    }
    if (scr === 'stats') {
      const i = STATS_LIST.indexOf(a);
      return [null, null, i > 0 ? `stats:${STATS_LIST[i - 1]}` : null, i < STATS_LIST.length - 1 ? `stats:${STATS_LIST[i + 1]}` : null];
    }
    if (scr === 'library') {                        // App library grid, same rules as the drawer
      const i = +a, n = allItems.length, col = i % GRID_COLS, k = j => `library:${j}`;
      return [col > 0 ? k(i - 1) : null, col < GRID_COLS - 1 && i + 1 < n ? k(i + 1) : null,
              i - GRID_COLS >= 0 ? k(i - GRID_COLS) : null, i + GRID_COLS < n ? k(i + GRID_COLS) : null];
    }
    return [null, null, null, null];
  }

  // ---------------------------------------------------------------- rendering
  const top = () => state.stack[state.stack.length - 1];

  function show() {
    const scr = top();
    hideToast();                                    // a message belongs to the screen it appeared on
    $$('.screen', tv).forEach(s => s.classList.toggle('active', s.dataset.screen === scr));
    if (scr === 'dash') renderContinue();
    if (scr === 'player') renderPlayer(true);
    else applyFocus();
  }

  function applyFocus() {
    const scr = top();
    $$('.focused', tv).forEach(e => e.classList.remove('focused'));
    const key = state.focus[scr];
    if (!key) { if (scr === 'dash') placeGlass(null); return; }
    const el = $(`[data-focus="${key}"]`, tv);
    if (!el) return;
    // Cards/tiles: ring on the inner card wrapper; others: on the element.
    const ringEl = el.classList.contains('tile') ? $('.cardwrap', el) : el;
    ringEl.classList.add('focused');
    el.focus({ preventScroll: true });
    if (scr === 'dash') {
      const inDrawer = drawerIndex(key) >= 0;
      dashEl.classList.toggle('drawer-open', inDrawer);
      if (inDrawer) {                              // keep the focused row inside the scrolling grid
        const pad = 20, t = el.offsetTop - pad, b = el.offsetTop + el.offsetHeight + pad;
        if (t < grid.scrollTop) grid.scrollTop = t;
        else if (b > grid.scrollTop + grid.clientHeight) grid.scrollTop = b - grid.clientHeight;
      } else grid.scrollTop = 0;                   // closed: next time it opens at the top
    }
    if (scr === 'settings') {                      // keep the focused row inside the scrolling settings list
      const sl = $('[data-settings-list]'), pad = 12, t = el.offsetTop - pad, b = el.offsetTop + el.offsetHeight + pad;
      if (t < sl.scrollTop) sl.scrollTop = t; else if (b > sl.scrollTop + sl.clientHeight) sl.scrollTop = b - sl.clientHeight;
      $('[data-more]').classList.toggle('on', sl.scrollTop + sl.clientHeight < sl.scrollHeight - 1);
    }
    if (scr === 'library') {
      const lg = $('[data-library]'), pad = 20, t = el.offsetTop - pad, b = el.offsetTop + el.offsetHeight + pad;
      if (t < lg.scrollTop) lg.scrollTop = t; else if (b > lg.scrollTop + lg.clientHeight) lg.scrollTop = b - lg.clientHeight;
    }
    if (key.startsWith('dash:card:')) {
      state.lastCard = key;
      // More cards than fit: keep the focused one inside the row (instant, like the drawer grid).
      const pad = 28, l = el.offsetLeft - pad, r = el.offsetLeft + el.offsetWidth + pad;
      if (l < row.scrollLeft) row.scrollLeft = l;
      else if (r > row.scrollLeft + row.clientWidth) row.scrollLeft = r - row.clientWidth;
    }
    if (scr === 'dash') placeGlass(/^dash:(card|app):/.test(key) ? ringEl : null);
  }

  // Glass highlight: one element on the dashboard track that springs to the focused card or tile. Positions are
  // measured from the card's layout box (so a lift or a running animation can't shift them), relative to the track.
  const glassEl = $('[data-glass]'), trackEl = $('.dash-track');
  // Selected app's name under its card (main row only): moves with the glass; the new name cross-fades in.
  const selEl = $('[data-sel-name]'), selSpans = $$('[data-sel-name] span');
  function setSelName(text) {
    const cur = selSpans.find(s => s.classList.contains('on'));
    if (cur && cur.textContent === text) return;
    const next = selSpans.find(s => s !== cur);
    next.textContent = text;
    next.classList.add('on'); cur?.classList.remove('on');
  }
  function placeSelName(target, cx, cy) {
    if (!target || !target.closest('.row')) { selEl.classList.remove('on'); return; }
    const id = target.dataset.focus.slice(10), item = rowItems.find(r => r.id === id);
    setSelName(state.moving ? `◀  ${item?.name || ''}  ▶` : (item?.name || ''));
    const s = cssNum('--scale', 1.07), gap = cssNum('--sel-gap', 22);
    const y = cy + target.offsetHeight * s / 2 + gap;
    const fresh = !selEl.classList.contains('on');
    selEl.classList.toggle('jump', fresh);
    selEl.style.transform = `translate(${cx}px, ${y}px)`;
    if (fresh) { void selEl.offsetWidth; selEl.classList.remove('jump'); }
    selEl.classList.add('on');
  }
  function placeGlass(target) {
    if (!target || dockHidden) { glassEl.classList.remove('on'); selEl.classList.remove('on'); return; }
    let x = 0, y = 0;
    for (let e = target; e && e !== trackEl; e = e.offsetParent) {
      const p = e.offsetParent;
      x += e.offsetLeft + (p?.clientLeft || 0) - (p?.scrollLeft || 0);
      y += e.offsetTop + (p?.clientTop || 0) - (p?.scrollTop || 0);
    }
    const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--glass-pad')) || 10;
    const w = target.offsetWidth + 2 * pad, h = target.offsetHeight + 2 * pad;
    const cx = x + target.offsetWidth / 2, cy = y + target.offsetHeight / 2;
    const fresh = !glassEl.classList.contains('on');
    glassEl.classList.toggle('jump', fresh);        // appearing: no spring from the old spot
    glassEl.style.width = `${w}px`; glassEl.style.height = `${h}px`;
    const lifted = target.classList.contains('lifted');   // Move: follow the picked-up card (bigger and higher)
    glassEl.style.transform = `translate(${cx - w / 2}px, ${cy - h / 2}px) scale(${lifted ? 'calc(var(--scale) + .03)' : 'var(--scale)'})${lifted ? ' translateY(-10px)' : ''}`;
    if (fresh) { void glassEl.offsetWidth; glassEl.classList.remove('jump'); }
    glassEl.classList.add('on');
    placeSelName(target, cx, cy);
  }

  function setFocus(key) {
    state.focus[key.split(':')[0]] = key;
    applyFocus();
  }

  // ---------------------------------------------------------------- actions
  function push(scr) { state.stack.push(scr); show(); }

  function back() {
    const scr = top();
    if (scr === 'player' && state.player.guide) { play('back'); toggleGuide(false); return; }
    if (scr === 'dash' && drawerIndex(state.focus.dash) >= 0) { play('back'); setFocus(state.lastCard); return; } // close the drawer
    if (state.stack.length > 1) { play('back'); state.stack.pop(); show(); return; }
    // As Home (and always in the browser preview, which shows the dashboard as the Home screen) there is nothing
    // behind the dashboard: stay. Opened as an ordinary app on the TV, Back leaves it.
    if (homeLaunch() || !TVAPP) { play('edge'); return; }
    play('back'); setTimeout(() => TVAPP.exit(), 150);
  }

  // Home: back to the main row on the last card (the browser's H key / remote Home; on the TV the system calls
  // __mytGoHome below). The preview no longer simulates Google TV: the dashboard is the Home screen.
  function home() {
    play('home');
    state.player.guide = false;
    state.stack = ['dash'];
    state.focus.dash = state.lastCard;
    show();
  }

  function mytButton() {
    play('select');
    if (top() !== 'player') push('player');
    else renderPlayer(true);
  }

  function activate(action) {
    if (!action) return;
    const [verb, arg] = action.split(':');
    if (verb.startsWith('open') || verb === 'launch' || verb === 'pkg') play('select');
    switch (verb) {
      case 'open-settings': push('settings'); break;
      case 'open-library':
        refreshGrid();
        state.focus.library = 'library:0'; renderLibrary(); push('library'); break;
      case 'libtoggle': {                           // App library: put a removed app back, or remove one
        const it = allItems.find(x => x.pkg === arg);
        if (!it) break;
        const back = arg in hidden;
        if (back) delete hidden[arg]; else hidden[arg] = it.label;
        saveHidden(); buildGrid(); renderLibrary(); applyFocus(); applyPrefs();
        play(back ? 'toggleOn' : 'toggleOff');
        toast(back ? `${it.label} is back in All apps` : `${it.label} removed from All apps`);
        break;
      }
      case 'open-network':
        if (!TVAPP) toast("On the TV this opens the box's network settings");
        else if (!TVAPP.openNetworkSettings || !TVAPP.openNetworkSettings()) toast("Network settings aren't available yet");
        break;
      case 'continue': if (contItem) activate(contItem.action); break;
      case 'demo': {
        const it = allItems.find(x => x.action === action);
        if (it) { rememberApp(it.pkg); renderContinue(); }
        toast(`On the TV this opens ${arg}`); break;
      }   // browser drawer: apps with no demo screen
      case 'launch':
        if (TVAPP) {
          if (TVAPP.launchCard(arg)) { localStorage.setItem(LAST_KEY, `dash:card:${arg}`); rememberApp(arg); }
          else toast(`${APP[arg].name} isn't available on this box`);
        }
        else {
          rememberApp(arg);
          if (arg === 'myt') push('player');         // browser: demo player
          else openApp(arg);                         // browser: placeholder screen
        }
        break;
      case 'pkg':                                    // app drawer (and pinned apps) on the TV
        if (!TVAPP || !TVAPP.launchPackage(arg)) { toast("That app isn't available"); break; }
        rememberApp(pinIdForPkg(arg));
        if (state.focus.dash.startsWith('dash:card:')) localStorage.setItem(LAST_KEY, state.focus.dash);
        break;
      case 'open-system-settings':
        if (!TVAPP) toast("On the TV this opens the box's own Settings");
        else if (!TVAPP.openSettings()) toast("Settings isn't available");
        break;
      case 'back': back(); break;
      case 'toggle-clock': {                       // Box setting -> 24-hour -> 12-hour -> Box setting
        const order = ['system', '24', '12'];
        prefs.clockMode = order[(order.indexOf(prefs.clockMode) + 1) % order.length];
        savePrefs(); play(prefs.clockMode === 'system' ? 'toggleOn' : 'toggleOff'); break;
      }
      case 'toggle-home': {                         // TV app only: switch this app's HOME entry on/off
        if (!TVAPP || !TVAPP.setHomeEntryEnabled) break;
        const on = TVAPP.setHomeEntryEnabled(!TVAPP.homeEntryEnabled());
        play(on ? 'toggleOn' : 'toggleOff');
        applyPrefs();
        toast(on ? 'On: the Home button may now ask which Home to use' : 'Off: Google TV is the Home screen again');
        break;
      }
      case 'toggle-sound':
        if (prefs.sound) play('toggleOff');          // last sound before muting
        prefs.sound = !prefs.sound; savePrefs();
        if (prefs.sound) play('toggleOn');
        break;
      case 'toggle-greet': prefs.greet = !prefs.greet; savePrefs(); play(prefs.greet ? 'toggleOn' : 'toggleOff'); break;
      case 'toggle-frost': prefs.frost = !prefs.frost; savePrefs(); play(prefs.frost ? 'toggleOn' : 'toggleOff'); break;
      case 'toggle-motion': prefs.reducedMotion = !prefs.reducedMotion; savePrefs(); play(prefs.reducedMotion ? 'toggleOn' : 'toggleOff'); break;
      case 'toggle-cols': prefs.cols = prefs.cols >= 7 ? 4 : prefs.cols + 1; savePrefs(); appsDirty = true; play('toggleOn'); break;
      case 'toggle-wall': {                         // Liquid blue -> Red glow (-> your upload, in the preview) -> ...
        const up = (() => { try { return localStorage.getItem(WALL_KEY + 'Upload'); } catch { return null; } })();
        const order = ['default', 'glow', ...(up ? ['upload'] : [])];
        prefs.wall = order[(order.indexOf(prefs.wall) + 1) % order.length];
        savePrefs(); applyWallpaper(); play('toggleOn'); break;
      }
      case 'open-stats': state.focus.stats = 'stats:on'; push('stats'); break;
      case 'stat': {                                // Stats line: on/off and each stat
        const k = { on: 'stats', cpu: 'statCpu', mem: 'statMem', storage: 'statStorage' }[arg];
        prefs[k] = !prefs[k]; savePrefs(); play(prefs[k] ? 'toggleOn' : 'toggleOff'); break;
      }
      case 'reorder': {                             // Main row order: pick up the second card (my.t stays first)
        const t = rowItems.find(r => r.id !== 'myt');
        if (!t) { toast('Pin another app to the main row first'); break; }
        state.stack = ['dash']; state.focus.dash = `dash:card:${t.id}`; show();
        startMove({ ...t, kind: 'card' }); break;
      }
    }
  }

  function openApp(id) {
    const a = APP[id];
    $('[data-app-name]').textContent = a.name;
    $('[data-app-logo]').innerHTML = a.art;
    state.focus.app = 'app:back';
    push('app');
  }

  function savePrefs() {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    applyPrefs();
  }

  function applyPrefs() {
    $('[data-value="clock"]').textContent = prefs.clockMode === 'system' ? `Box setting (${use24() ? '24' : '12'}-hour)`
      : prefs.clockMode === '24' ? '24-hour' : '12-hour';
    $('[data-value="sound"]').textContent = prefs.sound ? 'On' : 'Off';
    const nHidden = Object.keys(hidden).length;
    $('[data-value="library"]').textContent = nHidden ? `${nHidden} removed ›` : 'Open ›';
    const net = $('[data-net]');                      // network pill: the box's connection (TV), Ethernet in the preview
    if (net) net.textContent = (TVAPP && TVAPP.networkLabel && TVAPP.networkLabel()) || 'Ethernet';
    const homeVal = $('[data-value="home"]');
    if (homeVal && TVAPP && TVAPP.homeEntryEnabled) homeVal.textContent = TVAPP.homeEntryEnabled() ? 'On' : 'Off';
    const onOff = v => v ? 'On' : 'Off';
    $('[data-value="greet"]').textContent = prefs.greet ? prefs.greetName : 'Off';
    const shown = [prefs.statCpu && 'CPU', prefs.statMem && 'Memory', prefs.statStorage && 'Storage'].filter(Boolean);
    $('[data-value="stats"]').textContent = prefs.stats ? `${shown.join(', ') || 'Nothing chosen'} ›` : 'Off ›';
    $('[data-value="stat-on"]').textContent = onOff(prefs.stats);
    $('[data-value="stat-cpu"]').textContent = (!cpuSeen && statReads >= 3) ? 'Not available on this box' : onOff(prefs.statCpu);
    $('[data-value="stat-mem"]').textContent = onOff(prefs.statMem);
    $('[data-value="stat-storage"]').textContent = onOff(prefs.statStorage);
    $('[data-value="wall"]').textContent = { default: 'Liquid blue', glow: 'Red glow', upload: 'Your upload' }[prefs.wall] || 'Liquid blue';
    $('[data-value="frost"]').textContent = onOff(prefs.frost);
    $('[data-value="motion"]').textContent = onOff(prefs.reducedMotion);
    $('[data-value="cols"]').textContent = String(prefs.cols);
    tv.classList.toggle('frost', !!prefs.frost);
    tv.classList.toggle('reduced-motion', !!prefs.reducedMotion);
    // Tiles per row: 4 fit at full size; more shrink the tiles so the grid keeps its width (1696 px, 40 px gaps).
    GRID_COLS = Math.min(7, Math.max(4, +prefs.cols || 4));
    const zoom = Math.min(1, (1696 - (GRID_COLS - 1) * 40) / GRID_COLS / 336);
    for (const g of $$('.grid', tv)) { g.style.setProperty('--cols', GRID_COLS); g.style.setProperty('--tile-zoom', zoom.toFixed(4)); }
    renderStats();
    tick(true);
  }

  // Stats line under the clock (optional; Dashboard settings › Stats line). TV: MytTv.stats() when the app
  // provides it (free memory via ActivityManager, free storage via StatFs; CPU where the box allows reading it).
  // Preview: sample values near what the box showed on 2026-11-12 (about 850 MB of memory free).
  let statsTimer = 0, statReads = 0, cpuSeen = !TVAPP;
  // Your three icons (assets/icons/cpu.svg, memory.svg, storage.svg), inlined so they render in the TV's WebView too.
  const ICONS = {
    cpu: 'M9,15V9h6v6H9Zm2-2h2V11H11v2ZM9,21V19H7q-0.82,0-1.41-0.59T5,17V15H3V13H5V11H3V9H5V7Q5,6.18 5.59,5.59T7,5H9V3h2V5h2V3h2V5h2q0.82,0 1.41,0.59Q19,6.18 19,7V9h2v2H19v2h2v2H19v2q0,0.82-0.59,1.41T17,19H15v2H13V19H11v2H9Zm8-4V7H7V17H17Zm-5-5Z',
    mem: 'M6,15H8V9H6v6Zm5,0h2V9H11v6Zm5,0h2V9H16v6ZM4,17H20V7H4V17Zm0,0V7V17Zm1,4V19H4q-0.82,0-1.41-0.59T2,17V7Q2,6.18 2.59,5.59T4,5H5V3H7V5h4V3h2V5h4V3h2V5h1q0.83,0 1.41,0.59Q22,6.18 22,7V17q0,0.82-0.59,1.41T20,19H19v2H17V19H13v2H11V19H7v2H5Z',
    storage: 'M12,21q-3.78,0-6.39-1.16Q3,18.68 3,17V7Q3,5.35 5.64,4.17T12,3t6.36,1.17T21,7V17q0,1.68-2.61,2.84Q15.78,21 12,21ZM12,9.02q2.23,0 4.48-0.64T19,7.02Q18.73,6.3 16.49,5.65T12,5Q9.73,5 7.54,5.64T5,7.02Q5.35,7.77 7.54,8.4T12,9.02ZM12,14q1.05,0 2.03-0.1t1.86-0.29t1.67-0.46q0.79-0.27 1.44-0.63v-3q-0.65,0.35-1.44,0.63q-0.79,0.28-1.67,0.46T14.03,10.9T12,11T9.95,10.9T8.06,10.61Q7.18,10.43 6.4,10.15Q5.63,9.88 5,9.52v3q0.63,0.35 1.4,0.63q0.78,0.28 1.66,0.46T9.95,13.9T12,14Zm0,5q1.15,0 2.34-0.18t2.19-0.46t1.67-0.65q0.68-0.36 0.8-0.74V14.53q-0.65,0.35-1.44,0.63q-0.79,0.27-1.67,0.46T14.03,15.9T12,16T9.95,15.9T8.06,15.61Q7.18,15.43 6.4,15.15T5,14.53V17q0.13,0.38 0.79,0.73t1.66,0.64t2.2,0.46T12,19Z',
  };
  const icon = k => `<i class="sico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg></i>`;
  $$('.setting-name .sico').forEach(el => {          // the icons in Dashboard settings › Stats line
    const k = el.classList.contains('sico-cpu') ? 'cpu' : el.classList.contains('sico-mem') ? 'mem' : 'storage';
    el.outerHTML = icon(k);
  });
  function readStats() {
    if (TVAPP && TVAPP.stats) {
      let s = {}; try { s = JSON.parse(TVAPP.stats()); } catch {}
      statReads++; if (s.cpu != null) cpuSeen = true;
      // CPU needs two samples; if the box still gives none after a few reads, Android isn't letting the app read it.
      if (!cpuSeen && statReads >= 3) {
        $('[data-focus="stats:cpu"]')?.classList.add('unavailable');
        $('[data-value="stat-cpu"]').textContent = 'Not available on this box';
      }
      return s;
    }
    const t = Date.now() / 1000;
    return { cpu: Math.round(18 + 9 * Math.sin(t / 7)), memFreeMb: Math.round(850 + 40 * Math.sin(t / 23)), storageFreeGb: 3.1 };
  }
  function renderStats() {
    const box = $('[data-stats]');
    clearTimeout(statsTimer);
    const on = prefs.stats && (prefs.statCpu || prefs.statMem || prefs.statStorage);
    box.hidden = !on;
    if (!on) return;
    const s = readStats(), parts = [];
    if (prefs.statCpu && s.cpu != null) parts.push(`<span class="stat">${icon('cpu')}CPU ${s.cpu}%</span>`);
    if (prefs.statMem && s.memFreeMb != null) parts.push(`<span class="stat">${icon('mem')}${s.memFreeMb} MB free</span>`);
    if (prefs.statStorage && s.storageFreeGb != null) parts.push(`<span class="stat">${icon('storage')}${(+s.storageFreeGb).toFixed(1)} GB free</span>`);
    box.innerHTML = parts.join('');
    statsTimer = setTimeout(() => { if (top() === 'dash' && !document.hidden) renderStats(); else statsTimer = setTimeout(renderStats, 3000); }, 3000);
  }

  // ---------------------------------------------------------------- clock
  let lastMinute = -1;
  function tick(force) {
    const now = new Date();
    if (!force && now.getMinutes() === lastMinute) return;
    lastMinute = now.getMinutes();
    const h = now.getHours(), m = String(now.getMinutes()).padStart(2, '0');
    $('[data-greeting]').textContent = (h < 12 ? 'GOOD MORNING' : h < 18 ? 'GOOD AFTERNOON' : 'GOOD EVENING')
      + (prefs.greet && prefs.greetName ? `, ${prefs.greetName.toUpperCase()}` : '');
    const c24 = use24();
    const time = c24 ? `${h}:${m}` : `${(h % 12) || 12}:${m}`;
    $('[data-clock]').textContent = time;
    $('[data-ampm]').textContent = c24 ? '' : (h < 12 ? 'AM' : 'PM');
    const short = $('[data-clock-short]');               // simulated Home only (not in the TV app)
    if (short) short.textContent = time + (c24 ? '' : (h < 12 ? ' AM' : ' PM'));
    $('[data-date]').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
      .replace(',', '').toUpperCase().replace(/ (\d+) /, '  $1 ');
    if (top() === 'player') renderPlayer(false);
  }

  // ---------------------------------------------------------------- demo player
  function schedule(ch, offset = 0) {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const slot = Math.floor(mins / SLOT_MIN) + offset;
    const start = slot * SLOT_MIN;
    const fmt = t => { const hh = Math.floor(((t % 1440) + 1440) % 1440 / 60), mm = String(t % 60).padStart(2, '0');
      return use24() ? `${hh}:${mm}` : `${(hh % 12) || 12}:${mm}${hh < 12 ? 'am' : 'pm'}`; };
    const title = ch.shows[((slot + ch.num) % ch.shows.length + ch.shows.length) % ch.shows.length];
    return { title, range: `${fmt(start)}–${fmt(start + SLOT_MIN)}`, progress: (mins + now.getSeconds() / 60 - start) / SLOT_MIN };
  }

  let osdTimer = 0;
  function renderPlayer(showOsd) {
    const p = state.player, ch = CHANNELS[p.ch];
    const pic = $('[data-picture]');
    pic.style.background = `radial-gradient(ellipse at 50% 45%, ${ch.bg[0]}, ${ch.bg[1]} 75%)`;
    $('[data-ch-num]').textContent = ch.num;
    $('[data-ch-name]').textContent = ch.name;
    const now = schedule(ch), next = schedule(ch, 1);
    $('[data-osd-num]').textContent = ch.num;
    $('[data-osd-name]').textContent = ch.name;
    $('[data-osd-now]').textContent = `${now.title}  ·  ${now.range}`;
    $('[data-osd-next]').textContent = `${next.title}  ·  ${next.range}`;
    $('[data-osd-progress]').style.width = `${Math.round(now.progress * 100)}%`;
    const guide = $('[data-guide]');
    guide.hidden = !p.guide;
    guide.parentElement.classList.toggle('guide-open', p.guide);
    if (p.guide) $('[data-osd]').hidden = true;      // the guide replaces the info banner
    if (p.guide) renderGuide();
    if (showOsd && !p.guide) {
      const osd = $('[data-osd]');
      osd.hidden = false;
      clearTimeout(osdTimer);
      osdTimer = setTimeout(() => { if (!state.player.guide) osd.hidden = true; }, 6000);
    }
    $$('.focused', tv).forEach(e => e.classList.remove('focused'));
    if (p.guide) $$('.guide-list li', tv)[p.sel]?.classList.add('focused');
  }

  function renderGuide() {
    const p = state.player;
    $('[data-guide-list]').innerHTML = CHANNELS.map((ch, i) => {
      const s = schedule(ch);
      return `<li data-guide-i="${i}" class="${i === p.ch ? 'current' : ''}">
        <span class="num">${ch.num}</span><span class="name">${ch.name}</span><span class="prog">${s.title} · ${s.range}</span></li>`;
    }).join('');
  }

  function zap(delta) {
    const p = state.player;
    p.ch = (p.ch + delta + CHANNELS.length) % CHANNELS.length;
    renderPlayer(true);
  }

  function toggleGuide(on) {
    const p = state.player;
    p.guide = on;
    if (on) p.sel = p.ch;
    renderPlayer(true);
  }

  function playerKey(k) {
    const p = state.player;
    if (p.guide) {
      const before = p.sel;
      if (k === 'up') p.sel = Math.max(0, p.sel - 1);
      else if (k === 'down') p.sel = Math.min(CHANNELS.length - 1, p.sel + 1);
      else if (k === 'ok') { p.ch = p.sel; p.guide = false; }
      if (k === 'ok') play('select');
      else if (p.sel !== before) moved();
      else if (k === 'up' || k === 'down') blocked();
      renderPlayer(k === 'ok');
      return;
    }
    if (k === 'up') { moved(); zap(1); }
    else if (k === 'down') { moved(); zap(-1); }
    else if (k === 'ok') { play('select'); toggleGuide(true); }
    else renderPlayer(true); // left/right: just reveal the info banner
  }

  // ---------------------------------------------------------------- sound palette
  // Original synthesized "glass" sounds (no audio files). Every sound is the same instrument:
  // a short band-passed tap + a sine "glass body" + a faint inharmonic partial (×2.76).
  // Only pitch (tone), decay (depth), glide and layering change between events.
  //   voice: f = Hz, a = level, d = decay s, from = start pitch ratio, g = glide s, t = delay s, p = partial level
  const SOUNDS = {
    move:      { noise: 0.35, voices: [{ f: 2050, a: 0.22, d: 0.022, p: 0.32 }] },                 // the reference tick
    hold:      { noise: 0.16, voices: [{ f: 2400, a: 0.12, d: 0.011, p: 0.22 }] },                 // held arrow: lighter, quicker
    // Select / Back / Home: values tuned by ear with the Sound palette sliders (2026-11-05) and baked in.
    //   select: vol 60 %, pitch −4 st, length 65 %   back: vol 55 %, pitch −4 st, length 55 %
    //   home:   vol 80 %, pitch −7 st, length 60 %
    select:    { noise: 0.27, voices: [{ f: 992,  a: 0.18,  d: 0.049,  from: 1.10, g: 0.012, p: 0.40 },
                                       { f: 1984, a: 0.06,  d: 0.0195 }] },                         // OK / open: deeper, fuller
    // Back/Home: deeper and warmer: lower pitch, less shimmer, a soft sub-octave underneath.
    back:      { noise: 0.088, voices: [{ f: 651, a: 0.132, d: 0.047,  from: 1.40, g: 0.055, p: 0.14 },
                                        { f: 325, a: 0.055, d: 0.0385, from: 1.40, g: 0.055 }] },   // falling pitch
    home:      { noise: 0.16, voices: [{ f: 494,  a: 0.192, d: 0.072, p: 0.14 },
                                       { f: 247,  a: 0.072, d: 0.066 },
                                       { f: 741,  a: 0.16,  d: 0.096, t: 0.036, p: 0.14 }] },       // two-note rise, deepest
    edge:      { noise: 0.12, voices: [{ f: 520,  a: 0.18, d: 0.030, from: 1.15, g: 0.010 }] },     // dull low knock, no shimmer
    toggleOn:  { noise: 0.25, voices: [{ f: 1800, a: 0.18, d: 0.025, p: 0.30 },
                                       { f: 2400, a: 0.18, d: 0.035, t: 0.045, p: 0.30 }] },        // up-step
    toggleOff: { noise: 0.25, voices: [{ f: 2400, a: 0.16, d: 0.025, p: 0.30 },
                                       { f: 1800, a: 0.16, d: 0.035, t: 0.045, p: 0.30 }] },        // down-step
  };
  const THROTTLED = new Set(['move', 'hold', 'edge']);   // repeatable sounds: no machine-gun clicks

  // (The Sound palette and its live tuning were removed 2026-11-12: the tuned values above are final.)
  let actx = null, master = null, noiseBuf = null, lastRepeatAt = 0, holding = false;
  const soundLog = [];
  function audio() {
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.5;
      master.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, Math.round(actx.sampleRate * 0.006), actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      audioLog = 4;
      actx.onstatechange = () => console.log('[myt] audio state=' + (actx && actx.state));
      console.log('[myt] audio new state=' + actx.state + ' rate=' + actx.sampleRate);
    }
    if (actx.state === 'suspended') actx.resume();
    if (audioLog > 0) { audioLog--; console.log('[myt] play state=' + actx.state + ' t=' + actx.currentTime.toFixed(3)); }
    return actx;
  }
  let audioLog = 0;
  function tone(ac, t, f, a, d, from, g) {
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * from, t);
    o.frequency.exponentialRampToValueAtTime(f, t + g);
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(a, t + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(env).connect(master);
    o.start(t); o.stop(t + d + 0.01);
  }

  // play(kind, force): force = play even when Navigation sound is off.
  function play(kind, force) {
    const s = SOUNDS[kind];
    if (!s || (!prefs.sound && !force)) return;
    const ac = audio();
    if (!ac) return;
    const now = ac.currentTime;
    if (THROTTLED.has(kind) && !force) {
      if (now - lastRepeatAt < 0.028) return;
      lastRepeatAt = now;
    }
    soundLog.push(kind); if (soundLog.length > 50) soundLog.shift();
    const vol = 1, len = 1;
    const jit = 1 + (Math.random() - 0.5) * 0.04;          // ±2 % so repeats feel natural
    s.voices.forEach((v, i) => {
      const t = now + (v.t || 0) * len, f = v.f * jit, a = v.a * vol, d = v.d * len;
      if (s.noise) {                                      // tap transient: band-passed noise, ~5 ms
        const n = ac.createBufferSource(); n.buffer = noiseBuf;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(f * 1.1, 18000); bp.Q.value = 1.2;
        const ng = ac.createGain();
        ng.gain.setValueAtTime(Math.max(s.noise * vol * (i ? 0.5 : 1), 0.0002), t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.006);
        n.connect(bp).connect(ng).connect(master);
        n.start(t); n.stop(t + 0.008);
      }
      if (a <= 0) return;
      tone(ac, t, f, a, d, v.from || 1.04, v.g || 0.01);                              // glass body
      if (v.p) tone(ac, t, Math.min(f * 2.76, 20000), a * v.p, d * 0.55, v.from || 1.04, v.g || 0.01); // shimmer
    });
  }
  const moved = () => play(holding ? 'hold' : 'move');
  const blocked = () => { if (!holding) play('edge'); };  // one knock per press, silent while held

  // ---------------------------------------------------------------- context menu (hold OK on an app)
  // OK on an app card or All apps tile now acts on release: a short press opens the app as before, holding it for
  // the hold time (Design tweak, default 500 ms) opens this menu instead. Back closes it.
  const ctxEl = $('[data-ctx]');
  // Hold OK works on app cards/tiles (app menu) and on the Settings pill (dashboard settings, as in CleanYourTV).
  const canMenu = () => top() === 'dash' && /^dash:(card:|app:|settings$)/.test(state.focus.dash) && !state.menu && !state.moving;
  const holdMs = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hold-ms')) || 500;
  function menuTarget(key) {
    const [, kind, id] = key.split(':');
    if (kind === 'card') { const r = rowItems.find(x => x.id === id); return r && { ...r, kind }; }
    const it = gridItems[+id];
    return it && !it.lib && { id: pinIdForPkg(it.pkg), name: it.label, art: it.art, pkg: it.pkg, action: it.action, kind };
  }
  const pinMax = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pin-max')) || 8;
  function openMenu() {
    if (state.focus.dash === 'dash:settings') {      // held OK on the Settings pill: the dashboard's own settings
      play('select'); state.focus.settings = 'settings:clock';
      $('[data-settings-list]').scrollTop = 0; push('settings'); return;
    }
    const t = menuTarget(state.focus.dash);
    if (!t) return;
    const pinned = pins.includes(t.id);
    const items = [{ icon: '▶', label: 'Open', run: () => activate(t.action) }];
    if (t.id !== 'myt') items.push(pinned
      ? { icon: '−', label: 'Remove from main row', run: () => unpin(t) }
      : { icon: '+', label: 'Add to main row', run: () => pin(t) });
    if (t.kind === 'card' && t.id !== 'myt' && rowItems.length > 2)
      items.push({ icon: '⇄', label: 'Move', run: () => startMove(t) });
    if (t.kind === 'app') items.push({ icon: '⊘', label: 'Remove from All apps', run: () => hide(t) });
    items.push({ icon: 'ⓘ', label: 'App info', run: () => appInfo(t) });
    state.menu = { t, items, sel: 0 };
    $('[data-ctx-art]', ctxEl).innerHTML = t.art;
    $('[data-ctx-name]', ctxEl).textContent = t.name;
    $('[data-ctx-list]', ctxEl).innerHTML = items.map((it, i) =>
      `<button class="ctx-item" data-ctx-i="${i}"><i>${it.icon}</i>${esc(it.label)}</button>`).join('');
    ctxEl.hidden = false;
    play('select');
    renderMenu();
  }
  function renderMenu() {
    $$('.ctx-item', ctxEl).forEach((b, i) => b.classList.toggle('focused', i === state.menu.sel));
  }
  function closeMenu(sound) {
    if (!state.menu) return;
    state.menu = null;
    ctxEl.hidden = true;
    if (sound) play('back');
    applyFocus();
  }
  function menuKey(k) {
    const m = state.menu;
    if (k === 'up' || k === 'down') {
      const n = m.sel + (k === 'up' ? -1 : 1);
      if (n < 0 || n >= m.items.length) return blocked();
      m.sel = n; moved(); return renderMenu();
    }
    if (k === 'ok') { const it = m.items[m.sel]; closeMenu(false); return it.run(); }
    if (k === 'back') return closeMenu(true);
    blocked();                                      // left/right: nothing beside the list
  }
  function pin(t) {
    if (pins.length >= pinMax()) { play('edge'); return toast(`The main row is full (${pinMax()} apps). Remove one first`); }
    pins.push(t.id); savePins(); buildRow(); applyFocus();
    play('toggleOn'); toast(`${t.name} added to the main row`);
  }
  function unpin(t) {
    pins = pins.filter(x => x !== t.id); savePins(); buildRow(); applyFocus();
    play('toggleOff'); toast(`${t.name} removed from the main row`);
  }
  function hide(t) {
    hidden[t.pkg] = t.name; saveHidden(); buildGrid(); applyFocus(); applyPrefs();
    play('toggleOff'); toast(`${t.name} removed from All apps. The App library puts it back`);
  }
  // App library (from CleanYourTV): every installed app, A-Z; removed ones are dimmed and marked.
  function renderLibrary() {
    $('[data-library]').innerHTML = allItems.map((it, i) =>
      `<button class="tile${it.pkg in hidden ? ' removed' : ''}" data-focus="library:${i}" data-action="libtoggle:${esc(it.pkg)}">
         <span class="focusable cardwrap" style="border-radius:var(--card-r)">${it.art}</span><span class="tile-label">${esc(it.label)}</span>
         <span class="lib-state">${it.pkg in hidden ? 'Removed · OK adds back' : 'In All apps'}</span></button>`).join('')
      || '<p class="hidden-empty">No apps found</p>';
    const cur = +String(state.focus.library || 'library:0').split(':')[1] || 0;
    state.focus.library = allItems.length ? `library:${Math.min(cur, allItems.length - 1)}` : null;
  }

  // ---------------------------------------------------------------- Move (hold OK › Move, from CleanYourTV)
  // The card is picked up and the others dim; Left/Right carry it along the row (my.t stays first); OK or Back
  // puts it down. Home also puts it down, then goes home.
  function startMove(t) {
    state.moving = { id: t.id };
    dashEl.classList.add('moving');
    play('select');
    renderMoving();
  }
  function renderMoving() {
    $$('.row .cardwrap', tv).forEach(c => c.classList.toggle('lifted', c.dataset.focus === `dash:card:${state.moving?.id}`));
    applyFocus();
  }
  function moveKey(k) {
    const id = state.moving.id, i = pins.indexOf(id);
    if (k === 'left' || k === 'right') {
      const j = i + (k === 'left' ? -1 : 1);
      if (j < 1 || j >= pins.length) return blocked();   // index 0 is my.t
      [pins[i], pins[j]] = [pins[j], pins[i]];
      buildRow(); moved(); return renderMoving();
    }
    if (k === 'ok' || k === 'back' || k === 'home') {
      state.moving = null;
      savePins(); dashEl.classList.remove('moving');
      $$('.row .lifted', tv).forEach(c => c.classList.remove('lifted'));
      if (k === 'home') return home();
      play('select'); applyFocus();
      return;
    }
    blocked();                                        // up/down: the card stays in the row while moving
  }
  function appInfo(t) {
    play('select');
    if (!TVAPP) toast(`On the TV this opens Android's app info for ${t.name}`);
    else if (!TVAPP.openAppInfo || !TVAPP.openAppInfo(t.pkg || '')) toast("App info isn't available yet");
  }
  // Hold detection (remote OK, Enter/Space, the on-screen OK button)
  let okHold = 0;
  function beginHold() { clearTimeout(okHold); okHold = setTimeout(() => { okHold = 0; openMenu(); }, holdMs()); }
  function endHold(activateIfShort) {               // released: a short press is a normal OK
    if (!okHold) return;
    clearTimeout(okHold); okHold = 0;
    if (activateIfShort) handle('ok');
  }

  // ---------------------------------------------------------------- input
  // Remote keys the dashboard doesn't use: on the real box they go to the system or to live TV.
  const BOX_KEYS = { power: 'Power', assistant: 'Google Assistant', red: 'Red', blue: 'Blue', yellow: 'Yellow', green: 'Green',
    voldown: 'Volume down', volup: 'Volume up' };
  // ---------------------------------------------------------------- idle dock
  // After a few seconds with no input on the dashboard's main screen, the dock slides down off the screen. The
  // next input (any key, remote button or click) only slides it back up; the input after that acts as usual.
  let idleTimer = 0, dockHidden = false;
  const cssNum = (v, d) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v)) || d;
  const armIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(hideDock, cssNum('--idle-s', 5) * 1000); };
  function hideDock() {
    if (top() !== 'dash' || drawerIndex(state.focus.dash) >= 0 || state.menu || state.moving || okHold) { armIdle(); return; }
    dockHidden = true;
    dashEl.classList.add('dock-hidden');
    glassEl.classList.remove('on'); selEl.classList.remove('on');   // highlight and name fade; they come back with the dock
  }
  function wakeDock() {                              // true = this input was used up to bring the dock back
    armIdle();
    if (!dockHidden) return false;
    dockHidden = false;
    dashEl.classList.remove('dock-hidden');
    play('move');
    setTimeout(() => { if (!dockHidden && top() === 'dash') applyFocus(); }, cssNum('--dock-dur', 500));
    return true;
  }

  function handle(k) {
    if (wakeDock()) return;
    if (k in BOX_KEYS) return toast(`${BOX_KEYS[k]}: handled by the box, not the dashboard`);
    if (state.menu) {                               // the menu takes every key; Home / my.t close it first
      if (k !== 'home' && k !== 'myt') return menuKey(k);
      closeMenu(false);
    }
    if (state.moving) return moveKey(k);            // Move: arrows carry the card, OK / Back / Home put it down
    if (TVAPP && k === 'home') return;              // TV app: the real Home button is the system's (H key unused)
    if (TVAPP && k === 'myt') {                     // TV app: T key opens real live TV, like the my.t card
      play('select');
      if (!TVAPP.launchCard('myt')) toast("my.t Live TV isn't available on this box");
      return;
    }
    if (k === 'home') return home();
    if (k === 'myt') return mytButton();
    if (k === 'back') return back();
    const scr = top();
    if (scr === 'player') return playerKey(k);
    const key = state.focus[scr];
    if (k === 'ok') {
      const el = $(`[data-focus="${key}"]`, tv);
      return activate(el?.dataset.action);
    }
    if (scr === 'dash' && k === 'down' && appsDirty) refreshGrid();   // the drawer needs its list before opening
    const dir = { left: 0, right: 1, up: 2, down: 3 }[k];
    const next = neighbours(key)[dir];
    if (next) { setFocus(next); moved(); }
    else blocked();
  }

  const KEYMAP = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back',
    h: 'home', H: 'home', t: 'myt', T: 'myt',
  };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;      // leave browser shortcuts alone
    if (e.target.matches?.('input')) return;              // a focused slider keeps its own arrow keys
    const k = KEYMAP[e.key];
    if (!k) return;
    e.preventDefault();                                   // no scrolling, no browser back
    if (e.repeat && (k === 'ok' || k === 'home' || k === 'myt' || k === 'back')) return;
    // 2.2.1: the TV's WebView sends a held OK as a stream of key-downs NOT marked as repeats. Treat every OK
    // key-down until the key-up as one press, or each one would restart the hold timer (the menu never opened)
    // and, once a menu was open, pick its first item.
    if (k === 'ok') {
      if (okLog > 0) { okLog--; console.log(`[myt] ok down repeat=${e.repeat} held=${okDown} t=${Math.round(performance.now())}`); }
      if (okDown && performance.now() - okDownAt < 4000) return;   // (4 s: a lost key-up never blocks OK for long)
      okDown = true; okDownAt = performance.now();
    }
    flashRemote(k);
    lastKeyAt = performance.now();
    if (wakeDock()) return;                               // dock was hidden: this key only brings it back
    if (okHold) endHold(false);                           // another key during a hold cancels it
    if (k === 'ok' && canMenu()) { beginHold(); return; } // app: decide on release (open) or after the hold (menu)
    holding = e.repeat;                                   // held arrow -> lighter "hold" tick
    handle(k);
    holding = false;
  });

  // Mouse / touch on the TV: focus the item, then activate it.
  // Ignore clicks the browser/WebView synthesizes from a key press: the Android TV WebView turns the remote's
  // OK (DPAD_CENTER) into a click on the DOM-focused element *after* our keydown already acted. By then focus
  // has moved to the new screen, so the click would activate a second item (e.g. the first All apps tile).
  // Real mouse/touch clicks have detail >= 1 and don't follow a key press.
  let lastKeyAt = -1e9;
  let okDown = false, okDownAt = 0;                       // OK is physically held (see the key-down handler)
  let okLog = 40;                                         // first OK events go to logcat (tag MytDash) for checking
  document.addEventListener('keyup', e => {
    if (KEYMAP[e.key] !== 'ok') return;
    if (okLog > 0) { okLog--; console.log(`[myt] ok up held=${okDown} t=${Math.round(performance.now())} menu=${!!state.menu}`); }
    okDown = false;
    lastKeyAt = performance.now();                        // the WebView's synthetic click follows the key-up
    endHold(true);
  });
  window.addEventListener('blur', () => { okDown = false; endHold(false); });   // focus left the page mid-press
  // Preview: right-click = hold OK (an app's menu; on the Settings pill, the dashboard's settings).
  tv.addEventListener('contextmenu', e => {
    const el = e.target.closest('[data-focus^="dash:card:"], [data-focus^="dash:app:"], [data-focus="dash:settings"]');
    if (!el || state.menu || state.moving || top() !== 'dash') return;
    e.preventDefault();
    if (wakeDock()) return;
    setFocus(el.dataset.focus);
    openMenu();
  });
  tv.addEventListener('click', e => {
    if (e.detail === 0 || performance.now() - lastKeyAt < 700) { e.preventDefault(); return; }
    if (wakeDock()) return;                               // a click while the dock is hidden only brings it back
    if (state.menu) {                                     // menu: click an item, or outside the panel to close
      const mi = e.target.closest('[data-ctx-i]');
      if (mi) { state.menu.sel = +mi.dataset.ctxI; menuKey('ok'); }
      else if (!e.target.closest('.ctx-panel')) closeMenu(true);
      return;
    }
    const gi = e.target.closest('[data-guide-i]');
    if (gi && top() === 'player') { state.player.sel = +gi.dataset.guideI; playerKey('ok'); return; }
    if (top() === 'player' && !state.player.guide) { play('select'); toggleGuide(true); return; }
    const el = e.target.closest('[data-focus]');
    if (!el) return;
    setFocus(el.dataset.focus);
    activate(el.dataset.action);
  });
  // Keep the page's own keyboard focus from leaking to the page when TV buttons are clicked.
  tv.addEventListener('mousedown', e => e.preventDefault());

  // On-screen remote
  $$('.remote [data-key]').forEach(b => {
    // Press highlight: on while the pointer is down, fades out on release (CSS).
    b.addEventListener('pointerdown', () => b.classList.add('pressed'));
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => b.classList.remove('pressed'));
    if (b.dataset.key !== 'ok') { b.addEventListener('click', () => { handle(b.dataset.key); b.blur(); }); return; }
    // On-screen OK: press and hold like the real remote (hold on an app opens its menu).
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (wakeDock()) return;
      if (canMenu()) beginHold(); else handle('ok');
    });
    b.addEventListener('pointerup', () => endHold(true));
    b.addEventListener('pointerleave', () => endHold(false));
  });
  // (The Design tweaks sliders were removed 2026-11-13: their values are baked into the :root block in style.css.)

  // Background image (Dashboard settings › Wallpaper; the side panel in the preview): your liquid-blue picture,
  // the red glow (no image), or an image uploaded in the preview (scaled to 1920x1080, kept in this browser).
  // The TV gets the TV-sized copy (wallpaper prep, as in CleanYourTV): 1280x720 JPEG, already darkened by 35 %,
  // under 300 KB (make-wallpaper.ps1), so it needs no dimming overlay and decodes small.
  const WALL_KEY = 'mytWallpaper';
  const WALL_DEFAULT = TVAPP ? 'assets/backgrounds/liquid-blue-tv.jpg' : 'assets/backgrounds/liquid-blue.webp';
  const wallEl = $('[data-wallpaper]');
  function applyWallpaper() {
    let upload = null;
    try { upload = localStorage.getItem(WALL_KEY + 'Upload'); } catch {}
    const v = prefs.wall === 'upload' && !upload ? 'default' : prefs.wall;
    const url = v === 'glow' ? '' : v === 'upload' ? upload : WALL_DEFAULT;
    tv.classList.toggle('has-wall', !!url);
    tv.classList.toggle('wall-predimmed', !!TVAPP && v === 'default');
    wallEl.style.backgroundImage = url ? `url("${url}")` : '';
    const name = $('[data-wall-name]');
    if (name) name.textContent = { default: '· Liquid blue', glow: '· Red glow', upload: '· Your upload' }[v];
    applyPrefs();
  }
  function setWallpaper(v) {
    if (v.startsWith('data:')) {
      try { localStorage.setItem(WALL_KEY + 'Upload', v); } catch { toast("That image is too big to keep in this browser"); return; }
      v = 'upload';
    }
    prefs.wall = v; savePrefs(); applyWallpaper();
  }
  try { const old = localStorage.getItem(WALL_KEY); if (old) { if (old.startsWith('data:')) { localStorage.setItem(WALL_KEY + 'Upload', old); prefs.wall = 'upload'; } else prefs.wall = old; localStorage.removeItem(WALL_KEY); savePrefs(); } } catch {}
  $$('[data-wall]').forEach(b => b.addEventListener('click', () => { setWallpaper(b.dataset.wall); b.blur(); }));
  $('[data-wall-file]')?.addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f || !f.type.startsWith('image/')) return;
    const img = new Image(), src = URL.createObjectURL(f);
    img.onload = () => {                             // cover-crop to 1920x1080 so it fits the TV and the browser's storage
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080;
      const s = Math.max(1920 / img.width, 1080 / img.height), w = img.width * s, h = img.height * s;
      c.getContext('2d').drawImage(img, (1920 - w) / 2, (1080 - h) / 2, w, h);
      URL.revokeObjectURL(src);
      setWallpaper(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(src); toast("That file couldn't be read as an image"); };
    img.src = src;
  });
  applyWallpaper();
  function flashRemote(k) {
    const b = $(`.remote [data-key="${k}"]`);
    if (!b) return;
    b.classList.add('pressed');
    setTimeout(() => b.classList.remove('pressed'), 120);
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $('[data-toast]');
    t.textContent = msg;
    t.hidden = false;
    tv.classList.add('toasting');                     // the bottom hints make room
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 2200);
  }
  function hideToast() { $('[data-toast]').hidden = true; tv.classList.remove('toasting'); }

  // ---------------------------------------------------------------- scaling & fullscreen
  function fit() {
    const r = stage.getBoundingClientRect();
    const s = Math.min(r.width / 1920, r.height / 1080);
    // At 1:1 (TV app) use no transform at all: a scaled full-screen canvas is expensive to redraw on weak GPUs.
    tv.style.transform = Math.abs(s - 1) < 0.01 ? 'none' : `scale(${s})`;
    if (top() === 'dash') { glassEl.classList.remove('on'); applyFocus(); }   // re-measure the glass at the new scale
  }
  new ResizeObserver(fit).observe(stage);
  const fsBtn = $('#fullscreen');
  fsBtn.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (!stage.requestFullscreen) fsBtn.textContent = 'Fullscreen not supported here';
    else stage.requestFullscreen().catch(() => { fsBtn.textContent = 'Fullscreen blocked — try F11'; });
    fsBtn.blur();
  });
  document.addEventListener('fullscreenchange', () => {
    fsBtn.textContent = document.fullscreenElement ? '⤢ Exit fullscreen' : '⛶ Fullscreen preview';
    fit();
  });

  // ---------------------------------------------------------------- start
  // Called by the test app when it returns to the front (after another app): the installed apps may have changed.
  window.__mytResume = () => {
    okDown = false;                              // back from another app: no OK is being held
    if (!appsDirty) appsDirty = 'check';
    if (top() === 'dash' && drawerIndex(state.focus.dash) >= 0) { refreshGrid(); applyFocus(); }
    else if (TVAPP) buildGridSoon();
    if (top() === 'dash') { renderContinue(); applyFocus(); }   // the app just left is now the one to continue
    applyPrefs();                                // the box's 12/24-hour setting may have changed
  };
  // Called by the TV app when the Home button is pressed while the dashboard is in front: back to the main row.
  // 1.7: plays the glass "home" sound too (as Home, the dashboard now receives the Home press; as an app it never did).
  window.__mytGoHome = () => { if (!wakeDock()) home(); };   // Home with the dock hidden: just bring it back
  if (TVAPP) {                                   // TV app: the browser-only demo screens are never reachable; drop them
    $$('[data-screen="app"], [data-screen="player"]', tv).forEach(n => n.remove());
    // On the TV the drawer list is built after start-up, in idle time; unless a pinned app needs its art now.
    let cont = null; try { cont = localStorage.getItem(CONT_KEY); } catch {}
    if (pins.some(id => !APP[id]) || (cont && !APP[cont])) buildGrid(); else buildGridSoon();
  } else {
    buildGrid();
    $('[data-focus="settings:home"]')?.remove(); // the Home-screen switch only exists in the TV app
  }
  buildRow();
  applyPrefs();
  show();
  fit();
  armIdle();                                     // start the idle-dock timer
  if (TVAPP && TVAPP.ready) TVAPP.ready();       // tells the app the page is up (stands down its Home watchdog)
  setInterval(() => tick(false), 1000);

  localStorage.removeItem('mytContTweaks');      // left over from the Continue sliders, baked into style.css

  // Test hook (read-only): lets automated checks inspect state without changing it.
  window.__mockup = { get screen() { return top(); }, get focus() { return state.focus[top()]; },
    get stack() { return [...state.stack]; }, get player() { return { ...state.player }; }, get prefs() { return { ...prefs }; },
    get sounds() { return [...soundLog]; } };
  try { localStorage.removeItem('mytMockupTweaks'); localStorage.removeItem('mytTweakGroupsClosed'); } catch {}   // old slider values: now baked in
})();
