/* ============================================================
   YAMO — Espace membre du site, branché sur la même base que l'app
   ============================================================ */
(function () {
  'use strict';

  var Y = window.Yamo;
  var sb = Y.sb;
  var api = Y.api;
  var esc = Y.esc;
  var $ = Y.$;
  var $$ = Y.$$;
  var I = Y.icons;
  var C = window.YAMO_COUNTRIES;

  var INTERESTS = ['Voyage', 'Musique', 'Cuisine', 'Sport', 'Art', 'Cinéma', 'Lecture', 'Gaming', 'Danse', 'Tech', 'Nature', 'Mode', 'Photos', 'Yoga', 'Sorties'];
  var MAX_INTERESTS = 5;
  var MIN_PHOTOS = 3;
  var MAX_PHOTOS = 6;
  var BIO_MAX = 500;
  var GOALS = [
    { id: 'SERIOUS', label: 'Amour sérieux' },
    { id: 'FRIENDSHIP', label: 'Amitié' },
    { id: 'CASUAL', label: 'On verra bien' },
  ];
  var PLANS = [
    { id: 'MONTHLY', name: '1 mois', price: 3000, perks: ['Likes et messages illimités', 'Voir qui t’a liké', 'Statuts'] },
    { id: 'QUARTERLY', name: '3 mois', price: 9000, perks: ['Tout le plan 1 mois', 'Mode invisible limité (hommes)'] },
    { id: 'BIANNUAL', name: '6 mois', price: 15000, best: true, perks: ['Tout le plan 3 mois', 'Mode invisible', 'Création de communautés'] },
    { id: 'ANNUAL', name: '12 mois', price: 30000, perks: ['Tout le plan 6 mois', 'Le meilleur prix au mois'] },
  ];
  var BOOSTS = [
    { id: '1D', name: '24 heures', price: 1000 },
    { id: '3D', name: '3 jours', price: 2500 },
    { id: '7D', name: '7 jours', price: 5000 },
  ];
  var SUPER_LIKE_PRICE = 500;
  var DIRECT_MESSAGE_PRICE = 200;
  var REPORT_REASONS = [
    { value: 'FAKE_PROFILE', label: 'Faux profil' },
    { value: 'HARASSMENT', label: 'Harcèlement ou menace' },
    { value: 'SCAM', label: 'Arnaque ou demande d’argent' },
    { value: 'INAPPROPRIATE_CONTENT', label: 'Contenu inapproprié' },
    { value: 'SPAM', label: 'Spam' },
    { value: 'OTHER', label: 'Autre' },
  ];

  var S = {
    user: null,
    me: null,
    sub: null,
    page: 'discover',
    suggestions: [],
    filters: { gender: 'ALL', minAge: 18, maxAge: 50, city: '', maxDistanceKm: 100 },
    matches: [],
    partners: {},
    messages: {},
    activeMatch: null,
    chatChannel: null,
    pollTimer: null,
    notifications: [],
  };

  var PAGES = {
    discover: { title: 'Découvrir', sub: 'Des profils qui te correspondent.', icon: 'flame' },
    likes: { title: 'Likes', sub: 'Les personnes qui t’ont liké.', icon: 'heartO' },
    messages: { title: 'Messages', sub: 'Tes conversations avec tes matchs.', icon: 'msg' },
    communities: { title: 'Communautés', sub: 'Des groupes par centre d’intérêt.', icon: 'users' },
    statuses: { title: 'Statuts', sub: 'Les statuts des membres, visibles 24 heures.', icon: 'zap' },
    notifications: { title: 'Notifications', sub: 'Les messages de l’équipe Yamo.', icon: 'bell' },
    profile: { title: 'Mon profil', sub: 'Ce que les autres voient de toi.', icon: 'user' },
    premium: { title: 'Premium', sub: 'Abonnements, boosts et achats.', icon: 'crown' },
  };

  /* ---------- Outils ---------- */

  function isFemale() { return String(S.me && S.me.gender || '').toUpperCase() === 'FEMALE'; }
  function isPremium() { return !!(S.sub && S.sub.active) || !!(S.me && S.me.is_premium); }
  function planId() { return S.sub && S.sub.active ? String(S.sub.plan_id || '').toUpperCase() : ''; }
  function isVip() { return planId() === 'BIANNUAL' || planId() === 'ANNUAL'; }
  function visiblePlans() { return isFemale() ? PLANS.filter(function (p) { return p.id === 'MONTHLY'; }) : PLANS; }

  function trialActive() {
    if (isFemale() || !S.me || !S.me.trial_started_at) return false;
    return Date.now() < new Date(S.me.trial_started_at).getTime() + 7 * 86400000;
  }

  function formatDate(iso) {
    return iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  }

  function showStandalone(html) {
    $('#boot').classList.add('hidden');
    $('#app-shell').classList.add('hidden');
    var el = $('#standalone');
    el.classList.remove('hidden');
    el.innerHTML = html;
    return el;
  }

  function showShell() {
    $('#boot').classList.add('hidden');
    $('#standalone').classList.add('hidden');
    $('#app-shell').classList.remove('hidden');
  }

  function handleError(error, fallback) {
    var code = Y.errorCode(error);
    if (code === 'account_suspended') { boot(); return; }
    if (code === 'missing_token' || code === 'invalid_token') { location.replace('auth.html'); return; }
    Y.toast(Y.toUserMessage(error, fallback));
  }

  async function logout() {
    try { await sb.auth.signOut(); } catch (e) {}
    location.replace('index.html');
  }

  /* ---------- Paiements (Paystack) ---------- */

  async function startPayment(type, options) {
    options = options || {};
    try {
      var body = { type: type, planId: options.planId || null, targetId: options.targetId || null, paymentMethod: options.method || 'MOBILE_MONEY', returnTo: 'web' };
      var path = type === 'BOOST' ? '/boosts/initialize' : '/payments/initialize';
      var init = await api(path, { method: 'POST', body: body });
      sessionStorage.setItem('yamo_pending_payment', JSON.stringify({ type: type, targetId: options.targetId || null, reference: init.reference }));
      location.href = init.authorization_url;
    } catch (error) {
      Y.closeModal();
      handleError(error, 'Le paiement n’a pas pu démarrer. Réessaie dans un instant.');
    }
  }

  function paymentChoice(title, amount, type, options) {
    var m = Y.openModal('<h3 class="modal-title">' + esc(title) + '</h3>'
      + '<p class="modal-text">' + esc(Y.fcfa(amount)) + ' · paiement unique, sans renouvellement automatique.</p>'
      + '<div class="choice-stack">'
      + '<button class="btn btn-primary btn-block" data-m="MOBILE_MONEY">Payer par Mobile Money</button>'
      + '<button class="btn btn-ghost btn-block" data-m="CARD">Payer par carte bancaire</button>'
      + '</div><p class="fine">Paiement sécurisé par Paystack. Yamo n’a pas accès à tes coordonnées bancaires ou mobile money.</p>');
    $$('[data-m]', m.root).forEach(function (b) {
      b.addEventListener('click', function () {
        Y.setBusy(b, true, 'Redirection…');
        startPayment(type, Object.assign({}, options, { method: b.getAttribute('data-m') }));
      });
    });
  }

  async function handlePaymentReturn() {
    var params = new URLSearchParams(location.search);
    if (params.get('paiement') !== '1') return;
    var reference = params.get('reference') || params.get('trxref');
    var pending = null;
    try { pending = JSON.parse(sessionStorage.getItem('yamo_pending_payment') || 'null'); } catch (e) {}
    history.replaceState(null, '', location.pathname + location.hash);
    if (!reference) return;
    var type = pending && pending.type;
    var path = type === 'BOOST' ? '/boosts/verify' : '/payments/verify';
    for (var attempt = 0; attempt < 6; attempt++) {
      try {
        var result = await api(path + '?reference=' + encodeURIComponent(reference));
        if (result.status === 'active') {
          sessionStorage.removeItem('yamo_pending_payment');
          await loadMe();
          if (type === 'SUPER_LIKE' && pending.targetId) {
            await swipe(pending.targetId, 'RIGHT', true);
          } else if (type === 'DIRECT_MESSAGE' && pending.targetId) {
            Y.toast('Message direct débloqué.');
            await openDirect(pending.targetId);
            return;
          } else {
            Y.toast(type === 'BOOST' ? 'Ton boost est actif.' : 'Paiement confirmé. Bienvenue en Premium !');
          }
          return;
        }
        if (result.status === 'failed' || result.status === 'reversed') {
          Y.toast('Le paiement a été refusé. Aucun montant n’a été débité.');
          return;
        }
        if (result.status === 'abandoned') {
          Y.toast('Paiement annulé.');
          return;
        }
      } catch (error) {
        handleError(error, 'Impossible de vérifier le paiement pour le moment.');
        return;
      }
      await new Promise(function (r) { setTimeout(r, 3000); });
    }
    Y.toast('Paiement en cours de validation. Ton achat sera activé dès sa confirmation.');
  }

  /* ---------- Chargement du membre ---------- */

  async function loadMe() {
    var res = await sb.from('profiles').select(Y.PUBLIC_PROFILE_COLUMNS).eq('id', S.user.id).maybeSingle();
    if (res.error) throw res.error;
    S.me = res.data;
    S.suspension = null;
    if (!S.me) {
      try {
        var status = await api('/account/status');
        if (status && status.suspended) S.suspension = status;
      } catch (e) {}
    }
    try { S.sub = await api('/subscriptions/sync', { method: 'POST' }); } catch (e) { S.sub = null; }
    if (S.me) renderMeMini();
    return S.me;
  }

  async function boot() {
    var session = (await sb.auth.getSession()).data.session;
    if (!session) { location.replace('auth.html'); return; }
    S.user = session.user;
    try {
      await loadMe();
    } catch (error) {
      showStandalone('<div class="standalone-card"><h2>Connexion impossible</h2><p>' + esc(Y.toUserMessage(error, 'Impossible de charger ton profil.')) + '</p><button class="btn btn-primary" onclick="location.reload()">Réessayer</button></div>');
      return;
    }
    if (S.suspension || (S.me && S.me.suspended_at)) { renderSuspended(); return; }
    if (S.me && S.me.is_admin) {
      showStandalone('<div class="standalone-card"><h2>Compte administrateur</h2><p>Ce compte sert à administrer Yamo.</p><a class="btn btn-primary" href="admin.html">Ouvrir l’espace admin</a><button class="btn btn-ghost" id="sa-logout">Se déconnecter</button></div>');
      $('#sa-logout').addEventListener('click', logout);
      return;
    }
    if (!S.me || !S.me.onboarding_completed) { renderOnboarding(); return; }
    showShell();
    renderNav();
    renderMeMini();
    var hash = (location.hash || '').replace('#', '');
    go(PAGES[hash] ? hash : 'discover');
    handlePaymentReturn();
    startPolling();
  }

  /* ---------- Compte suspendu ---------- */

  async function renderSuspended() {
    var status = S.suspension;
    if (!status) { try { status = await api('/account/status'); } catch (e) { status = {}; } }
    var reason = status.suspension_reason || null;
    var since = status.suspended_at || (S.me && S.me.suspended_at);
    var el = showStandalone('<div class="standalone-card">'
      + '<div class="sa-icon">' + I.shield + '</div>'
      + '<h2>Ton compte est suspendu</h2>'
      + '<p>' + (since ? 'Depuis le ' + esc(formatDate(since)) + ', t' : 'T') + 'on compte n’est plus visible et tu ne peux plus utiliser Yamo.</p>'
      + '<div class="reason-box"><small>Motif</small><p>' + esc(reason || 'Non-respect des conditions d’utilisation.') + '</p></div>'
      + '<p>Si tu penses qu’il s’agit d’une erreur, écris-nous à <a class="link-inline" href="mailto:' + esc(Y.cfg.CONTACT_EMAIL) + '">' + esc(Y.cfg.CONTACT_EMAIL) + '</a>.</p>'
      + '<div class="choice-stack">'
      + '<button class="btn btn-ghost btn-block" id="sa-export">Exporter mes données</button>'
      + '<button class="btn btn-danger btn-block" id="sa-delete">Supprimer mon compte</button>'
      + '<button class="btn btn-ghost btn-block" id="sa-logout">Se déconnecter</button>'
      + '</div></div>');
    $('#sa-export', el).addEventListener('click', exportData);
    $('#sa-delete', el).addEventListener('click', deleteAccount);
    $('#sa-logout', el).addEventListener('click', logout);
  }

  /* ---------- Inscription guidée (profil) ---------- */

  function renderOnboarding() {
    var draft = {
      name: (S.me && S.me.name && S.me.name !== 'Utilisateur') ? S.me.name : '',
      age: S.me && S.me.age ? String(S.me.age) : '',
      gender: S.me && S.me.gender || '',
      target: (S.me && S.me.target_gender) || [],
      goal: (S.me && S.me.relationship_goal) || 'SERIOUS',
      bio: (S.me && S.me.bio) || '',
      interests: (S.me && S.me.interests) || [],
      photos: ((S.me && S.me.photos) || []).filter(Boolean),
      country: 'CI',
      city: (S.me && S.me.city) || '',
      lat: null,
      lng: null,
    };
    var el = showStandalone('<div class="onboarding">'
      + '<a href="index.html" class="logo"><span class="logo-mark"><img src="assets/logo.svg" alt="Yamo"></span><span>Ya<em>mo</em></span></a>'
      + '<h1>Complète ton profil</h1><p class="muted">Ces informations sont visibles par les autres membres, sauf ta position exacte.</p>'
      + '<form id="ob-form" novalidate>'
      + '<div class="ob-grid">'
      + '<div class="field"><label for="ob-name">Prénom</label><input id="ob-name" maxlength="40" autocomplete="given-name" value="' + esc(draft.name) + '"></div>'
      + '<div class="field"><label for="ob-age">Âge</label><input id="ob-age" inputmode="numeric" maxlength="2" value="' + esc(draft.age) + '"><div class="hint">Tu dois avoir au moins 18 ans.</div></div>'
      + '</div>'
      + '<div class="field"><label>Je suis</label><div class="seg" id="ob-gender">'
      + '<button type="button" data-v="FEMALE">Une femme</button><button type="button" data-v="MALE">Un homme</button></div>'
      + '<div class="hint">Le genre ne pourra plus être modifié ensuite.</div></div>'
      + '<div class="field"><label>Je veux rencontrer</label><div class="seg" id="ob-target">'
      + '<button type="button" data-v="FEMALE">Des femmes</button><button type="button" data-v="MALE">Des hommes</button><button type="button" data-v="BOTH">Les deux</button></div></div>'
      + '<div class="field"><label>Ce que je cherche</label><div class="seg" id="ob-goal">'
      + GOALS.map(function (g) { return '<button type="button" data-v="' + g.id + '">' + esc(g.label) + '</button>'; }).join('') + '</div></div>'
      + '<div class="field"><label>Mes photos (' + MIN_PHOTOS + ' à ' + MAX_PHOTOS + ')</label><div class="photo-grid" id="ob-photos"></div>'
      + '<input type="file" id="ob-file" accept="image/jpeg,image/png,image/webp" hidden></div>'
      + '<div class="field"><label for="ob-bio">À propos de moi</label><textarea id="ob-bio" maxlength="' + BIO_MAX + '" rows="4" placeholder="Quelques mots sur toi…">' + esc(draft.bio) + '</textarea><div class="hint" id="ob-bio-count"></div></div>'
      + '<div class="field"><label>Mes centres d’intérêt (jusqu’à ' + MAX_INTERESTS + ')</label><div class="tags-pick" id="ob-interests"></div></div>'
      + '<div class="field"><label>Où j’habite</label><div class="ob-grid">'
      + '<select id="ob-country">' + C.options('CI', false) + '</select>'
      + '<select id="ob-city"></select></div>'
      + '<input id="ob-city-free" placeholder="Ta ville" style="display:none;margin-top:10px;">'
      + '<button type="button" class="link-btn" id="ob-geo">Utiliser ma position pour afficher les distances</button><div class="hint" id="ob-geo-status">Ta position exacte n’est jamais montrée aux autres.</div></div>'
      + '<p class="form-error" id="ob-error" role="alert"></p>'
      + '<button type="submit" class="btn btn-primary btn-block" id="ob-submit">Terminer mon profil</button>'
      + '<button type="button" class="btn btn-ghost btn-block" id="ob-logout">Se déconnecter</button>'
      + '</form></div>');

    function bindSeg(id, key, multi) {
      $$('#' + id + ' button', el).forEach(function (b) {
        b.addEventListener('click', function () {
          var v = b.getAttribute('data-v');
          if (key === 'target') draft.target = v === 'BOTH' ? ['FEMALE', 'MALE'] : [v];
          else draft[key] = v;
          paintSegs();
        });
      });
    }
    function paintSegs() {
      $$('#ob-gender button', el).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-v') === draft.gender); });
      var targetKey = draft.target.length === 2 ? 'BOTH' : draft.target[0];
      $$('#ob-target button', el).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-v') === targetKey); });
      $$('#ob-goal button', el).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-v') === draft.goal); });
    }
    function paintInterests() {
      $('#ob-interests', el).innerHTML = INTERESTS.map(function (t) {
        var on = draft.interests.indexOf(t) !== -1;
        return '<button type="button" class="chip' + (on ? ' active' : '') + '" data-t="' + esc(t) + '">' + esc(t) + '</button>';
      }).join('');
      $$('#ob-interests [data-t]', el).forEach(function (b) {
        b.addEventListener('click', function () {
          var t = b.getAttribute('data-t');
          var i = draft.interests.indexOf(t);
          if (i !== -1) draft.interests.splice(i, 1);
          else if (draft.interests.length < MAX_INTERESTS) draft.interests.push(t);
          else Y.toast('Tu peux choisir jusqu’à ' + MAX_INTERESTS + ' centres d’intérêt.');
          paintInterests();
        });
      });
    }
    function paintPhotos() {
      var slots = [];
      for (var i = 0; i < MAX_PHOTOS; i++) {
        var url = draft.photos[i];
        slots.push(url
          ? '<div class="photo-slot filled"><img src="' + esc(url) + '" alt=""><button type="button" class="photo-del" data-del="' + i + '" aria-label="Retirer">&times;</button>' + (i === 0 ? '<span class="photo-main">Principale</span>' : '') + '</div>'
          : '<button type="button" class="photo-slot" data-add="1" aria-label="Ajouter une photo">' + I.plus + '</button>');
      }
      $('#ob-photos', el).innerHTML = slots.join('');
      $$('[data-add]', el).forEach(function (b) { b.addEventListener('click', function () { $('#ob-file', el).click(); }); });
      $$('[data-del]', el).forEach(function (b) {
        b.addEventListener('click', function () { draft.photos.splice(Number(b.getAttribute('data-del')), 1); paintPhotos(); });
      });
    }
    function paintCity() {
      var code = $('#ob-country', el).value;
      var cities = C.cities(code);
      $('#ob-city', el).innerHTML = C.cityOptions(code, draft.city);
      $('#ob-city', el).style.display = cities.length ? '' : 'none';
      $('#ob-city-free', el).style.display = cities.length ? 'none' : '';
    }
    function paintBio() { $('#ob-bio-count', el).textContent = $('#ob-bio', el).value.length + ' / ' + BIO_MAX; }

    bindSeg('ob-gender', 'gender');
    bindSeg('ob-target', 'target');
    bindSeg('ob-goal', 'goal');
    paintSegs();
    paintInterests();
    paintPhotos();
    paintCity();
    paintBio();
    $('#ob-country', el).addEventListener('change', paintCity);
    $('#ob-bio', el).addEventListener('input', paintBio);
    $('#ob-age', el).addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, ''); });
    $('#ob-logout', el).addEventListener('click', logout);

    $('#ob-file', el).addEventListener('change', async function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { Y.toast('Photo trop lourde (8 Mo maximum).'); return; }
      try {
        Y.toast('Envoi de la photo…');
        var path = S.user.id + '/' + S.user.id + '_' + Date.now() + '.' + Y.fileExtension(file);
        await Y.uploadImage('photos', path, file);
        draft.photos.push(Y.publicPhotoUrl(path));
        paintPhotos();
      } catch (error) {
        Y.toast(Y.toUserMessage(error, 'La photo n’a pas pu être envoyée.'));
      }
    });

    $('#ob-geo', el).addEventListener('click', function () {
      if (!navigator.geolocation) { $('#ob-geo-status', el).textContent = 'Ton navigateur ne permet pas la géolocalisation.'; return; }
      $('#ob-geo-status', el).textContent = 'Recherche de ta position…';
      navigator.geolocation.getCurrentPosition(function (pos) {
        draft.lat = Math.round(pos.coords.latitude * 1000) / 1000;
        draft.lng = Math.round(pos.coords.longitude * 1000) / 1000;
        $('#ob-geo-status', el).textContent = 'Position enregistrée. Seule une distance approximative sera affichée.';
      }, function () {
        $('#ob-geo-status', el).textContent = 'Position refusée : les distances ne seront pas affichées. Tu peux l’activer plus tard.';
      }, { enableHighAccuracy: false, timeout: 10000 });
    });

    $('#ob-form', el).addEventListener('submit', async function (e) {
      e.preventDefault();
      var error = function (msg) { $('#ob-error', el).textContent = msg; };
      error('');
      var name = $('#ob-name', el).value.trim();
      var age = parseInt($('#ob-age', el).value, 10);
      var bio = $('#ob-bio', el).value.trim();
      var country = C.get($('#ob-country', el).value);
      var city = (C.cities(country.code).length ? $('#ob-city', el).value : $('#ob-city-free', el).value).trim();
      if (!name) return error('Indique ton prénom.');
      if (!(age >= 18 && age <= 99)) return error('Yamo est réservé aux personnes majeures (18 ans et plus).');
      if (!draft.gender) return error('Indique si tu es une femme ou un homme.');
      if (!draft.target.length) return error('Indique qui tu veux rencontrer.');
      if (draft.photos.length < MIN_PHOTOS) return error('Ajoute au moins ' + MIN_PHOTOS + ' photos.');
      if (!bio) return error('Écris quelques mots sur toi.');
      if (!draft.interests.length) return error('Choisis au moins un centre d’intérêt.');
      if (!city) return error('Indique ta ville.');

      var btn = $('#ob-submit', el);
      Y.setBusy(btn, true, 'Enregistrement…');
      var patch = {
        name: name,
        age: age,
        gender: draft.gender,
        target_gender: draft.target,
        relationship_goal: draft.goal,
        bio: bio,
        interests: draft.interests,
        photos: draft.photos,
        city: city,
        country: country.code === 'XX' ? null : country.name,
        onboarding_completed: true,
        updated_at: new Date().toISOString(),
      };
      if (draft.lat !== null) { patch.latitude = draft.lat; patch.longitude = draft.lng; }
      if (S.user.phone) patch.phone = '+' + String(S.user.phone).replace(/^\+/, '');
      var res = S.me
        ? await sb.from('profiles').update(patch).eq('id', S.user.id)
        : await sb.from('profiles').insert(Object.assign({ id: S.user.id }, patch));
      Y.setBusy(btn, false);
      if (res.error) { error(Y.toUserMessage(res.error, 'Ton profil n’a pas pu être enregistré.')); return; }
      boot();
    });
  }

  /* ---------- Navigation ---------- */

  var SHORT = { communities: 'Groupes', notifications: 'Alertes', profile: 'Profil', discover: 'Découvrir' };

  function renderNav() {
    var nav = $('#app-nav');
    nav.innerHTML = Object.keys(PAGES).map(function (k) {
      var p = PAGES[k];
      return '<button data-page="' + k + '" aria-label="' + esc(p.title) + '">' + (I[p.icon] || '') + '<span class="lbl lbl-long">' + esc(p.title) + '</span><span class="lbl lbl-short">' + esc(SHORT[k] || p.title) + '</span><span class="badge hidden" data-badge="' + k + '"></span></button>';
    }).join('') + '<button data-page="logout" class="nav-quiet" aria-label="Déconnexion">' + I.logout + '<span class="lbl lbl-long">Déconnexion</span><span class="lbl lbl-short">Quitter</span></button>';
    $$('button', nav).forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-page');
        if (p === 'logout') { Y.confirmDialog('Déconnexion', 'Te déconnecter de Yamo ?', 'Se déconnecter').then(function (ok) { if (ok) logout(); }); return; }
        go(p);
      });
    });
  }

  function setBadge(page, n) {
    var el = $('[data-badge="' + page + '"]');
    if (!el) return;
    el.textContent = n > 9 ? '9+' : String(n);
    el.classList.toggle('hidden', !n);
  }

  function renderMeMini() {
    var el = $('#me-mini');
    if (!el || !S.me) return;
    el.innerHTML = '<img src="' + esc(Y.photoOf(S.me)) + '" alt="">'
      + '<div class="txt"><strong>' + esc(S.me.name || '') + (S.me.age ? ', ' + S.me.age : '') + '</strong>'
      + '<small>' + (isPremium() ? 'Premium' : trialActive() ? 'Essai gratuit' : 'Compte gratuit') + (S.me.is_invisible ? ' · Invisible' : '') + '</small></div>';
    el.style.cursor = 'pointer';
    el.onclick = function () { go('profile'); };
  }

  function go(page) {
    var p = PAGES[page] || PAGES.discover;
    S.page = page;
    $('#page-title').textContent = p.title;
    $('#page-sub').textContent = p.sub;
    $('#page-actions').innerHTML = '';
    if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
    $$('#app-nav button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-page') === page); });
    if (S.chatChannel) { sb.removeChannel(S.chatChannel); S.chatChannel = null; }
    var view = $('#view');
    view.innerHTML = '<div class="loading-block"><span class="spinner spinner-lg"></span></div>';
    var renderers = {
      discover: viewDiscover, likes: viewLikes, messages: viewMessages, communities: viewCommunities,
      statuses: viewStatuses, notifications: viewNotifications, profile: viewProfile, premium: viewPremium,
    };
    Promise.resolve(renderers[page](view)).catch(function (error) {
      view.innerHTML = errorBlock(Y.toUserMessage(error, 'Impossible de charger cette page.'));
      var retry = $('[data-retry]', view);
      if (retry) retry.addEventListener('click', function () { go(page); });
    });
    window.scrollTo(0, 0);
  }

  function errorBlock(message) {
    return '<div class="empty-block"><p>' + esc(message) + '</p><button class="btn btn-primary btn-sm" data-retry="1">Réessayer</button></div>';
  }

  function emptyBlock(title, text, actionHtml) {
    return '<div class="empty-block"><div class="empty-ic">' + I.heartO + '</div><h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '') + (actionHtml || '') + '</div>';
  }

  /* ---------- Découverte ---------- */

  async function loadSuggestions() {
    var f = S.filters;
    var q = new URLSearchParams({ gender: f.gender, minAge: String(f.minAge), maxAge: String(f.maxAge), maxDistanceKm: String(f.maxDistanceKm) });
    if (f.city) q.set('city', f.city);
    var res = await api('/matchmaking/suggestions?' + q.toString());
    S.suggestions = (res && res.suggestions) || [];
  }

  function profileBadges(p) {
    var out = '';
    if (p.is_verified || p.is_kyc_verified) out += '<span class="tag-badge ok">' + I.verified + 'Vérifié</span>';
    if (p.is_premium) out += '<span class="tag-badge gold">Premium</span>';
    if (p.boosted_until && new Date(p.boosted_until) > new Date()) out += '<span class="tag-badge boost">' + I.zap + 'Boosté</span>';
    return out;
  }

  function cardHTML(p) {
    var dist = Y.formatDistance(p.distance_km);
    return '<div class="deck-card">'
      + '<div class="swipe-card" style="background-image:url(\'' + esc(Y.photoOf(p)) + '\');"></div>'
      + '<div class="swipe-shade"></div>'
      + '<div class="card-badges">' + profileBadges(p) + '</div>'
      + '<div class="swipe-info"><h3>' + esc(p.name) + (p.age ? ', ' + p.age : '') + '</h3>'
      + '<p class="card-place">' + I.pin + esc(p.city || '') + (dist ? ' · ' + esc(dist) : '') + '</p>'
      + (p.super_liked_me ? '<p class="super-note">' + I.star + 'T’a envoyé un Super Like</p>' : '')
      + (p.bio ? '<p class="card-bio">' + esc(p.bio) + '</p>' : '')
      + '<div class="swipe-tags">' + (p.interests || []).slice(0, 5).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>'
      + '</div></div>';
  }

  async function viewDiscover(view) {
    $('#page-actions').innerHTML = '<button class="btn btn-ghost btn-sm" id="open-filters">' + I.filter + ' Filtres</button>';
    $('#open-filters').addEventListener('click', openFilters);
    await loadSuggestions();
    renderDeck(view);
  }

  function renderDeck(view) {
    view = view || $('#view');
    var current = S.suggestions[0];
    view.innerHTML = '<div class="swipe-wrap"><div>'
      + '<div class="deck" id="deck">' + (current ? cardHTML(current)
        : '<div class="deck-card deck-empty">' + emptyBlock('Plus de profils pour l’instant', 'Reviens plus tard ou élargis tes filtres.', '<button class="btn btn-primary btn-sm" id="empty-filters">Modifier les filtres</button>') + '</div>')
      + '</div>'
      + (current ? '<div class="deck-btns">'
        + '<button class="round-btn" data-act="pass" aria-label="Passer" title="Passer"><span class="rb-x">' + I.x + '</span></button>'
        + '<button class="round-btn" data-act="super" aria-label="Super Like" title="Super Like"><span class="rb-star">' + I.star + '</span></button>'
        + '<button class="round-btn" data-act="like" aria-label="J’aime" title="J’aime"><span class="rb-heart">' + I.heart + '</span></button>'
        + '</div><div class="deck-links"><button class="btn btn-ghost btn-sm" id="deck-profile">Voir le profil</button><button class="btn btn-ghost btn-sm" id="deck-direct">Message direct</button></div>' : '')
      + '</div>'
      + '<aside class="side-panel"><h3>' + I.sparkle + ' Ton compte</h3>'
      + '<div class="stat-row"><span>Formule</span><strong>' + esc(isPremium() ? 'Premium' : trialActive() ? 'Essai gratuit' : 'Gratuit') + '</strong></div>'
      + '<div class="stat-row"><span>Profils à découvrir</span><strong>' + S.suggestions.length + '</strong></div>'
      + (isPremium() ? '' : '<h3 style="margin-top:22px;">' + I.crown + ' Passer Premium</h3><p class="muted small">Vois qui t’a liké et écris sans limite.</p><button class="btn btn-primary btn-block btn-sm" id="go-premium">Voir les offres</button>')
      + '</aside></div>';
    var ef = $('#empty-filters'); if (ef) ef.addEventListener('click', openFilters);
    var gp = $('#go-premium'); if (gp) gp.addEventListener('click', function () { go('premium'); });
    if (!current) return;
    $$('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        swipe(current.id, act === 'pass' ? 'LEFT' : 'RIGHT', act === 'super', current);
      });
    });
    $('#deck-profile').addEventListener('click', function () { openProfileModal(current); });
    $('#deck-direct').addEventListener('click', function () { openDirect(current.id, current); });
  }

  var swiping = false;
  async function swipe(targetId, direction, isSuper, profile) {
    if (swiping) return;
    swiping = true;
    try {
      var res = await api('/matchmaking/swipe', { method: 'POST', body: { targetUserId: targetId, direction: direction, isSuperLike: !!isSuper } });
      S.suggestions = S.suggestions.filter(function (p) { return p.id !== targetId; });
      if (S.page === 'discover') renderDeck();
      if (res.matched) showMatch(profile || { id: targetId }, res.matchId);
      else if (isSuper) Y.toast('Super Like envoyé.');
      else if (res.invisible_like) Y.toast('Like envoyé en mode invisible.');
    } catch (error) {
      var code = Y.errorCode(error);
      if (isSuper && code === 'premium_required_for_super_like') {
        paymentChoice('Envoyer un Super Like', SUPER_LIKE_PRICE, 'SUPER_LIKE', { targetId: targetId });
      } else if (code === 'subscription_required' || code === 'quota_exceeded') {
        Y.chooseDialog('Passe Premium', Y.toUserMessage(error), [{ label: 'Voir les offres', value: 'go' }]).then(function (v) { if (v) go('premium'); });
      } else {
        handleError(error, 'Action impossible pour le moment.');
      }
    } finally {
      swiping = false;
    }
  }

  function showMatch(p, matchId) {
    var m = Y.openModal('<div class="match-box"><div class="match-photos"><img src="' + esc(Y.photoOf(S.me)) + '" alt=""><img src="' + esc(Y.photoOf(p)) + '" alt=""></div>'
      + '<h2>C’est un match !</h2><p>' + esc((p.name || 'Ce profil') + ' et toi, vous vous plaisez.') + '</p>'
      + '<div class="choice-stack"><button class="btn btn-primary btn-block" id="m-chat">Envoyer un message</button><button class="btn btn-ghost btn-block" id="m-later">Continuer à découvrir</button></div></div>');
    $('#m-chat', m.root).addEventListener('click', function () { Y.closeModal(); openChat(matchId); });
    $('#m-later', m.root).addEventListener('click', Y.closeModal);
  }

  function openFilters() {
    var f = S.filters;
    var m = Y.openModal('<h3 class="modal-title">Filtres de recherche</h3>'
      + '<div class="field"><label>Je veux voir</label><div class="seg" id="f-gender">'
      + [['ALL', 'Tous'], ['FEMALE', 'Femmes'], ['MALE', 'Hommes']].map(function (g) { return '<button type="button" data-v="' + g[0] + '" class="' + (f.gender === g[0] ? 'active' : '') + '">' + g[1] + '</button>'; }).join('')
      + '</div></div>'
      + '<div class="ob-grid"><div class="field"><label for="f-min">Âge min.</label><input id="f-min" inputmode="numeric" maxlength="2" value="' + f.minAge + '"></div>'
      + '<div class="field"><label for="f-max">Âge max.</label><input id="f-max" inputmode="numeric" maxlength="2" value="' + f.maxAge + '"></div></div>'
      + '<div class="field"><label for="f-city">Ville</label><input id="f-city" value="' + esc(f.city) + '" placeholder="Ex. : Abidjan"></div>'
      + '<div class="field"><label for="f-dist">Distance max. (km)</label><input id="f-dist" inputmode="numeric" maxlength="4" value="' + f.maxDistanceKm + '"></div>'
      + '<p class="form-error" id="f-error"></p>'
      + '<div class="modal-actions"><button class="btn btn-ghost btn-sm" id="f-reset">Réinitialiser</button><button class="btn btn-primary btn-sm" id="f-apply">Appliquer</button></div>', {});
    var gender = f.gender;
    $$('#f-gender button', m.root).forEach(function (b) {
      b.addEventListener('click', function () {
        gender = b.getAttribute('data-v');
        $$('#f-gender button', m.root).forEach(function (x) { x.classList.toggle('active', x === b); });
      });
    });
    $('#f-reset', m.root).addEventListener('click', function () {
      $('#f-min', m.root).value = 18; $('#f-max', m.root).value = 50; $('#f-city', m.root).value = ''; $('#f-dist', m.root).value = 100;
    });
    $('#f-apply', m.root).addEventListener('click', function () {
      var minAge = parseInt($('#f-min', m.root).value, 10);
      var maxAge = parseInt($('#f-max', m.root).value, 10);
      var dist = parseInt($('#f-dist', m.root).value, 10);
      var err = $('#f-error', m.root);
      if (!(minAge >= 18 && maxAge <= 99)) { err.textContent = 'L’âge doit être compris entre 18 et 99 ans.'; return; }
      if (minAge > maxAge) { err.textContent = 'L’âge minimum doit être inférieur ou égal à l’âge maximum.'; return; }
      if (!(dist >= 1)) { err.textContent = 'La distance doit être d’au moins 1 km.'; return; }
      S.filters = { gender: gender, minAge: minAge, maxAge: maxAge, city: $('#f-city', m.root).value.trim(), maxDistanceKm: dist };
      Y.closeModal();
      go('discover');
    });
  }

  function openProfileModal(p, options) {
    options = options || {};
    var photos = (p.photos || []).filter(Boolean);
    if (!photos.length) photos = [Y.placeholderPhoto(p.name)];
    var goal = GOALS.filter(function (g) { return g.id === p.relationship_goal; })[0];
    var m = Y.openModal('<div class="pm"><div class="pm-photos">' + photos.map(function (u, i) { return '<img src="' + esc(u) + '" alt="" class="' + (i === 0 ? 'on' : '') + '">'; }).join('') + '</div>'
      + (photos.length > 1 ? '<div class="pm-dots">' + photos.map(function (_, i) { return '<button data-ph="' + i + '" class="' + (i === 0 ? 'on' : '') + '" aria-label="Photo ' + (i + 1) + '"></button>'; }).join('') + '</div>' : '')
      + '<div class="pm-body"><h2>' + esc(p.name) + (p.age ? ', ' + p.age : '') + '</h2><div class="card-badges inline">' + profileBadges(p) + '</div>'
      + '<p class="muted">' + esc([p.city, p.country].filter(Boolean).join(', ')) + (Y.formatDistance(p.distance_km) ? ' · ' + esc(Y.formatDistance(p.distance_km)) : '') + '</p>'
      + (goal ? '<p><strong>Cherche :</strong> ' + esc(goal.label) + '</p>' : '')
      + (p.bio ? '<p>' + esc(p.bio) + '</p>' : '')
      + '<div class="swipe-tags dark">' + (p.interests || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>'
      + (options.hideActions ? '' : '<div class="choice-stack row"><button class="btn btn-ghost btn-sm" data-pa="like">' + I.heart + ' J’aime</button><button class="btn btn-ghost btn-sm" data-pa="super">' + I.star + ' Super Like</button><button class="btn btn-primary btn-sm" data-pa="direct">Message direct</button></div>')
      + '<div class="pm-safety"><button class="link-btn" data-pa="report">Signaler</button><button class="link-btn" data-pa="block">Bloquer</button></div>'
      + '</div></div>', { wide: true });
    $$('[data-ph]', m.root).forEach(function (b) {
      b.addEventListener('click', function () {
        var i = Number(b.getAttribute('data-ph'));
        $$('.pm-photos img', m.root).forEach(function (img, k) { img.classList.toggle('on', k === i); });
        $$('[data-ph]', m.root).forEach(function (d, k) { d.classList.toggle('on', k === i); });
      });
    });
    $$('[data-pa]', m.root).forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.getAttribute('data-pa');
        Y.closeModal();
        if (a === 'like') swipe(p.id, 'RIGHT', false, p);
        if (a === 'super') swipe(p.id, 'RIGHT', true, p);
        if (a === 'direct') openDirect(p.id, p);
        if (a === 'report') reportUser(p);
        if (a === 'block') blockUser(p);
      });
    });
  }

  async function reportUser(p, extra) {
    var reason = await Y.chooseDialog('Signaler ' + (p.name || 'ce profil'), 'Pourquoi signales-tu ce profil ? L’équipe Yamo examinera ton signalement.', REPORT_REASONS);
    if (!reason) return;
    try {
      await api('/messages/report', { method: 'POST', body: Object.assign({ reportedUserId: p.id, reason: reason }, extra || {}) });
      Y.toast('Merci, ton signalement a été envoyé.');
    } catch (error) { handleError(error, 'Le signalement n’a pas pu être envoyé.'); }
  }

  async function blockUser(p) {
    var ok = await Y.confirmDialog('Bloquer ' + (p.name || 'ce profil'), 'Vous ne pourrez plus vous voir ni vous écrire. Tu pourras le débloquer depuis la conversation.', 'Bloquer', { danger: true });
    if (!ok) return;
    try {
      await api('/messages/block', { method: 'POST', body: { blockedUserId: p.id } });
      S.suggestions = S.suggestions.filter(function (x) { return x.id !== p.id; });
      Y.toast('Profil bloqué.');
      go(S.page);
    } catch (error) { handleError(error, 'Le blocage a échoué.'); }
  }

  async function openDirect(targetId, profile) {
    try {
      var res = await api('/messages/direct-thread', { method: 'POST', body: { targetUserId: targetId } });
      openChat(res.matchId);
    } catch (error) {
      var code = Y.errorCode(error);
      if (code === 'payment_required') paymentChoice('Écrire directement à ' + ((profile && profile.name) || 'ce profil'), DIRECT_MESSAGE_PRICE, 'DIRECT_MESSAGE', { targetId: targetId });
      else if (code === 'subscription_required') {
        Y.chooseDialog('Passe Premium', Y.toUserMessage(error), [{ label: 'Voir les offres', value: 'go' }]).then(function (v) { if (v) go('premium'); });
      } else handleError(error, 'Impossible d’ouvrir la conversation.');
    }
  }

  /* ---------- Likes ---------- */

  async function viewLikes(view) {
    var tabs = [['received', 'Ils t’ont liké'], ['super', 'Super Likes reçus']];
    var tab = S.likesTab || 'received';
    view.innerHTML = '<div class="likes-tabs">' + tabs.map(function (t) { return '<button class="chip' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="likes-body"></div>';
    $$('[data-tab]', view).forEach(function (b) { b.addEventListener('click', function () { S.likesTab = b.getAttribute('data-tab'); go('likes'); }); });
    var body = $('#likes-body', view);
    body.innerHTML = '<div class="loading-block"><span class="spinner spinner-lg"></span></div>';
    try {
      if (tab === 'received') {
        var rows = await api('/likes/received');
        if (!rows.length) { body.innerHTML = emptyBlock('Pas encore de like', 'Complète ton profil et reviens plus tard.'); return; }
        body.innerHTML = '<div class="people-grid">' + rows.map(function (r, i) {
          return '<button class="person" data-i="' + i + '"><img src="' + esc(Y.photoOf(r.user)) + '" alt=""><div class="grad"></div><div class="meta"><strong>' + esc(r.user.name) + (r.user.age ? ', ' + r.user.age : '') + '</strong><small>' + (r.is_matched ? 'Match' : r.liked_back ? 'Like envoyé' : 'Nouveau') + '</small></div></button>';
        }).join('') + '</div>';
        $$('[data-i]', body).forEach(function (b) { b.addEventListener('click', function () { openProfileModal(rows[Number(b.getAttribute('data-i'))].user); }); });
      } else {
        var sl = await api('/super-likes/received');
        if (!sl.length) { body.innerHTML = emptyBlock('Aucun Super Like reçu', 'Les Super Likes que tu reçois apparaîtront ici.'); return; }
        body.innerHTML = '<div class="list-cards">' + sl.map(function (r, i) {
          var u = r.profiles || r.user || {};
          return '<div class="list-card"><img src="' + esc(Y.photoOf(u)) + '" alt=""><div class="lc-body"><strong>' + esc(u.name || 'Membre') + '</strong><small>' + esc(Y.relativeTime(r.created_at)) + ' · ' + (r.status === 'ACCEPTED' ? 'Accepté' : r.status === 'IGNORED' ? 'Ignoré' : 'En attente') + '</small></div>'
            + (r.status === 'PENDING' ? '<div class="lc-actions"><button class="btn btn-primary btn-sm" data-acc="' + i + '">Accepter</button><button class="btn btn-ghost btn-sm" data-ign="' + i + '">Ignorer</button></div>' : '<button class="btn btn-ghost btn-sm" data-see="' + i + '">Voir</button>')
            + '</div>';
        }).join('') + '</div>';
        var respond = async function (i, action) {
          try {
            var res = await api('/super-likes/' + sl[i].id + '/respond', { method: 'POST', body: { action: action } });
            if (action === 'ACCEPT' && res.matchId) showMatch(sl[i].profiles || sl[i].user || {}, res.matchId);
            else go('likes');
          } catch (error) { handleError(error, 'Action impossible.'); }
        };
        $$('[data-acc]', body).forEach(function (b) { b.addEventListener('click', function () { respond(Number(b.getAttribute('data-acc')), 'ACCEPT'); }); });
        $$('[data-ign]', body).forEach(function (b) { b.addEventListener('click', function () { respond(Number(b.getAttribute('data-ign')), 'IGNORE'); }); });
        $$('[data-see]', body).forEach(function (b) { b.addEventListener('click', function () { var r = sl[Number(b.getAttribute('data-see'))]; openProfileModal(r.profiles || r.user || {}); }); });
      }
    } catch (error) {
      if (Y.errorCode(error) === 'subscription_required' || Y.errorCode(error) === 'premium_required') {
        body.innerHTML = emptyBlock('Réservé aux membres Premium', 'Passe Premium pour voir qui t’a liké.', '<button class="btn btn-primary btn-sm" id="likes-prem">Voir les offres</button>');
        $('#likes-prem', body).addEventListener('click', function () { go('premium'); });
      } else {
        body.innerHTML = errorBlock(Y.toUserMessage(error, 'Impossible de charger tes likes.'));
        $('[data-retry]', body).addEventListener('click', function () { go('likes'); });
      }
    }
  }

  /* ---------- Messages ---------- */

  async function loadConversations() {
    var uid = S.user.id;
    var m = await sb.from('matches').select('*').or('user_one_id.eq.' + uid + ',user_two_id.eq.' + uid).order('created_at', { ascending: false });
    if (m.error) throw m.error;
    S.matches = m.data || [];
    var ids = S.matches.map(function (x) { return x.user_one_id === uid ? x.user_two_id : x.user_one_id; });
    if (ids.length) {
      var p = await sb.from('profiles').select('id, name, age, photos, city, is_verified, is_premium, bio, interests, relationship_goal').in('id', ids);
      (p.data || []).forEach(function (row) { S.partners[row.id] = row; });
      var matchIds = S.matches.map(function (x) { return x.id; });
      var msgs = await sb.from('messages').select('id, match_id, sender_id, content, message_type, media_url, is_read, created_at').in('match_id', matchIds).order('created_at', { ascending: true });
      S.messages = {};
      (msgs.data || []).forEach(function (row) { (S.messages[row.match_id] = S.messages[row.match_id] || []).push(row); });
    }
    updateUnreadBadge();
  }

  function partnerOf(match) { return S.partners[match.user_one_id === S.user.id ? match.user_two_id : match.user_one_id] || { name: 'Membre' }; }

  function unreadCount(matchId) {
    return (S.messages[matchId] || []).filter(function (x) { return !x.is_read && x.sender_id !== S.user.id; }).length;
  }

  function updateUnreadBadge() {
    var total = S.matches.reduce(function (sum, m) { return sum + unreadCount(m.id); }, 0);
    setBadge('messages', total);
  }

  function preview(msg) {
    if (!msg) return 'Nouveau match, dis bonjour !';
    var prefix = msg.sender_id === S.user.id ? 'Toi : ' : '';
    if (msg.message_type === 'IMAGE') return prefix + '📷 Photo';
    if (msg.message_type === 'VIDEO') return prefix + '🎬 Vidéo';
    return prefix + (msg.content || '');
  }

  async function viewMessages(view) {
    await loadConversations();
    if (!S.matches.length) { view.innerHTML = emptyBlock('Pas encore de conversation', 'Quand un like est réciproque, la discussion s’ouvre ici.'); return; }
    var sorted = S.matches.slice().sort(function (a, b) {
      var la = (S.messages[a.id] || []).slice(-1)[0];
      var lb = (S.messages[b.id] || []).slice(-1)[0];
      return new Date(lb ? lb.created_at : b.created_at) - new Date(la ? la.created_at : a.created_at);
    });
    view.innerHTML = '<div class="chat-layout' + (S.activeMatch ? ' chat-open open' : '') + '"><div class="chat-list"><div class="chat-list-head">Conversations</div>'
      + sorted.map(function (m) {
        var p = partnerOf(m);
        var last = (S.messages[m.id] || []).slice(-1)[0];
        var n = unreadCount(m.id);
        return '<div class="conv' + (S.activeMatch === m.id ? ' active' : '') + '" data-m="' + m.id + '"><img src="' + esc(Y.photoOf(p)) + '" alt="' + esc(p.name) + '">'
          + '<div class="c-body"><strong>' + esc(p.name) + '</strong><p>' + esc(m.status === 'BLOCKED' ? 'Conversation bloquée' : preview(last)) + '</p></div>'
          + '<div class="c-meta"><small>' + esc(Y.relativeTime(last ? last.created_at : m.created_at)) + '</small>' + (n ? '<span class="unread">' + n + '</span>' : '') + '</div></div>';
      }).join('') + '</div><div class="chat-panel" id="chat-panel"><div class="empty-block"><p>Choisis une conversation.</p></div></div></div>';
    $$('[data-m]', view).forEach(function (el) { el.addEventListener('click', function () { openChat(el.getAttribute('data-m')); }); });
    if (S.activeMatch && S.matches.some(function (m) { return m.id === S.activeMatch; })) renderChat(S.activeMatch);
  }

  async function openChat(matchId) {
    S.activeMatch = matchId;
    if (S.page !== 'messages') { go('messages'); return; }
    await viewMessages($('#view'));
  }

  function bubble(msg, mediaUrl) {
    var mine = msg.sender_id === S.user.id;
    var body = msg.message_type === 'IMAGE'
      ? (mediaUrl ? '<img class="msg-media" src="' + esc(mediaUrl) + '" alt="Photo">' : '<em>Photo</em>')
      : msg.message_type === 'VIDEO'
        ? (mediaUrl ? '<video class="msg-media" src="' + esc(mediaUrl) + '" controls playsinline></video>' : '<em>Vidéo</em>')
        : esc(msg.content);
    return '<div class="msg ' + (mine ? 'me' : 'them') + '">' + body + '<time>' + esc(new Date(msg.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) + '</time></div>';
  }

  async function renderChat(matchId) {
    var match = S.matches.filter(function (m) { return m.id === matchId; })[0];
    var panel = $('#chat-panel');
    if (!match || !panel) return;
    var p = partnerOf(match);
    var blocked = match.status === 'BLOCKED';
    var list = S.messages[matchId] || [];
    var mediaUrls = {};
    await Promise.all(list.filter(function (x) { return x.media_url; }).map(async function (x) {
      mediaUrls[x.id] = await Y.signedUrl('chat-media', x.media_url, 3600);
    }));
    panel.innerHTML = '<div class="chat-head"><button class="link-btn chat-back" aria-label="Retour">' + I.back + '</button>'
      + '<img src="' + esc(Y.photoOf(p)) + '" alt="' + esc(p.name) + '"><div><strong>' + esc(p.name) + '</strong><small>' + (blocked ? 'Conversation bloquée' : 'Match') + '</small></div>'
      + '<div class="chat-tools"><button class="link-btn" id="c-profile">Profil</button><button class="link-btn" id="c-report">Signaler</button><button class="link-btn" id="c-block">' + (blocked ? 'Débloquer' : 'Bloquer') + '</button></div></div>'
      + '<div class="chat-body" id="chat-body">' + (list.length ? list.map(function (x) { return bubble(x, mediaUrls[x.id]); }).join('') : '<p class="muted center">Dis bonjour à ' + esc(p.name) + ' !</p>') + '</div>'
      + (blocked ? '<div class="chat-lock">Cette conversation est bloquée.</div>'
        : '<form class="chat-input" id="chat-form"><button type="button" class="round-mini" id="c-photo" aria-label="Envoyer une photo">' + I.image + '</button>'
        + '<input id="chat-text" maxlength="2000" placeholder="Écris un message…" autocomplete="off"><button type="submit" class="round-mini send" id="c-send" aria-label="Envoyer" disabled>' + I.send + '</button>'
        + '<input type="file" id="c-file" accept="image/jpeg,image/png,image/webp" hidden></form>');
    var body = $('#chat-body');
    body.scrollTop = body.scrollHeight;
    $('.chat-back', panel).addEventListener('click', function () { S.activeMatch = null; go('messages'); });
    $('#c-profile').addEventListener('click', function () { openProfileModal(p, { hideActions: true }); });
    $('#c-report').addEventListener('click', function () { reportUser(p); });
    $('#c-block').addEventListener('click', async function () {
      if (blocked) {
        try { await api('/messages/unblock', { method: 'POST', body: { blockedUserId: p.id } }); Y.toast('Profil débloqué.'); go('messages'); }
        catch (error) { handleError(error, 'Déblocage impossible.'); }
      } else { blockUser(p); }
    });
    if (unreadCount(matchId)) {
      api('/messages/mark-read', { method: 'POST', body: { matchId: matchId } }).then(function () {
        (S.messages[matchId] || []).forEach(function (x) { if (x.sender_id !== S.user.id) x.is_read = true; });
        updateUnreadBadge();
      }).catch(function () {});
    }
    if (blocked) return;
    var input = $('#chat-text');
    input.addEventListener('input', function () { $('#c-send').disabled = !input.value.trim(); });
    $('#chat-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text) return;
      $('#c-send').disabled = true;
      try {
        var msg = await api('/messages/send', { method: 'POST', body: { matchId: matchId, content: text } });
        input.value = '';
        appendMessage(msg);
      } catch (error) {
        handleError(error, 'Le message n’a pas pu être envoyé.');
        $('#c-send').disabled = false;
      }
    });
    $('#c-photo').addEventListener('click', function () { $('#c-file').click(); });
    $('#c-file').addEventListener('change', async function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        Y.toast('Envoi de la photo…');
        var path = matchId + '/' + S.user.id + '/' + Date.now() + '.' + Y.fileExtension(file);
        await Y.uploadImage('chat-media', path, file);
        var msg = await api('/messages/send', { method: 'POST', body: { matchId: matchId, messageType: 'IMAGE', mediaPath: path } });
        appendMessage(msg);
      } catch (error) { handleError(error, 'La photo n’a pas pu être envoyée.'); }
    });
    clearInterval(S.chatPoll);
    S.chatPoll = setInterval(async function () {
      if (S.page !== 'messages' || S.activeMatch !== matchId || !$('#chat-body')) { clearInterval(S.chatPoll); return; }
      var list = S.messages[matchId] || [];
      var last = list.length ? list[list.length - 1].created_at : '1970-01-01T00:00:00Z';
      var res = await sb.from('messages').select('id, match_id, sender_id, content, message_type, media_url, is_read, created_at')
        .eq('match_id', matchId).gt('created_at', last).order('created_at', { ascending: true });
      (res.data || []).forEach(appendMessage);
    }, 5000);
    S.chatChannel = sb.channel('web-chat-' + matchId + '-' + Date.now())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: 'match_id=eq.' + matchId }, function (payload) {
        appendMessage(payload.new);
      })
      .subscribe();
  }

  async function appendMessage(msg) {
    if (!msg || !msg.id) return;
    var list = S.messages[msg.match_id] = S.messages[msg.match_id] || [];
    if (list.some(function (x) { return x.id === msg.id; })) return;
    list.push(msg);
    var row = $('.conv[data-m="' + msg.match_id + '"] .c-body p');
    if (row) row.textContent = preview(msg);
    if (S.page !== 'messages' || S.activeMatch !== msg.match_id) { updateUnreadBadge(); return; }
    var body = $('#chat-body');
    if (!body) return;
    var empty = $('.muted.center', body);
    if (empty) empty.remove();
    var url = msg.media_url ? await Y.signedUrl('chat-media', msg.media_url, 3600) : null;
    body.insertAdjacentHTML('beforeend', bubble(msg, url));
    body.scrollTop = body.scrollHeight;
    if (msg.sender_id !== S.user.id) api('/messages/mark-read', { method: 'POST', body: { matchId: msg.match_id } }).catch(function () {});
  }

  function startPolling() {
    clearInterval(S.pollTimer);
    var tick = function () {
      if (document.hidden) return;
      loadConversations().catch(function () {});
      api('/notifications/admin?limit=20').then(function (res) { setBadge('notifications', res.unreadCount || 0); }).catch(function () {});
    };
    tick();
    S.pollTimer = setInterval(tick, 30000);
  }

  /* ---------- Communautés ---------- */

  async function viewCommunities(view) {
    var list = await api('/communities');
    $('#page-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="c-create">' + I.plus + ' Créer</button>';
    $('#c-create').addEventListener('click', createCommunity);
    if (!list.length) { view.innerHTML = emptyBlock('Aucune communauté pour le moment', 'Les membres 6 et 12 mois peuvent en créer une.'); return; }
    view.innerHTML = '<div class="comm-grid">' + list.map(function (c, i) {
      return '<div class="comm"><div class="comm-cover" style="background-image:url(\'' + esc(c.cover_photo || '') + '\')"></div><div class="comm-body"><h4>' + esc(c.name) + '</h4><p>' + esc(c.description || '') + '</p>'
        + '<small>' + (c.member_count || 0) + ' membre' + ((c.member_count || 0) > 1 ? 's' : '') + '</small>'
        + '<button class="btn ' + (c.is_member ? 'btn-ghost' : 'btn-primary') + ' btn-sm btn-block" data-c="' + i + '">' + (c.is_member ? 'Ouvrir' : 'Rejoindre') + '</button></div></div>';
    }).join('') + '</div>';
    $$('[data-c]', view).forEach(function (b) {
      b.addEventListener('click', async function () {
        var c = list[Number(b.getAttribute('data-c'))];
        if (!c.is_member) {
          try { Y.setBusy(b, true); await api('/communities/' + c.id + '/join', { method: 'POST' }); }
          catch (error) { Y.setBusy(b, false); handleError(error, 'Impossible de rejoindre cette communauté.'); return; }
        }
        openCommunity(c);
      });
    });
  }

  async function createCommunity() {
    if (!isVip()) {
      var v = await Y.chooseDialog('Créer une communauté', 'La création de communautés est réservée aux abonnements 6 et 12 mois.', [{ label: 'Voir les offres', value: 'go' }]);
      if (v) go('premium');
      return;
    }
    var m = Y.openModal('<h3 class="modal-title">Créer une communauté</h3>'
      + '<div class="field"><label for="cc-name">Nom</label><input id="cc-name" maxlength="60"></div>'
      + '<div class="field"><label for="cc-desc">Description</label><textarea id="cc-desc" rows="3" maxlength="300"></textarea></div>'
      + '<p class="form-error" id="cc-error"></p><div class="modal-actions"><button class="btn btn-primary btn-sm" id="cc-go">Créer</button></div>');
    $('#cc-go', m.root).addEventListener('click', async function () {
      var name = $('#cc-name', m.root).value.trim();
      if (name.length < 3) { $('#cc-error', m.root).textContent = 'Le nom doit faire au moins 3 caractères.'; return; }
      try {
        Y.setBusy(this, true);
        await api('/communities/create', { method: 'POST', body: { name: name, description: $('#cc-desc', m.root).value.trim() } });
        Y.closeModal();
        go('communities');
      } catch (error) { Y.setBusy(this, false); $('#cc-error', m.root).textContent = Y.toUserMessage(error, 'Création impossible.'); }
    });
  }

  async function openCommunity(c) {
    var view = $('#view');
    $('#page-title').textContent = c.name;
    $('#page-sub').textContent = (c.member_count || 0) + ' membres';
    $('#page-actions').innerHTML = '<button class="btn btn-ghost btn-sm" id="cm-back">' + I.back + ' Communautés</button>';
    $('#cm-back').addEventListener('click', function () { go('communities'); });
    view.innerHTML = '<div class="chat-panel solo"><div class="chat-body" id="cm-body"><div class="loading-block"><span class="spinner"></span></div></div>'
      + '<form class="chat-input" id="cm-form"><input id="cm-text" maxlength="2000" placeholder="Écris dans la communauté…" autocomplete="off"><button type="submit" class="round-mini send" aria-label="Envoyer">' + I.send + '</button></form></div>';
    var render = async function () {
      var rows = await api('/communities/' + c.id + '/messages');
      var body = $('#cm-body');
      if (!body) return;
      body.innerHTML = rows.length ? rows.map(function (msg) {
        var mine = msg.sender_id === S.user.id;
        var who = msg.profiles || {};
        return '<div class="msg ' + (mine ? 'me' : 'them') + '">' + (mine ? '' : '<b class="msg-name">' + esc(who.name || 'Membre') + '</b>') + esc(msg.content || (msg.message_type === 'IMAGE' ? '📷 Photo' : ''))
          + '<time>' + esc(Y.relativeTime(msg.created_at)) + (mine ? '' : ' · <button class="link-btn mini" data-rep="' + msg.id + '" data-uid="' + msg.sender_id + '">Signaler</button>') + '</time></div>';
      }).join('') : '<p class="muted center">Sois le premier à écrire !</p>';
      body.scrollTop = body.scrollHeight;
      $$('[data-rep]', body).forEach(function (b) {
        b.addEventListener('click', function () {
          reportUser({ id: b.getAttribute('data-uid'), name: 'ce membre' }, { targetType: 'COMMUNITY_MESSAGE', targetId: b.getAttribute('data-rep') });
        });
      });
    };
    try { await render(); } catch (error) { handleError(error, 'Impossible de charger les messages.'); }
    $('#cm-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      var input = $('#cm-text');
      var text = input.value.trim();
      if (!text) return;
      try {
        await api('/communities/' + c.id + '/messages', { method: 'POST', body: { content: text, message_type: 'TEXT' } });
        input.value = '';
        await render();
      } catch (error) { handleError(error, 'Le message n’a pas pu être envoyé.'); }
    });
  }

  /* ---------- Statuts ---------- */

  async function viewStatuses(view) {
    $('#page-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="st-new">' + I.plus + ' Publier</button>';
    $('#st-new').addEventListener('click', publishStatus);
    var rows;
    try { rows = await api('/statuses'); }
    catch (error) {
      if (Y.errorCode(error) === 'subscription_required') {
        view.innerHTML = emptyBlock('Réservé aux membres Premium', 'Passe Premium pour voir et publier des statuts.', '<button class="btn btn-primary btn-sm" id="st-prem">Voir les offres</button>');
        $('#st-prem').addEventListener('click', function () { go('premium'); });
        return;
      }
      throw error;
    }
    if (!rows.length) { view.innerHTML = emptyBlock('Aucun statut pour le moment', 'Publie le premier !'); return; }
    var urls = {};
    await Promise.all(rows.filter(function (r) { return r.media_url; }).map(async function (r) { urls[r.id] = await Y.signedUrl('statuses', r.media_url, 3600); }));
    view.innerHTML = '<div class="people-grid">' + rows.map(function (r, i) {
      var who = r.profiles || {};
      var bg = urls[r.id] && r.message_type === 'IMAGE' ? 'background-image:url(\'' + esc(urls[r.id]) + '\')' : '';
      return '<button class="person status-card" data-s="' + i + '" style="' + bg + '">' + (bg ? '' : '<p class="status-text">' + esc(r.content || '') + '</p>') + '<div class="grad"></div><div class="meta"><strong>' + esc(who.name || 'Membre') + '</strong><small>' + esc(Y.relativeTime(r.created_at)) + '</small></div></button>';
    }).join('') + '</div>';
    $$('[data-s]', view).forEach(function (b) {
      b.addEventListener('click', function () {
        var r = rows[Number(b.getAttribute('data-s'))];
        var mine = r.user_id === S.user.id;
        var media = urls[r.id] ? (r.message_type === 'VIDEO' ? '<video src="' + esc(urls[r.id]) + '" controls autoplay playsinline class="status-media"></video>' : '<img src="' + esc(urls[r.id]) + '" class="status-media" alt="">') : '';
        var m = Y.openModal(media + (r.content ? '<p class="modal-text">' + esc(r.content) + '</p>' : '')
          + '<div class="modal-actions">' + (mine ? '' : '<button class="btn btn-primary btn-sm" id="st-like">' + I.heart + ' J’aime</button>') + '</div>', { wide: true });
        var like = $('#st-like', m.root);
        if (like) like.addEventListener('click', async function () {
          try { await api('/statuses/' + r.id + '/like', { method: 'POST' }); Y.toast('Statut aimé.'); Y.closeModal(); }
          catch (error) { handleError(error, 'Action impossible.'); }
        });
      });
    });
  }

  function publishStatus() {
    var file = null;
    var m = Y.openModal('<h3 class="modal-title">Publier un statut</h3><p class="modal-text">Visible 24 heures par les membres.</p>'
      + '<div class="field"><textarea id="st-text" rows="3" maxlength="1000" placeholder="Quoi de neuf ?"></textarea></div>'
      + '<div class="field"><button type="button" class="btn btn-ghost btn-sm" id="st-pick">' + I.image + ' Ajouter une photo</button><span class="muted small" id="st-file-name"></span>'
      + '<input type="file" id="st-file" accept="image/jpeg,image/png,image/webp" hidden></div>'
      + '<p class="form-error" id="st-error"></p><div class="modal-actions"><button class="btn btn-primary btn-sm" id="st-go">Publier</button></div>');
    $('#st-pick', m.root).addEventListener('click', function () { $('#st-file', m.root).click(); });
    $('#st-file', m.root).addEventListener('change', function (e) { file = e.target.files && e.target.files[0]; $('#st-file-name', m.root).textContent = file ? ' ' + file.name : ''; });
    $('#st-go', m.root).addEventListener('click', async function () {
      var text = $('#st-text', m.root).value.trim();
      if (!text && !file) { $('#st-error', m.root).textContent = 'Écris un texte ou ajoute une photo.'; return; }
      var btn = this;
      Y.setBusy(btn, true);
      try {
        var body = { type: 'TEXT', content: text };
        if (file) {
          var path = S.user.id + '/' + Date.now() + '.' + Y.fileExtension(file);
          await Y.uploadImage('statuses', path, file);
          body = { type: 'IMAGE', content: text, mediaUrl: path };
        }
        await api('/statuses', { method: 'POST', body: body });
        Y.closeModal();
        Y.toast('Statut publié.');
        go('statuses');
      } catch (error) {
        Y.setBusy(btn, false);
        $('#st-error', m.root).textContent = Y.toUserMessage(error, 'Publication impossible.');
      }
    });
  }

  /* ---------- Notifications ---------- */

  async function viewNotifications(view) {
    var res = await api('/notifications/admin?limit=50');
    var list = res.notifications || [];
    if (!list.length) { view.innerHTML = emptyBlock('Aucune notification', 'Les messages de l’équipe Yamo apparaîtront ici.'); return; }
    view.innerHTML = '<div class="list-cards">' + list.map(function (n) {
      var meta = n.metadata || {};
      return '<div class="list-card' + (n.is_read ? '' : ' unread') + '"><div class="lc-ic">' + I.bell + '</div><div class="lc-body"><strong>' + esc(meta.title || 'Yamo') + '</strong><p>' + esc(meta.message || meta.body || '') + '</p><small>' + esc(Y.relativeTime(n.created_at)) + '</small></div></div>';
    }).join('') + '</div>';
    if (res.unreadCount) api('/notifications/admin/read-all', { method: 'POST' }).then(function () { setBadge('notifications', 0); }).catch(function () {});
  }

  /* ---------- Profil ---------- */

  async function exportData() {
    try {
      var data = await api('/privacy/export');
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = data.filename || 'yamo-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      Y.toast('Export téléchargé.');
    } catch (error) { handleError(error, 'L’export a échoué.'); }
  }

  async function deleteAccount() {
    var renewing = S.sub && S.sub.active && S.sub.auto_renewing === true;
    var message = 'Cette action est définitive. Ton profil, tes photos, tes matchs et tes messages seront supprimés.'
      + (renewing ? ' Ton abonnement App Store ou Google Play continue : arrête son renouvellement dans le store, supprimer ton compte ne le fait pas.' : '');
    var ok = await Y.confirmDialog('Supprimer mon compte', message, 'Supprimer définitivement', { danger: true });
    if (!ok) return;
    try {
      await api('/account/delete', { method: 'POST' });
      await sb.auth.signOut().catch(function () {});
      showStandalone('<div class="standalone-card"><h2>Compte supprimé</h2><p>Ton compte et tes données ont été supprimés.</p><a class="btn btn-primary" href="index.html">Retour à l’accueil</a></div>');
    } catch (error) { handleError(error, 'La suppression a échoué.'); }
  }

  async function viewProfile(view) {
    var me = S.me;
    var draft = { bio: me.bio || '', interests: (me.interests || []).slice(), city: me.city || '', photos: (me.photos || []).filter(Boolean), goal: me.relationship_goal || 'SERIOUS' };
    var sub = S.sub;
    view.innerHTML = '<div class="profile-layout-web">'
      + '<section class="card-section"><h3>Mes photos</h3><div class="photo-grid" id="pf-photos"></div><input type="file" id="pf-file" accept="image/jpeg,image/png,image/webp" hidden>'
      + (me.photo_review_status === 'PENDING' ? '<p class="hint">Certaines photos sont en cours de vérification.</p>' : '') + '</section>'
      + '<section class="card-section"><h3>À propos</h3>'
      + '<div class="field"><label>Prénom et âge</label><input value="' + esc(me.name + ', ' + me.age + ' ans') + '" disabled></div>'
      + '<div class="field"><label for="pf-bio">Ma bio</label><textarea id="pf-bio" maxlength="' + BIO_MAX + '" rows="4">' + esc(draft.bio) + '</textarea></div>'
      + '<div class="field"><label>Ce que je cherche</label><div class="seg" id="pf-goal">' + GOALS.map(function (g) { return '<button type="button" data-v="' + g.id + '">' + esc(g.label) + '</button>'; }).join('') + '</div></div>'
      + '<div class="field"><label>Centres d’intérêt (jusqu’à ' + MAX_INTERESTS + ')</label><div class="tags-pick" id="pf-interests"></div></div>'
      + '<div class="field"><label for="pf-city">Ville</label><input id="pf-city" value="' + esc(draft.city) + '"></div>'
      + '<p class="form-error" id="pf-error"></p><button class="btn btn-primary" id="pf-save">Enregistrer</button></section>'
      + '<section class="card-section"><h3>Mon compte</h3>'
      + '<div class="stat-row"><span>Formule</span><strong>' + esc(isPremium() ? 'Premium ' + (PLANS.filter(function (p) { return p.id === planId(); })[0] || { name: '' }).name : trialActive() ? 'Essai gratuit' : 'Gratuit') + '</strong></div>'
      + (sub && sub.active && sub.current_period_end ? '<div class="stat-row"><span>' + (sub.auto_renewing ? 'Renouvellement' : 'Actif jusqu’au') + '</span><strong>' + esc(formatDate(sub.current_period_end)) + '</strong></div>' : '')
      + '<div class="stat-row"><span>Vérification d’identité</span><strong>' + (me.is_kyc_verified || me.is_verified ? 'Vérifié' : 'Depuis l’application') + '</strong></div>'
      + '<div class="choice-stack">'
      + '<button class="btn btn-ghost btn-block btn-sm" id="pf-premium">' + I.crown + ' Premium et boosts</button>'
      + '<button class="btn btn-ghost btn-block btn-sm" id="pf-export">' + I.download + ' Télécharger mes données</button>'
      + '<a class="btn btn-ghost btn-block btn-sm" href="cgu.html" target="_blank">Conditions d’utilisation</a>'
      + '<a class="btn btn-ghost btn-block btn-sm" href="confidentialite.html" target="_blank">Politique de confidentialité</a>'
      + '<button class="btn btn-ghost btn-block btn-sm" id="pf-logout">' + I.logout + ' Se déconnecter</button>'
      + '<button class="btn btn-danger btn-block btn-sm" id="pf-delete">' + I.trash + ' Supprimer mon compte</button>'
      + '</div></section></div>';

    function paintGoal() { $$('#pf-goal button', view).forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-v') === draft.goal); }); }
    $$('#pf-goal button', view).forEach(function (b) { b.addEventListener('click', function () { draft.goal = b.getAttribute('data-v'); paintGoal(); }); });
    paintGoal();
    function paintInterests() {
      $('#pf-interests', view).innerHTML = INTERESTS.map(function (t) { return '<button type="button" class="chip' + (draft.interests.indexOf(t) !== -1 ? ' active' : '') + '" data-t="' + esc(t) + '">' + esc(t) + '</button>'; }).join('');
      $$('#pf-interests [data-t]', view).forEach(function (b) {
        b.addEventListener('click', function () {
          var t = b.getAttribute('data-t');
          var i = draft.interests.indexOf(t);
          if (i !== -1) draft.interests.splice(i, 1);
          else if (draft.interests.length < MAX_INTERESTS) draft.interests.push(t);
          else Y.toast('Tu peux choisir jusqu’à ' + MAX_INTERESTS + ' centres d’intérêt.');
          paintInterests();
        });
      });
    }
    paintInterests();
    function paintPhotos() {
      var html = '';
      for (var i = 0; i < MAX_PHOTOS; i++) {
        var u = draft.photos[i];
        html += u
          ? '<div class="photo-slot filled"><img src="' + esc(u) + '" alt="">' + (i === 0 ? '<span class="photo-main">Principale</span>' : '<button type="button" class="photo-star" data-main="' + i + '" title="Mettre en principale">' + I.star + '</button>') + '<button type="button" class="photo-del" data-del="' + i + '" aria-label="Retirer">&times;</button></div>'
          : '<button type="button" class="photo-slot" data-add="1" aria-label="Ajouter">' + I.plus + '</button>';
      }
      $('#pf-photos', view).innerHTML = html;
      $$('[data-add]', view).forEach(function (b) { b.addEventListener('click', function () { $('#pf-file', view).click(); }); });
      $$('[data-del]', view).forEach(function (b) {
        b.addEventListener('click', function () {
          if (draft.photos.length <= MIN_PHOTOS) { Y.toast('Garde au moins ' + MIN_PHOTOS + ' photos.'); return; }
          draft.photos.splice(Number(b.getAttribute('data-del')), 1);
          paintPhotos();
        });
      });
      $$('[data-main]', view).forEach(function (b) {
        b.addEventListener('click', function () {
          var i = Number(b.getAttribute('data-main'));
          draft.photos.unshift(draft.photos.splice(i, 1)[0]);
          paintPhotos();
        });
      });
    }
    paintPhotos();
    $('#pf-file', view).addEventListener('change', async function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        Y.toast('Envoi de la photo…');
        var path = S.user.id + '/' + S.user.id + '_' + Date.now() + '.' + Y.fileExtension(file);
        await Y.uploadImage('photos', path, file);
        draft.photos.push(Y.publicPhotoUrl(path));
        paintPhotos();
      } catch (error) { Y.toast(Y.toUserMessage(error, 'La photo n’a pas pu être envoyée.')); }
    });
    $('#pf-save', view).addEventListener('click', async function () {
      var err = $('#pf-error', view);
      err.textContent = '';
      var bio = $('#pf-bio', view).value.trim();
      var city = $('#pf-city', view).value.trim();
      if (!bio) { err.textContent = 'Ta bio ne peut pas être vide.'; return; }
      if (!draft.interests.length) { err.textContent = 'Choisis au moins un centre d’intérêt.'; return; }
      if (!city) { err.textContent = 'Indique ta ville.'; return; }
      var btn = this;
      Y.setBusy(btn, true);
      var res = await sb.from('profiles').update({ bio: bio, interests: draft.interests, city: city, photos: draft.photos, relationship_goal: draft.goal, updated_at: new Date().toISOString() }).eq('id', S.user.id);
      Y.setBusy(btn, false);
      if (res.error) { err.textContent = Y.toUserMessage(res.error, 'Enregistrement impossible.'); return; }
      await loadMe();
      Y.toast('Profil enregistré.');
    });
    $('#pf-premium', view).addEventListener('click', function () { go('premium'); });
    $('#pf-export', view).addEventListener('click', exportData);
    $('#pf-logout', view).addEventListener('click', function () { Y.confirmDialog('Déconnexion', 'Te déconnecter de Yamo ?', 'Se déconnecter').then(function (ok) { if (ok) logout(); }); });
    $('#pf-delete', view).addEventListener('click', deleteAccount);
  }

  /* ---------- Premium ---------- */

  async function viewPremium(view) {
    await loadMe();
    var current = isPremium() ? PLANS.filter(function (p) { return p.id === planId(); })[0] : null;
    var boostedUntil = S.me.boosted_until && new Date(S.me.boosted_until) > new Date() ? S.me.boosted_until : null;
    view.innerHTML = (current ? '<div class="current-plan">' + I.crown + '<div><strong>Ton plan actuel : ' + esc(current.name) + '</strong><small>' + (S.sub.current_period_end ? (S.sub.auto_renewing ? 'Renouvellement le ' : 'Actif jusqu’au ') + esc(formatDate(S.sub.current_period_end)) : '') + '</small></div></div>' : '')
      + (isFemale() ? '<p class="muted">Les fonctions de base sont gratuites pour les femmes. L’abonnement 1 mois débloque tout le reste.</p>' : '')
      + '<div class="pricing-grid web">' + visiblePlans().map(function (p) {
        return '<div class="plan' + (p.best ? ' best' : '') + '">' + (p.best ? '<span class="tag">Meilleur choix</span>' : '')
          + '<h4>' + esc(p.name) + '</h4><div class="price">' + esc(Y.fcfa(p.price)) + '</div><div class="per">paiement unique</div>'
          + '<ul>' + p.perks.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'
          + '<button class="btn ' + (p.best ? 'btn-primary' : 'btn-ghost') + ' btn-block btn-sm" data-plan="' + p.id + '">' + (current && current.id === p.id ? 'Prolonger' : 'Choisir') + '</button></div>';
      }).join('') + '</div>'
      + '<h3 class="section-title">' + I.zap + ' Booster mon profil</h3>'
      + (boostedUntil ? '<p class="muted">Ton profil est boosté jusqu’au ' + esc(new Date(boostedUntil).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) + '.</p>' : '')
      + '<div class="boost-row">' + BOOSTS.map(function (b) { return '<button class="boost-card" data-boost="' + b.id + '"><strong>' + esc(b.name) + '</strong><span>' + esc(Y.fcfa(b.price)) + '</span></button>'; }).join('')
      + '<button class="boost-card free" id="free-boost"><strong>1 heure offerte</strong><span>Essai ou abonnées</span></button></div>'
      + '<div class="legal-card"><h4>Paiement</h4><p>Sur le site, le paiement passe par Paystack (Mobile Money ou carte). C’est un paiement unique, sans renouvellement automatique : à la fin de la période, ton compte repasse en accès gratuit.</p>'
      + '<p>Un abonnement pris sur le site fonctionne aussi dans l’application, avec le même compte.</p>'
      + '<p><a class="link-inline" href="cgu.html" target="_blank">Conditions d’utilisation</a> · <a class="link-inline" href="confidentialite.html" target="_blank">Politique de confidentialité</a></p></div>';
    $$('[data-plan]', view).forEach(function (b) {
      b.addEventListener('click', function () {
        var p = PLANS.filter(function (x) { return x.id === b.getAttribute('data-plan'); })[0];
        paymentChoice('Premium ' + p.name, p.price, 'PREMIUM', { planId: p.id });
      });
    });
    $$('[data-boost]', view).forEach(function (b) {
      b.addEventListener('click', function () {
        var boost = BOOSTS.filter(function (x) { return x.id === b.getAttribute('data-boost'); })[0];
        paymentChoice('Boost ' + boost.name, boost.price, 'BOOST', { planId: boost.id });
      });
    });
    $('#free-boost', view).addEventListener('click', async function () {
      try {
        Y.setBusy(this, true);
        await api('/profile/boost', { method: 'POST' });
        Y.toast('Ton profil est boosté pour 1 heure.');
        go('premium');
      } catch (error) { Y.setBusy(this, false); handleError(error, 'Boost impossible.'); }
    });
  }

  window.addEventListener('hashchange', function () {
    var page = (location.hash || '').replace('#', '');
    if (PAGES[page] && page !== S.page && !$('#app-shell').classList.contains('hidden')) go(page);
  });

  sb.auth.onAuthStateChange(function (event) {
    if (event === 'SIGNED_OUT') location.replace('index.html');
  });

  boot();
})();
