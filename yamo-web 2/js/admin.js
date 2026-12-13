/* ============================================================
   YAMO — Espace administrateur (réservé aux comptes is_admin)
   Toutes les actions passent par l'API, qui vérifie les droits
   et les inscrit au journal d'audit.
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

  var SUSPENSION_REASONS = [
    'Faux profil ou usurpation d’identité',
    'Arnaque ou demande d’argent',
    'Harcèlement ou menaces',
    'Contenu inapproprié',
    "Non-respect des conditions d'utilisation",
  ];
  var REPORT_STATUS = { OPEN: 'Ouvert', IN_REVIEW: 'En revue', RESOLVED: 'Résolu', DISMISSED: 'Rejeté' };
  var KYC_STATUS = { PENDING: 'En attente', IN_REVIEW: 'En revue', APPROVED: 'Approuvé', REJECTED: 'Rejeté' };
  var DOC_TYPES = { ID_CARD: 'Carte nationale', PASSPORT: 'Passeport', DRIVERS_LICENSE: 'Permis de conduire' };
  var SEGMENTS = [['ALL', 'Tous'], ['ACTIVE', 'Actifs'], ['VERIFIED', 'Vérifiés'], ['UNVERIFIED', 'Non vérifiés'], ['PREMIUM', 'Premium'], ['FREE', 'Gratuits'], ['SUSPENDED', 'Suspendus']];

  var PAGES = {
    dashboard: { title: 'Tableau de bord', sub: 'Vue d’ensemble de Yamo.', icon: 'sparkle' },
    users: { title: 'Membres', sub: 'Liste, suspension et suppression des comptes.', icon: 'users' },
    reports: { title: 'Signalements', sub: 'Profils et messages signalés par les membres.', icon: 'flag' },
    photos: { title: 'Photos', sub: 'Nouvelles photos de profil à vérifier.', icon: 'image' },
    kyc: { title: 'Vérifications', sub: 'Pièces d’identité et selfies à valider.', icon: 'shield' },
    privacy: { title: 'Demandes RGPD', sub: 'Demandes d’export et de suppression.', icon: 'lock' },
    broadcast: { title: 'Messages', sub: 'Envoyer une notification à un groupe de membres.', icon: 'bell' },
    audit: { title: 'Journal d’audit', sub: 'Toutes les actions sensibles des administrateurs.', icon: 'eye' },
  };

  var S = { page: 'dashboard', me: null };

  function date(iso) { return iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; }

  function fail(error, fallback) {
    var code = Y.errorCode(error);
    if (code === 'missing_token' || code === 'invalid_token') { location.replace('auth.html?next=admin.html'); return; }
    Y.toast(Y.toUserMessage(error, fallback));
  }

  async function boot() {
    var session = (await sb.auth.getSession()).data.session;
    if (!session) { location.replace('auth.html?next=admin.html'); return; }
    var res = await sb.from('profiles').select('id, name, is_admin').eq('id', session.user.id).maybeSingle();
    if (!res.data || !res.data.is_admin) {
      $('#boot').classList.add('hidden');
      var el = $('#standalone');
      el.classList.remove('hidden');
      el.innerHTML = '<div class="standalone-card"><h2>Accès réservé</h2><p>Cet espace est réservé aux administrateurs de Yamo.</p><a class="btn btn-primary" href="app.html">Aller à mon espace</a><button class="btn btn-ghost" id="ad-out">Se déconnecter</button></div>';
      $('#ad-out').addEventListener('click', function () { sb.auth.signOut().then(function () { location.replace('index.html'); }); });
      return;
    }
    S.me = res.data;
    $('#boot').classList.add('hidden');
    $('#app-shell').classList.remove('hidden');
    renderNav();
    var hash = (location.hash || '').replace('#', '');
    go(PAGES[hash] ? hash : 'dashboard');
  }

  function renderNav() {
    $('#app-nav').innerHTML = Object.keys(PAGES).map(function (k) {
      return '<button data-page="' + k + '">' + (I[PAGES[k].icon] || '') + '<span class="lbl lbl-long">' + esc(PAGES[k].title) + '</span></button>';
    }).join('') + '<button data-page="logout" class="nav-quiet">' + I.logout + '<span class="lbl lbl-long">Déconnexion</span></button>';
    $$('#app-nav button').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = b.getAttribute('data-page');
        if (p === 'logout') { sb.auth.signOut().then(function () { location.replace('index.html'); }); return; }
        go(p);
      });
    });
  }

  function go(page) {
    S.page = page;
    var p = PAGES[page];
    $('#page-title').textContent = p.title;
    $('#page-sub').textContent = p.sub;
    $('#page-actions').innerHTML = '<button class="btn btn-ghost btn-sm" id="ad-refresh">Actualiser</button>';
    $('#ad-refresh').addEventListener('click', function () { go(S.page); });
    history.replaceState(null, '', '#' + page);
    $$('#app-nav button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-page') === page); });
    var view = $('#view');
    view.innerHTML = '<div class="loading-block"><span class="spinner spinner-lg"></span></div>';
    var fns = { dashboard: viewDashboard, users: viewUsers, reports: viewReports, photos: viewPhotos, kyc: viewKyc, privacy: viewPrivacy, broadcast: viewBroadcast, audit: viewAudit };
    Promise.resolve(fns[page](view)).catch(function (error) {
      view.innerHTML = '<div class="empty-block"><p>' + esc(Y.toUserMessage(error, 'Impossible de charger cette page.')) + '</p><button class="btn btn-primary btn-sm" id="ad-retry">Réessayer</button></div>';
      $('#ad-retry').addEventListener('click', function () { go(page); });
    });
  }

  function kpi(label, value, tone) {
    return '<div class="kpi' + (tone ? ' ' + tone : '') + '"><span>' + esc(label) + '</span><strong>' + esc(value == null ? '—' : value) + '</strong></div>';
  }

  async function viewDashboard(view) {
    var s = await api('/admin/stats');
    var u = s.users, k = s.kyc, m = s.moderation, p = s.privacy, plans = s.premiumByPlan || {};
    view.innerHTML = '<h3 class="ad-h">Membres</h3><div class="kpi-grid">'
      + kpi('Comptes', u.total) + kpi('Actifs', u.active) + kpi('Suspendus', u.suspended, u.suspended ? 'warn' : '')
      + kpi('Vérifiés', u.verified) + kpi('Premium', u.premium) + kpi('Gratuits', u.free) + '</div>'
      + '<h3 class="ad-h">Abonnements actifs par formule</h3><div class="kpi-grid">'
      + kpi('1 mois', plans.MONTHLY) + kpi('3 mois', plans.QUARTERLY) + kpi('6 mois', plans.BIANNUAL) + kpi('12 mois', plans.ANNUAL) + '</div>'
      + '<h3 class="ad-h">À traiter</h3><div class="kpi-grid">'
      + kpi('Signalements ouverts', m.reportsOpen, m.reportsOpen ? 'warn' : '') + kpi('Signalements en revue', m.reportsInReview)
      + kpi('Vérifications en attente', k.pending, k.pending ? 'warn' : '') + kpi('Demandes RGPD ouvertes', p.open, p.open ? 'warn' : '') + '</div>'
      + '<p class="fine">Mis à jour le ' + esc(date(s.generatedAt)) + '.</p>';
  }

  function badge(text, tone) { return '<span class="ad-badge ' + (tone || '') + '">' + esc(text) + '</span>'; }

  async function viewUsers(view) {
    var users = await api('/admin/users');
    var filter = S.userFilter || 'ALL';
    var query = S.userQuery || '';
    var render = function () {
      var q = query.toLowerCase();
      var list = users.filter(function (u) {
        if (filter === 'SUSPENDED' && !u.suspended_at) return false;
        if (filter === 'PREMIUM' && !u.is_premium) return false;
        if (filter === 'UNVERIFIED' && u.is_verified) return false;
        if (filter === 'ADMINS' && !u.is_admin) return false;
        return !q || String(u.name || '').toLowerCase().indexOf(q) !== -1 || String(u.city || '').toLowerCase().indexOf(q) !== -1 || String(u.id).indexOf(q) === 0;
      });
      $('#u-list', view).innerHTML = list.length ? '<table class="ad-table"><thead><tr><th>Membre</th><th>Ville</th><th>Statut</th><th>Inscrit le</th><th></th></tr></thead><tbody>'
        + list.map(function (u) {
          return '<tr><td><div class="ad-user"><img src="' + esc(Y.photoOf(u)) + '" alt=""><div><strong>' + esc(u.name || 'Sans nom') + (u.age ? ', ' + u.age : '') + '</strong><small>' + esc(u.id) + '</small></div></div></td>'
            + '<td>' + esc(u.city || '—') + '</td>'
            + '<td>' + (u.is_admin ? badge('Admin', 'teal') : '') + (u.suspended_at ? badge('Suspendu', 'red') : '') + (u.is_premium ? badge('Premium', 'gold') : '') + (u.is_verified ? badge('Vérifié', 'green') : '') + (!u.onboarding_completed ? badge('Profil incomplet') : '') + '</td>'
            + '<td>' + esc(date(u.created_at)) + '</td>'
            + '<td class="ad-actions">' + (u.is_admin ? '' : '<button class="btn btn-ghost btn-sm" data-sus="' + u.id + '">' + (u.suspended_at ? 'Réactiver' : 'Suspendre') + '</button><button class="btn btn-danger btn-sm" data-del="' + u.id + '">Supprimer</button>') + '</td></tr>';
        }).join('') + '</tbody></table>' : '<div class="empty-block"><p>Aucun membre pour ce filtre.</p></div>';
      $$('[data-sus]', view).forEach(function (b) { b.addEventListener('click', function () { toggleSuspend(users.filter(function (u) { return u.id === b.getAttribute('data-sus'); })[0]); }); });
      $$('[data-del]', view).forEach(function (b) { b.addEventListener('click', function () { deleteUser(users.filter(function (u) { return u.id === b.getAttribute('data-del'); })[0]); }); });
    };
    var filters = [['ALL', 'Tous'], ['SUSPENDED', 'Suspendus'], ['PREMIUM', 'Premium'], ['UNVERIFIED', 'Non vérifiés'], ['ADMINS', 'Admins']];
    view.innerHTML = '<div class="ad-toolbar"><input id="u-q" placeholder="Rechercher par nom, ville ou identifiant" value="' + esc(query) + '">'
      + '<div class="likes-tabs">' + filters.map(function (f) { return '<button class="chip' + (filter === f[0] ? ' active' : '') + '" data-f="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div></div><div id="u-list"></div>';
    $('#u-q', view).addEventListener('input', function (e) { query = S.userQuery = e.target.value; render(); });
    $$('[data-f]', view).forEach(function (b) {
      b.addEventListener('click', function () { filter = S.userFilter = b.getAttribute('data-f'); $$('[data-f]', view).forEach(function (x) { x.classList.toggle('active', x === b); }); render(); });
    });
    render();
  }

  async function toggleSuspend(u) {
    if (u.suspended_at) {
      var ok = await Y.confirmDialog('Réactiver ' + (u.name || 'ce membre'), 'Son numéro et son e-mail ne seront plus bloqués.', 'Réactiver');
      if (!ok) return;
      try { await api('/admin/users/' + u.id + '/suspend', { method: 'PUT', body: { suspend: false } }); Y.toast('Compte réactivé.'); go('users'); }
      catch (error) { fail(error, 'Action impossible.'); }
      return;
    }
    var reason = await Y.chooseDialog('Suspendre ' + (u.name || 'ce membre'), 'Le motif sera affiché au membre. Son numéro et son e-mail ne pourront plus servir à créer un compte pendant 2 ans.', SUSPENSION_REASONS.map(function (r) { return { label: r, value: r, danger: true }; }));
    if (!reason) return;
    try { await api('/admin/users/' + u.id + '/suspend', { method: 'PUT', body: { suspend: true, reason: reason } }); Y.toast('Compte suspendu.'); go('users'); }
    catch (error) { fail(error, 'Action impossible.'); }
  }

  async function deleteUser(u) {
    var ok = await Y.confirmDialog('Supprimer ' + (u.name || 'ce compte'), 'Cette action est définitive. Le profil, les photos et les données du membre seront supprimés.', 'Supprimer', { danger: true });
    if (!ok) return;
    try { await api('/admin/users/' + u.id, { method: 'DELETE', body: { reason: 'Suppression par un administrateur' } }); Y.toast('Compte supprimé.'); go('users'); }
    catch (error) { fail(error, 'Suppression impossible.'); }
  }

  async function viewReports(view) {
    var status = S.reportStatus || 'OPEN';
    var res = await api('/admin/reports?status=' + status);
    var list = res.reports || [];
    view.innerHTML = '<div class="likes-tabs">' + Object.keys(REPORT_STATUS).map(function (k) { return '<button class="chip' + (status === k ? ' active' : '') + '" data-st="' + k + '">' + REPORT_STATUS[k] + '</button>'; }).join('') + '</div>'
      + (list.length ? '<div class="list-cards">' + list.map(function (r) {
        var ev = r.evidence || {};
        var evidence = ev.content ? '<blockquote class="ad-quote">« ' + esc(ev.content) + ' »</blockquote>'
          : ev.recent_messages ? '<details class="ad-details"><summary>Voir la conversation jointe (' + ev.recent_messages.length + ' messages)</summary>' + ev.recent_messages.map(function (m) {
            return '<p><b>' + esc(m.sender_id === (r.reported_user && r.reported_user.id) ? (r.reported_user.name || 'Signalé') : (r.reporter ? r.reporter.name : 'Auteur')) + ' :</b> ' + esc(m.content || '[' + m.message_type + ']') + '</p>';
          }).join('') + '</details>' : '';
        return '<div class="list-card col"><div class="lc-body"><strong>' + esc(r.category) + ' · ' + esc(r.target_type === 'COMMUNITY_MESSAGE' ? 'Message de communauté' : 'Profil') + '</strong>'
          + '<p>Signalé : <b>' + esc(r.reported_user ? r.reported_user.name : '—') + '</b> · par ' + esc(r.reporter ? r.reporter.name : 'un compte supprimé') + '</p>'
          + (r.description ? '<p>' + esc(r.description) + '</p>' : '') + evidence + '<small>' + esc(date(r.created_at)) + '</small></div>'
          + (status === 'OPEN' || status === 'IN_REVIEW' ? '<div class="lc-actions">'
            + (status === 'OPEN' ? '<button class="btn btn-ghost btn-sm" data-rv="' + r.id + '" data-to="IN_REVIEW">En revue</button>' : '')
            + '<button class="btn btn-primary btn-sm" data-rv="' + r.id + '" data-to="RESOLVED">Résolu</button>'
            + '<button class="btn btn-ghost btn-sm" data-rv="' + r.id + '" data-to="DISMISSED">Rejeter</button>'
            + (r.reported_user ? '<button class="btn btn-danger btn-sm" data-sus-user="' + r.reported_user.id + '" data-name="' + esc(r.reported_user.name) + '">Suspendre le membre</button>' : '')
            + '</div>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty-block"><p>Aucun signalement pour ce filtre.</p></div>');
    $$('[data-st]', view).forEach(function (b) { b.addEventListener('click', function () { S.reportStatus = b.getAttribute('data-st'); go('reports'); }); });
    $$('[data-rv]', view).forEach(function (b) {
      b.addEventListener('click', async function () {
        try { await api('/admin/reports/' + b.getAttribute('data-rv') + '/review', { method: 'POST', body: { status: b.getAttribute('data-to') } }); Y.toast('Signalement mis à jour.'); go('reports'); }
        catch (error) { fail(error, 'Action impossible.'); }
      });
    });
    $$('[data-sus-user]', view).forEach(function (b) {
      b.addEventListener('click', function () { toggleSuspend({ id: b.getAttribute('data-sus-user'), name: b.getAttribute('data-name'), suspended_at: null }); });
    });
  }

  async function viewPhotos(view) {
    var res = await api('/admin/photo-reviews?status=PENDING&limit=60');
    var list = res.reviews || [];
    view.innerHTML = list.length ? '<div class="people-grid">' + list.map(function (r) {
      return '<div class="ad-photo"><img src="' + esc(r.photo_url) + '" alt=""><div class="ad-photo-meta"><strong>' + esc(r.user ? r.user.name : 'Membre') + '</strong><small>' + esc(date(r.created_at)) + '</small>'
        + '<div class="lc-actions"><button class="btn btn-primary btn-sm" data-ph="' + r.id + '" data-to="APPROVED">Valider</button><button class="btn btn-danger btn-sm" data-ph="' + r.id + '" data-to="REJECTED">Refuser</button></div></div></div>';
    }).join('') + '</div>' : '<div class="empty-block"><p>Aucune photo en attente.</p></div>';
    $$('[data-ph]', view).forEach(function (b) {
      b.addEventListener('click', async function () {
        try { await api('/admin/photo-reviews/' + b.getAttribute('data-ph') + '/review', { method: 'POST', body: { status: b.getAttribute('data-to') } }); go('photos'); }
        catch (error) { fail(error, 'Action impossible.'); }
      });
    });
  }

  async function viewKyc(view) {
    var status = S.kycStatus || 'PENDING';
    var res = await api('/admin/kyc/requests?status=' + status);
    var list = res.requests || [];
    view.innerHTML = '<div class="likes-tabs">' + ['PENDING', 'APPROVED', 'REJECTED'].map(function (k) { return '<button class="chip' + (status === k ? ' active' : '') + '" data-st="' + k + '">' + KYC_STATUS[k] + '</button>'; }).join('') + '</div>'
      + (list.length ? '<div class="list-cards">' + list.map(function (r) {
        return '<div class="list-card col" data-card="' + r.id + '"><div class="lc-body"><strong>' + esc(r.user.name) + ' · ' + esc(DOC_TYPES[r.document_type] || r.document_type) + '</strong>'
          + '<small>Envoyé le ' + esc(date(r.submitted_at)) + (r.reviewed_at ? ' · traité le ' + esc(date(r.reviewed_at)) : '') + '</small>'
          + (r.rejection_reason ? '<p>Motif du refus : ' + esc(r.rejection_reason) + '</p>' : '')
          + '<div class="ad-docs" data-docs="' + r.id + '">' + (r.has_documents ? '<button class="btn btn-ghost btn-sm" data-view="' + r.id + '">Voir les documents</button>' : '<p class="muted small">' + (r.documents_deleted_at ? 'Documents supprimés le ' + esc(date(r.documents_deleted_at)) + ' (délai de conservation).' : 'Aucun document.') + '</p>') + '</div></div>'
          + (r.status === 'PENDING' || r.status === 'IN_REVIEW' ? '<div class="lc-actions"><button class="btn btn-primary btn-sm" data-ok="' + r.id + '">Approuver</button><button class="btn btn-danger btn-sm" data-ko="' + r.id + '">Refuser</button></div>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty-block"><p>Aucune demande pour ce filtre.</p></div>');
    $$('[data-st]', view).forEach(function (b) { b.addEventListener('click', function () { S.kycStatus = b.getAttribute('data-st'); go('kyc'); }); });
    $$('[data-view]', view).forEach(function (b) {
      b.addEventListener('click', async function () {
        var id = b.getAttribute('data-view');
        try {
          Y.setBusy(b, true);
          var docs = await api('/admin/kyc/requests/' + id + '/documents');
          $('[data-docs="' + id + '"]', view).innerHTML = [['document_front_url', 'Recto'], ['selfie_url', 'Selfie'], ['document_back_url', 'Verso']].map(function (d) {
            return docs[d[0]] ? '<a href="' + esc(docs[d[0]]) + '" target="_blank" rel="noopener"><img src="' + esc(docs[d[0]]) + '" alt="' + d[1] + '"><span>' + d[1] + '</span></a>' : '';
          }).join('') + '<p class="fine">Liens valables 10 minutes. Cette consultation est inscrite au journal d’audit.</p>';
        } catch (error) { Y.setBusy(b, false); fail(error, 'Impossible d’afficher les documents.'); }
      });
    });
    var review = async function (id, decision, reason) {
      try { await api('/admin/kyc/requests/' + id + '/review', { method: 'POST', body: { decision: decision, reason: reason } }); Y.toast(decision === 'APPROVED' ? 'Identité validée.' : 'Demande refusée.'); go('kyc'); }
      catch (error) { fail(error, 'Action impossible.'); }
    };
    $$('[data-ok]', view).forEach(function (b) { b.addEventListener('click', function () { review(b.getAttribute('data-ok'), 'APPROVED'); }); });
    $$('[data-ko]', view).forEach(function (b) {
      b.addEventListener('click', async function () {
        var reason = await Y.chooseDialog('Motif du refus', 'Le motif est communiqué au membre.', [
          { label: 'Document illisible ou flou', value: 'Document illisible ou flou' },
          { label: 'Le selfie ne correspond pas au document', value: 'Le selfie ne correspond pas au document' },
          { label: 'Document expiré', value: 'Document expiré' },
          { label: 'Document non accepté', value: 'Document non accepté' },
        ]);
        if (reason) review(b.getAttribute('data-ko'), 'REJECTED', reason);
      });
    });
  }

  async function viewPrivacy(view) {
    var res = await api('/admin/privacy-requests');
    var list = res.requests || [];
    var label = { OPEN: 'Ouverte', IN_PROGRESS: 'En cours', RESOLVED: 'Traitée', REJECTED: 'Refusée' };
    view.innerHTML = '<p class="muted">Les membres peuvent exporter et supprimer leur compte eux-mêmes. Cette liste sert aux demandes reçues autrement, par exemple par e-mail.</p>'
      + (list.length ? '<div class="list-cards">' + list.map(function (r) {
        var open = r.status === 'OPEN' || r.status === 'IN_PROGRESS';
        return '<div class="list-card col"><div class="lc-body"><strong>' + (r.request_type === 'DELETE' ? 'Suppression de compte' : 'Export des données') + ' · ' + esc(label[r.status] || r.status) + '</strong><small>Membre ' + esc(r.user_id) + ' · reçue le ' + esc(date(r.created_at)) + '</small></div>'
          + (open ? '<div class="lc-actions">' + (r.request_type === 'DELETE' ? '<button class="btn btn-danger btn-sm" data-exec="' + r.id + '">Supprimer le compte</button>' : '<button class="btn btn-primary btn-sm" data-done="' + r.id + '">Marquer traitée</button>') + '<button class="btn btn-ghost btn-sm" data-rej="' + r.id + '">Refuser</button></div>' : '') + '</div>';
      }).join('') + '</div>' : '<div class="empty-block"><p>Aucune demande.</p></div>');
    var resolve = async function (id, body, message) {
      try { await api('/admin/privacy-requests/' + id + '/resolve', { method: 'POST', body: body }); Y.toast(message); go('privacy'); }
      catch (error) { fail(error, 'Action impossible.'); }
    };
    $$('[data-exec]', view).forEach(function (b) {
      b.addEventListener('click', async function () {
        var ok = await Y.confirmDialog('Supprimer ce compte', 'Le compte, ses photos et ses données seront supprimés définitivement.', 'Supprimer', { danger: true });
        if (ok) resolve(b.getAttribute('data-exec'), { status: 'RESOLVED', executeDelete: true, reason: 'Demande de suppression' }, 'Compte supprimé.');
      });
    });
    $$('[data-done]', view).forEach(function (b) { b.addEventListener('click', function () { resolve(b.getAttribute('data-done'), { status: 'RESOLVED' }, 'Demande traitée.'); }); });
    $$('[data-rej]', view).forEach(function (b) { b.addEventListener('click', function () { resolve(b.getAttribute('data-rej'), { status: 'REJECTED' }, 'Demande refusée.'); }); });
  }

  async function viewBroadcast(view) {
    var history = (await api('/admin/messages/history')).campaigns || [];
    view.innerHTML = '<div class="profile-layout-web"><section class="card-section"><h3>Nouvelle notification</h3>'
      + '<div class="field"><label for="b-seg">Destinataires</label><select id="b-seg">' + SEGMENTS.map(function (s) { return '<option value="' + s[0] + '">' + s[1] + '</option>'; }).join('') + '</select><div class="hint" id="b-count"></div></div>'
      + '<div class="field"><label for="b-title">Titre</label><input id="b-title" maxlength="120" placeholder="Ex. : Information importante"></div>'
      + '<div class="field"><label for="b-msg">Message</label><textarea id="b-msg" rows="5" maxlength="2000" placeholder="Écris le message à envoyer"></textarea></div>'
      + '<p class="form-error" id="b-err"></p><button class="btn btn-primary" id="b-send">Envoyer</button></section>'
      + '<section class="card-section"><h3>Historique</h3>' + (history.length ? '<div class="list-cards">' + history.map(function (c) {
        return '<div class="list-card col"><div class="lc-body"><strong>' + esc(c.title) + '</strong><p>' + esc(c.message) + '</p><small>' + esc(date(c.sentAt)) + ' · ' + c.recipientCount + ' destinataire(s) · ' + esc(c.segment) + '</small></div></div>';
      }).join('') + '</div>' : '<p class="muted">Aucune campagne envoyée.</p>') + '</section></div>';
    var updateCount = async function () {
      try { var a = await api('/admin/messages/audience?segment=' + $('#b-seg').value); $('#b-count').textContent = a.recipientCount + ' membre(s) concerné(s)'; }
      catch (e) { $('#b-count').textContent = ''; }
    };
    $('#b-seg').addEventListener('change', updateCount);
    updateCount();
    $('#b-send').addEventListener('click', async function () {
      var message = $('#b-msg').value.trim();
      if (!message) { $('#b-err').textContent = 'Écris un message.'; return; }
      var ok = await Y.confirmDialog('Envoyer la notification', $('#b-count').textContent || 'Envoyer ce message ?', 'Envoyer');
      if (!ok) return;
      try {
        await api('/admin/messages/broadcast', { method: 'POST', body: { segment: $('#b-seg').value, title: $('#b-title').value.trim(), message: message } });
        Y.toast('Notification envoyée.');
        go('broadcast');
      } catch (error) { $('#b-err').textContent = Y.toUserMessage(error, 'Envoi impossible.'); }
    });
  }

  async function viewAudit(view) {
    var logs = (await api('/admin/audit-logs?limit=200')).logs || [];
    view.innerHTML = logs.length ? '<table class="ad-table"><thead><tr><th>Date</th><th>Action</th><th>Administrateur</th><th>Membre</th><th>Motif</th></tr></thead><tbody>'
      + logs.map(function (l) {
        return '<tr><td>' + esc(date(l.created_at)) + '</td><td>' + esc(l.action) + '</td><td>' + esc(l.admin ? l.admin.name : '—') + '</td><td>' + esc(l.target_user ? l.target_user.name : '—') + '</td><td>' + esc(l.reason || '') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<div class="empty-block"><p>Aucune action enregistrée.</p></div>';
  }

  boot();
})();
