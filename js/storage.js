// storage.js – שכבת הגישה היחידה ל-localStorage: קריאה, כתיבה ועדכון של משתמשים ותוצאות משחקים.

// מפתחות האחסון הייחודיים לפרויקט – שני מערכים נפרדים ורשומת חיבור אחת
const STORAGE_KEYS = {
  users: 'tahanatMischak.users.v1',
  games: 'tahanatMischak.games.v1',
  session: 'tahanatMischak.session.v1' // חיבור פעיל, רק בפתיחה כקובץ (file://)
};

// קורא מערך JSON ממפתח נתון. מפתח חסר מחזיר מערך ריק; מידע פגום נשמר בגיבוי ולא נמחק בשקט.
function readArray(key) {
  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch (error) {
    return [];
  }
  if (raw === null) {
    return [];
  }
  try {
    const data = JSON.parse(raw);
    if (Array.isArray(data)) {
      // שומרים רק פריטים שהם אובייקטים, כדי שפריט פגום אחד לא ישבור את כל האתר
      return data.filter(function (item) {
        return item !== null && typeof item === 'object';
      });
    }
  } catch (error) {
    // המשך לטיפול במידע פגום למטה
  }
  backupCorruptValue(key, raw);
  return [];
}

// שומר עותק של ערך פגום במפתח גיבוי, כדי שלא יאבד כשנכתוב מערך חדש
function backupCorruptValue(key, raw) {
  try {
    const backupKey = key + '.corrupt-backup';
    if (localStorage.getItem(backupKey) === null) {
      localStorage.setItem(backupKey, raw);
    }
  } catch (error) {
    // אין מה לעשות אם גם הגיבוי נכשל
  }
}

// כותב מערך כ-JSON. מחזיר true בהצלחה ו-false אם הכתיבה נכשלה (למשל אחסון מלא או חסום)
function writeArray(key, items) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch (error) {
    return false;
  }
}

// מחזיר את מערך המשתמשים
function getUsers() {
  return readArray(STORAGE_KEYS.users);
}

// מחזיר את מערך תוצאות המשחקים
function getGames() {
  return readArray(STORAGE_KEYS.games);
}

// מנרמל שם משתמש להשוואה: הסרת רווחי קצה והשוואה בלי תלות באותיות גדולות/קטנות
function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase();
}

// מחפש משתמש לפי שם (בלי תלות באותיות גדולות/קטנות). מחזיר את הרשומה או null
function findUser(username) {
  const key = normalizeUsername(username);
  if (key === '') {
    return null;
  }
  const users = getUsers();
  for (const user of users) {
    if (normalizeUsername(user.username) === key) {
      return user;
    }
  }
  return null;
}

// מוסיף משתמש חדש. מחזיר { ok, reason } – reason הוא 'exists' או 'write'
function addUser(newUser) {
  const users = getUsers();
  const key = normalizeUsername(newUser.username);
  const exists = users.some(function (user) {
    return normalizeUsername(user.username) === key;
  });
  if (exists) {
    return { ok: false, reason: 'exists' };
  }
  users.push(newUser);
  return writeArray(STORAGE_KEYS.users, users) ? { ok: true } : { ok: false, reason: 'write' };
}

// מעדכן שדות של משתמש קיים לפי שם. קורא מחדש לפני כתיבה כדי לא לדרוס משתמשים אחרים.
// מחזיר את הרשומה המעודכנת, או null אם המשתמש לא נמצא או שהכתיבה נכשלה
function updateUser(username, changes) {
  const users = getUsers();
  const key = normalizeUsername(username);
  const index = users.findIndex(function (user) {
    return normalizeUsername(user.username) === key;
  });
  if (index === -1) {
    return null;
  }
  users[index] = Object.assign({}, users[index], changes);
  return writeArray(STORAGE_KEYS.users, users) ? users[index] : null;
}

// מוסיף תוצאת סיבוב. מונע שמירה כפולה לפי מזהה הסיבוב. מחזיר { ok, reason }
function addGameResult(record) {
  const games = getGames();
  const duplicate = games.some(function (game) {
    return game.id === record.id;
  });
  if (duplicate) {
    return { ok: false, reason: 'duplicate' };
  }
  games.push(record);
  return writeArray(STORAGE_KEYS.games, games) ? { ok: true } : { ok: false, reason: 'write' };
}

// מחזיר את תוצאות המשחקים של משתמש אחד
function getGamesOfUser(username) {
  const key = normalizeUsername(username);
  return getGames().filter(function (game) {
    return normalizeUsername(game.username) === key;
  });
}

// שומר את רשומת החיבור: { username, expiresAt }
function writeSession(session) {
  try {
    localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
  } catch (error) {
    // בלי רשומת חיבור המשתמש פשוט יתבקש להתחבר שוב
  }
}

// מחזיר את רשומת החיבור, או null אם היא חסרה או פגומה
function readSession() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.session));
  } catch (error) {
    return null;
  }
}

// מוחק את רשומת החיבור
function removeSession() {
  try {
    localStorage.removeItem(STORAGE_KEYS.session);
  } catch (error) {
    // האחסון חסום, ולכן גם אין רשומה למחוק
  }
}
