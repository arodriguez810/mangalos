/*
 * La pantalla del lanzador (docs/DISTRIBUCION.md). Mira el manifiesto publicado, decide que paquetes faltan (los que
 * tienen algun objeto que no esta en el disco), los baja de tres en tres con reintentos (lo pesado lo hace Rust:
 * `download_pack`, `extract_pack`), deja instalado el manifiesto y abre el juego en `game://`.
 *
 * Lo primero, la primera vez, es elegir el idioma (14-dic): decide los textos del lanzador, el idioma con el que se abre
 * el juego (`?lang=`) y el doblaje que se baja (solo hay voces en espanol, ingles y dominicano; en los demas idiomas no
 * se baja ninguno). Una version nueva del juego se pide actualizar antes de jugar, y un lanzador nuevo tambien
 * (`downloads.json` de la web dice cual es el ultimo).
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
  let lang = storedLang() ?? guessLang();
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

  // El fondo: la ilustracion de un mapa del juego, una distinta cada vez.
  const backgrounds = ['casa', 'gimnasio-bicho', 'ruta-9', 'chic-city', 'draco-city', 'dimension-legendaria'];
  $('backdrop').style.backgroundImage = `url('assets/bg-${backgrounds[Math.floor(Math.random() * backgrounds.length)]}.webp')`;

  function paintTexts() {
    document.documentElement.lang = lang;
    $('web').textContent = t('web');
    $('repair').textContent = t('repair');
    $('lang').textContent = t('language', { name: langName(lang) });
    $('lang-title').textContent = t('chooseLang');
    $('dub').textContent = DUBBED.includes(lang) ? t('dubbed', { name: langName(lang) }) : t('noDub');
  }

  const status = (text, detail = '') => {
    $('status').textContent = text;
    $('detail').textContent = detail;
  };
  const showBar = (fraction) => {
    $('bar').hidden = fraction === null;
    if (fraction !== null) $('fill').style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
  };
  const button = (id, text, onClick) => {
    const el = $(id);
    el.hidden = !text;
    if (text) {
      el.textContent = text;
      el.onclick = onClick;
      el.focus();
    }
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
      $('status-panel').hidden = true;
      $('lang-panel').hidden = false;
      $('langs').replaceChildren(
        ...LANGS.map(([code, name]) => {
          const el = document.createElement('button');
          el.textContent = name;
          el.className = code === lang ? 'current' : '';
          el.onclick = () => {
            lang = code;
            texts = window.LAUNCHER_TEXTS[code] ?? window.LAUNCHER_TEXTS.en;
            localStorage.setItem(LANG_KEY, code);
            $('lang-panel').hidden = true;
            $('status-panel').hidden = false;
            paintTexts();
            resolve();
          };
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
    const url = await invoke('game_url');
    window.location.replace(`${url}${url.includes('?') ? '&' : '?'}lang=${encodeURIComponent(lang)}`);
  }

  /** Baja e instala lo que falta. */
  async function install(packs) {
    busy = true;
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
      await invoke('commit_install', { manifest: manifestText, groups: wantedGroups() });
      installed = await invoke('installed_info');
      busy = false;
      await launch();
    } catch (error) {
      busy = false;
      showBar(null);
      status(t('failed'), String(error));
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

  /** Decide que hacer: jugar, actualizar o bajar todo. */
  async function plan() {
    if (busy) return;
    button('retry', '');
    button('play', '');
    status(t('checking'));
    showBar(null);
    installed = await invoke('installed_info').catch(() => null);
    $('version').textContent = installed?.version ? t('version', { v: installed.version }) : '';
    try {
      manifestText = await invoke('fetch_manifest', { urls: (config.manifestFrom || config.mirrors).map((base) => `${base}manifest.json`) });
      manifest = JSON.parse(manifestText);
    } catch (error) {
      manifest = null;
      if (installed) {
        status(t('offline'));
        button('play', t('play'), () => void launch());
      } else {
        status(t('firstNeedsNet'), String(error));
      }
      button('retry', t('retry'), () => void plan());
      return;
    }
    // Un lanzador nuevo se pide antes que nada: el contenido nuevo puede necesitarlo.
    const update = await launcherUpdate();
    if (update) {
      status(t('newLauncher', { v: update.version }), t('mustLauncher'));
      button('play', t('getLauncher'), () => tauri.opener?.openUrl(update.url).catch(() => window.open(update.url, '_blank')));
      button('retry', t('retry'), () => void plan());
      return;
    }
    $('version').textContent = t('version', { v: manifest.version });
    const packs = await neededPacks();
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
      status(t('download'), t('wifi', { mb: mb(total) }));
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
    await chooseLanguage();
    await plan();
  };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !$('play').hidden && document.activeElement?.tagName !== 'BUTTON') $('play').click();
  });

  paintTexts();
  void (async () => {
    if (!storedLang()) await chooseLanguage();
    $('status-panel').hidden = false;
    await plan();
  })();
})();
