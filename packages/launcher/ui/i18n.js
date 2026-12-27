// Los textos del lanzador en los diez idiomas del juego (GAME_LANGUAGES). Cortos y sin adornos: es una pantalla de
// paso. `{mb}`, `{v}`, `{speed}`, `{eta}` se rellenan al pintar.
window.LAUNCHER_TEXTS = {
  es: {
    checking: 'Mirando si hay algo nuevo…', download: 'Bajando el juego', update: 'Bajando la actualización', install: 'Colocando los ficheros…',
    ready: 'Listo para jugar', play: 'Jugar', retry: 'Reintentar', offline: 'Sin conexión: juegas con lo que ya tienes.',
    firstNeedsNet: 'La primera vez hace falta internet para bajar el juego.', toGet: '{mb} MB por bajar', wifi: 'Son {mb} MB: mejor con Wi-Fi.',
    voices: 'Voces de los diálogos', voicesHint: 'Cada idioma son unos {mb} MB. Sin voces, los diálogos se leen.', repair: 'Reparar',
    repairAsk: '¿Borrar lo descargado y bajarlo otra vez?', yes: 'Sí', no: 'No', web: 'Web y ranking', version: 'Versión {v}',
    speed: '{speed}/s · faltan {eta}', failed: 'Se cortó la descarga. Vuelve a intentarlo: sigue por donde iba.', start: 'Empezar',
  },
  'es-do': {
    checking: 'Chequeando si hay algo nuevo…', download: 'Bajando el juego', update: 'Bajando la actualización', install: 'Poniendo los archivos…',
    ready: 'To’ listo pa’ jugar', play: 'Jugar', retry: 'Probar otra vez', offline: 'Sin internet: juegas con lo que ya tienes.',
    firstNeedsNet: 'La primera vez necesitas internet pa’ bajar el juego.', toGet: '{mb} MB por bajar', wifi: 'Son {mb} MB: mejor con Wi-Fi.',
    voices: 'Voces de los diálogos', voicesHint: 'Cada idioma son unos {mb} MB. Sin voces, los diálogos se leen.', repair: 'Arreglar',
    repairAsk: '¿Borrar lo bajado y bajarlo de nuevo?', yes: 'Sí', no: 'No', web: 'Web y ranking', version: 'Versión {v}',
    speed: '{speed}/s · faltan {eta}', failed: 'Se cortó la descarga. Dale otra vez: sigue donde iba.', start: 'Empezar',
  },
  en: {
    checking: 'Checking for something new…', download: 'Downloading the game', update: 'Downloading the update', install: 'Putting files in place…',
    ready: 'Ready to play', play: 'Play', retry: 'Retry', offline: 'Offline: you play with what you already have.',
    firstNeedsNet: 'The first time you need internet to download the game.', toGet: '{mb} MB to download', wifi: 'That’s {mb} MB: Wi-Fi is better.',
    voices: 'Dialogue voices', voicesHint: 'Each language is about {mb} MB. Without voices, dialogue is read.', repair: 'Repair',
    repairAsk: 'Delete what was downloaded and get it again?', yes: 'Yes', no: 'No', web: 'Website & ranking', version: 'Version {v}',
    speed: '{speed}/s · {eta} left', failed: 'The download stopped. Try again: it picks up where it left off.', start: 'Start',
  },
  fr: {
    checking: 'On regarde s’il y a du nouveau…', download: 'Téléchargement du jeu', update: 'Téléchargement de la mise à jour', install: 'Installation des fichiers…',
    ready: 'Prêt à jouer', play: 'Jouer', retry: 'Réessayer', offline: 'Hors ligne : tu joues avec ce que tu as déjà.',
    firstNeedsNet: 'La première fois, il faut internet pour télécharger le jeu.', toGet: '{mb} Mo à télécharger', wifi: 'Ça fait {mb} Mo : mieux vaut le Wi-Fi.',
    voices: 'Voix des dialogues', voicesHint: 'Chaque langue fait environ {mb} Mo. Sans voix, les dialogues se lisent.', repair: 'Réparer',
    repairAsk: 'Effacer ce qui a été téléchargé et recommencer ?', yes: 'Oui', no: 'Non', web: 'Site et classement', version: 'Version {v}',
    speed: '{speed}/s · encore {eta}', failed: 'Le téléchargement s’est coupé. Réessaie : il reprend où il en était.', start: 'Commencer',
  },
  de: {
    checking: 'Suche nach Neuem…', download: 'Spiel wird geladen', update: 'Update wird geladen', install: 'Dateien werden abgelegt…',
    ready: 'Bereit zum Spielen', play: 'Spielen', retry: 'Nochmal', offline: 'Offline: Du spielst mit dem, was du schon hast.',
    firstNeedsNet: 'Beim ersten Mal brauchst du Internet, um das Spiel zu laden.', toGet: '{mb} MB zu laden', wifi: 'Das sind {mb} MB: lieber mit WLAN.',
    voices: 'Stimmen der Dialoge', voicesHint: 'Jede Sprache sind etwa {mb} MB. Ohne Stimmen liest man die Dialoge.', repair: 'Reparieren',
    repairAsk: 'Geladenes löschen und neu laden?', yes: 'Ja', no: 'Nein', web: 'Website & Rangliste', version: 'Version {v}',
    speed: '{speed}/s · noch {eta}', failed: 'Der Download brach ab. Nochmal versuchen: er macht dort weiter.', start: 'Los',
  },
  it: {
    checking: 'Controllo se c’è qualcosa di nuovo…', download: 'Scarico il gioco', update: 'Scarico l’aggiornamento', install: 'Sistemo i file…',
    ready: 'Pronto per giocare', play: 'Gioca', retry: 'Riprova', offline: 'Senza connessione: giochi con quello che hai già.',
    firstNeedsNet: 'La prima volta serve internet per scaricare il gioco.', toGet: '{mb} MB da scaricare', wifi: 'Sono {mb} MB: meglio col Wi-Fi.',
    voices: 'Voci dei dialoghi', voicesHint: 'Ogni lingua sono circa {mb} MB. Senza voci, i dialoghi si leggono.', repair: 'Ripara',
    repairAsk: 'Cancellare quanto scaricato e riscaricarlo?', yes: 'Sì', no: 'No', web: 'Sito e classifica', version: 'Versione {v}',
    speed: '{speed}/s · mancano {eta}', failed: 'Il download si è interrotto. Riprova: riparte da dov’era.', start: 'Inizia',
  },
  pt: {
    checking: 'A ver se há novidades…', download: 'A baixar o jogo', update: 'A baixar a atualização', install: 'A colocar os ficheiros…',
    ready: 'Pronto para jogar', play: 'Jogar', retry: 'Tentar de novo', offline: 'Sem ligação: jogas com o que já tens.',
    firstNeedsNet: 'Da primeira vez precisas de internet para baixar o jogo.', toGet: '{mb} MB por baixar', wifi: 'São {mb} MB: melhor com Wi-Fi.',
    voices: 'Vozes dos diálogos', voicesHint: 'Cada idioma são cerca de {mb} MB. Sem vozes, os diálogos leem-se.', repair: 'Reparar',
    repairAsk: 'Apagar o que foi baixado e baixar de novo?', yes: 'Sim', no: 'Não', web: 'Site e ranking', version: 'Versão {v}',
    speed: '{speed}/s · faltam {eta}', failed: 'O download parou. Tenta de novo: continua onde estava.', start: 'Começar',
  },
  ja: {
    checking: '新しいデータを確認中…', download: 'ゲームをダウンロード中', update: 'アップデートをダウンロード中', install: 'ファイルを配置中…',
    ready: '準備完了', play: 'プレイ', retry: 'もう一度', offline: 'オフライン：今あるデータで遊べます。',
    firstNeedsNet: '初回はダウンロードのためにインターネットが必要です。', toGet: 'あと {mb} MB', wifi: '{mb} MB あります。Wi-Fi がおすすめです。',
    voices: 'セリフの音声', voicesHint: '1言語あたり約 {mb} MB。音声なしでもテキストで読めます。', repair: '修復',
    repairAsk: 'ダウンロードしたデータを消して、もう一度ダウンロードしますか？', yes: 'はい', no: 'いいえ', web: 'サイトとランキング', version: 'バージョン {v}',
    speed: '{speed}/秒 · 残り {eta}', failed: 'ダウンロードが止まりました。もう一度押すと続きから再開します。', start: 'はじめる',
  },
  ko: {
    checking: '새로운 내용이 있는지 확인 중…', download: '게임 다운로드 중', update: '업데이트 다운로드 중', install: '파일 배치 중…',
    ready: '플레이 준비 완료', play: '플레이', retry: '다시 시도', offline: '오프라인: 이미 받은 것으로 플레이합니다.',
    firstNeedsNet: '처음에는 게임을 받기 위해 인터넷이 필요합니다.', toGet: '{mb} MB 남음', wifi: '{mb} MB입니다. Wi-Fi를 권장해요.',
    voices: '대사 음성', voicesHint: '언어마다 약 {mb} MB. 음성이 없으면 대사는 글로 읽습니다.', repair: '복구',
    repairAsk: '받은 데이터를 지우고 다시 받을까요?', yes: '예', no: '아니요', web: '웹사이트와 랭킹', version: '버전 {v}',
    speed: '{speed}/초 · {eta} 남음', failed: '다운로드가 끊겼어요. 다시 누르면 이어서 받습니다.', start: '시작',
  },
  zh: {
    checking: '正在检查更新…', download: '正在下载游戏', update: '正在下载更新', install: '正在放置文件…',
    ready: '准备就绪', play: '开始游戏', retry: '重试', offline: '离线：用已下载的内容游玩。',
    firstNeedsNet: '第一次需要联网下载游戏。', toGet: '还需下载 {mb} MB', wifi: '共 {mb} MB，建议使用 Wi-Fi。',
    voices: '对话语音', voicesHint: '每种语言约 {mb} MB。没有语音时对话以文字显示。', repair: '修复',
    repairAsk: '删除已下载的内容并重新下载？', yes: '是', no: '否', web: '官网与排行榜', version: '版本 {v}',
    speed: '{speed}/秒 · 剩余 {eta}', failed: '下载中断了。再试一次会从中断处继续。', start: '开始',
  },
};

// El idioma se elige al abrir (14-dic) y decide el doblaje que se baja: solo hay voces en espanol, ingles y dominicano.
// Los nombres de los idiomas van siempre en su propio idioma.
window.LAUNCHER_LANGUAGES = [
  ['es', 'Español'], ['es-do', 'Dominicano'], ['en', 'English'], ['fr', 'Français'], ['de', 'Deutsch'],
  ['it', 'Italiano'], ['pt', 'Português'], ['ja', '日本語'], ['ko', '한국어'], ['zh', '中文'],
];
const LAUNCHER_MORE = {
  es: { chooseLang: 'Elige tu idioma', language: 'Idioma: {name}', dubbed: 'Con las voces en {name}.', noDub: 'Este idioma no tiene doblaje: los diálogos se leen.',
    newVersion: 'Hay una versión nueva del juego.', mustUpdate: 'Actualízala para seguir jugando.', updateNow: 'Actualizar',
    newLauncher: 'Hay un lanzador nuevo ({v}).', mustLauncher: 'Bájalo e instálalo para seguir jugando.', getLauncher: 'Bajar el lanzador nuevo' },
  'es-do': { chooseLang: 'Escoge tu idioma', language: 'Idioma: {name}', dubbed: 'Con las voces en {name}.', noDub: 'Este idioma no tiene doblaje: los diálogos se leen.',
    newVersion: 'Hay una versión nueva del juego.', mustUpdate: 'Actualízala pa’ seguir jugando.', updateNow: 'Actualizar',
    newLauncher: 'Hay un lanzador nuevo ({v}).', mustLauncher: 'Bájalo e instálalo pa’ seguir jugando.', getLauncher: 'Bajar el lanzador nuevo' },
  en: { chooseLang: 'Choose your language', language: 'Language: {name}', dubbed: 'With voices in {name}.', noDub: 'This language has no voice acting: dialogue is read.',
    newVersion: 'There is a new version of the game.', mustUpdate: 'Update it to keep playing.', updateNow: 'Update',
    newLauncher: 'There is a new launcher ({v}).', mustLauncher: 'Download and install it to keep playing.', getLauncher: 'Get the new launcher' },
  fr: { chooseLang: 'Choisis ta langue', language: 'Langue : {name}', dubbed: 'Avec les voix en {name}.', noDub: 'Cette langue n’a pas de doublage : les dialogues se lisent.',
    newVersion: 'Une nouvelle version du jeu est sortie.', mustUpdate: 'Mets-la à jour pour continuer à jouer.', updateNow: 'Mettre à jour',
    newLauncher: 'Un nouveau lanceur est sorti ({v}).', mustLauncher: 'Télécharge-le et installe-le pour continuer à jouer.', getLauncher: 'Télécharger le nouveau lanceur' },
  de: { chooseLang: 'Wähle deine Sprache', language: 'Sprache: {name}', dubbed: 'Mit Stimmen auf {name}.', noDub: 'Diese Sprache hat keine Vertonung: Die Dialoge werden gelesen.',
    newVersion: 'Es gibt eine neue Spielversion.', mustUpdate: 'Aktualisiere sie, um weiterzuspielen.', updateNow: 'Aktualisieren',
    newLauncher: 'Es gibt einen neuen Launcher ({v}).', mustLauncher: 'Lade ihn herunter und installiere ihn, um weiterzuspielen.', getLauncher: 'Neuen Launcher laden' },
  it: { chooseLang: 'Scegli la tua lingua', language: 'Lingua: {name}', dubbed: 'Con le voci in {name}.', noDub: 'Questa lingua non ha doppiaggio: i dialoghi si leggono.',
    newVersion: 'C’è una nuova versione del gioco.', mustUpdate: 'Aggiornala per continuare a giocare.', updateNow: 'Aggiorna',
    newLauncher: 'C’è un nuovo launcher ({v}).', mustLauncher: 'Scaricalo e installalo per continuare a giocare.', getLauncher: 'Scarica il nuovo launcher' },
  pt: { chooseLang: 'Escolhe o teu idioma', language: 'Idioma: {name}', dubbed: 'Com as vozes em {name}.', noDub: 'Este idioma não tem dobragem: os diálogos leem-se.',
    newVersion: 'Há uma versão nova do jogo.', mustUpdate: 'Atualiza-a para continuar a jogar.', updateNow: 'Atualizar',
    newLauncher: 'Há um lançador novo ({v}).', mustLauncher: 'Baixa-o e instala-o para continuar a jogar.', getLauncher: 'Baixar o lançador novo' },
  ja: { chooseLang: '言語を選んでください', language: '言語：{name}', dubbed: '{name}の音声つき。', noDub: 'この言語には音声がありません。セリフはテキストで読めます。',
    newVersion: 'ゲームの新しいバージョンがあります。', mustUpdate: '遊ぶにはアップデートしてください。', updateNow: 'アップデート',
    newLauncher: '新しいランチャーがあります（{v}）。', mustLauncher: '遊ぶにはダウンロードしてインストールしてください。', getLauncher: '新しいランチャーを入手' },
  ko: { chooseLang: '언어를 선택하세요', language: '언어: {name}', dubbed: '{name} 음성 포함.', noDub: '이 언어는 더빙이 없어요. 대사는 글로 읽습니다.',
    newVersion: '게임의 새 버전이 있어요.', mustUpdate: '계속 플레이하려면 업데이트하세요.', updateNow: '업데이트',
    newLauncher: '새 런처가 있어요 ({v}).', mustLauncher: '계속 플레이하려면 받아서 설치하세요.', getLauncher: '새 런처 받기' },
  zh: { chooseLang: '选择你的语言', language: '语言：{name}', dubbed: '含{name}语音。', noDub: '这个语言没有配音：对话以文字显示。',
    newVersion: '游戏有新版本。', mustUpdate: '更新后才能继续游玩。', updateNow: '更新',
    newLauncher: '启动器有新版本（{v}）。', mustLauncher: '下载并安装后才能继续游玩。', getLauncher: '下载新启动器' },
};
for (const [code, more] of Object.entries(LAUNCHER_MORE)) Object.assign(window.LAUNCHER_TEXTS[code], more);

// La portada (27-dic): quien juega y los botones de la ventana.
const LAUNCHER_COVER = {
  'es': { level: 'Nivel', badges: 'Medallas', pearls: 'Perlas', fullscreen: 'Pantalla completa', windowed: 'Ventana', exit: 'Salir' },
  'es-do': { level: 'Nivel', badges: 'Medallas', pearls: 'Perlas', fullscreen: 'Pantalla completa', windowed: 'Ventana', exit: 'Salir' },
  'en': { level: 'Level', badges: 'Badges', pearls: 'Pearls', fullscreen: 'Full screen', windowed: 'Window', exit: 'Quit' },
  'fr': { level: 'Niveau', badges: 'Badges', pearls: 'Perles', fullscreen: 'Plein écran', windowed: 'Fenêtre', exit: 'Quitter' },
  'de': { level: 'Stufe', badges: 'Orden', pearls: 'Perlen', fullscreen: 'Vollbild', windowed: 'Fenster', exit: 'Beenden' },
  'it': { level: 'Livello', badges: 'Medaglie', pearls: 'Perle', fullscreen: 'Schermo intero', windowed: 'Finestra', exit: 'Esci' },
  'pt': { level: 'Nível', badges: 'Insígnias', pearls: 'Pérolas', fullscreen: 'Ecrã inteiro', windowed: 'Janela', exit: 'Sair' },
  'ja': { level: 'レベル', badges: 'バッジ', pearls: 'しんじゅ', fullscreen: '全画面', windowed: 'ウィンドウ', exit: '終了' },
  'ko': { level: '레벨', badges: '배지', pearls: '진주', fullscreen: '전체 화면', windowed: '창 모드', exit: '종료' },
  'zh': { level: '等级', badges: '徽章', pearls: '珍珠', fullscreen: '全屏', windowed: '窗口', exit: '退出' },
};
for (const [code, more] of Object.entries(LAUNCHER_COVER)) Object.assign(window.LAUNCHER_TEXTS[code], more);
