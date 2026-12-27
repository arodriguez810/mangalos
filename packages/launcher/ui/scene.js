/*
 * La portada del lanzador (27-dic: "debe abrir con diferentes fondos cada vez, si es posible contigo y tu equipo"): un
 * escenario del juego con sus objetos animados, y encima el jugador con su equipo respirando. El escenario, el orden y la
 * formacion cambian cada vez (una baraja: no se repite un escenario hasta haberlos visto todos), y mientras se baja el
 * juego va pasando de uno a otro.
 *
 * El jugador y su equipo salen de la ficha que deja el juego (`read_card`, `packages/game/src/content/launcher-link.ts`).
 * Sin partida todavia, una pandilla de `art.js`.
 *
 * Todo es pixel art a escala entera de la pantalla: el escenario a `S` y los sprites a `P`, nunca suavizados.
 */
window.LauncherScene = (() => {
  const ART = window.LAUNCHER_ART;
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DECK_KEY = 'launcher.deck';
  const FRAME_MS = 1000 / 30;
  const SHOW_MS = 22_000;

  /** Lo que flota en el aire de cada sitio: color, cuantas y como cae (`up`: sube). */
  const AIR = {
    'bosque-de-ada': { colors: ['#ffc4e4', '#ff8fc8'], n: 34, fall: 14 },
    'habitat-arbol-de-la-vida': { colors: ['#ffc4e4', '#ffffff'], n: 34, fall: 14 },
    'habitat-bosques-templados': { colors: ['#ffb347', '#e8692c'], n: 28, fall: 18 },
    'habitat-glaciares': { colors: ['#ffffff'], n: 60, fall: 26 },
    'habitat-tundras-y-bosques-boreales': { colors: ['#ffffff'], n: 70, fall: 28 },
    'memoria-helada': { colors: ['#ffffff', '#bff0ff'], n: 44, fall: 16 },
    'habitat-volcanes': { colors: ['#ffb03a', '#ff5a2a'], n: 44, fall: -30 },
    'area-toxica': { colors: ['#d79bff', '#9cff7a'], n: 26, fall: -10 },
    'zona-musical': { colors: ['#ff7ad9', '#7ad9ff', '#ffe97a'], n: 36, fall: -16 },
  };
  const MOTES = { colors: ['#ffffff', '#fff3b0'], n: 20, fall: -6 };

  /** Donde va cada uno: x (del centro, en anchos de pantalla) y fondo (0 detras, 1 delante). El primero es el jugador. */
  const WIDE = [
    [[0, 1], [-0.17, 0.8], [0.17, 0.8], [-0.3, 0.1], [0.3, 0.1], [-0.41, 0.95], [0.41, 0.95]],
    [[-0.28, 1], [-0.1, 0.75], [0.09, 0.15], [0.21, 0.95], [-0.42, 0.3], [0.32, 0.1], [0.42, 0.8]],
    [[0.28, 1], [0.1, 0.75], [-0.09, 0.15], [-0.21, 0.95], [0.42, 0.3], [-0.32, 0.1], [-0.42, 0.8]],
  ];
  const TALL = [
    [[0, 1], [-0.33, 0.85], [0.33, 0.85], [-0.17, 0.3], [0.17, 0.3], [-0.38, 0], [0.38, 0]],
    [[-0.27, 1], [0.05, 0.85], [0.35, 0.9], [-0.36, 0.25], [0, 0.2], [0.3, 0], [-0.17, 0]],
  ];

  const shuffled = (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /** El escenario siguiente de la baraja. */
  function deal() {
    let deck = [];
    try {
      deck = JSON.parse(localStorage.getItem(DECK_KEY) ?? '[]').filter((id) => ART.scenes.includes(id));
    } catch {
      // Baraja nueva.
    }
    const last = world?.id;
    if (deck.length === 0) deck = shuffled(ART.scenes).sort((a, b) => Number(b === last) - Number(a === last));
    const id = deck.pop();
    localStorage.setItem(DECK_KEY, JSON.stringify(deck));
    return id;
  }

  const load = async (src) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  };

  /** Las filas con tinta de un frame: los pies van en la ultima. */
  function inkOf(image, x, y, w, h) {
    const probe = document.createElement('canvas');
    probe.width = w;
    probe.height = h;
    const paint = probe.getContext('2d', { willReadFrequently: true });
    paint.drawImage(image, x, y, w, h, 0, 0, w, h);
    const pixels = paint.getImageData(0, 0, w, h).data;
    let top = -1;
    let bottom = h - 1;
    for (let row = 0; row < h; row += 1) {
      for (let col = 0; col < w; col += 1) {
        if (pixels[(row * w + col) * 4 + 3] < 40) continue;
        if (top < 0) top = row;
        bottom = row;
        break;
      }
    }
    return { top: Math.max(0, top), bottom };
  }

  async function makeActor(mon) {
    const image = await load(mon.src);
    const c = Math.max(1, mon.c || 1);
    const f = mon.f?.length ? mon.f : [0];
    const ink = inkOf(image, (f[0] % c) * mon.w, Math.floor(f[0] / c) * mon.h, mon.w, mon.h);
    return { ...mon, c, f, image, foot: ink.bottom + 1, phase: Math.random() * 10 };
  }
  /** Un dibujo ya ampliado al doble (los frentes del kit) se devuelve a su tamano: sus pixeles, como los de los Pokemon. */
  function trueSize(image) {
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    if (w % 2 || h % 2) return image;
    const full = document.createElement('canvas');
    full.width = w;
    full.height = h;
    const paint = full.getContext('2d', { willReadFrequently: true });
    paint.drawImage(image, 0, 0);
    const px = new Uint32Array(paint.getImageData(0, 0, w, h).data.buffer);
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = y * w + x;
        if (px[i] !== px[i + 1] || px[i] !== px[i + w] || px[i] !== px[i + w + 1]) return image;
      }
    }
    const half = document.createElement('canvas');
    half.width = w / 2;
    half.height = h / 2;
    const small = half.getContext('2d');
    small.imageSmoothingEnabled = false;
    small.drawImage(image, 0, 0, w / 2, h / 2);
    return half;
  }
  async function makeFigure(src) {
    const image = trueSize(await load(src));
    const ink = inkOf(image, 0, 0, image.width, image.height);
    return { image, w: image.width, h: image.height, c: 1, f: [0], fps: 1, fl: 0, bob: 0, bs: 1, foot: ink.bottom + 1, phase: 0, person: true };
  }

  /** Quien sale: el jugador con su equipo o, sin partida, una pandilla al azar. Lo que no cargue, falta y ya esta. */
  async function gather(card) {
    const crew = pick(ART.crews);
    const mine = card?.figure || card?.team?.length;
    const figure = mine ? card.figure : `crew/${crew.figure}.png`;
    const team = mine ? card.team : crew.team.map((id) => ({ ...ART.mons[id], src: `crew/${id}.png` }));
    const settled = await Promise.allSettled([...(figure ? [makeFigure(figure)] : []), ...shuffled(team).slice(0, 6).map(makeActor)]);
    return settled.flatMap((each) => (each.status === 'fulfilled' ? [each.value] : []));
  }

  let world = null;
  let actors = [];
  let layout = null;
  let started = 0;
  let wipe = null;
  let air = [];
  let slideshow = false;
  let changedAt = 0;
  let changing = false;

  async function loadWorld(id) {
    const info = await (await fetch(`scenes/${id}.json`)).json();
    const [plate, ...images] = await Promise.all([load(info.plate), ...info.parts.map((part) => load(part.src))]);
    return { id, w: info.w, h: info.h, ground: info.ground, plate, parts: info.parts.map((part, i) => ({ ...part, src: undefined, image: images[i] })) };
  }

  /** La franja de abajo (texto y botones) tapa la escena: los pies van justo por encima. */
  const dockHeight = () => (document.getElementById('dock')?.getBoundingClientRect().height ?? 0) * (canvas.width / Math.max(1, window.innerWidth));

  function arrange() {
    const ratio = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(window.innerWidth * ratio));
    const H = Math.max(1, Math.round(window.innerHeight * ratio));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    if (!world) return;
    const tall = H > W;
    const dock = dockHeight();
    const S = Math.max(1, Math.ceil(Math.max(W / world.w, (tall ? H - dock * 0.9 : H * 1.08) / world.h)));
    const [gx0, gx1, gy0, gy1] = world.ground;
    const target = H - dock - H * (tall ? 0.025 : 0.02);
    const bottom = tall ? H - dock * 0.9 : H;
    const oy = Math.round(Math.max(bottom - world.h * S, Math.min(0, target - (gy1 - 6) * S)));
    const front = Math.min(target, oy + (gy1 - 4) * S);
    const depth = Math.min((gy1 - gy0) * S * 0.75, H * (tall ? 0.14 : 0.1));
    const slack = world.w * S - W;
    const ox = Math.round(-Math.max(0, Math.min(slack, ((gx0 + gx1) / 2) * S - W / 2)));
    const P = Math.max(1, Math.round(Math.min((H * 0.36) / 80, W / (tall ? 230 : 420))));
    const forms = tall ? TALL : WIDE;
    world.form ??= Math.floor(Math.random() * 6);
    const spots = forms[world.form % forms.length];
    // Sin persona (una ficha rara), los Pokemon ocupan su sitio.
    const placed = actors.slice(0, spots.length).map((actor, i) => {
      const [x, z] = spots[i];
      return { actor, x: Math.round(W / 2 + x * W), y: Math.round(front - (1 - z) * depth), flip: !actor.person && x < 0, order: i };
    });
    layout = { W, H, S, P, ox, oy, slack, placed: placed.sort((a, b) => a.y - b.y) };
    const kind = AIR[world.id] ?? MOTES;
    air = Array.from({ length: still ? 0 : kind.n }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.8, p: Math.random() * 7, color: pick(kind.colors), big: Math.random() < 0.3 }));
  }

  /** La sombra: una elipse de pixeles a la escala del sprite. */
  const shadows = new Map();
  function shadowOf(width) {
    const w = Math.max(8, Math.round(width));
    if (!shadows.has(w)) {
      const h = Math.max(4, Math.round(w * 0.24));
      const image = document.createElement('canvas');
      image.width = w;
      image.height = h;
      const paint = image.getContext('2d');
      paint.fillStyle = '#05030c';
      for (let y = 0; y < h; y += 1) {
        const k = ((y + 0.5) / h) * 2 - 1;
        const half = Math.round((Math.sqrt(1 - k * k) * w) / 2);
        paint.fillRect(w / 2 - half, y, half * 2, 1);
      }
      shadows.set(w, image);
    }
    return shadows.get(w);
  }

  const bounce = (k) => (k >= 1 ? 1 : k < 0.7 ? (k / 0.7) ** 2 : 1 - Math.sin(((k - 0.7) / 0.3) * Math.PI) * 0.06);

  function drawActor({ actor, x, y, flip, order }, time, pan) {
    const { P, H } = layout;
    const age = still ? 1 : (time - started - 0.15 - order * 0.08) / 0.42;
    if (age <= 0) return;
    const drop = Math.round((1 - bounce(Math.min(1, age))) * -H * 0.8);
    const lift = Math.round(((actor.fl || 0) + (actor.bob ? Math.sin((time + actor.phase) * Math.PI * 2 * (actor.bs || 1)) * actor.bob : 0)) * P);
    const w = actor.w * P;
    const h = actor.h * P;
    const shade = shadowOf(actor.w * (actor.person ? 0.5 : 0.62));
    ctx.globalAlpha = 0.38 * Math.min(1, age);
    ctx.drawImage(shade, x + pan - Math.round((shade.width * P) / 2), y - Math.round((shade.height * P) / 2), shade.width * P, shade.height * P);
    ctx.globalAlpha = 1;
    const frame = actor.f[Math.floor((time + actor.phase) * (actor.fps || 1)) % actor.f.length];
    const sx = (frame % actor.c) * actor.w;
    const sy = Math.floor(frame / actor.c) * actor.h;
    const top = y - actor.foot * P - lift + drop;
    const left = x + pan - Math.round(w / 2);
    if (flip) {
      ctx.setTransform(-1, 0, 0, 1, left + w, top);
      ctx.drawImage(actor.image, sx, sy, actor.w, actor.h, 0, 0, w, h);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      ctx.drawImage(actor.image, sx, sy, actor.w, actor.h, left, top, w, h);
    }
  }

  function drawAir(time) {
    const { W, H, S } = layout;
    const { fall } = AIR[world.id] ?? MOTES;
    for (const mote of air) {
      const y = (((mote.y + (time * fall * mote.v * S) / H) % 1) + 1) % 1;
      const x = mote.x + Math.sin(time * 0.6 * mote.v + mote.p) * 0.02;
      const size = S * (mote.big ? 2 : 1);
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(time * 1.7 + mote.p);
      ctx.fillStyle = mote.color;
      ctx.fillRect(Math.round((x * W) / S) * S, Math.round((y * H) / S) * S, size, size);
    }
    ctx.globalAlpha = 1;
  }

  /** El corte de tinta: seis tajos en diagonal que tapan la pantalla y la destapan. */
  function drawWipe(now) {
    if (!wipe) return;
    const { W, H } = layout ?? { W: canvas.width, H: canvas.height };
    const k = Math.min(1, (now - wipe.at) / wipe.ms);
    const rows = 6;
    const lean = H * 0.16;
    for (let i = 0; i < rows; i += 1) {
      const each = Math.max(0, Math.min(1, k * 1.5 - (i / rows) * 0.5));
      const eased = 1 - (1 - each) ** 3;
      const span = W + lean * 2;
      const from = wipe.open ? -lean + span * eased : -lean;
      const to = wipe.open ? W + lean : -lean + span * eased;
      if (to - from < 1) continue;
      const y0 = Math.floor((H * i) / rows);
      const y1 = Math.ceil((H * (i + 1)) / rows) + 1;
      ctx.fillStyle = i % 3 === 1 ? '#1d0f33' : '#0a0614';
      ctx.beginPath();
      ctx.moveTo(from + lean / rows, y0);
      ctx.lineTo(to + lean / rows, y0);
      ctx.lineTo(to, y1);
      ctx.lineTo(from, y1);
      ctx.fill();
      ctx.fillStyle = i % 2 ? '#e0399b' : '#38d0ff';
      const edge = wipe.open ? from : to;
      const thick = W * 0.012;
      if (k < 1) {
        ctx.beginPath();
        ctx.moveTo(edge + lean / rows - thick, y0);
        ctx.lineTo(edge + lean / rows, y0);
        ctx.lineTo(edge, y1);
        ctx.lineTo(edge - thick, y1);
        ctx.fill();
      }
    }
    if (k >= 1) {
      const { done } = wipe;
      if (wipe.open) wipe = null;
      else wipe.ms = Infinity;
      if (wipe) wipe.at = now - 1e9;
      done?.();
    }
  }

  const runWipe = (open) =>
    new Promise((resolve) => {
      if (still) {
        wipe = null;
        resolve();
        return;
      }
      wipe = { at: performance.now(), ms: open ? 420 : 380, open, done: resolve };
    });

  let lastPaint = 0;
  function paint(now) {
    requestAnimationFrame(paint);
    if (now - lastPaint < FRAME_MS - 2) return;
    lastPaint = now;
    const time = now / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (world && layout) {
      const { S, ox, oy, slack } = layout;
      // La camara se mece despacio dentro de lo que sobra por los lados, y todos con ella.
      const room = Math.min(-ox, slack + ox, 10 * S);
      const pan = still ? 0 : Math.round(Math.sin(time / 7) * Math.max(0, room));
      ctx.fillStyle = '#0a0614';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(world.plate, ox + pan, oy, world.w * S, world.h * S);
      for (const part of world.parts) {
        const frame = still ? 0 : Math.floor(time * part.fps) % part.frames;
        ctx.drawImage(part.image, frame * part.w, 0, part.w, part.h, ox + pan + part.x * S, oy + part.y * S, part.w * S, part.h * S);
      }
      for (const each of layout.placed) drawActor(each, time, pan);
      drawAir(time);
      if (slideshow && !changing && now - changedAt > SHOW_MS) void change();
    }
    drawWipe(now);
  }

  /** Pasa a otro escenario (con el corte de tinta en medio). */
  async function change() {
    changing = true;
    try {
      const next = await loadWorld(deal());
      if (wipe) return;
      await runWipe(false);
      world = next;
      actors = [...actors.filter((each) => each.person), ...shuffled(actors.filter((each) => !each.person))];
      arrange();
      started = performance.now() / 1000;
      await runWipe(true);
    } catch {
      // Se queda el que hay.
    } finally {
      changedAt = performance.now();
      changing = false;
    }
  }

  async function start(card) {
    requestAnimationFrame(paint);
    window.addEventListener('resize', arrange);
    const [place, cast] = await Promise.all([loadWorld(deal()).catch(() => null), gather(card).catch(() => [])]);
    world = place;
    actors = cast;
    arrange();
    started = performance.now() / 1000;
    changedAt = performance.now();
    document.body.classList.add('scene-ready');
  }

  return {
    start,
    /** Lo de abajo cambio de alto (otro idioma, otro texto): se recoloca la gente. */
    refit: arrange,
    /** Mientras se baja el juego, los escenarios van pasando. */
    show(on) {
      if (on && !slideshow) changedAt = performance.now();
      slideshow = on && !still;
    },
    /** Tapa la pantalla de tinta (al entrar al juego). */
    leave: () => {
      slideshow = false;
      return runWipe(false);
    },
  };
})();
