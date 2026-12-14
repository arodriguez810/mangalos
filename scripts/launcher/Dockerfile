# Compila el lanzador para Linux (docs/DISTRIBUCION.md): sirve para comprobar el codigo de Rust sin instalar nada en
# el Mac. Los instaladores de verdad de Mac, Windows, Linux, Android e iOS los saca GitHub Actions (.github/workflows/launcher.yml).
FROM rust:1-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev libsoup-3.0-dev pkg-config file \
 && rm -rf /var/lib/apt/lists/*
