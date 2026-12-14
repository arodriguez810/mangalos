#!/usr/bin/env bash
# Publica una version del lanzador en el repositorio PUBLICO (arodriguez810/mangalos) y lanza alli su compilacion
# (docs/DISTRIBUCION.md, "El lanzador"):
#
#   ./scripts/launcher/publish-public.sh 1.0.0
#
# Copia al repositorio publico solo lo que hace falta para compilar el lanzador (packages/launcher,
# scripts/launcher y el workflow), tal y como esta en el ultimo commit de este repositorio, y sube la etiqueta
# `launcher-v<version>`. En el repositorio publico GitHub Actions es gratis (tambien Mac y Windows) y su GITHUB_TOKEN
# puede publicar sus propias Releases: el trabajo `publish` deja alli los instaladores con nombres fijos, que son los
# que bajan los botones de la web (`releases/latest/download/<nombre>`). El codigo del juego no sale de aqui.
set -euo pipefail
VERSION="${1:?Falta la version, por ejemplo: ./scripts/launcher/publish-public.sh 1.0.0}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PUBLIC="https://github.com/arodriguez810/mangalos.git"
if [ -n "$(git -C "$ROOT" status --porcelain -- packages/launcher scripts/launcher .github/workflows/launcher.yml)" ]; then
  echo "Hay cambios sin commit en el lanzador: se publica el ultimo commit, haz el commit antes." >&2
  exit 1
fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git clone -q "$PUBLIC" "$WORK"
cd "$WORK"
git checkout -q -B main
find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git -C "$ROOT" archive HEAD packages/launcher scripts/launcher .github/workflows/launcher.yml | tar -x
cat > README.md <<'EOF'
# MANGALOS

**https://mangalos.com/**

Descarga el lanzador de tu sistema en [Releases](../../releases/latest). El lanzador baja el juego la primera vez,
lo mantiene al dia y lo abre.

Download the launcher for your system from [Releases](../../releases/latest). It downloads the game the first time,
keeps it up to date and opens it.

Este repositorio solo contiene el lanzador (se compila aqui con GitHub Actions).
EOF
git add -A
if git diff --cached --quiet; then
  echo "[publicar] sin cambios en el codigo del lanzador"
else
  git commit -q -m "Lanzador $VERSION"
fi
git push -q origin main
git tag -f "launcher-v$VERSION"
git push -q -f origin "launcher-v$VERSION"
echo "[publicar] launcher-v$VERSION subida: la compilacion corre en https://github.com/arodriguez810/mangalos/actions"
