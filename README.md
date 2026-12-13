# RiftPocket

App Android para jugar y coleccionar **Riftbound** (el juego de cartas de League of Legends).
Es una app hecha por fans y **no oficial**: no está afiliada a Riot Games.

## Qué hace

| Pestaña | Funciones |
|---|---|
| **Partida** | Marcador 1 contra 1 a 8 puntos (11 en 2v2), con un carril de 8 casillas por jugador. Tiene **pantalla dividida cara a cara**: la mitad de arriba se gira 180°. Puedes **elegir los 2 campos de batalla en juego**, buscándolos por nombre o sorteándolos de los mazos de cada jugador, y marcar quién controla cada uno. Cada jugador tiene dos botones para puntuar: **Conquista +1** y **Hold +1**. También tiene un **−1** para corregir. Si conquistas cuando estás a un punto de ganar, la app te pregunta si has puntuado en todos los campos ese turno; si no, robas carta. Los turnos van **Turno 1 · J1 → Turno 1 · J2 (fin de ronda 1) → Turno 2 · J1…**, y al empezar cada partida eliges quién empieza o tiras la moneda. En el centro está el botón **Cambiar turno** (sumar puntos no cambia el turno) y un **reloj de ronda** con cuenta atrás configurable que no se reinicia entre partidas de la misma ronda. El botón **Reiniciar** ofrece **Siguiente partida** (partida 2, 3…, el reloj sigue) o **Reiniciar todo** (también el reloj), y una **moneda animada** para decidir quién empieza. El historial guarda cuánto duró cada turno. Cada jugador puede **elegir la Leyenda** con la que juega: su arte aparece de fondo y su dominio marca el color. El **historial de puntos** muestra, turno a turno, cuándo se puntuó y cómo (mantener, conquista, conquista que se convierte en robar carta o ajuste manual), con un resumen por jugador. Las **partidas anteriores** se guardan para revisarlas después. También incluye deshacer, «¿quién empieza?» y una pantalla de victoria. La pantalla no se apaga durante la partida. |
| **Colección** | Base de datos completa de cartas (unas 1.500), que se descarga una sola vez. Puedes buscar por nombre, código o etiqueta, y filtrar por expansión, tipo, dominio, «sólo mi colección» y variantes. La ficha de cada carta permite indicar cuántas tienes normales y cuántas foil. Muestra el progreso por expansión y permite exportar e importar la colección como texto. |
| **Escáner** | Usa el **escáner de documentos de Google (ML Kit)**: autoenfoque, detección de bordes y carta recortada y enderezada, y puedes escanear **varias cartas seguidas**. El **reconocimiento de texto de Google (ML Kit)** lee el código de colección y el nombre. Después revisas la lista (incluir o quitar, foil, cambiar la carta propuesta) y añades todas de una vez. Si el móvil no tiene servicios de Google, se usa el modo antiguo: cámara en directo con OCR Tesseract. |
| **Mazos** | Creador de mazos que comprueba las reglas oficiales: 1 Leyenda, un Campeón elegido que coincida con ella, 40 cartas o más en el mazo principal, un máximo de 3 copias por nombre, 12 runas, 3 campos de batalla distintos, un máximo de 3 cartas de firma y la identidad de dominio. El selector de cartas filtra sólo las legales. Además muestra la curva de energía, las cartas que te faltan según tu colección, y permite duplicar mazos, copiarlos como texto, **exportarlos como archivo .txt** (se guardan en Documentos/RiftPocket o se comparten por WhatsApp, Drive, etc.) e importarlos desde texto o desde un .txt. |

**Idioma:** español o inglés, a elegir en el engranaje de la barra superior (Ajustes de la app). La primera vez se usa el idioma del teléfono.

## Conseguir el APK sin instalar nada (recomendado)

El proyecto incluye un flujo de **GitHub Actions** que compila el APK en los servidores de GitHub de forma gratuita.

1. Crea un repositorio en GitHub, que puede ser privado.
2. Sube el contenido de esta carpeta:
   ```bash
   git init && git add . && git commit -m "RiftPocket"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/riftpocket.git
   git push -u origin main
   ```
3. En el repositorio, entra en la pestaña **Actions**, abre «Compilar APK» y espera unos 5 minutos a que aparezca el tick verde.
4. Abre la ejecución y descarga el artefacto **RiftPocket-apk** (viene en un .zip con `RiftPocket.apk` dentro).
5. Pasa el APK al móvil y ábrelo. Android te pedirá permitir «instalar apps de origen desconocido».

Cada vez que hagas `git push`, se genera un APK nuevo.

## Compilar en tu PC (Android Studio)

Necesitas **Node.js 24 o superior** (lo exige Capacitor 9), JDK 21 y Android Studio.

```bash
npm install
npm run sync          # copia www/ y los recursos offline al proyecto Android
npx cap open android  # abre Android Studio → Run ▶ o Build → Build APK(s)
```

Para probar la interfaz en el navegador: `npx http-server www` (la cámara sólo funciona en `localhost` o con HTTPS).

## Estructura

```
www/                 App web (HTML + CSS + JS sin framework ni bundler)
  index.html
  css/app.css        Tema visual hextech/Runaterra (Marcellus SC + Barlow Semi Condensed)
  js/app.js          Navegación por pestañas
  js/counter.js      Marcador y campos de batalla
  js/collection.js   Colección y ficha de carta
  js/scanner.js      Cámara + OCR + emparejado
  js/decks.js        Creador de mazos y reglas
  js/data.js         Datos (Riftcodex), colección, búsqueda
  js/db.js           IndexedDB (todo se guarda en el móvil)
  js/ui.js           Componentes e iconos
  js/i18n.js         Traducciones español / inglés
  js/clock.js        Reloj de ronda
  js/coin.js         Moneda animada
  js/cardtext.js     Texto de cartas con palabras clave e iconos
  js/files.js        Guardar y compartir .txt (plugins nativos)
android/             Proyecto nativo (Capacitor) con permiso de cámara
scripts/vendor.mjs   Copia OCR, fuentes y plugins nativos a www/vendor (offline)
scripts/make-icons.py Genera icono y splash
scripts/patch-android.py Reaplica los ajustes nativos si regeneras android/
.github/workflows/   Compilación automática del APK
```

Si borras la carpeta `android/` y la regeneras con `npx cap add android`, después ejecuta
`python3 scripts/patch-android.py` y `python3 scripts/make-icons.py`.

## Actualizaciones automáticas

- **Cartas nuevas:** al abrir la app con internet, si la base de cartas tiene más de 7 días, se actualiza sola en segundo plano y avisa de cuántas cartas nuevas hay. También se puede forzar en Colección → ⚙ → «Actualizar base de cartas».
- **Cartas prohibidas:** la lista está en **`bans.json`**, en la raíz de este repositorio. La app la descarga al arrancar y la guarda para usarla sin conexión. Cuando Riot publique baneos nuevos, edita `bans.json` en GitHub (lápiz ✏️ → Commit). No hace falta compilar ni reinstalar: los móviles la cogen la próxima vez que abran la app con internet.
  - Formato de cada carta: `{ "name": "Obelisk of Power", "code": "ogn-284" }`. El `code` es opcional.
  - `standard`: prohibidas en Standard y 2v2 · `only2v2`: sólo en 2v2 · `updated`: fecha de la lista (AAAA-MM-DD).
  - La dirección que usa la app está en `www/js/bans.js` (`BANS_URL`). Si cambias el nombre del repositorio o de tu usuario, cámbiala ahí.

## Datos y límites

- Las cartas e imágenes vienen de la API abierta **Riftcodex** (`api.riftcodex.com`). La primera descarga necesita internet. Después la app funciona sin conexión, aunque las imágenes se cargan cuando hay red y luego quedan en caché.
- El OCR está entrenado en inglés. El **código de colección** se lee igual sea cual sea el idioma de la carta, y es la forma más fiable de identificarla. Funciona mejor con buena luz, sin reflejos y con la carta llenando el marco.
- Los foils muy brillantes o las cartas con arte alternativo pueden necesitar elegir el candidato correcto o buscar a mano.
- No incluye precios de mercado.

Riftbound y League of Legends son marcas de Riot Games. Las imágenes de las cartas pertenecen a sus autores y se muestran desde Riftcodex.
