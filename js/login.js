// login.js – טיפול בטופס הכניסה: אימות שדות, הודעות שגיאה, ספירה לאחור בזמן חסימה ומניעת שליחה כפולה.

// רכיבי העמוד
const loginForm = document.getElementById('login-form');
const loginUsername = document.getElementById('login-username');
const loginPassword = document.getElementById('login-password');
const loginButton = document.getElementById('login-button');
const loginMessage = document.getElementById('login-message');
const pageMessage = document.getElementById('page-message');

// מצב העמוד: האם אימות בתהליך, וטיימר הספירה לאחור של החסימה
const loginState = {
  isSubmitting: false,
  countdownTimer: null,
  blockedUsername: null
};

// מציג הודעה מתחת לשדה ומעביר אליו את המיקוד
function setFieldError(input, text) {
  const errorElement = document.getElementById(input.id + '-error');
  errorElement.textContent = text;
  input.setAttribute('aria-invalid', text ? 'true' : 'false');
  if (text) {
    input.focus();
  }
}

// מנקה את כל הודעות השגיאה של הטופס
function clearLoginErrors() {
  setFieldError(loginUsername, '');
  setFieldError(loginPassword, '');
  showMessage(loginMessage, '');
}

// עוצר את הספירה לאחור הפעילה
function stopCountdown() {
  window.clearInterval(loginState.countdownTimer);
  loginState.countdownTimer = null;
  loginState.blockedUsername = null;
}

// מציג ספירה לאחור עד סוף החסימה, ובסיומה משחרר את החשבון ומאפשר ניסיון חדש בלי רענון
function startCountdown(username, blockedUntil) {
  stopCountdown();
  loginState.blockedUsername = username;

  // מעדכן את טקסט הספירה, ובסיום משחרר את החסימה
  function updateCountdown() {
    const secondsLeft = Math.ceil((blockedUntil - Date.now()) / 1000);
    if (secondsLeft <= 0) {
      const user = findUser(username);
      if (user) {
        releaseExpiredBlock(user);
      }
      stopCountdown();
      showMessage(loginMessage, 'החסימה הסתיימה. אפשר לנסות להתחבר שוב.', 'success');
      return;
    }
    showMessage(loginMessage, 'החשבון "' + username + '" חסום עקב 3 ניסיונות שגויים. אפשר לנסות שוב בעוד ' +
      formatDuration(secondsLeft) + ' דקות.', 'error');
  }

  updateCountdown();
  loginState.countdownTimer = window.setInterval(updateCountdown, 1000);
}

// בודק את השדות לפני שליחה. מחזיר true אם תקינים
function validateLoginFields() {
  loginUsername.value = loginUsername.value.trim();
  if (loginUsername.validity.valueMissing) {
    setFieldError(loginUsername, 'יש להזין שם משתמש.');
    return false;
  }
  if (loginPassword.validity.valueMissing) {
    setFieldError(loginPassword, 'יש להזין סיסמה.');
    return false;
  }
  return true;
}

// מטפל בשליחת טופס הכניסה
async function handleLoginSubmit(event) {
  event.preventDefault();
  if (loginState.isSubmitting) {
    return;
  }
  clearLoginErrors();
  if (!validateLoginFields()) {
    return;
  }
  loginState.isSubmitting = true;
  loginButton.disabled = true;
  loginButton.textContent = 'בודק...';
  try {
    const username = loginUsername.value;
    const result = await attemptLogin(username, loginPassword.value);
    handleLoginResult(username, result);
  } catch (error) {
    showMessage(loginMessage, 'אירעה שגיאה באימות. נסו שוב.', 'error');
  } finally {
    loginState.isSubmitting = false;
    loginButton.disabled = false;
    loginButton.textContent = 'כניסה';
  }
}

// מציג למשתמש את תוצאת ניסיון הכניסה
function handleLoginResult(username, result) {
  if (result.status === 'ok') {
    stopCountdown();
    window.location.href = 'html/apps.html';
    return;
  }
  loginPassword.value = '';
  if (result.status === 'notFound') {
    stopCountdown();
    setFieldError(loginUsername, 'לא נמצא משתמש בשם הזה. אפשר להירשם בעמוד ההרשמה.');
  } else if (result.status === 'wrong') {
    stopCountdown();
    setFieldError(loginPassword, result.remaining === 1
      ? 'סיסמה שגויה. נותר ניסיון אחד לפני חסימה.'
      : 'סיסמה שגויה. נותרו ' + result.remaining + ' ניסיונות לפני חסימה.');
  } else if (result.status === 'blocked' || result.status === 'nowBlocked') {
    startCountdown(findUser(username).username, result.blockedUntil);
  } else {
    showMessage(loginMessage, 'שגיאה: לא ניתן לשמור נתונים באחסון הדפדפן.', 'error');
  }
}

// מציג הודעה לפי סיבת ההפניה (למשל פקיעת חיבור או יציאה) ומידע אם כבר יש חיבור פעיל
function showRedirectReason() {
  const reason = new URLSearchParams(window.location.search).get('reason');
  if (reason && REDIRECT_MESSAGES[reason]) {
    showMessage(pageMessage, REDIRECT_MESSAGES[reason], reason === 'logout' ? 'success' : 'info');
    return;
  }
  const current = getCurrentUser();
  if (current) {
    pageMessage.textContent = 'כבר מחוברים כ-' + current.username + '. ';
    const link = createElement('a', 'מעבר ליישומים');
    link.href = 'html/apps.html';
    pageMessage.appendChild(link);
    pageMessage.className = 'message message-info';
    pageMessage.hidden = false;
  }
}

// שינוי שם המשתמש מסתיר ספירה לאחור של חשבון אחר
function handleUsernameInput() {
  if (loginState.blockedUsername &&
      normalizeUsername(loginUsername.value) !== normalizeUsername(loginState.blockedUsername)) {
    stopCountdown();
    showMessage(loginMessage, '');
  }
}

loginForm.addEventListener('submit', handleLoginSubmit);
loginUsername.addEventListener('input', handleUsernameInput);
showRedirectReason();
