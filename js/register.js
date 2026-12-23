// register.js – טיפול בטופס ההרשמה: בדיקת שדות ב-HTML וב-JavaScript, הודעות ליד השדה ומניעת הרשמה כפולה.

// רכיבי הטופס
const registerForm = document.getElementById('register-form');
const registerButton = document.getElementById('register-button');
const registerMessage = document.getElementById('register-message');
const regFields = {
  username: document.getElementById('reg-username'),
  fullName: document.getElementById('reg-fullname'),
  email: document.getElementById('reg-email'),
  password: document.getElementById('reg-password'),
  confirm: document.getElementById('reg-confirm')
};

// כללי בדיקה ב-JavaScript (תואמים למאפייני ה-HTML)
const REGISTER_RULES = {
  username: /^[A-Za-zא-ת0-9_]{3,20}$/,
  passwordLetter: /[A-Za-zא-ת]/,
  passwordDigit: /[0-9]/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
};

// דגל שמונע שליחה כפולה בזמן יצירת החשבון
let isRegistering = false;

// מציג או מנקה הודעת שגיאה ליד שדה
function setRegError(input, text) {
  document.getElementById(input.id + '-error').textContent = text;
  input.setAttribute('aria-invalid', text ? 'true' : 'false');
}

// בודק שדה אחד ומחזיר הודעת שגיאה, או מחרוזת ריקה אם השדה תקין
function validateRegField(name) {
  const input = regFields[name];
  const value = input.value;
  if (name === 'username') {
    input.value = value.trim();
    if (input.validity.valueMissing) return 'יש להזין שם משתמש.';
    if (input.validity.tooShort || input.validity.tooLong || input.value.length < 3 || input.value.length > 20) {
      return 'שם המשתמש חייב להכיל 3–20 תווים.';
    }
    if (input.validity.patternMismatch || !REGISTER_RULES.username.test(input.value)) {
      return 'מותר להשתמש רק באותיות בעברית או באנגלית, ספרות וקו תחתון.';
    }
    if (findUser(input.value) !== null) return 'שם המשתמש הזה כבר תפוס.';
  }
  if (name === 'fullName') {
    if (value.trim() === '') return 'יש להזין שם מלא.';
  }
  if (name === 'email') {
    input.value = value.trim();
    if (input.validity.valueMissing) return 'יש להזין כתובת אימייל.';
    if (input.validity.typeMismatch || !REGISTER_RULES.email.test(input.value)) {
      return 'כתובת האימייל אינה תקינה.';
    }
  }
  if (name === 'password') {
    if (input.validity.valueMissing) return 'יש להזין סיסמה.';
    if (input.validity.tooShort || value.length < 8) return 'הסיסמה חייבת להכיל 8 תווים לפחות.';
    if (!REGISTER_RULES.passwordLetter.test(value)) return 'הסיסמה חייבת להכיל לפחות אות אחת.';
    if (!REGISTER_RULES.passwordDigit.test(value)) return 'הסיסמה חייבת להכיל לפחות ספרה אחת.';
  }
  if (name === 'confirm') {
    if (input.validity.valueMissing) return 'יש להזין שוב את הסיסמה.';
    if (value !== regFields.password.value) return 'הסיסמאות אינן תואמות.';
  }
  return '';
}

// בודק את כל השדות לפי הסדר, מציג הודעות ומעביר מיקוד לשדה הבעייתי הראשון
function validateRegisterForm() {
  let firstInvalid = null;
  Object.keys(regFields).forEach(function (name) {
    const error = validateRegField(name);
    setRegError(regFields[name], error);
    if (error && firstInvalid === null) {
      firstInvalid = regFields[name];
    }
  });
  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  return true;
}

// מטפל בשליחת טופס ההרשמה
async function handleRegisterSubmit(event) {
  event.preventDefault();
  if (isRegistering) {
    return;
  }
  showMessage(registerMessage, '');
  if (!validateRegisterForm()) {
    return;
  }
  isRegistering = true;
  registerButton.disabled = true;
  registerButton.textContent = 'יוצר חשבון...';
  try {
    const result = await registerUser({
      username: regFields.username.value,
      fullName: regFields.fullName.value,
      email: regFields.email.value,
      password: regFields.password.value
    });
    if (result.ok) {
      window.location.href = 'apps.html';
      return;
    }
    if (result.reason === 'exists') {
      setRegError(regFields.username, 'שם המשתמש הזה כבר תפוס.');
      regFields.username.focus();
    } else {
      showMessage(registerMessage, 'שגיאה: לא ניתן לשמור את החשבון באחסון הדפדפן.', 'error');
    }
  } catch (error) {
    showMessage(registerMessage, 'אירעה שגיאה ביצירת החשבון. נסו שוב.', 'error');
  }
  isRegistering = false;
  registerButton.disabled = false;
  registerButton.textContent = 'הרשמה וכניסה';
}

// בדיקה של שדה בודד כשהמשתמש עוזב אותו
function handleFieldBlur(event) {
  const name = Object.keys(regFields).find(function (key) {
    return regFields[key] === event.target;
  });
  if (name && event.target.value !== '') {
    setRegError(event.target, validateRegField(name));
  }
}

registerForm.addEventListener('submit', handleRegisterSubmit);
Object.keys(regFields).forEach(function (name) {
  regFields[name].addEventListener('blur', handleFieldBlur);
});
