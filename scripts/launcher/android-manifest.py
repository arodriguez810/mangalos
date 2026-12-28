"""
Ajusta el AndroidManifest.xml que genera `tauri android init` (lo usa .github/workflows/launcher.yml):

- `android:hardwareAccelerated="true"` en la aplicacion y en la actividad: el juego pinta con WebGL y la WebView tiene
  que componer en la GPU (14-dic: "debe tener permiso a hardware acceleration").
- `android:largeHeap="true"`: las texturas del combate y de los mapas pesan; con el tope normal de memoria Android
  cerraba la app en los moviles con poca RAM.
- La actividad no se reinicia al girar la pantalla, cambiar el teclado o el tamano (`configChanges`): reiniciarla
  recargaria el juego entero.

- El permiso `REQUEST_INSTALL_PACKAGES`: el lanzador baja su version nueva y abre el instalador del sistema (27-dic).
- Una regla para R8 (`app/mangalos.pro`): al compilar se quitaba `FileProvider.getUriForFile`, que solo se llama desde Rust.

Uso: python3 android-manifest.py <ruta al AndroidManifest.xml>
"""
import os
import re
import sys

path = sys.argv[1]
text = open(path, encoding='utf-8').read()


def set_attr(tag_text: str, name: str, value: str) -> str:
    """Pone (o cambia) un atributo dentro de la etiqueta de apertura dada."""
    pattern = re.compile(r'\s' + re.escape(name) + r'="[^"]*"')
    if pattern.search(tag_text):
        return pattern.sub(f' {name}="{value}"', tag_text, count=1)
    return re.sub(r'(<\w[\w.]*)', rf'\1 {name}="{value}"', tag_text, count=1)


def patch(tag: str, attrs: dict) -> None:
    global text
    match = re.search(r'<' + tag + r'\b[^>]*>', text, flags=re.S)
    if not match:
        sys.exit(f'No encuentro <{tag}> en {path}')
    opening = match.group(0)
    for name, value in attrs.items():
        opening = set_attr(opening, name, value)
    text = text[: match.start()] + opening + text[match.end():]


patch('application', {'android:hardwareAccelerated': 'true', 'android:largeHeap': 'true'})
patch('activity', {
    'android:hardwareAccelerated': 'true',
    'android:configChanges': 'orientation|keyboardHidden|keyboard|screenSize|locale|screenLayout|smallestScreenSize|uiMode',
})
if 'REQUEST_INSTALL_PACKAGES' not in text:
    text = text.replace('<application', '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application', 1)
if '.fileprovider' not in text:
    sys.exit(f'No encuentro el FileProvider en {path}: sin el no se puede abrir el instalador (`android_install` de lib.rs)')
open(path, 'w', encoding='utf-8').write(text)
print(f'[android-manifest] {path}: aceleracion por hardware y memoria grande')
# El proyecto de Tauri aplica todos los .pro que haya en app/.
rules = os.path.join(os.path.dirname(path), '..', '..', 'mangalos.pro')
open(rules, 'w', encoding='utf-8').write('-keep class androidx.core.content.FileProvider { public static *** getUriForFile(...); }\n')
print(f'[android-manifest] {os.path.normpath(rules)}')
