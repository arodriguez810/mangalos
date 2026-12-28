/*
 * La pantalla del lanzador (docs/DISTRIBUCION.md). Mira el manifiesto publicado, decide que paquetes faltan (los que
 * tienen algun objeto que no esta en el disco), los baja de tres en tres con reintentos (lo pesado lo hace Rust:
 * `download_pack`, `extract_pack`), deja instalado el manifiesto y abre el juego en `game://`.
 *
 * Lo primero, la primera vez, es elegir el idioma (14-dic): decide los textos del lanzador, el idioma con el que se abre
 * el juego (`?lang=`) y el doblaje que se baja (solo hay voces en espanol, ingles y dominicano; en los demas idiomas no
 * se baja ninguno). Una version nueva del juego se pide actualizar antes de jugar, y un lanzador nuevo tambien
 * (`downloads.json` de la web dice cual es el ultimo). El lanzador se pone al dia aqui mismo (27-dic: "no que lo tengan que
 * descargar de nuevo"): `update_launcher` de Rust lo baja, lo instala y lo vuelve a abrir. Solo si falla se ofrece bajarlo.
 *
 * El idioma lo comparte con el juego (27-dic): manda el ultimo elegido, aqui o dentro del juego (`get_settings`,
 * `set_language` de Rust). El fondo, con el jugador y su equipo, es de `scene.js`.
 *
 * Sin red: si ya hay algo instalado se juega con eso; si no, se explica que la primera vez hace falta internet.
 * En el movil es lo mismo: la app se baja de la tienda y el resto, al abrirla.
 */
(() => {
  const tauri = window.__TAURI__;
  const invoke = (cmd, args) => tauri.core.invoke(cmd, args);
  const config = window.LAUNCHER_CONFIG;
  const LANGS = window.LAUNCHER_LANGUAGES;
  const DUBBED = ['es', 'en', 'es-do'];
  const $ = (id) => document.getElementById(id);
  const scene = window.LauncherScene;

  // --- Idioma ----------------------------------------------------------------------
  const LANG_KEY = 'launcher.lang';
  const storedLang = () => {
    const value = localStorage.getItem(LANG_KEY);
    return LANGS.some(([code]) => code === value) ? value : null;
  };
  const guessLang = () => {
    const wanted = (navigator.language || 'es').toLowerCase();
    if (wanted === 'es-do') return 'es-do';
    const short = wanted.slice(0, 2);
    return window.LAUNCHER_TEXTS[short] ? short : 'en';
  };
  /** El elegido la ultima vez, aqui o dentro del juego; null la primera vez. */
  let chosen = storedLang();
  let lang = chosen ?? guessLang();
  let texts = window.LAUNCHER_TEXTS[lang];
  const t = (key, vars = {}) => (texts[key] ?? window.LAUNCHER_TEXTS.es[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
  const langName = (code) => LANGS.find(([each]) => each === code)?.[1] ?? code;

  const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
  const mb = (bytes) => (bytes / 1048576).toFixed(bytes > 100 * 1048576 ? 0 : 1);
  const clock = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '…';
    const m = Math.floor(seconds / 60);
    return m > 0 ? `${m} min` : `${Math.ceil(seconds)} s`;
  };

  const useLang = (code) => {
    lang = code;
    texts = window.LAUNCHER_TEXTS[code] ?? window.LAUNCHER_TEXTS.en;
  };
  const setLang = (code) => {
    useLang(code);
    chosen = code;
    localStorage.setItem(LANG_KEY, code);
    void invoke('set_language', { lang: code }).catch(() => undefined);
  };

  /** La ficha de quien juega, que deja el juego (`launcher-link.ts`); null si aun no se ha jugado. */
  let card = null;
  let fullscreen = false;

  const label = (id, text) => {
    $(id).querySelector('span').textContent = text;
    $(id).setAttribute('aria-label', text);
  };
  const fact = (name, value) => {
    const el = document.createElement('span');
    const strong = document.createElement('b');
    strong.textContent = value;
    el.append(`${name} `, strong);
    return el;
  };
  function paintTexts() {
    document.documentElement.lang = lang;
    label('lang', langName(lang));
    label('web', t('web'));
    label('repair', t('repair'));
    label('full', t(fullscreen ? 'windowed' : 'fullscreen'));
    label('exit', t('exit'));
    paintLangHint(lang);
    $('me').hidden = !card?.name || !$('percent').hidden;
    if (card?.name) {
      $('me-name').textContent = card.name;
      $('me-facts').replaceChildren(fact(t('level'), card.level), fact(t('badges'), `${card.badges}/18`), fact(t('pearls'), `${card.pearls}/9`));
    }
  }
  /** El titulo y la nota del selector, en el idioma que se esta mirando. */
  function paintLangHint(code) {
    const words = window.LAUNCHER_TEXTS[code] ?? texts;
    $('lang-title').textContent = words.chooseLang;
    $('dub').textContent = DUBBED.includes(code) ? words.dubbed.replace('{name}', langName(code)) : words.noDub;
  }

  const status = (text, detail = '') => {
    $('status').textContent = text;
    $('detail').textContent = detail;
    scene.refit();
  };
  /** La barra de lado a lado y su porcentaje: null la quita y 'endless' es "no se sabe cuanto falta". */
  const showBar = (fraction) => {
    const on = fraction !== null;
    const known = typeof fraction === 'number';
    $('bar').hidden = !on;
    $('dock').classList.toggle('loading', on);
    $('bar').classList.toggle('endless', on && !known);
    $('percent').hidden = !known;
    $('me').hidden = known || !card?.name;
    if (known) {
      const percent = Math.max(0, Math.min(1, fraction)) * 100;
      $('fill').style.setProperty('--p', `${percent}%`);
      $('percent').textContent = `${Math.floor(percent)}%`;
    }
  };
  const button = (id, text, onClick) => {
    const el = $(id);
    el.hidden = !text;
    if (text) {
      el.textContent = text;
      el.classList.toggle('long', text.length > 11);
      el.onclick = onClick;
      // El foco se queda en el principal aunque Reintentar salga despues.
      if (id === 'play' || $('play').hidden) el.focus();
    }
    scene.refit();
  };
  const ask = (text) =>
    new Promise((resolve) => {
      $('ask').hidden = false;
      $('ask-text').textContent = text;
      $('ask-yes').textContent = t('yes');
      $('ask-no').textContent = t('no');
      $('ask-yes').onclick = () => (($('ask').hidden = true), resolve(true));
      $('ask-no').onclick = () => (($('ask').hidden = true), resolve(false));
      $('ask-no').focus();
    });

  /** El selector de idioma: la primera vez sale solo, y despues desde el pie. */
  function chooseLanguage() {
    return new Promise((resolve) => {
      const done = (code) => {
        if (code) setLang(code);
        $('lang-panel').hidden = true;
        document.body.classList.remove('choosing');
        closeLangs = null;
        paintTexts();
        resolve(Boolean(code));
      };
      // La primera vez hay que elegir; despues se puede cerrar sin cambiar nada (Esc, B o tocar fuera).
      closeLangs = chosen ? () => done(null) : null;
      $('lang-panel').onclick = (event) => event.target === $('lang-panel') && closeLangs?.();
      $('lang-panel').hidden = false;
      document.body.classList.add('choosing');
      $('langs').replaceChildren(
        ...LANGS.map(([code, name], index) => {
          const el = document.createElement('button');
          el.append(name);
          // Un altavoz en los que tienen doblaje.
          if (DUBBED.includes(code)) el.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9c1.5 2 1.5 4 0 6M19.5 6.5c3 4 3 7 0 11" /></svg>');
          el.style.setProperty('--i', index);
          el.className = code === lang ? 'current' : '';
          el.lang = code === 'es-do' ? 'es-DO' : code;
          el.onfocus = el.onpointerenter = () => paintLangHint(code);
          el.onclick = () => done(code);
          return el;
        }),
      );
      paintTexts();
      ($('langs').querySelector('.current') ?? $('langs').firstElementChild)?.focus();
    });
  }

  let manifestText = '';
  let manifest = null;
  let installed = null;
  let busy = false;
  let closeLangs = null;
  /** Bajando: ni se cambia de idioma ni se repara, y los escenarios van pasando. */
  const setBusy = (on) => {
    busy = on;
    $('lang').disabled = on;
    $('repair').disabled = on;
    scene.show(on);
  };

  /** El doblaje del idioma elegido, si lo hay y el manifiesto lo trae. */
  const voiceGroups = () => (DUBBED.includes(lang) && manifest?.groups[`voices-${lang}`] ? [`voices-${lang}`] : []);
  const wantedGroups = () => [...Object.entries(manifest.groups).filter(([, info]) => info.required).map(([group]) => group), ...voiceGroups()];

  /** Los paquetes que faltan para los grupos elegidos (los que tienen algun objeto que no esta en el disco). */
  async function neededPacks() {
    const groups = new Set(wantedGroups());
    const byPack = new Map();
    manifest.packs.forEach((pack, i) => groups.has(pack.group) && byPack.set(i, new Set()));
    for (const entry of Object.values(manifest.index)) byPack.get(entry[2])?.add(entry[0]);
    const all = [...new Set([...byPack.values()].flatMap((set) => [...set]))];
    const missing = new Set(await invoke('missing_objects', { hashes: all }));
    return [...byPack.entries()].filter(([, hashes]) => [...hashes].some((hash) => missing.has(hash))).map(([i]) => manifest.packs[i]);
  }

  async function launch() {
    status(t('ready'));
    showBar(null);
    button('play', '');
    button('retry', '');
    const url = await invoke('game_url');
    // La tinta tapa la pantalla y debajo entra el juego.
    await scene.leave();
    window.location.replace(`${url}${url.includes('?') ? '&' : '?'}lang=${encodeURIComponent(lang)}`);
  }

  /** Baja e instala lo que falta. */
  async function install(packs) {
    setBusy(true);
    button('play', '');
    button('retry', '');
    const total = packs.reduce((sum, pack) => sum + pack.size, 0);
    const received = new Map(packs.map((pack) => [pack.name, 0]));
    const started = performance.now();
    status(installed ? t('update') : t('download'), t('toGet', { mb: mb(total) }));
    showBar(0);
    const unlisten = await tauri.event.listen('pack-progress', ({ payload }) => {
      if (!received.has(payload.name)) return;
      received.set(payload.name, payload.received);
      const got = [...received.values()].reduce((a, b) => a + b, 0);
      const seconds = (performance.now() - started) / 1000;
      const speed = got / Math.max(1, seconds);
      showBar(got / total);
      $('detail').textContent = `${mb(got)} / ${mb(total)} MB · ${t('speed', { speed: `${mb(speed)} MB`, eta: clock((total - got) / speed) })}`;
    });
    try {
      const queue = [...packs];
      const worker = async () => {
        for (let pack = queue.shift(); pack; pack = queue.shift()) {
          const urls = config.mirrors.map((base) => `${base}packs/${pack.name}`);
          await invoke('download_pack', { urls, name: pack.name, sha256: pack.sha256, size: pack.size });
          received.set(pack.name, pack.size);
          await invoke('extract_pack', { name: pack.name });
        }
      };
      await Promise.all(Array.from({ length: Math.min(config.parallel, packs.length) }, worker));
      status(t('install'));
      showBar('endless');
      await invoke('commit_install', { manifest: manifestText, groups: wantedGroups() });
      installed = await invoke('installed_info');
      setBusy(false);
      await launch();
    } catch (error) {
      setBusy(false);
      showBar(null);
      // Lo tecnico va a la consola: en pantalla, solo el texto en el idioma elegido.
      console.warn('[lanzador]', error);
      status(t('failed'));
      button('retry', t('retry'), () => void plan());
      // Con una version vieja instalada no se deja jugar: hay que acabar la actualizacion.
      if (installed && installed.version === manifest?.version) button('play', t('play'), () => void launch());
    } finally {
      unlisten();
    }
  }

  // --- Lanzador nuevo ------------------------------------------------------------------
  const newer = (a, b) => {
    const pa = String(a).split('.').map(Number);
    const pb = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
    }
    return false;
  };
  const platform = () => {
    const agent = navigator.userAgent.toLowerCase();
    if (agent.includes('android')) return 'android';
    if (/iphone|ipad|ipod/.test(agent)) return 'ios';
    if (agent.includes('windows')) return 'windows';
    if (agent.includes('mac')) return 'mac';
    return 'linux';
  };
  /** Si la web publica un lanzador mas nuevo que este, su direccion de descarga para esta plataforma. */
  async function launcherUpdate() {
    if (!config.downloads) return null;
    try {
      const [mine, text] = await Promise.all([tauri.app.getVersion(), invoke('fetch_manifest', { urls: [config.downloads] })]);
      const info = JSON.parse(text);
      const url = info.platforms?.[platform()]?.url;
      return info.launcher && url && newer(info.launcher, mine) ? { version: info.launcher, url } : null;
    } catch {
      return null;
    }
  }

  const openDownload = (url) => tauri.opener?.openUrl(url).catch(() => window.open(url, '_blank'));

  /** Actualiza el propio lanzador. Si va bien no vuelve: la aplicacion se cierra y se abre la nueva. */
  async function updateLauncher(update) {
    setBusy(true);
    button('play', '');
    button('retry', '');
    status(t('updatingLauncher'));
    showBar('endless');
    const android = platform() === 'android';
    const unlisten = await tauri.event.listen('launcher-progress', ({ payload }) => {
      if (!payload.total) return;
      showBar(payload.received / payload.total);
      $('detail').textContent = `${mb(payload.received)} / ${mb(payload.total)} MB`;
      // Bajado todo, lo que queda es instalarlo: ya no se sabe cuanto falta.
      if (payload.received >= payload.total * 0.985) {
        showBar('endless');
        status(t('updatingLauncher'), t(android ? 'androidAsks' : 'installingLauncher'));
      }
    });
    let failed = false;
    try {
      await invoke('update_launcher', { url: update.url });
    } catch (error) {
      console.warn('[lanzador]', error);
      failed = true;
    }
    unlisten();
    setBusy(false);
    showBar(null);
    if (failed) {
      status(t('launcherFailed'), t('newLauncher', { v: update.version }));
      button('play', t('getLauncher'), () => openDownload(update.url));
    } else {
      // Android: el instalador del sistema esta encima. Si dice que no, aqui sigue el boton.
      status(t('newLauncher', { v: update.version }), t('androidAsks'));
      button('play', t('updateNow'), () => void updateLauncher(update));
    }
    button('retry', t('retry'), () => void plan());
  }

  /** Decide que hacer: jugar, actualizar o bajar todo. */
  async function plan() {
    if (busy) return;
    button('retry', '');
    button('play', '');
    status(t('checking'));
    showBar('endless');
    installed = await invoke('installed_info').catch(() => null);
    $('version').textContent = installed?.version ? t('version', { v: installed.version }) : '';
    try {
      manifestText = await invoke('fetch_manifest', { urls: (config.manifestFrom || config.mirrors).map((base) => `${base}manifest.json`) });
      manifest = JSON.parse(manifestText);
    } catch (error) {
      showBar(null);
      manifest = null;
      if (installed) {
        status(t('offline'));
        button('play', t('play'), () => void launch());
      } else {
        console.warn('[lanzador]', error);
        status(t('firstNeedsNet'));
      }
      button('retry', t('retry'), () => void plan());
      return;
    }
    // Un lanzador nuevo se pide antes que nada: el contenido nuevo puede necesitarlo.
    const update = await launcherUpdate();
    if (update) {
      showBar(null);
      status(t('newLauncher', { v: update.version }), t('mustLauncher'));
      button('play', t('updateNow'), () => void updateLauncher(update));
      button('retry', t('retry'), () => void plan());
      return;
    }
    $('version').textContent = t('version', { v: manifest.version });
    const packs = await neededPacks();
    showBar(null);
    const sameGroups = installed && JSON.stringify([...installed.groups].sort()) === JSON.stringify([...wantedGroups()].sort());
    if (packs.length === 0 && installed?.version === manifest.version && sameGroups) {
      status(t('ready'));
      button('play', t('play'), () => void launch());
      return;
    }
    if (packs.length === 0) {
      // Nada que bajar (se cambio de idioma a uno sin doblaje, o el manifiesto nuevo solo reordena): se instala y listo.
      await invoke('commit_install', { manifest: manifestText, groups: wantedGroups() });
      installed = await invoke('installed_info');
      status(t('ready'));
      button('play', t('play'), () => void launch());
      return;
    }
    const total = packs.reduce((sum, pack) => sum + pack.size, 0);
    // Con una version ya instalada y otra nueva publicada: se pide actualizar y no se deja jugar hasta hacerlo.
    if (installed && installed.version !== manifest.version) {
      status(t('newVersion', { v: manifest.version }), `${t('mustUpdate')} ${t('toGet', { mb: mb(total) })}`);
      button('play', t('updateNow'), () => void install(packs));
      return;
    }
    // En el movil, la primera vez se avisa del tamano antes de empezar (datos moviles); despues, y en el ordenador, sin preguntar.
    if (mobile && !installed) {
      status(t('wifi', { mb: mb(total) }));
      button('play', t('start'), () => void install(packs));
      return;
    }
    await install(packs);
  }

  $('web').onclick = () => tauri.opener?.openUrl(config.website).catch(() => window.open(config.website, '_blank'));
  $('repair').onclick = async () => {
    if (busy || !(await ask(t('repairAsk')))) return;
    await invoke('clear_content');
    installed = null;
    await plan();
  };
  $('lang').onclick = async () => {
    if (busy) return;
    if (await chooseLanguage()) await plan();
    else $('play').focus();
  };
  $('full').onclick = async () => {
    fullscreen = Boolean(await invoke('toggle_fullscreen').catch(() => fullscreen));
    paintTexts();
  };
  $('exit').onclick = () => void invoke('quit').catch(() => undefined);

  // --- Teclado y mando: el foco se mueve al boton que haya en esa direccion ------------------------
  const layer = () => (!$('ask').hidden ? $('ask') : !$('lang-panel').hidden ? $('langs') : document);
  const reachable = () => [...layer().querySelectorAll('button')].filter((el) => !el.disabled && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden');
  function moveFocus(dx, dy) {
    const all = reachable();
    const from = all.includes(document.activeElement) ? document.activeElement : null;
    if (!from) return void (all.includes($('play')) ? $('play') : all[0])?.focus();
    const at = from.getBoundingClientRect();
    const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const [x, y] = center(at);
    let best = null;
    for (const el of all) {
      if (el === from) continue;
      const [ex, ey] = center(el.getBoundingClientRect());
      const along = (ex - x) * dx + (ey - y) * dy;
      const aside = Math.abs((ex - x) * dy) + Math.abs((ey - y) * dx);
      if (along <= 4) continue;
      const score = along + aside * 2;
      if (!best || score < best.score) best = { el, score };
    }
    best?.el.focus();
  }
  const goBack = () => {
    if (!$('ask').hidden) $('ask-no').click();
    else closeLangs?.();
  };
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  document.addEventListener('keydown', (event) => {
    if (ARROWS[event.key]) {
      event.preventDefault();
      moveFocus(...ARROWS[event.key]);
    } else if (event.key === 'Escape') goBack();
    else if (event.key === 'F11' && !event.repeat && !mobile) {
      event.preventDefault();
      $('full').click();
    } else if (event.key === 'Enter' && !$('play').hidden && document.activeElement?.tagName !== 'BUTTON' && layer() === document) $('play').click();
  });
  let held = '';
  let repeatAt = 0;
  setInterval(() => {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((each) => each?.connected && (each.buttons.some((b) => b.pressed) || each.axes.slice(0, 2).some((a) => Math.abs(a) > 0.6)));
    if (!pad) return void (held = '');
    const on = (i) => pad.buttons[i]?.pressed;
    const [ax = 0, ay = 0] = pad.axes;
    const now = on(0) ? 'ok' : on(1) ? 'back' : on(14) || ax < -0.6 ? 'left' : on(15) || ax > 0.6 ? 'right' : on(12) || ay < -0.6 ? 'up' : on(13) || ay > 0.6 ? 'down' : '';
    const again = now === held;
    if (!now || (again && (performance.now() < repeatAt || now === 'ok' || now === 'back'))) return void (held = now);
    held = now;
    repeatAt = performance.now() + (again ? 130 : 380);
    if (now === 'ok') reachable().includes(document.activeElement) ? document.activeElement.click() : moveFocus(0, 0);
    else if (now === 'back') goBack();
    else moveFocus(...{ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[now]);
  }, 40);

  void (async () => {
    const [settings, saved] = await Promise.all([invoke('get_settings').catch(() => null), invoke('read_card').catch(() => null)]);
    // El idioma de la ultima vez, lo eligiera aqui o dentro del juego.
    if (LANGS.some(([code]) => code === settings?.lang)) {
      useLang(settings.lang);
      chosen = settings.lang;
      localStorage.setItem(LANG_KEY, chosen);
    } else if (chosen) void invoke('set_language', { lang: chosen }).catch(() => undefined);
    fullscreen = settings?.fullscreen === true;
    try {
      card = saved ? JSON.parse(saved) : null;
    } catch {
      card = null;
    }
    $('full').hidden = mobile;
    $('exit').hidden = mobile;
    paintTexts();
    void scene.start(card);
    if (!chosen) await chooseLanguage();
    await plan();
  })();
})();
