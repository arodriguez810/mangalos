"""
Ajusta el AndroidManifest.xml que genera `tauri android init` (lo usa .github/workflows/launcher.yml):

- `android:hardwareAccelerated="true"` en la aplicacion y en la actividad: el juego pinta con WebGL y la WebView tiene
  que componer en la GPU (14-dic: "debe tener permiso a hardware acceleration").
- `android:largeHeap="true"`: las texturas del combate y de los mapas pesan; con el tope normal de memoria Android
  cerraba la app en los moviles con poca RAM.
- La actividad no se reinicia al girar la pantalla, cambiar el teclado o el tamano (`configChanges`): reiniciarla
  recargaria el juego entero.

Uso: python3 android-manifest.py <ruta al AndroidManifest.xml>
"""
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
open(path, 'w', encoding='utf-8').write(text)
print(f'[android-manifest] {path}: aceleracion por hardware y memoria grande')
