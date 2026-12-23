// apps.js – עמוד היישומים: יצירת כרטיסי המשחקים, סיכום המשתמש, חמשת המשחקים האחרונים וטבלת השיאים.

// רשימת הכרטיסים בעמוד: שני משחקים פעילים ושניים בפיתוח
const GAME_CARDS = [
  { id: 'catch', title: 'לוכדי כוכבים', image: '../img/card-catch.svg', link: 'catch.html', active: true,
    description: 'הזיזו את החללית ותפסו כוכבים נופלים לפני שייגמרו החיים. שלוש רמות קושי.' },
  { id: 'memory', title: 'זיכרון בחלל', image: '../img/card-memory.svg', link: 'memory.html', active: true,
    description: 'מצאו את שמונת זוגות סמלי החלל בפחות מ-20 מהלכים.' },
  { id: 'asteroids', title: 'מרוץ אסטרואידים', image: '../img/card-soon.svg', active: false,
    description: 'נווטו בין סלעי חלל במהירות גבוהה.' },
  { id: 'planets', title: 'חידון כוכבי לכת', image: '../img/card-soon.svg', active: false,
    description: 'כמה אתם יודעים על מערכת השמש?' }
];

// בדיקת כניסה לפני הצגת מידע אישי
const appsSession = requireLogin({ onReturn: renderAll });

// יוצר כרטיס משחק אחד כרכיב DOM
function createGameCard(game) {
  const card = createElement('article', null, 'card game-card' + (game.active ? '' : ' is-disabled'));
  const image = document.createElement('img');
  image.src = game.image;
  image.alt = '';
  image.width = 320;
  image.height = 180;
  card.appendChild(image);
  const body = createElement('div', null, 'game-card-body');
  const title = createElement('h2', game.title);
  if (!game.active) {
    title.appendChild(createElement('span', 'בפיתוח', 'badge'));
  }
  body.appendChild(title);
  body.appendChild(createElement('p', game.description));
  if (game.active) {
    const link = createElement('a', 'שחקו עכשיו', 'btn btn-primary');
    link.href = game.link;
    body.appendChild(link);
  } else {
    const button = createElement('button', 'בקרוב', 'btn');
    button.type = 'button';
    button.disabled = true;
    body.appendChild(button);
  }
  card.appendChild(body);
  return card;
}

// מציג את כל כרטיסי המשחקים
function renderGameCards() {
  const container = document.getElementById('game-cards');
  container.replaceChildren();
  GAME_CARDS.forEach(function (game) {
    container.appendChild(createGameCard(game));
  });
}

// משווה בין שתי תוצאות: ניקוד יורד, אחר כך משך קצר יותר, אחר כך תאריך מוקדם יותר
function compareResults(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  if (a.durationSeconds !== b.durationSeconds) return a.durationSeconds - b.durationSeconds;
  return new Date(a.playedAt) - new Date(b.playedAt);
}

// מחזיר את התוצאה הטובה ביותר מתוך רשימה, או null אם הרשימה ריקה
function findBest(results) {
  return results.length === 0 ? null : results.slice().sort(compareResults)[0];
}

// מציג את פרטי המשתמש והשיאים האישיים שלו
function renderProfile(user, myGames) {
  document.getElementById('profile-fullname').textContent = user.fullName;
  document.getElementById('profile-username').textContent = user.username;
  document.getElementById('profile-logins').textContent = Number(user.loginCount || 0).toLocaleString('he-IL');
  document.getElementById('profile-last-login').textContent = formatDate(user.lastLoginAt);
  ['catch', 'memory'].forEach(function (gameId) {
    const best = findBest(myGames.filter(function (g) { return g.gameId === gameId; }));
    document.getElementById('best-' + gameId).textContent = best
      ? best.score.toLocaleString('he-IL') + ' נק׳ (' + DIFFICULTY_NAMES[best.difficulty] + ')'
      : 'עדיין אין';
  });
}

// מציג את חמשת המשחקים האחרונים של המשתמש, מהחדש לישן
function renderRecentGames(myGames) {
  const body = document.getElementById('recent-body');
  body.replaceChildren();
  const recent = myGames.slice().sort(function (a, b) {
    return new Date(b.playedAt) - new Date(a.playedAt);
  }).slice(0, 5);
  document.getElementById('recent-empty').hidden = recent.length > 0;
  document.getElementById('recent-table').hidden = recent.length === 0;
  recent.forEach(function (game) {
    appendRow(body, [
      GAME_NAMES[game.gameId] || game.gameId,
      DIFFICULTY_NAMES[game.difficulty] || game.difficulty,
      formatDate(game.playedAt),
      formatDuration(game.durationSeconds),
      OUTCOME_NAMES[game.outcome] || game.outcome,
      Number(game.score).toLocaleString('he-IL')
    ]);
  });
}

// בונה את טבלת השיאים: שורה אחת לכל משתמש עם התוצאה הטובה ביותר שלו בסינון הנבחר
function renderLeaderboard() {
  const gameId = document.getElementById('board-game').value;
  const difficultyField = document.getElementById('board-difficulty-field');
  const difficulty = document.getElementById('board-difficulty').value;
  difficultyField.hidden = gameId !== 'catch';

  // מסננים לפי משחק (ורמה במשחק התנועה) ומקבצים לפי משתמש
  const bestByUser = {};
  getGames().forEach(function (game) {
    if (game.gameId !== gameId) return;
    if (gameId === 'catch' && difficulty !== 'all' && game.difficulty !== difficulty) return;
    const key = normalizeUsername(game.username);
    if (!bestByUser[key] || compareResults(game, bestByUser[key]) < 0) {
      bestByUser[key] = game;
    }
  });
  const rows = Object.values(bestByUser).sort(compareResults);

  const body = document.getElementById('board-body');
  body.replaceChildren();
  document.getElementById('board-empty').hidden = rows.length > 0;
  document.getElementById('board-table').hidden = rows.length === 0;
  const myKey = normalizeUsername(appsSession.user.username);
  rows.forEach(function (game, index) {
    const row = appendRow(body, [
      index + 1,
      game.username,
      DIFFICULTY_NAMES[game.difficulty] || game.difficulty,
      Number(game.score).toLocaleString('he-IL'),
      formatDuration(game.durationSeconds),
      formatDate(game.playedAt)
    ]);
    if (normalizeUsername(game.username) === myKey) {
      row.classList.add('is-me');
    }
  });
}

// טוען מחדש את כל הנתונים מהאחסון ומציג אותם (גם בחזרה ממשחק דרך כפתור "חזרה")
function renderAll() {
  const user = getCurrentUser();
  if (user === null) {
    return;
  }
  const myGames = getGamesOfUser(user.username);
  renderProfile(user, myGames);
  renderRecentGames(myGames);
  renderLeaderboard();
}

if (appsSession) {
  setupUserHeader(appsSession.user);
  renderGameCards();
  renderAll();
  document.getElementById('board-game').addEventListener('change', renderLeaderboard);
  document.getElementById('board-difficulty').addEventListener('change', renderLeaderboard);
  document.getElementById('leaderboard-filters').addEventListener('submit', function (event) {
    event.preventDefault();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      renderAll();
    }
  });
}
