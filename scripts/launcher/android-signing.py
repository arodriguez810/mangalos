"""
Anade la firma de release al proyecto de Android que genera `tauri android init` (gen/android/app/build.gradle.kts),
leyendo `keystore.properties` (lo escribe el flujo de GitHub Actions con los secretos). Es la receta de la
documentacion de Tauri v2 para firmar en Android. Uso: python3 android-signing.py app/build.gradle.kts
"""
import sys

path = sys.argv[1]
text = open(path).read()
if 'signingConfigs' in text:
    sys.exit(0)
text = 'import java.util.Properties\nimport java.io.FileInputStream\n' + text
block = '''android {
    signingConfigs {
        create("release") {
            val keystorePropertiesFile = rootProject.file("keystore.properties")
            val keystoreProperties = Properties()
            if (keystorePropertiesFile.exists()) {
                keystoreProperties.load(FileInputStream(keystorePropertiesFile))
            }
            keyAlias = keystoreProperties["keyAlias"] as String
            keyPassword = keystoreProperties["keyPassword"] as String
            storeFile = file(keystoreProperties["storeFile"] as String)
            storePassword = keystoreProperties["storePassword"] as String
        }
    }
'''
text = text.replace('android {\n', block, 1)
text = text.replace('getByName("release") {\n', 'getByName("release") {\n            signingConfig = signingConfigs.getByName("release")\n', 1)
open(path, 'w').write(text)
print('firma de release anadida a', path)
