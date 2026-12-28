#!/usr/bin/env bash
# Deja lista la actualizacion del lanzador (docs/DISTRIBUCION.md, "El lanzador se actualiza solo"), cuando GitHub ha
# acabado de compilar lo que lanzo `publish-public.sh`:
#
#   ./scripts/launcher/update-feed.sh 1.0.6
#
# 1. Baja de la Release `launcher-v<version>` los instaladores.
# 2. Vuelve a firmar el apk con la clave de Android de siempre: el que sale de GitHub lleva una de prueba distinta cada vez,
#    y Android no deja poner uno encima de otro si la firma cambia.
# 3. Firma con la clave de actualizacion lo que baja el propio lanzador y escribe `assets/launcher-update.json`.
# 4. Marca la Release como la ultima (los botones de la web) y pone la version en `assets/downloads.json`.
#
# Despues, `./scripts/dist/ftp-web.sh` lo sube: desde ese momento todos los lanzadores piden actualizarse.
#
# Las claves estan solo en el llavero del Mac (servicio `mangalos-lanzador`): `firma` y `firma-clave` (minisign, su mitad
# publica esta en `tauri.conf.json`), `android` y `android-clave` (el keystore, en base64). **Si se pierden, nadie puede
# volver a actualizarse solo**: habria que bajar el lanzador a mano otra vez.
set -euo pipefail
VERSION="${1:?Falta la version, por ejemplo: ./scripts/launcher/update-feed.sh 1.0.6}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REPO=arodriguez810/mangalos
TAG="launcher-v$VERSION"
WORK="$ROOT/tmp/launcher-feed/$VERSION"
TOOLS="$ROOT/tmp/launcher-feed/tools"
ASSETS="$ROOT/packages/web/site/assets"
key() { security find-generic-password -s mangalos-lanzador -a "$1" -w; }
mkdir -p "$WORK" "$TOOLS"
echo "[feed] bajando $TAG"
gh release download "$TAG" --repo "$REPO" --dir "$WORK" --clobber
for f in MANGALOS-Windows.exe MANGALOS-Windows.msi MANGALOS-macOS.dmg MANGALOS-macOS.app.tar.gz MANGALOS-Linux.AppImage MANGALOS-Linux.deb MANGALOS-Android.apk; do
  [ -s "$WORK/$f" ] || { echo "[feed] falta $f en la Release: no se publica nada" >&2; exit 1; }
done

if [ ! -f "$TOOLS/apksigner.jar" ]; then
  curl -fsSL https://dl.google.com/android/repository/build-tools_r34-linux.zip -o "$TOOLS/bt.zip"
  unzip -qjo "$TOOLS/bt.zip" '*/lib/apksigner.jar' -d "$TOOLS"; rm "$TOOLS/bt.zip"
fi
echo "[feed] firmando el apk"
KS="$(key android)" KPW="$(key android-clave)" docker run --rm -e KS -e KPW -v "$WORK":/w -v "$TOOLS":/t:ro eclipse-temurin:17-jdk sh -ec '
  echo "$KS" | base64 -d > /tmp/k.p12
  java -jar /t/apksigner.jar sign --ks /tmp/k.p12 --ks-type PKCS12 --ks-key-alias mangalos --ks-pass env:KPW --key-pass env:KPW --out /tmp/a.apk /w/MANGALOS-Android.apk
  java -jar /t/apksigner.jar verify --print-certs /tmp/a.apk | head -3
  cat /tmp/a.apk > /w/MANGALOS-Android.apk'

echo "[feed] firmando la actualizacion"
TAURI_SIGNING_PRIVATE_KEY="$(key firma)" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(key firma-clave)" docker run --rm -e TAURI_SIGNING_PRIVATE_KEY -e TAURI_SIGNING_PRIVATE_KEY_PASSWORD -v "$WORK":/w node:22-bookworm-slim sh -ec '
  cd /tmp && npm init -y > /dev/null && npm i --no-audit --no-fund @tauri-apps/cli@2 > /dev/null
  for f in MANGALOS-Windows.exe MANGALOS-Windows.msi MANGALOS-macOS.app.tar.gz MANGALOS-Linux.AppImage MANGALOS-Linux.deb; do npx tauri signer sign "/w/$f" > /dev/null; done'

echo "[feed] publicando la Release"
gh release upload "$TAG" --repo "$REPO" --clobber "$WORK/MANGALOS-Android.apk"
gh release edit "$TAG" --repo "$REPO" --latest --draft=false --prerelease=false > /dev/null

VERSION="$VERSION" WORK="$WORK" ASSETS="$ASSETS" BASE="https://github.com/$REPO/releases/download/$TAG" python3 - <<'PY'
import datetime, json, os
env = os.environ
sig = lambda name: open(f"{env['WORK']}/{name}.sig").read().strip()
item = lambda name: {'signature': sig(name), 'url': f"{env['BASE']}/{name}"}
feed = {
    'version': env['VERSION'],
    'pub_date': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'platforms': {
        'windows-x86_64': item('MANGALOS-Windows.exe'),
        'windows-x86_64-msi': item('MANGALOS-Windows.msi'),
        'darwin-x86_64': item('MANGALOS-macOS.app.tar.gz'),
        'darwin-aarch64': item('MANGALOS-macOS.app.tar.gz'),
        'linux-x86_64': item('MANGALOS-Linux.AppImage'),
        'linux-x86_64-deb': item('MANGALOS-Linux.deb'),
    },
}
with open(f"{env['ASSETS']}/launcher-update.json", 'w') as out:
    json.dump(feed, out, indent=2)
    out.write('\n')
path = f"{env['ASSETS']}/downloads.json"
text = open(path).read()
old = json.loads(text)['launcher']
open(path, 'w').write(text.replace(f'"launcher": "{old}"', f'"launcher": "{env["VERSION"]}"', 1))
print(f"[feed] downloads.json: {old} -> {env['VERSION']}")
PY
echo "[feed] listo: ./scripts/dist/ftp-web.sh lo sube"
