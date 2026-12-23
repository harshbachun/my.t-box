/* my.t Dashboard interactive mockup: plain JS, no dependencies, no network calls. */
(() => {
  'use strict';

  // ---------------------------------------------------------------- data
  // 2.0: the apps' real Android TV art, taken from the APKs installed on the box (assets/apps/).
  // A TV banner (320x180) fills the landscape card; an app with only a square icon gets it centred on the card.
  // Netflix: its N alone on black, a picture of your own (left out here).
  const bannerArt = src => `<div class="card art-banner"><img src="${src}" alt=""></div>`;
  const iconArt = src => `<div class="card art-icon"><img src="${src}" alt=""></div>`;
  const letterArt = name => `<div class="card art-icon"><span class="initial">${String(name).trim().charAt(0).toUpperCase()}</span></div>`;
  // No picture file (the public repo leaves the apps' logos out): show the file name's first letter, as the TV app does.
  document.addEventListener('error', e => {
    const m = e.target.tagName === 'IMG' && /assets\/apps\/(\w)/.exec(e.target.src);
    if (m) { e.target.parentElement.classList.replace('art-banner', 'art-icon'); e.target.outerHTML = `<span class="initial">${m[1].toUpperCase()}</span>`; }
  }, true);
  const APPS = [
    // my.t: Skiptv's own TV banner (res/drawable/itv.png, its android:banner), read from the box 2026-11-13.
    { id: 'myt', name: 'my.t Live TV', art: bannerArt('assets/apps/myt-card.png') },
    { id: 'youtube', name: 'YouTube', pkg: 'com.google.android.youtube.tv', art: bannerArt('assets/apps/youtube.png') },
    { id: 'netflix', name: 'Netflix', pkg: 'com.netflix.mediaclient', art: bannerArt('assets/apps/netflix-card.png') },
    { id: 'appletv', name: 'Apple TV', pkg: 'com.apple.atve.androidtv.appletv', art: bannerArt('assets/apps/appletv.png') },
  ];
  // Browser preview of the app drawer: the apps the box lists (2026-11-12), in the same A-Z order the TV uses.
  // On the TV the drawer is built live from the box instead (MytTv.listApps()).
  const DEMO_DRAWER = [
    { label: 'Apple TV', pkg: 'com.apple.atve.androidtv.appletv', art: bannerArt('assets/apps/appletv.png'), action: 'launch:appletv' },
    { label: 'Google Play Store', pkg: 'com.android.vending', art: bannerArt('assets/apps/playstore.webp'), action: 'demo:Google Play Store' },
    { label: 'Live Channels', pkg: 'com.google.android.tv', art: bannerArt('assets/apps/livechannels.png'), action: 'demo:Live Channels' },
    { label: 'my.t', pkg: 'com.skyworth.tvhomescreenchannels', art: bannerArt('assets/apps/myt-card.png'), action: 'launch:myt' },
    { label: 'Netflix', pkg: 'com.netflix.mediaclient', art: bannerArt('assets/apps/netflix-card.png'), action: 'launch:netflix' },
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
    // 2026-11-13 (from the CleanYourTV checklist): greeting name, stats line, wallpaper, frosted glass (on since 2026-12-23; then off by
    // default), reduced motion (back), tiles per row.
    { clockMode: 'system', sound: true, greet: true, greetName: 'Guest',
      stats: false, statCpu: true, statMem: true, statStorage: true,
      wall: 'default', frost: true, reducedMotion: false, cols: 4 },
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
      `<button class="focusable cardwrap" data-focus="dash:card:${esc(a.id)}" data-action="${esc(a.action)}" aria-label="${esc(a.name)}">${a.art}</button>`).join('');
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
        art: `<div class="card art-lib">${cico('library')}</div>` }];
    appsDirty = false;
    if (pins.some(id => !APP[id])) buildRow();       // pinned apps take their art from this list
    renderContinue();                                // so does the Continue button
    grid.innerHTML = gridItems.map((it, i) =>
      `<button class="tile" data-focus="dash:app:${i}" data-action="${esc(it.action)}">
         <span class="focusable cardwrap">${it.art}</span><span class="tile-label">${esc(it.label)}</span></button>`).join('')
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
  // What the left side of the page says about the focused setting (the same words are in the TV app's Dash.java)
  const INFO = {
    settings: {
      clock: 'Follow the box, or always show 24-hour or 12-hour time.',
      sound: 'Soft clicks when you move around and choose something.',
      greet: 'Shows your name in the greeting above the clock.',
      stats: 'Free memory, free storage and CPU under the clock.',
      wall: 'The picture behind everything. The colours of this page follow it.',
      frost: 'Blurs the wallpaper behind the row, buttons and menus.',
      motion: 'Things change at once instead of moving.',
      cols: 'More tiles in a row makes each tile smaller.',
      order: 'Pick up a card on the main row and move it.',
      home: 'The Home button opens this dashboard. Off brings Google TV back.',
      library: 'Every installed app. Put one back in All apps, or remove it.',
      system: 'Network, sound, accounts and everything else on the box.',
    },
    stats: {
      on: 'One small line under the clock. It refreshes only while the dashboard is on screen.',
      cpu: 'How busy the processor is.',
      mem: 'Memory that apps can still use.',
      storage: 'Space left for apps and their data.',
    },
  };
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
      if (a === 'settings') return ['dash:net', 'dash:ctl', null, below];
      if (a === 'ctl') return ['dash:settings', null, null, below];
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
      const sl = $('[data-settings-list]'), t = el.offsetTop - (el.matches(':nth-child(2)') ? 60 : 4), b = el.offsetTop + el.offsetHeight + (el.matches(':last-child') ? 20 : 64);   // 64: the next card peeks out
      if (t < sl.scrollTop) sl.scrollTop = t; else if (b > sl.scrollTop + sl.clientHeight) sl.scrollTop = b - sl.clientHeight;
      $('[data-more]').classList.toggle('on', sl.scrollTop + sl.clientHeight < sl.scrollHeight - 1);
    }
    if (INFO[scr]) $(`[data-info="${scr}"]`).textContent = INFO[scr][key.split(':')[1]] || '';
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
    glassEl.style.borderRadius = `${parseFloat(getComputedStyle(target).borderRadius) + pad}px`;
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
      case 'open-ctl': openCtl(); break;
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
      case 'toggle-wall': {                         // Le Morne -> Red glow -> Liquid blue (-> your upload, in the preview) -> ...
        const up = (() => { try { return localStorage.getItem(WALL_KEY + 'Upload'); } catch { return null; } })();
        const order = ['default', 'glow', 'blue', ...(up ? ['upload'] : [])];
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

  const WALL_NAMES = { default: 'Le Morne', glow: 'Red glow', blue: 'Liquid blue', upload: 'Your upload' };
  function applyPrefs() {
    $('[data-value="clock"]').textContent = prefs.clockMode === 'system' ? `Box setting (${use24() ? '24' : '12'}-hour)`
      : prefs.clockMode === '24' ? '24-hour' : '12-hour';
        const nHidden = Object.keys(hidden).length;
    $('[data-value="library"]').textContent = nHidden ? `${nHidden} removed from All apps` : 'Add or remove apps';
    const net = $('[data-net]');                      // network pill: the box's connection (TV), Ethernet in the preview
    if (net) {
      net.textContent = (TVAPP && TVAPP.networkLabel && TVAPP.networkLabel()) || 'Ethernet';
      $('[data-net-ico]').innerHTML = cico({ 'Wi-Fi': 'wifi', Offline: 'offline' }[net.textContent] || 'eth');
    }
    $('[data-value="greet"]').textContent = prefs.greet ? prefs.greetName : '';
    const shown = [prefs.statCpu && 'CPU', prefs.statMem && 'Memory', prefs.statStorage && 'Storage'].filter(Boolean);
    $('[data-value="stats"]').textContent = prefs.stats ? shown.join(', ') || 'Nothing chosen' : 'Off';
    const noCpu = !cpuSeen && statReads >= 3;
    $('[data-value="stat-cpu"]').textContent = noCpu ? 'Not available on this box' : '';
    const sw = { 'settings:sound': prefs.sound, 'settings:greet': prefs.greet, 'settings:frost': prefs.frost, 'settings:motion': prefs.reducedMotion,
      'settings:home': !!(TVAPP && TVAPP.homeEntryEnabled && TVAPP.homeEntryEnabled()),
      'stats:on': prefs.stats, 'stats:cpu': prefs.statCpu && !noCpu, 'stats:mem': prefs.statMem, 'stats:storage': prefs.statStorage };
    for (const k in sw) $(`[data-focus="${k}"]`)?.setAttribute('data-on', !!sw[k]);
    $('[data-value="wall"]').textContent = WALL_NAMES[prefs.wall] || WALL_NAMES.default;
    $('[data-value="cols"]').textContent = `${prefs.cols} per row`;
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
  // Every icon of the dashboard: Google Material Symbols, Rounded. Change them in icon-picker/choices.json, then run apply.py.
  const ICONS = {
    // MS begin (generated)
    ctl: 'M638-468 468-638q-6-6-8.5-13t-2.5-15q0-8 2.5-15t8.5-13l170-170q6-6 13-8.5t15-2.5q8 0 15 2.5t13 8.5l170 170q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L694-468q-6 6-13 8.5t-15 2.5q-8 0-15-2.5t-13-8.5Zm-518-92v-240q0-17 11.5-28.5T160-840h240q17 0 28.5 11.5T440-800v240q0 17-11.5 28.5T400-520H160q-17 0-28.5-11.5T120-560Zm400 400v-240q0-17 11.5-28.5T560-440h240q17 0 28.5 11.5T840-400v240q0 17-11.5 28.5T800-120H560q-17 0-28.5-11.5T520-160Zm-400 0v-240q0-17 11.5-28.5T160-440h240q17 0 28.5 11.5T440-400v240q0 17-11.5 28.5T400-120H160q-17 0-28.5-11.5T120-160Zm80-440h160v-160H200v160Zm467 48 113-113-113-113-113 113 113 113Zm-67 352h160v-160H600v160Zm-400 0h160v-160H200v160Zm160-400Zm194-65ZM360-360Zm240 0Z',   // widgets
    eth: 'M120-160v-120q0-33 23.5-56.5T200-360h40v-80q0-33 23.5-56.5T320-520h120v-80h-40q-33 0-56.5-23.5T320-680v-120q0-33 23.5-56.5T400-880h160q33 0 56.5 23.5T640-800v120q0 33-23.5 56.5T560-600h-40v80h120q33 0 56.5 23.5T720-440v80h40q33 0 56.5 23.5T840-280v120q0 33-23.5 56.5T760-80H600q-33 0-56.5-23.5T520-160v-120q0-33 23.5-56.5T600-360h40v-80H320v80h40q33 0 56.5 23.5T440-280v120q0 33-23.5 56.5T360-80H200q-33 0-56.5-23.5T120-160Zm280-520h160v-120H400v120ZM200-160h160v-120H200v120Zm400 0h160v-120H600v120ZM480-680ZM360-280Zm240 0Z',   // lan
    wifi: 'M409-149q-29-29-29-71t29-71q29-29 71-29t71 29q29 29 29 71t-29 71q-29 29-71 29t-71-29Zm213.5-387Q690-512 745-470q20 15 20.5 39.5T748-388q-17 17-42 17.5T661-384q-38-26-84-41t-97-15q-51 0-97 15t-84 41q-20 14-45 13t-42-18q-17-18-17-42.5t20-39.5q55-42 122.5-65.5T480-560q75 0 142.5 24Zm93-223Q826-718 914-643q20 17 21 42t-17 43q-17 17-42 17.5T831-556q-72-59-161.5-91.5T480-680q-100 0-189.5 32.5T129-556q-20 16-45 15.5T42-558q-18-18-17-43t21-42q88-75 198.5-116T480-800q125 0 235.5 41Z',   // wifi
    offline: 'M762-84 414-434q-31 7-59.5 19T301-386q-21 14-46.5 14.5T212-389q-18-18-16.5-43.5T217-473q23-17 48.5-31t52.5-26l-90-90q-26 14-50.5 29.5T130-557q-20 16-45.5 16T42-559q-18-18-17-43t21-41q22-18 45-34.5t49-30.5l-56-56q-11-11-11-28t11-28q11-11 28-11t28 11l679 679q12 12 12 28.5T819-84q-12 11-28.5 11.5T762-84Zm-353-65.5Q380-179 380-220q0-42 29-71t71-29q42 0 71 29t29 71q0 41-29 70.5T480-120q-42 0-71-29.5ZM753-395q-16 16-37.5 15.5T678-396l-10-10-10-10-96-96q-13-13-5-27t28-9q45 11 85.5 31t75.5 47q18 14 20.5 36.5T753-395Zm165-164q-17 18-42 18.5T831-556q-72-59-161.5-91.5T480-680q-21 0-40.5 1.5T400-674q-25 4-45-10.5T331-724q-4-25 11-45t40-24q24-4 48.5-5.5T480-800q125 0 235.5 41.5T914-644q20 17 21 42t-17 43Z',   // wifi_off
    vol: 'M760-481q0-83-44-151.5T598-735q-15-7-22-21.5t-2-29.5q6-16 21.5-23t31.5 0q97 43 155 131.5T840-481q0 108-58 196.5T627-153q-16 7-31.5 0T574-176q-5-15 2-29.5t22-21.5q74-34 118-102.5T760-481ZM280-360H160q-17 0-28.5-11.5T120-400v-160q0-17 11.5-28.5T160-600h120l132-132q19-19 43.5-8.5T480-703v446q0 27-24.5 37.5T412-228L280-360Zm380-120q0 42-19 79.5T591-339q-10 6-20.5.5T560-356v-250q0-12 10.5-17.5t20.5.5q31 25 50 63t19 80ZM400-606l-86 86H200v80h114l86 86v-252ZM300-480Z',   // volume_up
    mute: 'm720-424-76 76q-11 11-28 11t-28-11q-11-11-11-28t11-28l76-76-76-76q-11-11-11-28t11-28q11-11 28-11t28 11l76 76 76-76q11-11 28-11t28 11q11 11 11 28t-11 28l-76 76 76 76q11 11 11 28t-11 28q-11 11-28 11t-28-11l-76-76Zm-440 64H160q-17 0-28.5-11.5T120-400v-160q0-17 11.5-28.5T160-600h120l132-132q19-19 43.5-8.5T480-703v446q0 27-24.5 37.5T412-228L280-360Zm120-246-86 86H200v80h114l86 86v-252ZM300-480Z',   // no_sound
    bt: 'M440-137v-247L284-228q-11 11-28 11t-28-11q-11-11-11-28t11-28l196-196-196-196q-11-11-11-28t11-28q11-11 28-11t28 11l156 156v-247q0-18 12-29.5t28-11.5q8 0 15 3t13 9l172 172q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L536-480l144 144q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L508-108q-6 6-13 9t-15 3q-16 0-28-11.5T440-137Zm80-439 76-76-76-74v150Zm0 342 76-74-76-76v150Z',   // bluetooth
    bton: 'M157.5-437.5Q140-455 140-480t17.5-42.5Q175-540 200-540t42.5 17.5Q260-505 260-480t-17.5 42.5Q225-420 200-420t-42.5-17.5Zm560 0Q700-455 700-480t17.5-42.5Q735-540 760-540t42.5 17.5Q820-505 820-480t-17.5 42.5Q785-420 760-420t-42.5-17.5ZM440-137v-247L284-228q-11 11-28 11t-28-11q-11-11-11-28t11-28l196-196-196-196q-11-11-11-28t11-28q11-11 28-11t28 11l156 156v-247q0-18 12-29.5t28-11.5q8 0 15 3t13 9l172 172q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L536-480l144 144q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L508-108q-6 6-13 9t-15 3q-16 0-28-11.5T440-137Zm80-439 76-76-76-74v150Zm0 342 76-74-76-76v150Z',   // bluetooth_connected
    note: 'M287-167q-47-47-47-113t47-113q47-47 113-47 23 0 42.5 5.5T480-418v-382q0-17 11.5-28.5T520-840h160q17 0 28.5 11.5T720-800v80q0 17-11.5 28.5T680-680H560v400q0 66-47 113t-113 47q-66 0-113-47Z',   // music_note
    wall: 'M200-120q-33 0-56.5-23.5T120-200v-200q0-17 11.5-28.5T160-440q17 0 28.5 11.5T200-400v200h200q17 0 28.5 11.5T440-160q0 17-11.5 28.5T400-120H200Zm560 0H560q-17 0-28.5-11.5T520-160q0-17 11.5-28.5T560-200h200v-200q0-17 11.5-28.5T800-440q17 0 28.5 11.5T840-400v200q0 33-23.5 56.5T760-120ZM450-320l104-139q6-8 16-8t16 8l110 147q8 10 2 21t-18 11H280q-12 0-18-11t2-21l80-107q6-8 16-8t16 8l74 99ZM120-760q0-33 23.5-56.5T200-840h200q17 0 28.5 11.5T440-800q0 17-11.5 28.5T400-760H200v200q0 17-11.5 28.5T160-520q-17 0-28.5-11.5T120-560v-200Zm720 0v200q0 17-11.5 28.5T800-520q-17 0-28.5-11.5T760-560v-200H560q-17 0-28.5-11.5T520-800q0-17 11.5-28.5T560-840h200q33 0 56.5 23.5T840-760ZM577-577q-17-17-17-43t17-43q17-17 43-17t43 17q17 17 17 43t-17 43q-17 17-43 17t-43-17Z',   // wallpaper
    dash: 'M451.5-131.5Q440-143 440-160v-160q0-17 11.5-28.5T480-360q17 0 28.5 11.5T520-320v40h280q17 0 28.5 11.5T840-240q0 17-11.5 28.5T800-200H520v40q0 17-11.5 28.5T480-120q-17 0-28.5-11.5ZM160-200q-17 0-28.5-11.5T120-240q0-17 11.5-28.5T160-280h160q17 0 28.5 11.5T360-240q0 17-11.5 28.5T320-200H160Zm131.5-171.5Q280-383 280-400v-40H160q-17 0-28.5-11.5T120-480q0-17 11.5-28.5T160-520h120v-40q0-17 11.5-28.5T320-600q17 0 28.5 11.5T360-560v160q0 17-11.5 28.5T320-360q-17 0-28.5-11.5ZM480-440q-17 0-28.5-11.5T440-480q0-17 11.5-28.5T480-520h320q17 0 28.5 11.5T840-480q0 17-11.5 28.5T800-440H480Zm131.5-171.5Q600-623 600-640v-160q0-17 11.5-28.5T640-840q17 0 28.5 11.5T680-800v40h120q17 0 28.5 11.5T840-720q0 17-11.5 28.5T800-680H680v40q0 17-11.5 28.5T640-600q-17 0-28.5-11.5ZM160-680q-17 0-28.5-11.5T120-720q0-17 11.5-28.5T160-760h320q17 0 28.5 11.5T520-720q0 17-11.5 28.5T480-680H160Z',   // tune
    cpu: 'M360-400v-160q0-17 11.5-28.5T400-600h160q17 0 28.5 11.5T600-560v160q0 17-11.5 28.5T560-360H400q-17 0-28.5-11.5T360-400Zm80-40h80v-80h-80v80Zm-80 280v-40h-80q-33 0-56.5-23.5T200-280v-80h-40q-17 0-28.5-11.5T120-400q0-17 11.5-28.5T160-440h40v-80h-40q-17 0-28.5-11.5T120-560q0-17 11.5-28.5T160-600h40v-80q0-33 23.5-56.5T280-760h80v-40q0-17 11.5-28.5T400-840q17 0 28.5 11.5T440-800v40h80v-40q0-17 11.5-28.5T560-840q17 0 28.5 11.5T600-800v40h80q33 0 56.5 23.5T760-680v80h40q17 0 28.5 11.5T840-560q0 17-11.5 28.5T800-520h-40v80h40q17 0 28.5 11.5T840-400q0 17-11.5 28.5T800-360h-40v80q0 33-23.5 56.5T680-200h-80v40q0 17-11.5 28.5T560-120q-17 0-28.5-11.5T520-160v-40h-80v40q0 17-11.5 28.5T400-120q-17 0-28.5-11.5T360-160Zm320-120v-400H280v400h400ZM480-480Z',   // memory
    mem: 'M308.5-371.5Q320-383 320-400v-160q0-17-11.5-28.5T280-600q-17 0-28.5 11.5T240-560v160q0 17 11.5 28.5T280-360q17 0 28.5-11.5Zm200 0Q520-383 520-400v-160q0-17-11.5-28.5T480-600q-17 0-28.5 11.5T440-560v160q0 17 11.5 28.5T480-360q17 0 28.5-11.5Zm200 0Q720-383 720-400v-160q0-17-11.5-28.5T680-600q-17 0-28.5 11.5T640-560v160q0 17 11.5 28.5T680-360q17 0 28.5-11.5ZM160-280h640v-400H160v400Zm0 0v-400 400Zm0 80q-33 0-56.5-23.5T80-280v-400q0-33 23.5-56.5T160-760h40v-40q0-17 11.5-28.5T240-840q17 0 28.5 11.5T280-800v40h160v-40q0-17 11.5-28.5T480-840q17 0 28.5 11.5T520-800v40h160v-40q0-17 11.5-28.5T720-840q17 0 28.5 11.5T760-800v40h40q33 0 56.5 23.5T880-680v400q0 33-23.5 56.5T800-200h-40v40q0 17-11.5 28.5T720-120q-17 0-28.5-11.5T680-160v-40H520v40q0 17-11.5 28.5T480-120q-17 0-28.5-11.5T440-160v-40H280v40q0 17-11.5 28.5T240-120q-17 0-28.5-11.5T200-160v-40h-40Z',   // memory_alt
    storage: 'M480-120q-151 0-255.5-46.5T120-280v-400q0-66 105.5-113T480-840q149 0 254.5 47T840-680v400q0 67-104.5 113.5T480-120Zm0-479q89 0 179-25.5T760-679q-11-29-100.5-55T480-760q-91 0-178.5 25.5T200-679q14 30 101.5 55T480-599Zm0 199q42 0 81-4t74.5-11.5q35.5-7.5 67-18.5t57.5-25v-120q-26 14-57.5 25t-67 18.5Q600-528 561-524t-81 4q-42 0-82-4t-75.5-11.5Q287-543 256-554t-56-25v120q25 14 56 25t66.5 18.5Q358-408 398-404t82 4Zm0 200q46 0 93.5-7t87.5-18.5q40-11.5 67-26t32-29.5v-98q-26 14-57.5 25t-67 18.5Q600-328 561-324t-81 4q-42 0-82-4t-75.5-11.5Q287-343 256-354t-56-25v99q5 15 31.5 29t66.5 25.5q40 11.5 88 18.5t94 7Z',   // database
    open: 'M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h240q17 0 28.5 11.5T480-800q0 17-11.5 28.5T440-760H200v560h560v-240q0-17 11.5-28.5T800-480q17 0 28.5 11.5T840-440v240q0 33-23.5 56.5T760-120H200Zm560-584L416-360q-11 11-28 11t-28-11q-11-11-11-28t11-28l344-344H600q-17 0-28.5-11.5T560-800q0-17 11.5-28.5T600-840h200q17 0 28.5 11.5T840-800v200q0 17-11.5 28.5T800-560q-17 0-28.5-11.5T760-600v-104Z',   // open_in_new
    plus: 'M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v234q0 17-11.5 28.5T480-46q-17 0-28.5-11.5T440-86v-234H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280q-17 0-28.5-11.5T280-800q0-17 11.5-28.5T320-840h320q17 0 28.5 11.5T680-800q0 17-11.5 28.5T640-760ZM354-400h252l-46-46v-314H400v314l-46 46Zm126 0Z',   // keep
    minus: 'M560-760H400v87L290-783q-5-5-7.5-11t-2.5-12q0-13 9-23.5t24-10.5h327q17 0 28.5 11.5T680-800q0 16-14.5 22.5T640-760v240q0 17-11.5 28.5T600-480q-17 0-28.5-11.5T560-520v-240ZM440-80v-240H296q-25 0-40-17.5T241-377q0-11 4.5-22t14.5-21l60-60v-46L84-764q-11-11-11.5-27.5T84-820q11-11 28-11t28 11l679 679q12 12 11.5 28.5T818-84q-12 11-28 11.5T762-84L526-320h-6v240q0 17-11.5 28.5T480-40q-17 0-28.5-11.5T440-80Zm-86-320h92l-44-44-2-2-46 46Zm126-193Zm-78 149Z',   // keep_off
    swap: 'm233-320 75 75q11 11 11 27.5T308-189q-12 12-28.5 12T251-189L108-332q-6-6-8.5-13T97-360q0-8 2.5-15t8.5-13l144-144q12-12 28-11.5t28 12.5q11 12 11.5 28T308-475l-75 75h247q17 0 28.5 11.5T520-360q0 17-11.5 28.5T480-320H233Zm494-240H480q-17 0-28.5-11.5T440-600q0-17 11.5-28.5T480-640h247l-75-75q-11-11-11-27.5t11-28.5q12-12 28.5-12t28.5 12l143 143q6 6 8.5 13t2.5 15q0 8-2.5 15t-8.5 13L708-428q-12 12-28 11.5T652-429q-11-12-11.5-28t11.5-28l75-75Z',   // swap_horiz
    block: 'M607-627q29 29 42.5 66t9.5 76q0 15-11 25.5T622-449q-15 0-25.5-10.5T586-485q5-26-3-50t-25-41q-17-17-41-26t-51-4q-15 0-25.5-11T430-643q0-15 10.5-25.5T466-679q38-4 75 9.5t66 42.5Zm-127-93q-19 0-37 1.5t-36 5.5q-17 3-30.5-5T358-742q-5-16 3.5-31t24.5-18q23-5 46.5-7t47.5-2q137 0 250.5 72T904-534q4 8 6 16.5t2 17.5q0 9-1.5 17.5T905-466q-18 40-44.5 75T802-327q-12 11-28 9t-26-16q-10-14-8.5-30.5T753-392q24-23 44-50t35-58q-50-101-144.5-160.5T480-720Zm0 520q-134 0-245-72.5T60-463q-5-8-7.5-17.5T50-500q0-10 2-19t7-18q20-40 46.5-76.5T166-680l-83-84q-11-12-10.5-28.5T84-820q11-11 28-11t28 11l680 680q11 11 11.5 27.5T820-84q-11 11-28 11t-28-11L624-222q-35 11-71 16.5t-73 5.5ZM222-624q-29 26-53 57t-41 67q50 101 144.5 160.5T480-280q20 0 39-2.5t39-5.5l-36-38q-11 3-21 4.5t-21 1.5q-75 0-127.5-52.5T300-500q0-11 1.5-21t4.5-21l-84-82Zm319 93Zm-151 75Z',   // visibility_off
    info: 'M508.5-291.5Q520-303 520-320v-160q0-17-11.5-28.5T480-520q-17 0-28.5 11.5T440-480v160q0 17 11.5 28.5T480-280q17 0 28.5-11.5Zm0-320Q520-623 520-640t-11.5-28.5Q497-680 480-680t-28.5 11.5Q440-657 440-640t11.5 28.5Q463-600 480-600t28.5-11.5ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z',   // info
    library: 'M183.5-183.5Q160-207 160-240t23.5-56.5Q207-320 240-320t56.5 23.5Q320-273 320-240t-23.5 56.5Q273-160 240-160t-56.5-23.5Zm240 0Q400-207 400-240t23.5-56.5Q447-320 480-320t56.5 23.5Q560-273 560-240t-23.5 56.5Q513-160 480-160t-56.5-23.5Zm240 0Q640-207 640-240t23.5-56.5Q687-320 720-320t56.5 23.5Q800-273 800-240t-23.5 56.5Q753-160 720-160t-56.5-23.5Zm-480-240Q160-447 160-480t23.5-56.5Q207-560 240-560t56.5 23.5Q320-513 320-480t-23.5 56.5Q273-400 240-400t-56.5-23.5Zm240 0Q400-447 400-480t23.5-56.5Q447-560 480-560t56.5 23.5Q560-513 560-480t-23.5 56.5Q513-400 480-400t-56.5-23.5Zm240 0Q640-447 640-480t23.5-56.5Q687-560 720-560t56.5 23.5Q800-513 800-480t-23.5 56.5Q753-400 720-400t-56.5-23.5Zm-480-240Q160-687 160-720t23.5-56.5Q207-800 240-800t56.5 23.5Q320-753 320-720t-23.5 56.5Q273-640 240-640t-56.5-23.5Zm240 0Q400-687 400-720t23.5-56.5Q447-800 480-800t56.5 23.5Q560-753 560-720t-23.5 56.5Q513-640 480-640t-56.5-23.5Zm240 0Q640-687 640-720t23.5-56.5Q687-800 720-800t56.5 23.5Q800-753 800-720t-23.5 56.5Q753-640 720-640t-56.5-23.5Z',   // apps
    down: 'M465-363.5q-7-2.5-13-8.5L268-556q-11-11-11-28t11-28q11-11 28-11t28 11l156 156 156-156q11-11 28-11t28 11q11 11 11 28t-11 28L508-372q-6 6-13 8.5t-15 2.5q-8 0-15-2.5Z',   // keyboard_arrow_down
    clock: 'M513-492v-171q0-13-8.5-21.5T483-693q-13 0-21.5 8.5T453-663v183q0 6 2 11t6 10l144 149q9 10 22.5 9.5T650-310q9-9 9-22t-9-22L513-492ZM480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-82 31.5-155t86-127.5Q252-817 325-848.5T480-880q82 0 155 31.5t127.5 86Q817-708 848.5-635T880-480q0 82-31.5 155t-86 127.5Q708-143 635-111.5T480-80Zm0-400Zm0 340q140 0 240-100t100-240q0-140-100-240T480-820q-140 0-240 100T140-480q0 140 100 240t240 100Z',   // schedule
    greet: 'M690-40q-12 0-21-8.9-9-8.89-9-21.5 0-12.6 8.63-21.1 8.62-8.5 21.37-8.5 72 0 121-49.5T860-270q0-13 8.69-21.5t21-8.5q12.31 0 21.31 8.78 9 8.78 9 21.22 0 96-67.28 163T690-40ZM70-659q-12.44 0-21.22-9T40-689q0-95.85 67.28-163.43Q174.56-920 270-920q12.85 0 21.93 9 9.07 9 9.07 21.31 0 12.31-8.5 21T271-860q-70.54 0-120.77 49.5Q100-761 100-690q0 13.17-8.62 22.09Q82.75-659 70-659Zm691-93q0 12-9 21L497-476q-9 9-21.1 8.58-12.1-.41-20.9-9.58-9-8.8-9-20.9 0-12.1 9-21.1l255-254q9-9 21-9t21 9q9 9 9 21Zm76 131.84q0 12.16-9 21.16L601-372q-9 9-21 8.5t-21-9.11q-9-9.39-9-21.39t9-21l226-226q9.07-9 21.53-9 12.47 0 21.47 8.84 9 8.84 9 21ZM195-199q-91-91-91.5-218T194-635l101-101q9-9 21-9t21 9l21 21q12 12 19.5 28t8.5 30l163-164q9.07-9 21.53-9 12.47 0 21.47 9.05 9 9.06 9 21.5 0 12.45-9 21.45L389-575l-65 65 26 26q42 42 40.5 100.5t-43.6 100.6l-.9.9q-9 9-21 8.5t-21-9.11q-9-9.39-9-21.49 0-12.1 9-20.9l1-1q25-25 25.5-58.5T307-442l-47-47q-9-9.07-9-21.53 0-12.47 9-21.47l56-55q17-17 17-42.5T316-672l-80 80q-73 73-72.5 175T237-242q74 74 177 75.5T590-238l241-241q9.07-9 21.53-9 12.47 0 21.47 8.84 9 8.84 9 21T874-437L633-196q-91 91-219 89.5T195-199Zm217-217Z',   // waving_hand
    stats: 'M128.5-128.63Q120-137.25 120-150v-46q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v46q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Zm165 0Q285-137.25 285-150v-206q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v206q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Zm165 0Q450-137.25 450-150v-146q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v146q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Zm165 0Q615-137.25 615-150v-246q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v246q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63Zm165 0Q780-137.25 780-150v-366q0-12.75 8.68-21.38 8.67-8.62 21.5-8.62 12.82 0 21.32 8.62 8.5 8.63 8.5 21.38v366q0 12.75-8.68 21.37-8.67 8.63-21.5 8.63-12.82 0-21.32-8.63ZM559.5-499q-11.5 0-22.46-4.7-10.97-4.69-20.04-13.3L400-634 172-407q-9.07 9-21.53 8.5-12.47-.5-21.34-9.5-8.13-9-8.63-21t8.5-21l229-227q9.07-8.87 20.04-12.93Q389-694 400-694t22.34 4.07Q433.68-685.87 442-677l118 118 229-229q9-9 21-9t20.87 9q8.13 9 8.63 21t-8.5 21L602-517q-8 9-19.5 13.5t-23 4.5Z',   // monitoring
    frost: 'M106-387q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm0-156q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm107 330q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-162q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-156q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-162q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm150.5 329.5Q348-379 348-402t15.5-38.5Q379-456 402-456t38.5 15.5Q456-425 456-402t-15.5 38.5Q425-348 402-348t-38.5-15.5Zm0-156Q348-535 348-558t15.5-38.5Q379-612 402-612t38.5 15.5Q456-581 456-558t-15.5 38.5Q425-504 402-504t-38.5-15.5ZM375-213q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-480q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm12 587q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm0-718q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm132.5 460.5Q504-379 504-402t15.5-38.5Q535-456 558-456t38.5 15.5Q612-425 612-402t-15.5 38.5Q581-348 558-348t-38.5-15.5Zm0-156Q504-535 504-558t15.5-38.5Q535-612 558-612t38.5 15.5Q612-581 612-558t-15.5 38.5Q581-504 558-504t-38.5-15.5ZM531-213q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-480q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm18 587q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm-6-718q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm150 611q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-162q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-156q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm0-162q-11-11-11-27t11-27q11-11 27-11t27 11q11 11 11 27t-11 27q-11 11-27 11t-27-11Zm131 306q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Zm0-156q-6-6-6-15t6-15q6-6 15-6t15 6q6 6 6 15t-6 15q-6 6-15 6t-15-6Z',   // blur_on
    motion: 'M354-80q-56 0-106-20.5T159-160q-38-38-58.5-87.5T80-354q0-80 41.5-146T232-598q20-42 53-75t77-55q32-71 97.5-111.5T607-880q56 0 105.5 20.5T800-800q38 39 59 88t21 105q0 84-38.5 146.5T728-362q-20 44-52.5 76.5T598-232q-32 71-97.5 111.5T354-80Zm0-60q45 0 86.5-19.5T508-211q-63 7-120.5-12.5T286-286q-44-43-63-101t-12-121q-33 26-52 67.5T140-354q0 45 16 84t46 68q30 29 68.5 45.5T354-140Zm126-127q45 0 86-19t69-52q-63 7-120-13.5T415-416q-44-45-64-102.5T339-639q-40 38-56 73.5T267-480q0 44 16 83t46 69q29 29 68 45t83 16Zm131-129q17 0 34.5-3.5T683-411q21-59 7-116.5T631-630q-42-42-105.5-57T408-683q-5 17-7.5 35t-2.5 41q0 42 16 81t46 70q30 32 69 46t82 14Zm143-54q34-29 50-67t16-90q0-43-16-81.5T758-757q-31-31-69.5-47T607-820q-49 0-89 16.5T446-752q63-7 122 13.5T673-673q46 45 67 102.5T754-450ZM609-608Z',   // animation
    cols: 'M180-510q-24.75 0-42.37-17.63Q120-545.25 120-570v-210q0-24.75 17.63-42.38Q155.25-840 180-840h210q24.75 0 42.38 17.62Q450-804.75 450-780v210q0 24.75-17.62 42.37Q414.75-510 390-510H180Zm0 390q-24.75 0-42.37-17.63Q120-155.25 120-180v-210q0-24.75 17.63-42.38Q155.25-450 180-450h210q24.75 0 42.38 17.62Q450-414.75 450-390v210q0 24.75-17.62 42.37Q414.75-120 390-120H180Zm390-390q-24.75 0-42.37-17.63Q510-545.25 510-570v-210q0-24.75 17.63-42.38Q545.25-840 570-840h210q24.75 0 42.38 17.62Q840-804.75 840-780v210q0 24.75-17.62 42.37Q804.75-510 780-510H570Zm0 390q-24.75 0-42.37-17.63Q510-155.25 510-180v-210q0-24.75 17.63-42.38Q545.25-450 570-450h210q24.75 0 42.38 17.62Q840-414.75 840-390v210q0 24.75-17.62 42.37Q804.75-120 780-120H570ZM180-570h210v-210H180v210Zm390 0h210v-210H570v210Zm0 390h210v-210H570v210Zm-390 0h210v-210H180v210Zm390-390Zm0 180Zm-180 0Zm0-180Z',   // grid_view
    home: 'M220-180h150v-220q0-12.75 8.63-21.38Q387.25-430 400-430h160q12.75 0 21.38 8.62Q590-412.75 590-400v220h150v-390L480-765 220-570v390Zm-60 0v-390q0-14.25 6.38-27 6.37-12.75 17.62-21l260-195q15.68-12 35.84-12Q500-825 516-813l260 195q11.25 8.25 17.63 21 6.37 12.75 6.37 27v390q0 24.75-17.62 42.37Q764.75-120 740-120H560q-12.75 0-21.37-8.63Q530-137.25 530-150v-220H430v220q0 12.75-8.62 21.37Q412.75-120 400-120H220q-24.75 0-42.37-17.63Q160-155.25 160-180Zm320-293Z',   // home
    system: 'M421-80q-14 0-25-9t-13-23l-15-94q-19-7-40-19t-37-25l-86 40q-14 6-28 1.5T155-226L97-330q-8-13-4.5-27t15.5-23l80-59q-2-9-2.5-20.5T185-480q0-9 .5-20.5T188-521l-80-59q-12-9-15.5-23t4.5-27l58-104q8-13 22-17.5t28 1.5l86 40q16-13 37-25t40-18l15-95q2-14 13-23t25-9h118q14 0 25 9t13 23l15 94q19 7 40.5 18.5T669-710l86-40q14-6 27.5-1.5T804-734l59 104q8 13 4.5 27.5T852-580l-80 57q2 10 2.5 21.5t.5 21.5q0 10-.5 21t-2.5 21l80 58q12 8 15.5 22.5T863-330l-58 104q-8 13-22 17.5t-28-1.5l-86-40q-16 13-36.5 25.5T592-206l-15 94q-2 14-13 23t-25 9H421Zm15-60h88l14-112q33-8 62.5-25t53.5-41l106 46 40-72-94-69q4-17 6.5-33.5T715-480q0-17-2-33.5t-7-33.5l94-69-40-72-106 46q-23-26-52-43.5T538-708l-14-112h-88l-14 112q-34 7-63.5 24T306-642l-106-46-40 72 94 69q-4 17-6.5 33.5T245-480q0 17 2.5 33.5T254-413l-94 69 40 72 106-46q24 24 53.5 41t62.5 25l14 112Zm44-210q54 0 92-38t38-92q0-54-38-92t-92-38q-54 0-92 38t-38 92q0 54 38 92t92 38Zm0-130Z',   // settings
    show: 'M600.5-379.62q49.5-49.62 49.5-120.5T600.38-620.5Q550.76-670 479.88-670T359.5-620.38Q310-570.76 310-499.88t49.62 120.38q49.62 49.5 120.5 49.5t120.38-49.62Zm-200-41.12q-32.5-32.73-32.5-79.5 0-46.76 32.74-79.26 32.73-32.5 79.5-32.5 46.76 0 79.26 32.74 32.5 32.73 32.5 79.5 0 46.76-32.74 79.26-32.73 32.5-79.5 32.5-46.76 0-79.26-32.74ZM234.5-276Q124-352 57-470q-4-7.13-6-14.65-2-7.52-2-15.43 0-7.92 2-15.38 2-7.47 6-14.54 67-118 177.5-194T480-800q135 0 245.5 76T903-530q4 7.12 6 14.65 2 7.52 2 15.43 0 7.92-2 15.38-2 7.47-6 14.54-67 118-177.5 194T480-200q-135 0-245.5-76ZM480-500Zm222.5 174.5Q804-391 857-500q-53-109-154.33-174.5Q601.34-740 480.17-740T257.5-674.5Q156-609 102-500q54 109 155.33 174.5Q358.66-260 479.83-260t222.67-65.5Z',   // visibility
    check: 'm378-332 363-363q9-9 21.5-9t21.5 9q9 9 9 21.5t-9 21.5L399-267q-9 9-21 9t-21-9L175-449q-9-9-8.5-21.5T176-492q9-9 21.5-9t21.5 9l159 160Z',   // check
    next: 'M530-481 353-658q-9-9-8.5-21t9.5-21q9-9 21.5-9t21.5 9l198 198q5 5 7 10t2 11q0 6-2 11t-7 10L396-261q-9 9-21 8.5t-21-9.5q-9-9-9-21.5t9-21.5l176-176Z',   // chevron_right
    // MS end
  };
  const cico = k => `<svg class="ico" viewBox="0 -960 960 960" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;
  const icon = k => `<i class="sico">${cico(k)}</i>`;
  $$('[data-ico]').forEach(el => { el.innerHTML = cico(el.dataset.ico); });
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
  let actx = null, master = null, noiseBuf = null, lastRepeatAt = -1, holding = false;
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
  function glassNote(ac, t, f, a, d, from, g) {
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
      glassNote(ac, t, f, a, d, v.from || 1.04, v.g || 0.01);                              // glass body
      if (v.p) glassNote(ac, t, Math.min(f * 2.76, 20000), a * v.p, d * 0.55, v.from || 1.04, v.g || 0.01); // shimmer
    });
  }
  const moved = () => play(holding ? 'hold' : 'move');
  const blocked = () => { if (!holding) play('edge'); };  // one knock per press, silent while held

  // ---------------------------------------------------------------- context menu (hold OK on an app)
  // OK on an app card or All apps tile now acts on release: a short press opens the app as before, holding it for
  // the hold time (Design tweak, default 500 ms) opens this menu instead. Back closes it.
  const ctxEl = $('[data-ctx]');
  // Hold OK works on app cards/tiles (app menu) and on the Settings pill (dashboard settings, as in CleanYourTV).
  const canMenu = () => top() === 'dash' && /^dash:(card:|app:|settings$)/.test(state.focus.dash) && !state.ctl && !state.menu && !state.moving;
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
    const items = [{ icon: 'open', label: 'Open', run: () => activate(t.action) }];
    if (t.id !== 'myt') items.push(pinned
      ? { icon: 'minus', label: 'Remove from main row', run: () => unpin(t) }
      : { icon: 'plus', label: 'Add to main row', run: () => pin(t) });
    if (t.kind === 'card' && t.id !== 'myt' && rowItems.length > 2)
      items.push({ icon: 'swap', label: 'Move', run: () => startMove(t) });
    if (t.kind === 'app') items.push({ icon: 'block', label: 'Remove from All apps', run: () => hide(t) });
    items.push({ icon: 'info', label: 'App info', run: () => appInfo(t) });
    state.menu = { t, items, sel: 0 };
    $('[data-ctx-art]', ctxEl).innerHTML = t.art;
    $('[data-ctx-name]', ctxEl).textContent = t.name;
    $('[data-ctx-list]', ctxEl).innerHTML = items.map((it, i) =>
      `<button class="ctx-item" data-ctx-i="${i}"><i>${cico(it.icon)}</i>${esc(it.label)}</button>`).join('');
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
         <span class="focusable cardwrap">${it.art}</span><span class="tile-label">${esc(it.label)}</span>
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
  // ---------------------------------------------------------------- control center
  // Glass tiles over the blurred home screen. Two columns; "wide" tiles fill a row. The TV app reads the real
  // volume, connection and speaker; the preview plays them.
  const ctlEl = $('[data-ctl]'), vol = { now: 9, max: 15, mute: false };
  $('[data-ctl-btn]').innerHTML = cico('ctl');
  const CTL = [
    { id: 'volume', wide: true, name: 'Volume', icon: () => vol.mute || !vol.now ? 'mute' : 'vol', cls: () => vol.mute ? 'muted' : 'on',
      sub: () => vol.mute ? 'Muted' : `${Math.round(vol.now / vol.max * 100)} %`, bar: () => vol.now / vol.max,
      ok: () => { vol.mute = !vol.mute; play(vol.mute ? 'toggleOff' : 'toggleOn'); } },
    { id: 'net', name: 'Ethernet', icon: () => 'eth', cls: () => 'blue', sub: () => 'Connected', ok: () => activate('open-network') },
    { id: 'bt', name: 'Bluetooth', icon: () => 'bt', cls: () => '', sub: () => 'No speaker',
      ok: () => { play('select'); toast("On the TV this opens the box's Bluetooth settings"); } },
    { id: 'sound', name: 'Key sounds', icon: () => 'note', cls: () => prefs.sound ? 'on' : '', sub: () => prefs.sound ? 'On' : 'Off', ok: () => activate('toggle-sound') },
    { id: 'wall', name: 'Wallpaper', icon: () => 'wall', cls: () => 'on', sub: () => $('[data-value="wall"]').textContent, ok: () => activate('toggle-wall') },
    { id: 'dash', wide: true, name: 'Dashboard settings', icon: () => 'dash', cls: () => '', sub: () => 'Clock, greeting, tiles and more',
      ok: () => { closeCtl(false); play('select'); state.focus.settings = 'settings:clock'; $('[data-settings-list]').scrollTop = 0; push('settings'); } },
  ];
  // Rows of tile numbers: up/down keep the column, left/right stay in the row (on Volume they change it).
  const CTL_ROWS = CTL.reduce((r, t, i) => { const l = r[r.length - 1]; if (t.wide || !l || l.length > 1 || CTL[l[0]].wide) r.push([i]); else l.push(i); return r; }, []);
  function openCtl() {
    state.ctl = { sel: 0, col: 0 };
    play('select'); renderCtl(); ctlEl.classList.add('on');
  }
  function closeCtl(sound) {
    if (!state.ctl) return;
    state.ctl = null; ctlEl.classList.remove('on');
    if (sound) play('back');
    applyFocus();
  }
  function renderCtl() {
    $('[data-ctl-panel]').innerHTML === '' && ($('[data-ctl-panel]').innerHTML = CTL.map((t, i) =>
      `<div class="ctile" data-ctl-i="${i}"><div class="ctile-ico"></div><div class="ctile-txt"><b></b><span></span></div>${t.bar ? '<div class="ctile-bar"><i></i></div>' : ''}</div>`).join(''));
    $$('.ctile', ctlEl).forEach((el, i) => {
      const t = CTL[i];
      el.className = `ctile ${t.wide ? 'wide ' : ''}${t.cls()}${state.ctl && state.ctl.sel === i ? ' focused' : ''}`;
      $('.ctile-ico', el).innerHTML = cico(t.icon());
      $('b', el).textContent = t.name; $('.ctile-txt span', el).textContent = t.sub();
      if (t.bar) $('.ctile-bar i', el).style.width = `${t.bar() * 100}%`;
    });
  }
  function ctlVolume(by) {
    const n = Math.max(0, Math.min(vol.max, vol.now + by));
    if (n === vol.now && !vol.mute) return blocked();
    vol.now = n; vol.mute = false; moved(); renderCtl();
  }
  function ctlKey(k) {
    const c = state.ctl, t = CTL[c.sel];
    if (k === 'back') return closeCtl(true);
    if (k === 'ok') { t.ok(); if (state.ctl) renderCtl(); return; }
    if (t.id === 'volume' && (k === 'left' || k === 'right')) return ctlVolume(k === 'right' ? 1 : -1);
    const r = CTL_ROWS.findIndex(x => x.includes(c.sel)), line = CTL_ROWS[r];
    let to;
    if (k === 'left' || k === 'right') { to = line[line.indexOf(c.sel) + (k === 'left' ? -1 : 1)]; if (to !== undefined) c.col = line.indexOf(to); }
    else { const n = CTL_ROWS[r + (k === 'up' ? -1 : 1)]; to = n && n[Math.min(c.col, n.length - 1)]; }
    if (to === undefined) return blocked();
    c.sel = to; moved(); renderCtl();
  }

  let idleTimer = 0, dockHidden = false;
  const cssNum = (v, d) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(v)) || d;
  const armIdle = () => { clearTimeout(idleTimer); idleTimer = setTimeout(hideDock, cssNum('--idle-s', 5) * 1000); };
  function hideDock() {
    if (top() !== 'dash' || drawerIndex(state.focus.dash) >= 0 || state.ctl || state.menu || state.moving || okHold) { armIdle(); return; }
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
    if (state.ctl && (k === 'volup' || k === 'voldown')) return ctlVolume(k === 'volup' ? 1 : -1);   // as the box would
    if (k in BOX_KEYS) return toast(`${BOX_KEYS[k]}: handled by the box, not the dashboard`);
    if (state.ctl) {                                // so does the control center
      if (k !== 'home' && k !== 'myt') return ctlKey(k);
      closeCtl(false);
    }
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
    if (state.ctl) {                                      // control center: click a tile, or beside them to close
      const ti = e.target.closest('[data-ctl-i]');
      if (ti) { state.ctl.sel = +ti.dataset.ctlI; renderCtl(); ctlKey('ok'); } else closeCtl(true);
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

  // Wallpaper (Dashboard settings > Wallpaper; the side panel in the preview): the Le Morne photo, the red glow (no image),
  // Liquid blue, or an image uploaded in the preview (kept in this browser).
  const WALL_KEY = 'mytWallpaper';
  const WALLS = { default: 'assets/backgrounds/le-morne.jpg', blue: TVAPP ? 'assets/backgrounds/liquid-blue-tv.jpg' : 'assets/backgrounds/liquid-blue.webp' };
  // Wallpaper controls, kept per picture. [key, name, min, max, step, unit]. The TV gets the result ready-made in the picture.
  const WALL_CTL = [['zoom', 'Zoom', 1, 3, .02, '×'], ['x', 'Move left / right', 0, 100, 1, '%'], ['y', 'Move up / down', 0, 100, 1, '%'], ['dim', 'Darken', 0, .8, .01, ''],
    ['contrast', 'Contrast', .5, 1.5, .01, ''], ['colour', 'Colour', 0, 2, .02, ''], ['blur', 'Blur', 0, 40, 1, 'px'], ['top', 'Shade at the top', 0, 1, .02, ''], ['bottom', 'Shade at the bottom', 0, 1, .02, '']];
  const WALL_START = { zoom: 1, x: 50, y: 50, dim: .35, contrast: 1, colour: 1, blur: 0, top: 0, bottom: 0 };
  const WALL_OWN = { default: { y: 34, dim: .22, top: .58, bottom: .46 } };
  const wallAdj = safeParse(localStorage.getItem('mytWallAdj'));
  const adjOf = v => ({ ...WALL_START, ...WALL_OWN[v], ...wallAdj[v] });
  const wallFilter = a => `contrast(${a.contrast}) saturate(${a.colour})`;
  // Where the picture goes on a w x h screen: it always covers it; zoom and the two positions choose the part you see.
  function wallBox(img, a, w, h) {
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * a.zoom, W = img.naturalWidth * k, H = img.naturalHeight * k;
    return [(w - W) * a.x / 100, (h - H) * a.y / 100, W, H];
  }
  const wallEl = $('[data-wallpaper]');
  // ---- The settings page's colours: Material 3 "dynamic colour", as Tone.java does it in the TV app.
  // One main hue from the picture; tones (0 black - 100 white, CIE L*) are fixed, so text stays readable on any wallpaper.
  const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const gam = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
  function oklab(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b),
      s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  }
  function mainHue(px) {                             // RGBA pixels -> hue in radians, or null for a grey picture
    const bin = new Float64Array(36), A = new Float64Array(36), B = new Float64Array(36);
    let all = 0;
    for (let i = 0; i < px.length; i += 4) {
      const [, a, b] = oklab(px[i], px[i + 1], px[i + 2]), c = Math.hypot(a, b);
      all += c;
      if (c < .02) continue;
      const k = Math.min(35, Math.floor((Math.atan2(b, a) / Math.PI + 1) * 18));
      bin[k] += c; A[k] += a; B[k] += b;
    }
    if (all / (px.length / 4) < .008) return null;
    let best = 0, top = -1;
    const near = (x, k) => x[(k + 35) % 36] + x[k] + x[(k + 1) % 36];
    for (let k = 0; k < 36; k++) if (near(bin, k) > top) { top = near(bin, k); best = k; }
    return Math.atan2(near(B, best), near(A, best));
  }
  function tone(t, hue, c) {                         // the colour of this tone; chroma gives way where the screen can't show it
    const y = t > 8 ? ((t + 16) / 116) ** 3 : t / 903.3;
    for (;; c = c < .004 ? 0 : c * .94) {
      const a = c * Math.cos(hue), b = c * Math.sin(hue);
      let lo = 0, hi = 1, rgb;
      for (let i = 0; i < 18; i++) {
        const L = (lo + hi) / 2, l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
        rgb = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
        if (.2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2] < y) lo = L; else hi = L;
      }
      if (c === 0 || rgb.every(v => v > -.0005 && v < 1.0005)) return `rgb(${rgb.map(v => gam(Math.min(1, Math.max(0, v)))).join(' ')})`;
    }
  }
  let hueNow = null;
  function palette() {
    const k = hueNow === null ? 0 : 1, h = hueNow || 0;
    const P = .115 * k, S = .045 * k, N = .02 * k, V = .028 * k;
    const roles = { primary: [80, P], 'on-primary': [20, P], 'secondary-container': [30, S], 'on-secondary-container': [90, S], surface: [6, N],
      card: [17, N], track: [24, N], 'on-surface': [92, N / 2], 'on-surface-variant': [80, V], outline: [60, V] };
    for (const r in roles) tv.style.setProperty('--m3-' + r, tone(roles[r][0], h, roles[r][1]));
  }
  let wallNow = 'glow', wallImg = null, wallRun = 0;
  function showWall() {                              // the current picture with its adjustments, and the settings page's colours from it
    if (!wallImg) { hueNow = mainHue([176, 16, 26, 255]); return palette(); }    // Red glow has no picture: its own red
    const a = adjOf(wallNow), [x, y, w, h] = wallBox(wallImg, a, 1920, 1080), out = a.blur ? -3 * a.blur : 0;   // a blurred picture reaches past the edges
    wallEl.style.inset = `${out}px`;
    wallEl.style.backgroundSize = `${w}px ${h}px`;
    wallEl.style.backgroundPosition = `${x - out}px ${y - out}px`;
    tv.style.setProperty('--wall-filter', wallFilter(a) + (a.blur ? ` blur(${a.blur}px)` : ''));
    for (const k of ['dim', 'top', 'bottom']) tv.style.setProperty('--wall-' + k, a[k]);
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 48; c.height = 27; g.imageSmoothingQuality = 'high'; g.filter = wallFilter(a);
    g.drawImage(wallImg, ...wallBox(wallImg, a, 48, 27));
    try { hueNow = mainHue(g.getImageData(0, 0, 48, 27).data); } catch { hueNow = -1.7; }
    palette();
  }
  function loadWall(v, url) {
    const run = ++wallRun;
    wallNow = v;
    drawWallCtl();
    if (!url) { wallImg = null; return showWall(); }
    const img = new Image();
    img.onload = () => { if (run === wallRun) { wallImg = img; showWall(); } };
    img.src = url;
  }
  function drawWallCtl() {
    const box = $('[data-wall-sliders]');
    if (!box) return;
    box.innerHTML = '';
    const glow = wallNow === 'glow', a = adjOf(wallNow);
    $('[data-wall-note]').textContent = glow ? 'Red glow is drawn, not a picture: nothing to adjust.' : 'Kept for each picture, in this browser. Say "bake it in" when you like it.';
    $('[data-wall-copy]').hidden = $('[data-wall-reset]').hidden = glow;
    if (glow) return;
    for (const [k, name, min, max, step, unit] of WALL_CTL) {
      const l = document.createElement('label'); l.className = 'ctl-slider';
      l.innerHTML = `<span>${name}</span><span>${a[k]}${unit}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${a[k]}" data-adj="${k}">`;
      l.lastChild.addEventListener('input', e => {
        (wallAdj[wallNow] ||= {})[k] = +e.target.value;
        l.children[1].textContent = e.target.value + unit;
        localStorage.setItem('mytWallAdj', JSON.stringify(wallAdj));
        showWall();
      });
      box.append(l);
    }
  }
  $('[data-wall-reset]')?.addEventListener('click', () => { delete wallAdj[wallNow]; localStorage.setItem('mytWallAdj', JSON.stringify(wallAdj)); drawWallCtl(); showWall(); });
  $('[data-wall-copy]')?.addEventListener('click', () => {
    const t = `Wallpaper ${wallNow}: ${JSON.stringify(adjOf(wallNow))}`;
    navigator.clipboard.writeText(t).then(() => toast('Values copied'), () => toast(t));
  });
  palette();
  function applyWallpaper() {
    let upload = null;
    try { upload = localStorage.getItem(WALL_KEY + 'Upload'); } catch {}
    const v = prefs.wall === 'upload' && !upload ? 'default' : prefs.wall;
    const url = v === 'glow' ? '' : v === 'upload' ? upload : WALLS[v] || WALLS.default;
    tv.classList.toggle('has-wall', !!url);
    tv.classList.toggle('wall-predimmed', !!TVAPP && v === 'blue');
    wallEl.style.backgroundImage = url ? `url("${url}")` : '';
    loadWall(v, url);
    const name = $('[data-wall-name]');
    if (name) name.textContent = `· ${WALL_NAMES[v]}`;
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
    img.onload = () => {                             // no larger than the TV needs, but uncropped: the controls choose the part you see
      const c = document.createElement('canvas'), k = Math.min(1, Math.max(1920 / img.width, 1080 / img.height));
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      delete wallAdj.upload; localStorage.setItem('mytWallAdj', JSON.stringify(wallAdj));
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

  localStorage.removeItem('mytRowDown');   // that slider was baked in on 2026-12-23: 30 px, bottom: 126px in style.css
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
