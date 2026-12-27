#!/usr/bin/env python3
"""El arte de la portada del lanzador (docs/DISTRIBUCION.md, "El lanzador"): los escenarios vivos, los Pokemon y la gente que
salen de fondo. Se copia de lo exportado para la web (`packages/web/site/assets/landing`), que sale del juego:

    python3 scripts/launcher/art.py

- `ui/scenes/<id>.json`: un escenario entero en un fichero (el paisaje y sus objetos animados, en data URL).
- `ui/crew/`: los sprites de las pandillas que salen cuando aun no hay partida (despues salen el jugador y su equipo).
- `ui/art.js`: la lista de lo anterior.
"""
import base64, json, pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parents[2]
WEB = ROOT / 'packages/web/site/assets/landing'
UI = ROOT / 'packages/launcher/ui'

# Elegidos mirando los 56: suelo ancho y despejado, y todos distintos entre si.
SCENES = """bosque-bicho bosque-de-ada area-toxica casa-de-flor ciudad-chic calabozo-azul gimnasio-volador gimnasio-psiquico
habitat-arbol-de-la-vida habitat-bosques-templados habitat-ciudades habitat-cuevas habitat-desiertos habitat-glaciares
habitat-lagos habitat-mares-tropicales habitat-montanas habitat-playas habitat-praderas habitat-selvas-tropicales
habitat-tierras-baldias habitat-tundras-y-bosques-boreales habitat-volcanes habitat-zonas-electromagneticas liga-arcoiris
memoria-helada mi-casa zona-musical""".split()
CREWS = {
    'cast/misha-battle': 'eevee espeon sylveon glaceon leafeon umbreon',
    'cast/ram-battle': 'charizard lucario gyarados tyranitar gengar scizor',
    'cast/oka-battle': 'snorlax lapras dragonite venusaur togekiss arcanine',
    'cast/draco-battle': 'garchomp dragonite gyarados charizard',
    'player/chico-moreno-front': 'pikachu greninja blaziken garchomp umbreon arcanine',
    'player/chica-clara-front': 'blastoise ninetales absol meganium eevee dragonite',
    'player/chica-morena-front': 'gengar espeon lapras blaziken venusaur pikachu',
    'player/chico-claro-front': 'lucario snorlax togekiss charizard greninja sylveon',
}

landing = json.loads((WEB / 'landing.json').read_text())
mons = {**json.loads((WEB / 'mons-extra.json').read_text()), **landing['mons']}
data = lambda path: 'data:image/png;base64,' + base64.b64encode(path.read_bytes()).decode()

for folder in ('scenes', 'crew'):
    shutil.rmtree(UI / folder, ignore_errors=True)
    (UI / folder).mkdir()
total = 0
for scene in SCENES:
    info = landing['scenes'][scene]
    parts = [{'src': data(WEB / f'scenes/{scene}/{p["n"]}.png'), **{k: p[k] for k in ('x', 'y', 'w', 'h', 'frames', 'fps')}} for p in info['parts']]
    text = json.dumps({'w': info['w'], 'h': info['h'], 'ground': info['g'], 'plate': data(WEB / f'scenes/{scene}/plate.png'), 'parts': parts}, separators=(',', ':'))
    (UI / f'scenes/{scene}.json').write_text(text)
    total += len(text)
crews, used = [], {}
for who, team in CREWS.items():
    name = who.split('/')[1]
    shutil.copyfile(WEB / f'{who}.png', UI / f'crew/{name}.png')
    crews.append({'figure': name, 'team': team.split()})
    for mon in team.split():
        used[mon] = {k: mons[mon][k] for k in ('w', 'h', 'c', 'f', 'fps', 'fl', 'bob', 'bs')}
        shutil.copyfile(WEB / f'mon/{mon}.png', UI / f'crew/{mon}.png')
total += sum(p.stat().st_size for p in (UI / 'crew').iterdir())
(UI / 'art.js').write_text('// Generado por scripts/launcher/art.py: no se edita a mano.\nwindow.LAUNCHER_ART = ' + json.dumps({'scenes': SCENES, 'crews': crews, 'mons': used}, separators=(',', ':')) + ';\n')
print(f'{len(SCENES)} escenarios, {len(used)} Pokemon, {total / 1048576:.1f} MB')
