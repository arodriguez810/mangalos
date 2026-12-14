/*
 * La pantalla del lanzador (docs/DISTRIBUCION.md). Mira el manifiesto publicado, decide que paquetes faltan (los que
 * tienen algun objeto que no esta en el disco), los baja de tres en tres con reintentos (lo pesado lo hace Rust:
 * `download_pack`, `extract_pack`), deja instalado el manifiesto y abre el juego en `game://`.
 *
 * Sin red: si ya hay algo instalado se juega con eso; si no, se explica que la primera vez hace falta internet.
 * En el movil es lo mismo: la app se baja de la tienda y el resto, al abrirla.
 */
(() => {
  const tauri = window.__TAURI__;
  const invoke = (cmd, args) => tauri.core.invoke(cmd, args);
  const config = window.LAUNCHER_CONFIG;
  const VOICE_NAMES = { es: 'Español', en: 'English', 'es-do': 'Dominicano' };
  const $ = (id) => document.getElementById(id);

  // --- Idioma ----------------------------------------------------------------------
  const lang = (() => {
    const wanted = (navigator.language || 'es').toLowerCase();
    if (wanted === 'es-do') return 'es-do';
    const short = wanted.slice(0, 2);
    return window.LAUNCHER_TEXTS[short] ? short : 'en';
  })();
  const texts = window.LAUNCHER_TEXTS[lang];
  const t = (key, vars = {}) => (texts[key] ?? window.LAUNCHER_TEXTS.es[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
  document.documentElement.lang = lang;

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

  $('web').textContent = t('web');
  $('repair').textContent = t('repair');
  $('voices-title').textContent = t('voices');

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

  // --- Voces elegidas ----------------------------------------------------------------
  const defaultVoices = () => (lang === 'es' ? ['es'] : lang === 'es-do' ? ['es-do'] : lang === 'en' ? ['en'] : []);
  const storedVoices = () => {
    try {
      const value = JSON.parse(localStorage.getItem('launcher.voices') ?? 'null');
      return Array.isArray(value) ? value : null;
    } catch {
      return null;
    }
  };

  let manifestText = '';
  let manifest = null;
  let installed = null;
  let busy = false;

  const voiceGroups = () => (storedVoices() ?? defaultVoices()).map((code) => `voices-${code}`).filter((group) => manifest?.groups[group]);
  const wantedGroups = () => [...Object.entries(manifest.groups).filter(([, info]) => info.required).map(([group]) => group), ...voiceGroups()];

  function drawVoices() {
    const panel = $('voices-panel');
    const options = Object.entries(manifest?.groups ?? {}).filter(([, info]) => info.voices);
    panel.hidden = options.length === 0;
    const chosen = new Set(storedVoices() ?? defaultVoices());
    $('voices').replaceChildren(
      ...options.map(([, info]) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = chosen.has(info.voices);
        input.disabled = busy;
        input.onchange = () => {
          const next = new Set(storedVoices() ?? defaultVoices());
          if (input.checked) next.add(info.voices);
          else next.delete(info.voices);
          localStorage.setItem('launcher.voices', JSON.stringify([...next]));
          void plan();
        };
        label.append(input, `${VOICE_NAMES[info.voices] ?? info.voices}`);
        return label;
      }),
    );
    const sizes = options.map(([, info]) => info.size);
    $('voices-hint').textContent = sizes.length ? t('voicesHint', { mb: mb(Math.max(...sizes)) }) : '';
  }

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
    window.location.replace(await invoke('game_url'));
  }

  /** Baja e instala lo que falta. */
  async function install(packs) {
    busy = true;
    drawVoices();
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
      drawVoices();
      showBar(null);
      status(t('failed'), String(error));
      button('retry', t('retry'), () => void plan());
      if (installed) button('play', t('play'), () => void launch());
    } finally {
      unlisten();
    }
  }

  /** Decide que hacer: jugar, actualizar o bajar todo. */
  async function plan() {
    if (busy) return;
    button('retry', '');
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
    $('version').textContent = t('version', { v: manifest.version });
    drawVoices();
    const packs = await neededPacks();
    const sameGroups = installed && JSON.stringify([...installed.groups].sort()) === JSON.stringify([...wantedGroups()].sort());
    if (packs.length === 0 && installed?.version === manifest.version && sameGroups) {
      status(t('ready'));
      button('play', t('play'), () => void launch());
      return;
    }
    if (packs.length === 0) {
      // Nada que bajar (se quito un idioma, o el manifiesto nuevo solo reordena): se instala y listo.
      await invoke('commit_install', { manifest: manifestText, groups: wantedGroups() });
      installed = await invoke('installed_info');
      status(t('ready'));
      button('play', t('play'), () => void launch());
      return;
    }
    const total = packs.reduce((sum, pack) => sum + pack.size, 0);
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
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !$('play').hidden && document.activeElement?.tagName !== 'BUTTON') $('play').click();
  });

  void plan();
})();
