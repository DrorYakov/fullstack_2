// common.js – פונקציות משותפות: שמות תצוגה, עיצוב תאריכים ומשכים, הודעות, כותרת משתמש ונתיב שמירה משותף למשחקים.

// מזהי המשחקים ושמות התצוגה שלהם
const GAME_NAMES = {
  catch: 'לוכדי כוכבים',
  memory: 'זיכרון בחלל'
};

// מזהי רמות הקושי ושמות התצוגה שלהן
const DIFFICULTY_NAMES = {
  easy: 'קלה',
  medium: 'בינונית',
  hard: 'קשה',
  normal: 'רגילה'
};

// תוצאות אפשריות של סיבוב
const OUTCOME_NAMES = {
  win: 'ניצחון',
  loss: 'הפסד'
};

// הודעות לפי סיבת ההפניה לעמוד הכניסה
const REDIRECT_MESSAGES = {
  missing: 'יש להתחבר כדי לגשת לעמוד הזה.',
  expired: 'תוקף החיבור פג. יש להתחבר מחדש.',
  unknown: 'החשבון המחובר לא נמצא. יש להתחבר מחדש.',
  switched: 'החשבון הוחלף בלשונית אחרת. הסיבוב לא נשמר. יש להתחבר מחדש.',
  logout: 'התנתקת בהצלחה.'
};

// מעצב תאריך ISO לתצוגה בעברית
function formatDate(iso) {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (isNaN(date.getTime())) {
    return '—';
  }
  return date.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
}

// מעצב משך בשניות לתצוגה בפורמט דקות:שניות
function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const minutes = Math.floor(seconds / 60);
  return minutes + ':' + String(seconds % 60).padStart(2, '0');
}

// מציג הודעה ברכיב נתון. type: 'error' | 'success' | 'info'. טקסט ריק מסתיר את ההודעה
function showMessage(element, text, type) {
  element.textContent = text;
  element.className = 'message' + (text ? ' message-' + (type || 'info') : '');
  element.hidden = !text;
}

// יוצר רכיב DOM עם טקסט בטוח (textContent) ומחלקה אופציונלית
function createElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) {
    element.textContent = String(text);
  }
  if (className) {
    element.className = className;
  }
  return element;
}

// מוסיף לטבלה שורה של תאים עם טקסט בטוח
function appendRow(tbody, values) {
  const row = document.createElement('tr');
  values.forEach(function (value) {
    row.appendChild(createElement('td', value));
  });
  tbody.appendChild(row);
  return row;
}

// ממלא את כותרת העמוד המוגן בשם המשתמש ומחבר את כפתור היציאה
function setupUserHeader(user) {
  const nameElement = document.getElementById('header-user');
  if (nameElement) {
    nameElement.textContent = user.fullName + ' (' + user.username + ')';
  }
  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) {
    logoutButton.addEventListener('click', logout);
  }
}

// יוצר מזהה ייחודי לסיבוב משחק
function createRoundId() {
  if (window.crypto && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

// נתיב שמירה משותף לשני המשחקים. בודק שהחיבור עדיין שייך לשחקן שהתחיל את הסיבוב לפני שמירה.
// מחזיר { ok, reason } – reason הוא 'session' | 'duplicate' | 'write'
function saveCompletedRound(session, record) {
  if (!session.check()) {
    return { ok: false, reason: 'session' };
  }
  const current = getCurrentUser();
  if (current === null || normalizeUsername(current.username) !== normalizeUsername(record.username)) {
    return { ok: false, reason: 'session' };
  }
  return addGameResult(record);
}

// טקסט הודעה למשתמש לפי תוצאת השמירה
function describeSaveResult(result) {
  if (result.ok) {
    return 'התוצאה נשמרה בהצלחה.';
  }
  if (result.reason === 'duplicate') {
    return 'התוצאה כבר נשמרה.';
  }
  if (result.reason === 'session') {
    return 'החיבור אינו בתוקף, ולכן התוצאה לא נשמרה.';
  }
  return 'שגיאה: לא ניתן לשמור את התוצאה באחסון הדפדפן.';
}
