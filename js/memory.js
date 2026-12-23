// memory.js – משחק הזיכרון "זיכרון בחלל": ניהול מצב הלוח, מהלכים, נעילת קלט, ניקוד, טיימרים ותצוגה.

// סמלי החלל: 8 זוגות מובחנים, לכל אחד שם לקורא מסך
const SPACE_SYMBOLS = [
  { symbol: '🚀', name: 'חללית' },
  { symbol: '🪐', name: 'כוכב לכת עם טבעות' },
  { symbol: '🌙', name: 'ירח' },
  { symbol: '☄️', name: 'שביט' },
  { symbol: '🛰️', name: 'לוויין' },
  { symbol: '👽', name: 'חייזר' },
  { symbol: '🌍', name: 'כדור הארץ' },
  { symbol: '⭐', name: 'כוכב' }
];

// חוקי המשחק
const MEMORY_RULES = {
  maxMoves: 20,
  pointsPerPair: 100,
  bonusPerMove: 10,
  mismatchDelayMs: 800,
  difficulty: 'normal'
};

// רכיבי העמוד
const memoryUi = {
  board: document.getElementById('memory-board'),
  movesLeft: document.getElementById('mem-moves-left'),
  pairs: document.getElementById('mem-pairs'),
  time: document.getElementById('mem-time'),
  score: document.getElementById('mem-score'),
  endPanel: document.getElementById('memory-end'),
  endTitle: document.getElementById('memory-end-title'),
  endReason: document.getElementById('memory-end-reason'),
  endScore: document.getElementById('mem-end-score'),
  endMoves: document.getElementById('mem-end-moves'),
  endDuration: document.getElementById('mem-end-duration'),
  saveMessage: document.getElementById('memory-save-message')
};

// מצב הסיבוב הנוכחי
let memoryRound = null;

// בדיקת כניסה לפני התחלת משחק. אם החיבור אובד – עוצרים את הסיבוב בלי לשמור
// בחזרה לעמוד מהיסטוריית הדפדפן מתחילים סיבוב חדש, כי הסיבוב הקודם נעצר ביציאה
const memorySession = requireLogin({
  onLost: function () { stopMemoryRound(); },
  onReturn: function () { startMemoryRound(); }
});

// מערבב מערך במקום (אלגוריתם Fisher–Yates)
function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = items[i];
    items[i] = items[j];
    items[j] = temp;
  }
  return items;
}

// יוצר מערך של 16 קלפים מעורבבים. לכל קלף: מזהה ייחודי, מזהה זוג, סמל ומצב
function createDeck() {
  const deck = [];
  SPACE_SYMBOLS.forEach(function (item, pairId) {
    for (let copy = 0; copy < 2; copy++) {
      deck.push({ id: pairId * 2 + copy, pairId: pairId, symbol: item.symbol, name: item.name, state: 'hidden' });
    }
  });
  return shuffle(deck);
}

// יוצר אובייקט מצב לסיבוב חדש
function createMemoryState() {
  return {
    id: createRoundId(),
    username: memorySession.user.username,
    cards: createDeck(),
    first: null,          // הקלף הראשון שנבחר במהלך הנוכחי
    second: null,         // הקלף השני
    locked: false,        // נעילת קלט בזמן בדיקת זוג שגוי
    pairsFound: 0,
    moves: 0,
    status: 'playing',    // 'playing' | 'won' | 'lost'
    startTime: Date.now(),
    timer: null,          // setInterval לתצוגת הזמן
    mismatchTimeout: null,// setTimeout לסגירת זוג שגוי
    saved: false
  };
}

// מחשב ניקוד: 100 לכל זוג, ובניצחון 10 לכל מהלך שלא נוצל
function calculateScore(round) {
  const base = round.pairsFound * MEMORY_RULES.pointsPerPair;
  const bonus = round.status === 'won' ? (MEMORY_RULES.maxMoves - round.moves) * MEMORY_RULES.bonusPerMove : 0;
  return base + bonus;
}

// מחזיר את משך הסיבוב בשניות שלמות
function getElapsedSeconds(round) {
  return Math.round((Date.now() - round.startTime) / 1000);
}

// מתחיל סיבוב חדש: מנקה טיימרים קודמים, מערבב ובונה את הלוח
function startMemoryRound() {
  if (!memorySession.check()) {
    return;
  }
  stopMemoryRound();
  memoryRound = createMemoryState();
  const round = memoryRound;
  round.timer = window.setInterval(function () {
    if (round === memoryRound && round.status === 'playing') {
      memoryUi.time.textContent = formatDuration(getElapsedSeconds(round));
    }
  }, 1000);
  memoryUi.endPanel.hidden = true;
  buildBoard(round);
  renderMemory(round);
}

// עוצר את הטיימרים של הסיבוב הנוכחי (סיבוב שלא הושלם אינו נשמר)
function stopMemoryRound() {
  if (memoryRound) {
    window.clearInterval(memoryRound.timer);
    window.clearTimeout(memoryRound.mismatchTimeout);
    memoryRound.locked = true;
  }
}

// בונה את כפתורי הקלפים בלוח
function buildBoard(round) {
  memoryUi.board.replaceChildren();
  round.cards.forEach(function (card) {
    const button = createElement('button', null, 'memory-card');
    button.type = 'button';
    button.dataset.cardId = card.id;
    const inner = createElement('span', null, 'memory-card-inner');
    inner.appendChild(createElement('span', null, 'memory-card-back'));
    inner.appendChild(createElement('span', card.symbol, 'memory-card-front'));
    button.appendChild(inner);
    button.addEventListener('click', function () {
      handleCardClick(round, card.id);
    });
    memoryUi.board.appendChild(button);
  });
}

// מטפל בלחיצה על קלף: קודם מעדכן את מצב המשחק ורק אחר כך את התצוגה
function handleCardClick(round, cardId) {
  if (round !== memoryRound || round.status !== 'playing' || round.locked) {
    return; // לחיצה בזמן בדיקה, אחרי סיום או מסיבוב קודם
  }
  const card = round.cards.find(function (c) { return c.id === cardId; });
  if (card.state !== 'hidden') {
    return; // לחיצה חוזרת על אותו קלף או על קלף שכבר הותאם
  }
  card.state = 'shown';
  if (round.first === null) {
    round.first = card;
    renderMemory(round);
    return;
  }
  round.second = card;
  round.moves += 1;
  if (round.first.pairId === round.second.pairId) {
    resolveMatch(round);
  } else {
    resolveMismatch(round);
  }
  renderMemory(round);
}

// זוג תואם: נשאר גלוי. בודקים ניצחון או סוף המהלכים
function resolveMatch(round) {
  round.first.state = 'matched';
  round.second.state = 'matched';
  round.first = null;
  round.second = null;
  round.pairsFound += 1;
  if (round.pairsFound === SPACE_SYMBOLS.length) {
    finishMemoryRound(round, 'won');
  } else if (round.moves >= MEMORY_RULES.maxMoves) {
    finishMemoryRound(round, 'lost');
  }
}

// זוג שגוי: נועלים קלט וסוגרים את הקלפים אחרי 800 מילישניות
function resolveMismatch(round) {
  if (round.moves >= MEMORY_RULES.maxMoves) {
    finishMemoryRound(round, 'lost');
    return;
  }
  round.locked = true;
  round.mismatchTimeout = window.setTimeout(function () {
    if (round !== memoryRound || round.status !== 'playing') {
      return; // פעולה מאוחרת מסיבוב שהסתיים או הוחלף
    }
    round.first.state = 'hidden';
    round.second.state = 'hidden';
    round.first = null;
    round.second = null;
    round.locked = false;
    renderMemory(round);
  }, MEMORY_RULES.mismatchDelayMs);
}

// מסיים סיבוב: נועל את הלוח, עוצר טיימרים, שומר פעם אחת ומציג תוצאה
function finishMemoryRound(round, status) {
  if (round.status !== 'playing') return;
  round.status = status;
  round.locked = true;
  window.clearInterval(round.timer);
  window.clearTimeout(round.mismatchTimeout);
  const durationSeconds = getElapsedSeconds(round);
  // מבנה רשומת משחק (כולל מספר מהלכים)
  const record = {
    id: round.id,
    username: round.username,
    gameId: 'memory',
    score: calculateScore(round),
    difficulty: MEMORY_RULES.difficulty,
    playedAt: new Date().toISOString(),
    durationSeconds: durationSeconds,
    outcome: status === 'won' ? 'win' : 'loss',
    moves: round.moves
  };
  let saveResult = { ok: false, reason: 'duplicate' };
  if (!round.saved) {
    round.saved = true;
    saveResult = saveCompletedRound(memorySession, record);
  }
  if (saveResult.reason === 'session') {
    return; // ההפניה לכניסה כבר בוצעה
  }
  memoryUi.time.textContent = formatDuration(durationSeconds);
  memoryUi.endTitle.textContent = status === 'won' ? 'ניצחון!' : 'הפסד';
  memoryUi.endReason.textContent = status === 'won'
    ? 'מצאתם את כל 8 הזוגות ב-' + round.moves + ' מהלכים.'
    : 'נגמרו 20 המהלכים. זוגות שנמצאו: ' + round.pairsFound + ' מתוך 8.';
  memoryUi.endScore.textContent = record.score;
  memoryUi.endMoves.textContent = round.moves;
  memoryUi.endDuration.textContent = formatDuration(durationSeconds);
  showMessage(memoryUi.saveMessage, describeSaveResult(saveResult), saveResult.ok ? 'success' : 'error');
  memoryUi.endPanel.hidden = false;
}

// מעדכן את התצוגה לפי מצב המשחק: קלפים ולוח מידע
function renderMemory(round) {
  const buttons = memoryUi.board.children;
  round.cards.forEach(function (card, index) {
    const button = buttons[index];
    const isOpen = card.state !== 'hidden';
    button.classList.toggle('is-open', isOpen);
    button.classList.toggle('is-matched', card.state === 'matched');
    button.disabled = round.status !== 'playing' || card.state === 'matched';
    button.setAttribute('aria-label', isOpen ? card.name : 'קלף סגור ' + (index + 1));
  });
  memoryUi.board.classList.toggle('is-locked', round.locked);
  memoryUi.movesLeft.textContent = MEMORY_RULES.maxMoves - round.moves;
  memoryUi.pairs.textContent = round.pairsFound;
  memoryUi.score.textContent = calculateScore(round);
}

if (memorySession) {
  setupUserHeader(memorySession.user);
  document.getElementById('memory-new-button').addEventListener('click', startMemoryRound);
  window.addEventListener('pagehide', stopMemoryRound);
  startMemoryRound();
}
