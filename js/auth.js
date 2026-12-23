// auth.js – הרשמה, כניסה, חסימה אחרי טעויות, ניהול עוגיית החיבור, הגנה על עמודים ויציאה.

// קבועי אבטחה – קל לשנות כאן בלבד
const AUTH_SETTINGS = {
  maxFailedAttempts: 3,     // מספר סיסמאות שגויות רצופות עד חסימה
  blockMinutes: 5,          // משך החסימה בדקות
  sessionMinutes: 30,       // תוקף העוגייה בדקות מרגע הכניסה (לא מוארך ברענון)
  cookieName: 'tahanatMischakUser',
  pbkdf2Iterations: 100000, // מספר סבבי PBKDF2 לגיבוב הסיסמה
  guardIntervalMs: 15000    // כל כמה זמן בודקים שהחיבור עדיין בתוקף
};

// בפתיחה בלחיצה כפולה (file://) הדפדפן לא שומר עוגיות.
// במצב הזה החיבור נשמר ב-localStorage, עם אותו זמן תפוגה כמו העוגייה
const COOKIES_AVAILABLE = window.location.protocol !== 'file:';

// הופך מערך בתים למחרוזת הקסדצימלית
function bytesToHex(bytes) {
  return Array.from(bytes, function (b) {
    return b.toString(16).padStart(2, '0');
  }).join('');
}

// הופך מחרוזת הקסדצימלית למערך בתים
function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes;
}

// יוצר מלח אקראי חדש למשתמש
function createSalt() {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
}

// מגבב סיסמה עם PBKDF2 (SHA-256) ומלח. מחזיר Promise למחרוזת הקסדצימלית
async function hashPassword(password, saltHex) {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: AUTH_SETTINGS.pbkdf2Iterations, hash: 'SHA-256' },
    baseKey,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

// יוצר עוגיית חיבור עם שם המשתמש המקודד בלבד, לתוקף קבוע מרגע הכניסה
function setSessionCookie(username) {
  const maxAge = AUTH_SETTINGS.sessionMinutes * 60;
  if (!COOKIES_AVAILABLE) {
    writeSession({ username: username, expiresAt: Date.now() + maxAge * 1000 });
    return;
  }
  document.cookie = AUTH_SETTINGS.cookieName + '=' + encodeURIComponent(username) +
    '; Max-Age=' + maxAge + '; Path=/; SameSite=Lax';
}

// מוחק את עוגיית החיבור. הנתיב חייב להיות זהה לנתיב שבו נוצרה
function clearSessionCookie() {
  if (!COOKIES_AVAILABLE) {
    removeSession();
    return;
  }
  document.cookie = AUTH_SETTINGS.cookieName + '=; Max-Age=0; Path=/; SameSite=Lax';
}

// קורא את שם המשתמש מהעוגייה. מחזיר מחרוזת, או null אם אין עוגייה או שהיא פגומה
function getSessionUsername() {
  if (!COOKIES_AVAILABLE) {
    const session = readSession();
    return session && session.expiresAt > Date.now() ? session.username : null;
  }
  const parts = document.cookie ? document.cookie.split('; ') : [];
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (part.substring(0, eq) === AUTH_SETTINGS.cookieName) {
      try {
        const value = decodeURIComponent(part.substring(eq + 1));
        return value.trim() === '' ? null : value;
      } catch (error) {
        return null;
      }
    }
  }
  return null;
}

// מחזיר את רשומת המשתמש המחובר, או null אם העוגייה חסרה/פגה/מצביעה על חשבון שאינו קיים
function getCurrentUser() {
  const username = getSessionUsername();
  return username === null ? null : findUser(username);
}

// מסמן כניסה מוצלחת: איפוס טעויות וחסימה, הגדלת מונה הכניסות פעם אחת, עדכון תאריך ויצירת עוגייה
function completeLogin(user) {
  const updated = updateUser(user.username, {
    failedAttempts: 0,
    blockedUntil: null,
    loginCount: (Number(user.loginCount) || 0) + 1,
    lastLoginAt: new Date().toISOString()
  });
  if (updated === null) {
    return null;
  }
  setSessionCookie(updated.username);
  return updated;
}

// רושם משתמש חדש וכניסה אוטומטית. מחזיר Promise ל-{ ok, reason }
async function registerUser(details) {
  if (findUser(details.username) !== null) {
    return { ok: false, reason: 'exists' };
  }
  const salt = createSalt();
  const passwordHash = await hashPassword(details.password, salt);
  // מבנה רשומת משתמש
  const newUser = {
    username: details.username.trim(),
    fullName: details.fullName.trim(),
    email: details.email.trim(),
    passwordHash: passwordHash,
    salt: salt,
    registeredAt: new Date().toISOString(),
    loginCount: 0,
    lastLoginAt: null,
    failedAttempts: 0,
    blockedUntil: null
  };
  const result = addUser(newUser);
  if (!result.ok) {
    return result;
  }
  return completeLogin(newUser) ? { ok: true } : { ok: false, reason: 'write' };
}

// אם זמן החסימה של המשתמש עבר – מאפס מונה וחסימה. מחזיר את הרשומה העדכנית
function releaseExpiredBlock(user) {
  if (user.blockedUntil && new Date(user.blockedUntil).getTime() <= Date.now()) {
    return updateUser(user.username, { failedAttempts: 0, blockedUntil: null }) || user;
  }
  return user;
}

// מחזיר את זמן סיום החסימה (במילישניות) אם המשתמש חסום כעת, אחרת 0
function getBlockedUntil(user) {
  const until = user && user.blockedUntil ? new Date(user.blockedUntil).getTime() : 0;
  return until > Date.now() ? until : 0;
}

// מנסה להתחבר. מחזיר Promise ל-{ status } כאשר status הוא:
// 'notFound' | 'blocked' | 'wrong' | 'nowBlocked' | 'ok' | 'write'
async function attemptLogin(username, password) {
  let user = findUser(username);
  if (user === null) {
    return { status: 'notFound' };
  }
  user = releaseExpiredBlock(user);
  const blockedUntil = getBlockedUntil(user);
  if (blockedUntil) {
    // ניסיון בזמן חסימה אינו מאריך אותה ואינו נבדק כלל
    return { status: 'blocked', blockedUntil: blockedUntil };
  }
  const hash = await hashPassword(password, user.salt);
  // קוראים שוב אחרי החישוב, למקרה שהנתונים השתנו בלשונית אחרת
  user = findUser(user.username);
  if (user === null) {
    return { status: 'notFound' };
  }
  if (getBlockedUntil(user)) {
    return { status: 'blocked', blockedUntil: getBlockedUntil(user) };
  }
  if (hash === user.passwordHash) {
    return completeLogin(user) ? { status: 'ok' } : { status: 'write' };
  }
  const failed = (Number(user.failedAttempts) || 0) + 1;
  if (failed >= AUTH_SETTINGS.maxFailedAttempts) {
    const until = Date.now() + AUTH_SETTINGS.blockMinutes * 60 * 1000;
    updateUser(user.username, { failedAttempts: failed, blockedUntil: new Date(until).toISOString() });
    return { status: 'nowBlocked', blockedUntil: until };
  }
  updateUser(user.username, { failedAttempts: failed });
  return { status: 'wrong', remaining: AUTH_SETTINGS.maxFailedAttempts - failed };
}

// מעביר מעמוד בתיקייה html לעמוד הכניסה שבתיקייה הראשית, עם סיבה שתוצג למשתמש
function redirectToLogin(reason) {
  window.location.replace('../index.html?reason=' + encodeURIComponent(reason));
}

// יציאה: מחיקת העוגייה וחזרה לעמוד הכניסה
function logout() {
  clearSessionCookie();
  redirectToLogin('logout');
}

// בדיקת כניסה משותפת לעמודים מוגנים. מחזירה { user, check }, או null אחרי הפניה לכניסה.
// check() – בודקת שוב את החיבור (למשל לפני שמירת תוצאה) ומחזירה true אם הוא תקין.
// options.onLost – פונקציה שנקראת לפני ההפניה (למשל לעצירת משחק)
function requireLogin(options) {
  const settings = options || {};
  const user = getCurrentUser();
  if (user === null) {
    redirectToLogin(getSessionUsername() === null ? 'missing' : 'unknown');
    return null;
  }
  const expectedKey = normalizeUsername(user.username);

  // בודק שוב שהחיבור בתוקף ושלא הוחלף החשבון. מחזיר true אם הכול תקין
  function checkSession() {
    const name = getSessionUsername();
    let reason = null;
    if (name === null) {
      reason = 'expired';
    } else if (normalizeUsername(name) !== expectedKey) {
      reason = 'switched';
    } else if (findUser(name) === null) {
      reason = 'unknown';
    }
    if (reason !== null) {
      window.clearInterval(guardTimer);
      if (typeof settings.onLost === 'function') {
        settings.onLost(reason);
      }
      redirectToLogin(reason);
      return false;
    }
    return true;
  }

  // בדיקה תקופתית בזמן פעילות, ובחזרה ללשונית או מהיסטוריית הדפדפן
  const guardTimer = window.setInterval(checkSession, AUTH_SETTINGS.guardIntervalMs);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      checkSession();
    }
  });
  window.addEventListener('pageshow', function (event) {
    if (event.persisted && checkSession() && typeof settings.onReturn === 'function') {
      settings.onReturn();
    }
  });
  window.addEventListener('focus', checkSession);

  document.body.classList.add('auth-ok');
  return { user: user, check: checkSession };
}
