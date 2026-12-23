// catch.js – משחק התנועה "לוכדי כוכבים": ניהול מצב הסיבוב, קלט (מקלדת, עכבר, מגע), לולאת requestAnimationFrame, התנגשויות ותצוגה.

// פרמטרי הרמות: זמן נפילה לאורך הזירה (שניות) ומרווח בין כוכבים (מילישניות)
const CATCH_LEVELS = {
  easy: { fallSeconds: 3, spawnMs: 1200 },
  medium: { fallSeconds: 2.2, spawnMs: 900 },
  hard: { fallSeconds: 1.6, spawnMs: 650 }
};

// חוקי המשחק
const CATCH_RULES = {
  startLives: 3,
  roundSeconds: 45,
  pointsPerStar: 10,
  shipCrossSeconds: 0.75, // זמן מעבר החללית לרוחב הזירה כולה – יחסי לגודל הזירה
  maxFrameSeconds: 0.1,   // מונע קפיצת זמן אחרי פריים איטי
  starSize: 34
};

// רכיבי העמוד
const catchUi = {
  startScreen: document.getElementById('catch-start'),
  playScreen: document.getElementById('catch-play'),
  endScreen: document.getElementById('catch-end'),
  arena: document.getElementById('catch-arena'),
  ship: document.getElementById('ship'),
  paused: document.getElementById('catch-paused'),
  score: document.getElementById('hud-score'),
  lives: document.getElementById('hud-lives'),
  level: document.getElementById('hud-level'),
  time: document.getElementById('hud-time'),
  endTitle: document.getElementById('catch-end-title'),
  endReason: document.getElementById('catch-end-reason'),
  endScore: document.getElementById('end-score'),
  endLevel: document.getElementById('end-level'),
  endDuration: document.getElementById('end-duration'),
  saveMessage: document.getElementById('catch-save-message')
};

// מצב הסיבוב הנוכחי (null כשאין סיבוב פעיל)
let catchRound = null;
// הרמה האחרונה שנבחרה, עבור "שחקו שוב"
let lastDifficulty = 'easy';

// בדיקת כניסה לפני התחלת משחק. אם החיבור אובד – עוצרים את הסיבוב בלי לשמור
// בחזרה לעמוד מהיסטוריית הדפדפן מוצג מסך הפתיחה, כי הסיבוב הקודם נעצר ביציאה
const catchSession = requireLogin({
  onLost: function () { stopRound(); },
  onReturn: function () { stopRound(); showCatchScreen('start'); }
});

// יוצר אובייקט מצב לסיבוב חדש
function createRoundState(difficulty) {
  return {
    id: createRoundId(),
    username: catchSession.user.username,
    difficulty: difficulty,
    level: CATCH_LEVELS[difficulty],
    score: 0,
    lives: CATCH_RULES.startLives,
    elapsed: 0,               // זמן משחק שחלף בשניות (ללא השהיות)
    spawnClock: CATCH_LEVELS[difficulty].spawnMs, // מתחילים בכוכב מיד
    stars: [],                // מערך הכוכבים: { element, x, y }
    shipX: 0,
    keys: { left: false, right: false },
    pointerX: null,           // יעד העכבר/מגע בתוך הזירה
    running: false,
    paused: false,
    finished: false,
    saved: false,
    frameId: null,
    lastTime: null,
    listeners: null           // AbortController להסרת המאזינים של הסיבוב
  };
}

// מציג מסך אחד מתוך שלושת מסכי המשחק
function showCatchScreen(screen) {
  catchUi.startScreen.hidden = screen !== 'start';
  catchUi.playScreen.hidden = screen !== 'play';
  catchUi.endScreen.hidden = screen !== 'end';
}

// מתחיל סיבוב חדש ברמה הנבחרת
function startRound(difficulty) {
  if (!catchSession.check()) {
    return;
  }
  stopRound();
  lastDifficulty = difficulty;
  catchRound = createRoundState(difficulty);
  showCatchScreen('play');
  catchRound.shipX = (catchUi.arena.clientWidth - catchUi.ship.offsetWidth) / 2;
  attachRoundListeners(catchRound);
  catchRound.running = true;
  renderHud(catchRound);
  renderShip(catchRound);
  requestFrame(catchRound);
}

// מבקש פריים הבא עבור סיבוב מסוים בלבד
function requestFrame(round) {
  round.frameId = window.requestAnimationFrame(function (timestamp) {
    gameLoop(round, timestamp);
  });
}

// לולאת המשחק: מחשבת זמן שחלף, מעדכנת מצב, מציירת ובודקת התנגשויות
function gameLoop(round, timestamp) {
  if (round !== catchRound || !round.running || round.paused) {
    return; // פריים מאוחר מסיבוב קודם או מושהה – מתעלמים
  }
  const dt = round.lastTime === null ? 0 : Math.min((timestamp - round.lastTime) / 1000, CATCH_RULES.maxFrameSeconds);
  round.lastTime = timestamp;
  updateRound(round, dt);
  if (round.running) {
    requestFrame(round);
  }
}

// מעדכן את מצב הסיבוב לפי הזמן שחלף dt (בשניות)
function updateRound(round, dt) {
  const width = catchUi.arena.clientWidth;
  const height = catchUi.arena.clientHeight;
  round.elapsed += dt;

  // יצירת כוכבים לפי המרווח של הרמה
  round.spawnClock += dt * 1000;
  while (round.spawnClock >= round.level.spawnMs) {
    round.spawnClock -= round.level.spawnMs;
    spawnStar(round, width);
  }

  moveShip(round, width, dt);

  // תנועת הכוכבים: מהירות = גובה הזירה חלקי זמן הנפילה
  const fallSpeed = height / round.level.fallSeconds;
  round.stars.forEach(function (star) {
    star.y += fallSpeed * dt;
    star.x = Math.min(star.x, width - CATCH_RULES.starSize);
  });

  renderShip(round);
  renderStars(round);
  checkStars(round, height);
  renderHud(round);

  if (round.running && round.elapsed >= CATCH_RULES.roundSeconds) {
    finishRound(round, 'win', 'שרדתם את כל 45 השניות!');
  }
}

// יוצר כוכב חדש במיקום אופקי אקראי בראש הזירה
function spawnStar(round, width) {
  const element = createElement('div', null, 'star');
  element.setAttribute('aria-hidden', 'true');
  catchUi.arena.appendChild(element);
  round.stars.push({
    element: element,
    x: Math.random() * Math.max(0, width - CATCH_RULES.starSize),
    y: -CATCH_RULES.starSize
  });
}

// מזיז את החללית לפי המקשים או לפי יעד העכבר/מגע, בתוך גבולות הזירה
function moveShip(round, width, dt) {
  const shipWidth = catchUi.ship.offsetWidth;
  const speed = width / CATCH_RULES.shipCrossSeconds;
  if (round.keys.right && !round.keys.left) {
    round.shipX += speed * dt;
  } else if (round.keys.left && !round.keys.right) {
    round.shipX -= speed * dt;
  } else if (round.pointerX !== null) {
    const target = round.pointerX - shipWidth / 2;
    const step = speed * 1.5 * dt;
    round.shipX += Math.max(-step, Math.min(step, target - round.shipX));
  }
  round.shipX = Math.max(0, Math.min(width - shipWidth, round.shipX));
}

// בודק לכל כוכב אם נתפס (חפיפה עם החללית) או נפל מתחתית הזירה, ומסיר אותו מיד
function checkStars(round, height) {
  const shipRect = catchUi.ship.getBoundingClientRect();
  for (let i = round.stars.length - 1; i >= 0 && round.running; i--) {
    const star = round.stars[i];
    const starRect = star.element.getBoundingClientRect();
    const overlaps = starRect.left < shipRect.right && starRect.right > shipRect.left &&
      starRect.top < shipRect.bottom && starRect.bottom > shipRect.top;
    if (overlaps) {
      removeStar(round, i);
      round.score += CATCH_RULES.pointsPerStar;
      flashShip();
    } else if (star.y + CATCH_RULES.starSize >= height) {
      removeStar(round, i);
      round.lives -= 1;
      if (round.lives <= 0) {
        round.lives = 0;
        finishRound(round, 'loss', 'נגמרו החיים – שלושה כוכבים נפלו.');
      }
    }
  }
}

// מסיר כוכב מהמערך ומה-DOM
function removeStar(round, index) {
  round.stars[index].element.remove();
  round.stars.splice(index, 1);
}

// אנימציית הבהוב קצרה לחללית בתפיסה
function flashShip() {
  catchUi.ship.classList.remove('caught');
  void catchUi.ship.offsetWidth; // מאפשר להפעיל שוב את האנימציה
  catchUi.ship.classList.add('caught');
}

// מעדכן את מיקום החללית באמצעות transform
function renderShip(round) {
  catchUi.ship.style.transform = 'translateX(' + round.shipX + 'px)';
}

// מעדכן את מיקום הכוכבים באמצעות transform
function renderStars(round) {
  round.stars.forEach(function (star) {
    star.element.style.transform = 'translate(' + star.x + 'px, ' + star.y + 'px)';
  });
}

// מעדכן את לוח המידע: ניקוד, חיים, רמה וזמן שנותר
function renderHud(round) {
  catchUi.score.textContent = round.score;
  catchUi.lives.textContent = '♥'.repeat(round.lives) || '0';
  catchUi.level.textContent = DIFFICULTY_NAMES[round.difficulty];
  catchUi.time.textContent = Math.max(0, Math.ceil(CATCH_RULES.roundSeconds - round.elapsed));
}

// מחבר מאזיני קלט לסיבוב. כולם מוסרים יחד בסיום בעזרת AbortController
function attachRoundListeners(round) {
  round.listeners = new AbortController();
  const options = { signal: round.listeners.signal };

  // לחיצה על מקש: חצים ימינה ושמאלה (ימינה מזיז ימינה גם בעמוד RTL)
  document.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowRight') round.keys.right = true;
    else if (event.key === 'ArrowLeft') round.keys.left = true;
    else return;
    round.pointerX = null;
    event.preventDefault();
  }, options);

  // שחרור מקש
  document.addEventListener('keyup', function (event) {
    if (event.key === 'ArrowRight') round.keys.right = false;
    if (event.key === 'ArrowLeft') round.keys.left = false;
  }, options);

  // עכבר ומגע: החללית נעה לעבר מיקום הסמן בתוך הזירה
  function handlePointer(event) {
    const rect = catchUi.arena.getBoundingClientRect();
    round.pointerX = event.clientX - rect.left;
  }
  catchUi.arena.addEventListener('pointermove', handlePointer, options);
  catchUi.arena.addEventListener('pointerdown', handlePointer, options);

  // השהיה כשעוברים ללשונית אחרת, והמשך בלי קפיצת זמן בחזרה
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      pauseRound(round);
    } else {
      resumeRound(round);
    }
  }, options);
}

// משהה את הסיבוב
function pauseRound(round) {
  if (!round.running || round.paused) return;
  round.paused = true;
  window.cancelAnimationFrame(round.frameId);
  round.keys.left = false;
  round.keys.right = false;
  catchUi.paused.hidden = false;
}

// ממשיך סיבוב מושהה. lastTime מתאפס כדי שהזמן בלשונית הנסתרת לא ייספר
function resumeRound(round) {
  if (!round.running || !round.paused || round !== catchRound) return;
  round.paused = false;
  round.lastTime = null;
  catchUi.paused.hidden = true;
  requestFrame(round);
}

// עוצר מיד את הלולאה, את יצירת הכוכבים ואת המאזינים, ומנקה את הזירה
function haltRound(round) {
  round.running = false;
  window.cancelAnimationFrame(round.frameId);
  if (round.listeners) {
    round.listeners.abort();
  }
  round.stars.forEach(function (star) {
    star.element.remove();
  });
  round.stars = [];
  catchUi.paused.hidden = true;
}

// עוצר סיבוב שלא הושלם (יציאה, החלפת רמה, אובדן חיבור) – בלי לשמור תוצאה
function stopRound() {
  if (catchRound && catchRound.running) {
    haltRound(catchRound);
  }
  catchRound = null;
}

// מסיים סיבוב: עצירה, שמירה אחת בלבד ותצוגת מסך הסיום
function finishRound(round, outcome, reason) {
  if (round.finished) return;
  round.finished = true;
  haltRound(round);
  const durationSeconds = Math.min(CATCH_RULES.roundSeconds, Math.round(round.elapsed));
  // מבנה רשומת משחק
  const record = {
    id: round.id,
    username: round.username,
    gameId: 'catch',
    score: round.score,
    difficulty: round.difficulty,
    playedAt: new Date().toISOString(),
    durationSeconds: durationSeconds,
    outcome: outcome
  };
  let saveResult = { ok: false, reason: 'duplicate' };
  if (!round.saved) {
    round.saved = true;
    saveResult = saveCompletedRound(catchSession, record);
  }
  if (saveResult.reason === 'session') {
    return; // ההפניה לכניסה כבר בוצעה
  }
  renderEndScreen(record, reason, saveResult);
}

// מציג את מסך הסיום עם התוצאה ומצב השמירה
function renderEndScreen(record, reason, saveResult) {
  catchUi.endTitle.textContent = record.outcome === 'win' ? 'ניצחון!' : 'הפסד';
  catchUi.endReason.textContent = reason;
  catchUi.endScore.textContent = record.score;
  catchUi.endLevel.textContent = DIFFICULTY_NAMES[record.difficulty];
  catchUi.endDuration.textContent = formatDuration(record.durationSeconds);
  showMessage(catchUi.saveMessage, describeSaveResult(saveResult), saveResult.ok ? 'success' : 'error');
  showCatchScreen('end');
  document.getElementById('catch-again-button').focus();
}

// מחזיר את רמת הקושי שנבחרה במסך הפתיחה
function getSelectedDifficulty() {
  const checked = document.querySelector('input[name="difficulty"]:checked');
  return checked && CATCH_LEVELS[checked.value] ? checked.value : 'easy';
}

if (catchSession) {
  setupUserHeader(catchSession.user);
  document.getElementById('catch-start-button').addEventListener('click', function () {
    startRound(getSelectedDifficulty());
  });
  document.getElementById('catch-again-button').addEventListener('click', function () {
    startRound(lastDifficulty);
  });
  document.getElementById('catch-change-button').addEventListener('click', function () {
    stopRound();
    showCatchScreen('start');
  });
  document.getElementById('catch-quit-button').addEventListener('click', function () {
    stopRound();
    showCatchScreen('start');
  });
  // עזיבת העמוד באמצע סיבוב אינה תוצאה שהושלמה
  window.addEventListener('pagehide', stopRound);
}
