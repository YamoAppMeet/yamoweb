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

  var state = { mode: 'login', method: 'email' };
  var PHONE_LOGIN_DOMAIN = 'telephone.yamo.pro';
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
    var phone = state.method === 'phone';
    $('#f-email').style.display = phone ? 'none' : '';
    $('#f-phone').style.display = phone ? '' : 'none';
    $('#phone-hint').style.display = phone && signup ? '' : 'none';
    $('#f-confirm').style.display = signup ? '' : 'none';
    $('#pw-hint').style.display = signup ? '' : 'none';
    if (signup || !phone) state.recover = false;
    $('#f-recovery').style.display = phone && (signup || state.recover) ? '' : 'none';
    $('#forgot-row').style.display = signup ? 'none' : 'flex';
    $('#forgot').textContent = phone && state.recover ? 'Recevoir le lien par e-mail' : 'Mot de passe oublié ?';
    $('#consent-email').style.display = signup ? '' : 'none';
    $('#password').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
    $('#submit-email').textContent = signup ? 'Créer mon compte' : 'Se connecter';
    showError('email-error', '');
  }

  function fullPhone() {
    var country = C.get($('#country').value);
    var digits = String($('#phone').value || '').replace(/\D/g, '');
    if (!country || country.dial === '+') return digits ? '+' + digits : '';
    var dial = country.dial.replace('+', '');
    if (digits.indexOf(dial) === 0 && digits.length > dial.length + 6) return '+' + digits;
    return '+' + dial + digits;
  }

  async function submitEmail(event) {
    event.preventDefault();
    showError('email-error', '');
    var password = $('#password').value || '';
    var email;
    var phoneNumber = null;
    if (state.method === 'phone') {
      phoneNumber = fullPhone();
      if (!/^\+\d{8,15}$/.test(phoneNumber)) {
        showError('email-error', 'Numéro invalide. Vérifie l’indicatif et le numéro.');
        return;
      }
      email = phoneNumber.replace(/\D/g, '') + '@' + PHONE_LOGIN_DOMAIN;
    } else {
      email = String($('#email').value || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('email-error', 'Adresse e-mail invalide.');
        return;
      }
    }
    var recoveryEmail = String($('#recovery-email').value || '').trim().toLowerCase();
    if (phoneNumber && state.mode === 'signup' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
      showError('email-error', 'Saisis un e-mail de secours valide : il servira si tu oublies ton mot de passe.');
      return;
    }
    var btn = $('#submit-email');
    if (state.mode === 'login') {
      if (!password) { showError('email-error', 'Saisis ton mot de passe.'); return; }
      Y.setBusy(btn, true, 'Connexion…');
      var login = await sb.auth.signInWithPassword({ email: email, password: password });
      Y.setBusy(btn, false);
      if (login.error) {
        showError('email-error', Y.toUserMessage(login.error, phoneNumber
          ? 'Connexion impossible. Vérifie ton numéro et ton mot de passe.'
          : 'Connexion impossible. Vérifie ton e-mail et ton mot de passe.'));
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
      options: {
        data: phoneNumber ? Object.assign(consentMetadata(), { signup_phone: phoneNumber, recovery_email: recoveryEmail }) : consentMetadata(),
        emailRedirectTo: siteBase() + 'app.html',
      },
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
    var retry = await sb.auth.signInWithPassword({ email: email, password: password });
    if (retry.data && retry.data.session) {
      goToApp();
      return;
    }
    if (phoneNumber) {
      info('Compte créé', 'Ton compte est prêt. Connecte-toi avec ton numéro et ton mot de passe.');
      return;
    }
    info('Vérifie ta boîte mail', 'Nous avons envoyé un lien de confirmation à ' + email + '. Ouvre-le pour activer ton compte, puis connecte-toi.');
  }

  async function phoneRecovery() {
    if (!state.recover) {
      state.recover = true;
      render();
      $('#recovery-email').focus();
      return;
    }
    var phoneNumber = fullPhone();
    var recoveryEmail = String($('#recovery-email').value || '').trim().toLowerCase();
    if (!/^\+\d{8,15}$/.test(phoneNumber) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
      showError('email-error', "Saisis ton numéro et l'e-mail de secours donné à l'inscription.");
      return;
    }
    var btn = $('#forgot');
    btn.disabled = true;
    try {
      await Y.api('/auth/phone-recovery', { method: 'POST', body: { phone: phoneNumber, email: recoveryEmail } });
      info('Demande envoyée', 'Si ce numéro et cet e-mail correspondent à un compte, tu vas recevoir un lien pour choisir un nouveau mot de passe. Vérifie aussi tes spams.');
    } catch (error) {
      showError('email-error', Y.toUserMessage(error, "Le lien n'a pas pu être envoyé. Réessaie dans un instant."));
    } finally {
      btn.disabled = false;
    }
  }

  async function forgotPassword() {
    if (state.method === 'phone') return phoneRecovery();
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

  function addPasswordToggles() {
    $$('input[type="password"]').forEach(function (input) {
      var wrap = document.createElement('div');
      wrap.className = 'pw-wrap';
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-toggle';
      btn.textContent = 'Afficher';
      btn.setAttribute('aria-label', 'Afficher le mot de passe');
      btn.addEventListener('click', function () {
        var hidden = input.type === 'password';
        input.type = hidden ? 'text' : 'password';
        btn.textContent = hidden ? 'Masquer' : 'Afficher';
        btn.setAttribute('aria-label', hidden ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
      });
      wrap.appendChild(btn);
    });
  }

  function init() {
    addPasswordToggles();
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
