/* ============================================================
   YAMO — Connexion et inscription (même compte que l'application)
   ============================================================ */
(function () {
  'use strict';

  var Y = window.Yamo;
  var sb = Y.sb;
  var $ = Y.$;
  var $$ = Y.$$;
  var C = window.YAMO_COUNTRIES;

  var state = { mode: 'login', method: 'email', otpSentTo: null, resendTimer: null };
  if (!(window.YAMO_CONFIG || {}).PHONE_AUTH_ENABLED) {
    var methodSwitch = document.getElementById('method-switch');
    if (methodSwitch) methodSwitch.style.display = 'none';
  }

  var params = new URLSearchParams(location.search);
  if (params.get('mode') === 'signup') state.mode = 'signup';

  function siteBase() {
    return location.origin + location.pathname.replace(/[^/]*$/, '');
  }

  function goToApp() {
    var next = params.get('next');
    location.replace(next && /^[a-z]+\.html(#[a-z-]+)?$/i.test(next) ? next : 'app.html');
  }

  function passwordProblems(password) {
    var reasons = [];
    if (password.length < 10) reasons.push('au moins 10 caractères');
    if (!/[A-Z]/.test(password)) reasons.push('une majuscule');
    if (!/[a-z]/.test(password)) reasons.push('une minuscule');
    if (!/\d/.test(password)) reasons.push('un chiffre');
    if (!/[^\w\s]/.test(password)) reasons.push('un caractère spécial');
    return reasons;
  }

  function consentMetadata() {
    var now = new Date().toISOString();
    return {
      legal_terms_accepted_at: now,
      privacy_policy_accepted_at: now,
      legal_terms_version: Y.cfg.LEGAL_TERMS_VERSION,
    };
  }

  function showError(id, message) {
    var el = document.getElementById(id);
    if (el) el.textContent = message || '';
  }

  function show(section) {
    ['auth-main', 'auth-reset', 'auth-info'].forEach(function (id) {
      document.getElementById(id).style.display = id === section ? '' : 'none';
    });
  }

  function info(title, text) {
    $('#info-title').textContent = title;
    $('#info-text').textContent = text;
    show('auth-info');
  }

  function render() {
    var signup = state.mode === 'signup';
    $$('#auth-tabs button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-mode') === state.mode); });
    $$('#method-switch button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-method') === state.method); });
    $('#auth-title').textContent = signup ? 'Crée ton compte' : 'Bon retour parmi nous';
    $('#auth-sub').textContent = signup
      ? 'Inscription gratuite. Tu compléteras ton profil juste après.'
      : 'Connecte-toi pour retrouver tes matchs et tes conversations.';
    $('#form-email').style.display = state.method === 'email' ? '' : 'none';
    $('#form-phone').style.display = state.method === 'phone' ? '' : 'none';
    $('#f-confirm').style.display = signup ? '' : 'none';
    $('#pw-hint').style.display = signup ? '' : 'none';
    $('#forgot-row').style.display = signup ? 'none' : 'flex';
    $('#consent-email').style.display = signup ? '' : 'none';
    $('#consent-phone').style.display = signup ? '' : 'none';
    $('#password').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
    $('#submit-email').textContent = signup ? 'Créer mon compte' : 'Se connecter';
    if (!state.otpSentTo) $('#submit-phone').textContent = 'Recevoir le code';
    showError('email-error', '');
    showError('phone-error', '');
  }

  function fullPhone() {
    var country = C.get($('#country').value);
    var digits = String($('#phone').value || '').replace(/\D/g, '');
    if (!country || country.dial === '+') return digits ? '+' + digits : '';
    var dial = country.dial.replace('+', '');
    if (digits.indexOf(dial) === 0 && digits.length > dial.length + 6) return '+' + digits;
    return '+' + dial + digits;
  }

  function startResendCooldown(seconds) {
    var left = seconds;
    var btn = $('#resend');
    btn.disabled = true;
    clearInterval(state.resendTimer);
    $('#resend-timer').textContent = '(' + left + ' s)';
    state.resendTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.resendTimer);
        btn.disabled = false;
        $('#resend-timer').textContent = '';
      } else {
        $('#resend-timer').textContent = '(' + left + ' s)';
      }
    }, 1000);
  }

  async function sendCode() {
    var phone = fullPhone();
    if (!/^\+\d{8,15}$/.test(phone)) {
      showError('phone-error', 'Numéro invalide. Vérifie l’indicatif et le numéro.');
      return;
    }
    if (state.mode === 'signup' && !$('#consent-phone-box').checked) {
      showError('phone-error', "Tu dois accepter les conditions d'utilisation et la politique de confidentialité.");
      return;
    }
    var btn = $('#submit-phone');
    Y.setBusy(btn, true, 'Envoi…');
    var res = await sb.auth.signInWithOtp({
      phone: phone,
      options: {
        shouldCreateUser: state.mode === 'signup',
        channel: 'sms',
        data: state.mode === 'signup' ? consentMetadata() : undefined,
      },
    });
    Y.setBusy(btn, false);
    if (res.error) {
      var code = Y.errorCode(res.error);
      if (state.mode === 'login' && /signups not allowed|user not found/i.test(res.error.message || '')) {
        showError('phone-error', "Aucun compte avec ce numéro. Choisis « Créer un compte ».");
      } else {
        showError('phone-error', Y.toUserMessage(code ? { code: code } : res.error, "Le code n'a pas pu être envoyé. Réessaie dans un instant."));
      }
      return;
    }
    state.otpSentTo = phone;
    $('#otp-zone').style.display = '';
    $('#submit-phone').textContent = 'Valider le code';
    $('#otp').focus();
    startResendCooldown(60);
    Y.toast('Code envoyé au ' + phone);
  }

  async function verifyCode() {
    var token = String($('#otp').value || '').replace(/\D/g, '');
    if (token.length !== 6) {
      showError('phone-error', 'Saisis les 6 chiffres du code.');
      return;
    }
    var btn = $('#submit-phone');
    Y.setBusy(btn, true, 'Vérification…');
    var res = await sb.auth.verifyOtp({ phone: state.otpSentTo, token: token, type: 'sms' });
    Y.setBusy(btn, false);
    if (res.error) {
      showError('phone-error', 'Code invalide ou expiré. Demande un nouveau code.');
      return;
    }
    goToApp();
  }

  async function submitEmail(event) {
    event.preventDefault();
    showError('email-error', '');
    var email = String($('#email').value || '').trim().toLowerCase();
    var password = $('#password').value || '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('email-error', 'Adresse e-mail invalide.');
      return;
    }
    var btn = $('#submit-email');
    if (state.mode === 'login') {
      if (!password) { showError('email-error', 'Saisis ton mot de passe.'); return; }
      Y.setBusy(btn, true, 'Connexion…');
      var login = await sb.auth.signInWithPassword({ email: email, password: password });
      Y.setBusy(btn, false);
      if (login.error) {
        showError('email-error', Y.toUserMessage(login.error, 'Connexion impossible. Vérifie ton e-mail et ton mot de passe.'));
        return;
      }
      goToApp();
      return;
    }

    var problems = passwordProblems(password);
    if (problems.length) {
      showError('email-error', 'Ton mot de passe doit contenir ' + problems.join(', ') + '.');
      return;
    }
    if (password !== $('#confirm').value) {
      showError('email-error', 'Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!$('#consent-email-box').checked) {
      showError('email-error', "Tu dois accepter les conditions d'utilisation et la politique de confidentialité.");
      return;
    }
    Y.setBusy(btn, true, 'Création…');
    var signup = await sb.auth.signUp({
      email: email,
      password: password,
      options: { data: consentMetadata(), emailRedirectTo: siteBase() + 'app.html' },
    });
    Y.setBusy(btn, false);
    if (signup.error) {
      showError('email-error', Y.toUserMessage(signup.error, 'Inscription impossible pour le moment.'));
      return;
    }
    if (signup.data && signup.data.session) {
      goToApp();
      return;
    }
    info('Vérifie ta boîte mail', 'Nous avons envoyé un lien de confirmation à ' + email + '. Ouvre-le pour activer ton compte, puis connecte-toi.');
  }

  async function forgotPassword() {
    var email = String($('#email').value || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError('email-error', "Saisis d'abord ton adresse e-mail, puis touche « Mot de passe oublié ? ».");
      return;
    }
    var res = await sb.auth.resetPasswordForEmail(email, { redirectTo: siteBase() + 'auth.html?reset=1' });
    if (res.error) {
      showError('email-error', Y.toUserMessage(res.error, "L'e-mail n'a pas pu être envoyé. Réessaie dans un instant."));
      return;
    }
    info('E-mail envoyé', 'Si un compte existe pour ' + email + ', tu vas recevoir un lien pour choisir un nouveau mot de passe.');
  }

  async function submitReset(event) {
    event.preventDefault();
    var password = $('#new-password').value || '';
    var problems = passwordProblems(password);
    if (problems.length) {
      showError('reset-error', 'Ton mot de passe doit contenir ' + problems.join(', ') + '.');
      return;
    }
    if (password !== $('#new-password-2').value) {
      showError('reset-error', 'Les deux mots de passe ne correspondent pas.');
      return;
    }
    var btn = $('#submit-reset');
    Y.setBusy(btn, true, 'Enregistrement…');
    var res = await sb.auth.updateUser({ password: password });
    Y.setBusy(btn, false);
    if (res.error) {
      showError('reset-error', Y.toUserMessage(res.error, "Le mot de passe n'a pas pu être changé. Le lien a peut-être expiré."));
      return;
    }
    Y.toast('Mot de passe mis à jour.');
    goToApp();
  }

  function init() {
    $('#country').innerHTML = C.LIST.filter(function (c) { return c.dial !== '+'; }).map(function (c) {
      return '<option value="' + c.code + '">' + c.flag + ' ' + c.dial + '</option>';
    }).join('');
    $('#country').value = 'CI';

    $$('#auth-tabs button').forEach(function (b) {
      b.addEventListener('click', function () { state.mode = b.getAttribute('data-mode'); render(); });
    });
    $$('#method-switch button').forEach(function (b) {
      b.addEventListener('click', function () { state.method = b.getAttribute('data-method'); render(); });
    });
    $('#form-email').addEventListener('submit', submitEmail);
    $('#form-phone').addEventListener('submit', function (event) {
      event.preventDefault();
      showError('phone-error', '');
      if (state.otpSentTo) verifyCode(); else sendCode();
    });
    $('#phone').addEventListener('input', function () {
      if (state.otpSentTo) {
        state.otpSentTo = null;
        $('#otp-zone').style.display = 'none';
        $('#submit-phone').textContent = 'Recevoir le code';
      }
    });
    $('#resend').addEventListener('click', function () { state.otpSentTo = null; sendCode(); });
    $('#forgot').addEventListener('click', forgotPassword);
    $('#form-reset').addEventListener('submit', submitReset);
    $('#info-back').addEventListener('click', function () { show('auth-main'); render(); });

    sb.auth.onAuthStateChange(function (event) {
      if (event === 'PASSWORD_RECOVERY') show('auth-reset');
    });

    render();

    if (params.get('reset') === '1') {
      show('auth-reset');
      return;
    }
    sb.auth.getSession().then(function (res) {
      if (res.data && res.data.session && params.get('reset') !== '1') goToApp();
    });
  }

  init();
})();
