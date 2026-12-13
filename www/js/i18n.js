// Idiomas de la app: español (por defecto) e inglés.
// Las claves son el texto en español; EN guarda su traducción. {var} se sustituye.
const KEY = 'rp-lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {}
  return (navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
}

export const lang = detect();
document.documentElement.lang = lang;

export function t(s, vars) {
  let r = (lang === 'en' && EN[s]) || s;
  if (vars) r = r.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return r;
}

export function setLang(l) {
  try { localStorage.setItem(KEY, l); } catch {}
  location.reload();
}

export const locale = () => (lang === 'en' ? 'en-GB' : 'es-ES');

const EN = {
  // navegación
  'Partida': 'Game', 'Colección': 'Collection', 'Escáner': 'Scanner', 'Mazos': 'Decks', 'Marcador': 'Scoreboard',
  'Ajustes de la app': 'App settings', 'Idioma': 'Language', 'Ajustes': 'Settings',
  'La app se recargará para aplicar el idioma.': 'The app will reload to apply the language.',
  'Acerca de': 'About',
  'App no oficial hecha por fans. Riftbound y League of Legends son marcas de Riot Games. Datos de cartas: Riftcodex.':
    'Unofficial fan-made app. Riftbound and League of Legends are trademarks of Riot Games. Card data: Riftcodex.',
  'Cerrar': 'Close',

  // dominios, tipos, rarezas
  'Furia': 'Fury', 'Calma': 'Calm', 'Mente': 'Mind', 'Cuerpo': 'Body', 'Caos': 'Chaos', 'Orden': 'Order',
  'Leyenda': 'Legend', 'Unidad': 'Unit', 'Hechizo': 'Spell', 'Equipo': 'Gear', 'Runa': 'Rune',
  'Campo de batalla': 'Battlefield', 'Ficha': 'Token',
  'Común': 'Common', 'Infrecuente': 'Uncommon', 'Rara': 'Rare', 'Épica': 'Epic',

  // marcador
  'Jugador {n}': 'Player {n}', 'Nada que deshacer': 'Nothing to undo', '↶ Deshecho': '↶ Undone',
  'Ya puntuaste aquí este turno': 'You already scored here this turn',
  'Último punto: no se puede ganar conquistando un solo campo. Roba 1 carta.':
    'Final point: you can’t win by conquering a single battlefield. Draw 1 card.',
  '{name} conquista {bf} · roba carta (último punto)': '{name} conquers {bf} · draws a card (final point)',
  '{name} conquista {bf} → {score}': '{name} conquers {bf} → {score}',
  '{name} toma {bf}': '{name} takes {bf}',
  'Turno {turn} · {name} mantiene {n} campo(s) → {score}': 'Turn {turn} · {name} holds {n} battlefield(s) → {score}',
  '{name} mantiene {n} campo(s): +{n}': '{name} holds {n} battlefield(s): +{n}',
  'Turno {turn} · {name}': 'Turn {turn} · {name}', 'Turno de {name}': '{name}’s turn',
  'campo': 'battlefield', 'manual': 'manual',
  'La Grieta ha hablado': 'The Rift has spoken', 'Victoria': 'Victory', 'Seguir': 'Continue', 'Revancha': 'Rematch',
  '{name} juega con {legend}': '{name} plays {legend}', 'ninguna leyenda': 'no legend',
  'Buscar leyenda o campeón…': 'Search legend or champion…', 'Quitar leyenda': 'Remove legend',
  'Descarga primero la base de cartas en la pestaña Colección para poder elegir Leyenda.':
    'Download the card database in the Collection tab first to pick a Legend.',
  'Leyenda de {name}': '{name}’s Legend', 'Elegir leyenda': 'Choose legend', 'Leyenda tomada del mazo': 'Legend taken from the deck',
  'Buscar campo de batalla…': 'Search battlefield…',
  'Descarga la base de cartas en Colección para elegir campos con imagen. Mientras, puedes escribir el nombre:':
    'Download the card database in Collection to pick battlefields with images. Meanwhile, you can type the name:',
  'Usar el nombre escrito': 'Use typed name', 'Campo elegido al azar del mazo de {name}': 'Random battlefield from {name}’s deck',
  'Azar: mazo {name}': 'Random: {name}’s deck', 'Azar: todos': 'Random: all', 'Vaciar': 'Clear',
  'Campo de batalla {n}': 'Battlefield {n}', 'Campo {n}': 'Battlefield {n}',
  'Asigna un mazo con campos de batalla a cada jugador': 'Assign a deck with battlefields to each player',
  'Campos sorteados de cada mazo': 'Battlefields drawn from each deck',
  '{name} conquista': '{name} conquers', 'Dejar sin control': 'Leave uncontrolled', 'Cambiar campo': 'Change battlefield',
  '— Sin mazo asignado —': '— No deck assigned —', 'Puntos para ganar': 'Points to win',
  '8 · 1 contra 1': '8 · 1 vs 1', '11 · 2 contra 2': '11 · 2 vs 2',
  'Sortear campos de los mazos': 'Draw battlefields from decks', 'Empieza {name}': '{name} goes first',
  '¿Quién empieza?': 'Who goes first?', 'Historial de la partida': 'Game log', 'Nueva partida': 'New game',
  'Se pondrán los marcadores a 0. Se mantienen nombres, colores y campos.': 'Scores will reset to 0. Names, colours and battlefields are kept.',
  'Cancelar': 'Cancel', 'Ajustes de partida': 'Game settings', 'Aún no hay movimientos': 'No moves yet', 'Historial': 'Log',
  'Su turno': 'Their turn', 'Restar punto': 'Remove point', 'Sumar punto': 'Add point', 'de {n}': 'of {n}',
  'Inicio de turno': 'Start of turn', 'Elegir campo': 'Choose battlefield', 'Deshacer': 'Undo', 'Turno {n}': 'Turn {n}',
  'Pantalla dividida': 'Split screen', 'Pantalla dividida: cara a cara': 'Split screen: face to face', 'Vista normal': 'Normal view',

  // colección
  'Nombre, código (OGN-012) o etiqueta…': 'Name, code (OGN-012) or tag…', 'Todas las expansiones': 'All sets',
  'Todos los tipos': 'All types', 'Sólo mi colección': 'Only my collection', 'Ocultar variantes': 'Hide variants',
  'Únicas': 'Unique', 'Copias': 'Copies', 'Foil': 'Foil', 'Progreso y opciones': 'Progress and options',
  '{n} cartas': '{n} cards', '{n} cartas descargadas': '{n} cards downloaded', 'Página {p} de {t}': 'Page {p} of {t}',
  'No se pudo descargar: {msg}. Comprueba la conexión.': 'Download failed: {msg}. Check your connection.',
  'Descargar base de cartas': 'Download card database', 'Tu grimorio está vacío': 'Your grimoire is empty',
  'Descarga una vez la base de datos de cartas de Riftbound (≈1.500 cartas). Después funciona sin conexión; las imágenes se cargan cuando hay red.':
    'Download the Riftbound card database once (≈1,500 cards). It then works offline; images load when you’re online.',
  'Normal': 'Normal', 'Quitar': 'Remove', 'Añadir': 'Add', 'Añadida a {name}': 'Added to {name}', 'No se pudo añadir': 'Could not add',
  'Añadir al mazo': 'Add to deck', 'Energía': 'Energy', 'Poder': 'Power', 'Fuerza': 'Might',
  'Progreso por expansión': 'Progress by set', 'Datos': 'Data', 'Actualizando base de cartas…': 'Updating card database…',
  '{n} cartas actualizadas': '{n} cards updated', 'Error: {msg}': 'Error: {msg}', 'Actualizar base de cartas': 'Update card database',
  'Colección copiada al portapapeles': 'Collection copied to clipboard', 'Exportar': 'Export',
  'Exportar colección (texto)': 'Export collection (text)', 'Importar colección': 'Import collection',
  'Base de cartas: {date} · Datos de Riftcodex (api.riftcodex.com)': 'Card database: {date} · Data from Riftcodex (api.riftcodex.com)',
  'Pega una lista con el formato de exportación. Se sumará a tu colección actual.': 'Paste a list in the export format. It will be added to your current collection.',
  'Importar': 'Import', '{ok} líneas importadas': '{ok} lines imported', ' · {bad} sin reconocer': ' · {bad} not recognised',

  // escáner
  'Leyendo carta…': 'Reading card…', 'Toca la carta correcta para guardarla': 'Tap the right card to save it',
  'No se reconoció. Acerca la carta y evita reflejos.': 'Not recognised. Move closer and avoid glare.',
  'Error de OCR: {msg}': 'OCR error: {msg}', 'La cámara aún no está lista': 'The camera isn’t ready yet',
  'Sin coincidencias': 'No matches', 'Buscar a mano': 'Search manually', '¿No está? Buscar a mano': 'Not there? Search manually',
  'código': 'code', 'nombre': 'name', '✓ {name} · tienes {n}': '✓ {name} · you have {n}', ' (foil)': ' (foil)',
  'Guardada. Coloca la siguiente carta.': 'Saved. Place the next card.', 'Nombre o código…': 'Name or code…',
  'Buscar carta': 'Search card', 'Escaneadas: {n}': 'Scanned: {n}', 'Deshecho: {name}': 'Undone: {name}',
  'Deshacer última': 'Undo last', 'Primero, la base de cartas': 'First, the card database',
  'El escáner compara lo que ve con la base de datos. Descárgala desde la pestaña Colección.':
    'The scanner compares what it sees with the database. Download it from the Collection tab.',
  'Ir a Colección': 'Go to Collection', 'Encuadra la carta dentro del marco': 'Fit the card inside the frame',
  'Escanear': 'Scan', 'Auto': 'Auto', 'Escanear desde una foto': 'Scan from a photo', 'Añadir a mano': 'Add manually',
  'No se pudo cargar el OCR': 'Could not load OCR',
  'Sin acceso a la cámara. Concede el permiso o escanea desde una foto.': 'No camera access. Grant permission or scan from a photo.',

  // mazos
  'Nuevo mazo': 'New deck', 'Mazo {n}': 'Deck {n}', 'Sin mazos todavía': 'No decks yet',
  'Crea tu primer mazo: elige una Leyenda y el resto de cartas se filtrarán por su identidad de dominio.':
    'Create your first deck: choose a Legend and the other cards will be filtered by its domain identity.',
  'Sin Leyenda': 'No Legend', 'Runas {n}/12': 'Runes {n}/12', 'Campos {n}/3': 'Battlefields {n}/3',
  'Legal': 'Legal', 'Incompleto': 'Incomplete', 'Leyenda: {name}': 'Legend: {name}', 'Elige una Leyenda': 'Choose a Legend',
  'Campeón elegido: {name}': 'Chosen champion: {name}', 'El campeón no coincide con la Leyenda': 'The champion doesn’t match the Legend',
  'Elige tu campeón': 'Choose your champion', 'Mazo principal: {n}/40': 'Main deck: {n}/40',
  'Más de 3 copias: {list}': 'More than 3 copies: {list}', 'Máximo 3 copias por nombre': 'Maximum 3 copies per name',
  'Runas: {n}/12': 'Runes: {n}/12', 'Campos de batalla: {n}/3': 'Battlefields: {n}/3', ' (repetidos)': ' (duplicates)',
  'Hay cartas de firma de otro campeón': 'There are signature cards from another champion', 'Cartas de firma: {n}/3': 'Signature cards: {n}/3',
  'Fuera de dominio: {list}': 'Outside domain: {list}', 'Identidad de dominio correcta': 'Domain identity OK',
  'Ya tienes 3 campos de batalla': 'You already have 3 battlefields', 'Ese campo ya está en el mazo': 'That battlefield is already in the deck',
  'Ya tienes 12 runas': 'You already have 12 runes', 'Máximo 3 copias de {name}': 'Maximum 3 copies of {name}',
  'Este tipo de carta no va en el mazo': 'This card type doesn’t go in the deck', 'Volver': 'Back', 'Opciones': 'Options', 'Mazo': 'Deck',
  'Campeón': 'Champion', 'Principal {n}': 'Main {n}', 'Mazo legal': 'Legal deck', '{ok}/{n} requisitos': '{ok}/{n} requirements',
  'Ver detalles': 'See details', 'Añadir cartas': 'Add cards', 'Requisitos del mazo': 'Deck requirements',
  'Pulsa + para añadir cartas': 'Tap + to add cards', '{type} · {n}': '{type} · {n}', 'Te faltan copias': 'You’re missing copies',
  'tienes {n}': 'have {n}', 'Elige Leyenda': 'Choose Legend', 'Elige campeón': 'Choose champion',
  'Añadir al mazo principal': 'Add to main deck', 'Añadir runas': 'Add runes', 'Añadir campos de batalla': 'Add battlefields',
  'Consejo: elige antes la Leyenda para filtrar por dominio': 'Tip: choose the Legend first to filter by domain',
  'Buscar…': 'Search…', 'Principal: {n}/40': 'Main: {n}/40', '{n} opciones': '{n} options', 'Sólo legales': 'Legal only',
  'Leyenda:': 'Legend:', 'Campeón:': 'Champion:', 'Principal:': 'Main:', 'Runas:': 'Runes:', 'Campos:': 'Battlefields:',
  'Importar mazo': 'Import deck', 'Pega una lista exportada desde RiftPocket (u otra con el formato "cantidad nombre").':
    'Paste a list exported from RiftPocket (or any list in "quantity name" format).',
  'Mazo importado': 'Imported deck', 'Importado · {n} cartas no encontradas': 'Imported · {n} cards not found',
  'Lista copiada al portapapeles': 'List copied to clipboard', 'Copiar lista': 'Copy list', ' (copia)': ' (copy)',
  'Duplicar': 'Duplicate', 'Cartas que me faltan': 'Cards I’m missing', 'Borrar mazo': 'Delete deck',
  '¿Seguro que quieres borrar "{name}"?': 'Are you sure you want to delete "{name}"?', 'Borrar': 'Delete',
  'Mantener': 'Hold', 'Conquista': 'Conquest', 'Conquista · roba carta': 'Conquest · draw a card', 'Ajuste manual': 'Manual adjustment',
  'Manual': 'Manual', 'Aún no se ha puntuado': 'No points scored yet', 'Puntos': 'Points', 'Registro': 'Log',
  'Partidas anteriores': 'Past games', '{n} turnos': '{n} turns',
  'Todavía no hay partidas guardadas. Se guardan al empezar una nueva partida.': 'No saved games yet. Games are saved when you start a new one.',
  'Hold': 'Hold', 'Último punto': 'Final point',
  'Para ganar conquistando tienes que haber puntuado en todos los campos de batalla este turno. ¿Es así?': 'To win by conquering you must have scored every battlefield this turn. Is that the case?',
  'No · robo carta': 'No · draw a card', 'Sí · +1 punto': 'Yes · +1 point',
  '{name}: conquista en el último punto · roba carta': '{name}: conquest on final point · draws a card',
  'Roba 1 carta en lugar del punto': 'Draw 1 card instead of the point', '{name} mantiene → {score}': '{name} holds → {score}',
  '{name} conquista → {score}': '{name} conquers → {score}', 'Pasar turno': 'Next turn', 'Reiniciar todo': 'Reset everything',
  'Se borran puntos, leyendas, mazos asignados, campos de batalla y turnos. Se mantienen los nombres. La partida actual se guarda en el historial.':
    'Clears points, legends, assigned decks, battlefields and turns. Names are kept. The current game is saved to the log.',
  'Marcador reiniciado': 'Scoreboard reset', '{name} controla {bf}': '{name} controls {bf}', 'Lo controla {name}': 'Controlled by {name}',
  'Dividir': 'Split', 'Reiniciar': 'Reset',
  'Base de cartas actualizada': 'Card database updated',
  'Cambiar turno': 'Change turn', 'Quitar pantalla dividida': 'Disable split screen',
  'Turno {turn} de {name}: {time}': 'Turn {turn} of {name}: {time}', 'Partida {n} · el reloj de ronda sigue': 'Game {n} · round clock keeps running',
  'Siguiente partida': 'Next game', 'Duración: {time}': 'Duration: {time}', 'Media por turno: {time}': 'Average per turn: {time}', 'Partida {n}': 'Game {n}',
  'en curso': 'in progress', 'Sin puntos este turno': 'No points this turn', '¿Quién empieza? (moneda)': 'Who goes first? (coin)',
  'Reloj de ronda': 'Round clock', 'Siguiente partida / Reiniciar': 'Next game / Reset', 'Moneda: empieza {name}': 'Coin: {name} goes first',
  'Siguiente partida → Partida {n}': 'Next game → Game {n}',
  'Puntos y turnos a 0. Se mantienen nombres y leyendas. El reloj de ronda NO se reinicia.': 'Points and turns reset to 0. Names and legends are kept. The round clock is NOT reset.',
  '¿Tiramos la moneda para ver quién empieza?': 'Flip the coin to see who goes first?', 'No': 'No', 'Tirar moneda': 'Flip coin',
  'Todo a cero: puntos, leyendas, partidas de la ronda y reloj.': 'Everything to zero: points, legends, games in the round and clock.',
  'Decide al azar quién empieza.': 'Randomly decide who goes first.', 'Pausar': 'Pause', 'Iniciar': 'Start', 'Minutos': 'Minutes',
  'Duración de ronda: {min} min': 'Round length: {min} min', 'Reloj reiniciado': 'Clock reset', 'Reiniciar reloj': 'Reset clock',
  'Duración de la ronda': 'Round length', 'Ronda de {min} minutos': '{min}-minute round', 'Usar': 'Use',
  'El reloj sigue corriendo entre partidas de la misma ronda y aunque cierres la app. Sólo se reinicia con «Reiniciar reloj» o «Reiniciar todo».':
    'The clock keeps running between games of the same round, even if you close the app. It only resets with “Reset clock” or “Reset everything”.',
  '¡Tiempo de ronda agotado!': 'Round time is up!', 'Ronda': 'Round', 'Turno': 'Turn', 'Repetir': 'Flip again', 'Aceptar': 'OK',
  'Se borran puntos, leyendas, mazos asignados, turnos y el reloj de ronda. Se mantienen los nombres. La partida actual se guarda en el historial.':
    'Clears points, legends, assigned decks, turns and the round clock. Names are kept. The current game is saved to the log.',
  'Ver texto leído': 'Show OCR text', 'Texto leído': 'OCR text', 'Código / carta': 'Code / card', 'Nombre': 'Name',
  'Resolución de cámara: {r}. Si el texto sale vacío o sin sentido: más luz, sin reflejos y que la carta llene el marco.':
    'Camera resolution: {r}. If the text is empty or garbled: more light, no glare and make the card fill the frame.',
  'Carta recta llenando el marco, con buena luz y sin reflejos': 'Card straight, filling the frame, good light, no glare',
  'Anterior': 'Previous', 'Siguiente': 'Next',
  'Escáner de cartas': 'Card scanner',
  'Usa la cámara de Google: enfoca sola, detecta los bordes y endereza la carta. Puedes escanear varias seguidas y revisarlas al final.':
    'Uses Google’s camera: it focuses automatically, detects the edges and straightens the card. You can scan several in a row and review them at the end.',
  'Escanear cartas': 'Scan cards', 'Usar la cámara en directo (modo antiguo)': 'Use live camera (old mode)', 'Volver al escáner de Google': 'Back to Google scanner',
  'Descargando el escáner de Google (sólo la primera vez)…': 'Downloading Google scanner (first time only)…',
  'Descargando el escáner de Google… {p}%': 'Downloading Google scanner… {p}%', 'Leyendo carta {i} de {n}…': 'Reading card {i} of {n}…',
  'No se pudo usar el escáner de Google: {msg}': 'Could not use Google scanner: {msg}', 'Puedes usar el modo de cámara en directo': 'You can use the live camera mode',
  'Revisa las cartas escaneadas ({n})': 'Review scanned cards ({n})', 'Descartar todo': 'Discard all', 'Incluir': 'Include', 'Cambiar': 'Change', 'Texto': 'Text',
  'Añadir {n} a la colección': 'Add {n} to collection', 'Elige la carta correcta': 'Choose the right card',
  'Sugerencias del escáner, o busca por nombre o código.': 'Scanner suggestions, or search by name or code.',
  '{n} cartas añadidas a tu colección': '{n} cards added to your collection',
  '¿Quién empieza la partida?': 'Who starts the game?', 'Partida {n}. Elige el jugador que juega el primer turno.': 'Game {n}. Choose the player who takes the first turn.',
  'Elige el jugador o tira la moneda.': 'Pick the player or flip the coin.', 'fin de ronda {n}': 'end of round {n}',
  'Continuar': 'Continue',
  'Side': 'Side', 'Añadir al banquillo': 'Add to sideboard', 'En el banquillo sólo van unidades, hechizos y equipo': 'Only units, spells and gear go in the sideboard',
  'Pega una lista en formato Piltover Archive (Legend / Champion / MainDeck / Battlefields / Runes / Sideboard) o carga un .txt.':
    'Paste a list in Piltover Archive format (Legend / Champion / MainDeck / Battlefields / Runes / Sideboard) or load a .txt.',
  'en torneo deben ser 40 exactas': 'tournaments require exactly 40', 'Máximo 3 copias por nombre (principal + banquillo)': 'Maximum 3 copies per name (main + sideboard)',
  'Banquillo: {n}/10': 'Sideboard: {n}/10', 'máximo 10': 'maximum 10', 'Prohibidas: {list}': 'Banned: {list}',
  'Sin cartas prohibidas (lista del {date})': 'No banned cards (list of {date})', 'Prohibida sólo en 2v2: {list}': 'Banned in 2v2 only: {list}',
  'El banquillo admite 10 cartas como máximo': 'The sideboard holds 10 cards at most', 'Con prohibidas': 'Has bans',
  'Prohibida en 2v2': 'Banned in 2v2', 'Prohibida en Standard': 'Banned in Standard',
  'Prohibida en 2v2 Constructed': 'Banned in 2v2 Constructed', 'Prohibida en Constructed (Standard y 2v2)': 'Banned in Constructed (Standard and 2v2)',
  'Lista de cartas prohibidas actualizada ({date})': 'Banned list updated ({date})', '{n} cartas nuevas añadidas a la base': '{n} new cards added to the database',
  'Tema': 'Theme', 'La Grieta: oro y cian hextech': 'The Rift: gold and hextech cyan', 'Latón de Piltover y quimtec de Zaun': 'Piltover brass and Zaun chemtech',
  'Neón rosa y violeta, escenario pop': 'Pink and violet neon, pop stage', 'Acero, negro y rojo heavy metal': 'Steel, black and heavy-metal red',
  'Flor de cerezo y magia espiritual': 'Cherry blossom and spirit magic', 'Bronce, carmesí y conquista': 'Bronze, crimson and conquest',
  'Plata, azul real y luz': 'Silver, royal blue and light', 'Arena dorada y turquesa del Ascenso': 'Golden sand and Ascended turquoise',
  'Niebla negra y fantasmas verdes': 'Black mist and green ghosts', 'Hielo puro y escarcha': 'Pure ice and frost', 'Jonia': 'Ionia', 'Islas de la Sombra': 'Shadow Isles',
  'Te faltan': 'Missing', 'Cargar archivo .txt': 'Load .txt file', 'Guardado en {path}': 'Saved to {path}',
  'No se pudo guardar: {msg}': 'Could not save: {msg}', 'Guardar como .txt': 'Save as .txt', 'Compartir .txt': 'Share .txt',
  'No se pudo compartir: {msg}': 'Could not share: {msg}', '¡Tienes todas las cartas de este mazo!': 'You own every card in this deck!',
};
