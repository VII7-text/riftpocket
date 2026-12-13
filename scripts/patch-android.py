# Ajustes nativos de RiftPocket sobre el proyecto Android generado por Capacitor.
import pathlib
m = pathlib.Path('android/app/src/main')
p = m/'AndroidManifest.xml'; s = p.read_text()
if 'CAMERA' not in s:
    s = s.replace('android:launchMode="singleTask"', 'android:launchMode="singleTask"\n            android:screenOrientation="portrait"')
    s = s.replace('<uses-permission android:name="android.permission.INTERNET" />', '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />')
    p.write_text(s)
p = m/'java/com/riftpocket/app/MainActivity.java'; s = p.read_text()
if 'KEEP_SCREEN_ON' not in s:
    s = s.replace('import android.os.Bundle;', 'import android.os.Bundle;\nimport android.view.WindowManager;')
    s = s.replace('EdgeToEdge.enable(this);', 'EdgeToEdge.enable(this);\n        // La pantalla no se apaga mientras se juega una partida\n        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);')
    p.write_text(s)
p = m/'res/values/ic_launcher_background.xml'; p.write_text(p.read_text().replace('#FFFFFF', '#060B14'))
p = m/'AndroidManifest.xml'; s = p.read_text()
if 'WRITE_EXTERNAL_STORAGE' not in s:
    s = s.replace('<uses-permission android:name="android.permission.CAMERA" />', '<uses-permission android:name="android.permission.CAMERA" />\n    <!-- Guardar mazos .txt en Documentos (sólo hace falta en Android 9 y anteriores) -->\n    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />\n    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="29" />')
    p.write_text(s)
print('Android parcheado')
