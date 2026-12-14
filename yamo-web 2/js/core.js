/* ============================================================
   YAMO — Socle commun du site : Supabase, API, utilitaires
   ============================================================ */
(function () {
  'use strict';

  var CFG = window.YAMO_CONFIG;
  var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'yamo-web-auth' },
  });

  var MESSAGES = {
    network_error: 'Pas de connexion internet. Vérifie ton réseau et réessaie.',
    timeout: 'Le serveur met trop de temps à répondre. Réessaie dans un instant.',
    server_error: 'Le service est momentanément indisponible. Réessaie dans un instant.',
    config_error: "L'application est mal configurée. Contacte le support.",
    missing_token: 'Ta session a expiré. Reconnecte-toi.',
    email_unavailable: "L'envoi d'e-mails n'est pas encore disponible. Contacte le support Yamo.",
    invalid_recovery_request: 'Vérifie ton numéro et ton e-mail de secours.',
    invalid_token: 'Ta session a expiré. Reconnecte-toi.',
    unauthorized: 'Ta session a expiré. Reconnecte-toi.',
    forbidden: "Tu n'as pas accès à cette action.",
    insufficient_permissions: "Tu n'as pas les droits pour cette action.",
    admin_required: 'Action réservée aux administrateurs.',
    account_suspended: 'Ton compte est suspendu. Contacte le support.',
    identity_banned: "Impossible de créer un compte avec ce numéro ou cet e-mail. Contacte l'équipe Yamo si tu penses qu'il s'agit d'une erreur.",
    kyc_consent_required: 'Tu dois accepter l’utilisation de tes documents pour envoyer ton dossier.',
    kyc_documents_deleted: 'Les documents de ce dossier ont été supprimés (délai de conservation dépassé).',
    not_community_member: "Tu n'es pas membre de cette communauté.",
    profile_not_found: 'Profil introuvable.',
    not_found: 'Élément introuvable.',
    target_not_found: "Ce profil n'existe plus.",
    quota_exceeded: 'Tu as atteint ta limite pour aujourd’hui.',
    premium_required: 'Cette fonctionnalité est réservée aux membres Premium.',
    premium_required_for_super_like: 'Les Super Likes gratuits sont réservés aux membres Premium.',
    subscription_required: 'Un abonnement Premium est nécessaire.',
    payment_required: 'Un paiement est nécessaire pour cette action.',
    female_premium_plan_restricted: "Ce plan n'est pas disponible pour ton profil.",
    no_free_boost_available: "Tu n'as plus de boost gratuit disponible.",
    conversation_blocked: 'Cette conversation est bloquée.',
    conversation_not_found: 'Conversation introuvable.',
    conversation_unmatched: "Vous n'êtes plus en match.",
    empty_message: 'Le message est vide.',
    message_required: 'Le message est vide.',
    message_too_long: 'Le message est trop long.',
    unsupported_message_type: "Ce type de message n'est pas pris en charge.",
    invalid_media_path: "Le fichier n'a pas pu être envoyé. Réessaie.",
    missing_media_path: "Le fichier n'a pas pu être envoyé. Réessaie.",
    empty_status: 'Le statut est vide.',
    status_expired: 'Ce statut a expiré.',
    status_not_found: 'Ce statut a expiré.',
    invalid_status_id: 'Ce statut est introuvable.',
    invalid_target: 'Ce profil est introuvable.',
    cannot_like_own_status: 'Tu ne peux pas aimer ton propre statut.',
    unsupported_status_type: "Ce type de statut n'est pas pris en charge.",
    community_not_found: 'Communauté introuvable.',
    community_name_taken: 'Ce nom de communauté est déjà pris.',
    invalid_community_name: 'Le nom de la communauté est invalide.',
    invalid_cover_photo: 'La photo de couverture est invalide.',
    community_membership_required: 'Rejoins la communauté pour voir les messages.',
    member_not_found: 'Membre introuvable.',
    invalid_role: 'Rôle invalide.',
    cannot_change_creator_role: 'Le rôle du créateur ne peut pas être modifié.',
    kyc_request_already_pending: 'Ta demande de vérification est déjà en cours d’examen.',
    missing_kyc_document: 'Ajoute toutes les photos demandées.',
    invalid_kyc_document_path: "Les photos n'ont pas pu être envoyées. Réessaie.",
    invalid_document_type: 'Type de document invalide.',
    match_creation_failed: "Le match n'a pas pu être créé. Réessaie.",
    account_delete_failed: "La suppression du compte a échoué. Réessaie ou contacte le support.",
    payment_already_used: 'Ce paiement a déjà été utilisé.',
    payment_amount_mismatch: 'Le montant payé ne correspond pas. Contacte le support.',
    payment_currency_mismatch: 'La devise du paiement est incorrecte. Contacte le support.',
    payment_user_mismatch: "Ce paiement appartient à un autre compte.",
    paystack_init_failed: "Le paiement n'a pas pu démarrer. Réessaie.",
    paystack_verify_failed: "Le paiement n'a pas pu être vérifié. S'il a été débité, contacte le support.",
    paystack_not_configured: 'Le paiement Mobile Money est momentanément indisponible.',
    invalid_reference: 'Référence de paiement invalide.',
    invalid_purchase_payload: "L'achat n'a pas pu être vérifié. Réessaie.",
    invalid_google_purchase: "L'achat Google Play n'a pas pu être vérifié.",
    invalid_apple_purchase: "L'achat App Store n'a pas pu être vérifié.",
    missing_google_purchase_payload: "L'achat Google Play n'a pas pu être vérifié.",
    apple_purchase_payload_missing: "L'achat App Store n'a pas pu être vérifié.",
    unknown_product: 'Ce produit est indisponible.',
    invalid_credentials: 'E-mail ou mot de passe incorrect.',
    user_already_exists: 'Un compte existe déjà avec cet e-mail. Connecte-toi.',
    email_exists: 'Un compte existe déjà avec cet e-mail. Connecte-toi.',
    phone_exists: 'Un compte existe déjà avec ce numéro. Connecte-toi.',
    email_not_confirmed: 'Confirme ton e-mail avant de te connecter.',
    phone_not_confirmed: 'Confirme ton numéro avant de te connecter.',
    over_email_send_rate_limit: 'Trop de demandes. Patiente quelques minutes avant de réessayer.',
    over_sms_send_rate_limit: 'Trop de SMS envoyés. Patiente quelques minutes avant de réessayer.',
    over_request_rate_limit: 'Trop de tentatives. Patiente quelques minutes.',
    too_many_requests: 'Trop de tentatives. Patiente quelques minutes.',
    otp_expired: 'Ce code a expiré ou est incorrect. Demande un nouveau code.',
    invalid_otp: 'Code incorrect.',
    weak_password: 'Mot de passe trop faible.',
    same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
    signup_disabled: 'Les inscriptions sont momentanément fermées.',
    otp_disabled: "Aucun compte n'existe avec ce numéro. Crée un compte.",
    phone_provider_disabled: "La connexion par SMS est momentanément indisponible. Utilise l'e-mail.",
    sms_send_failed: "Le SMS n'a pas pu être envoyé. Vérifie le numéro.",
    validation_failed: 'Les informations saisies sont invalides.',
    session_not_found: 'Ta session a expiré. Reconnecte-toi.',
    refresh_token_not_found: 'Ta session a expiré. Reconnecte-toi.',
    user_not_found: 'Aucun compte trouvé.',
  };

  var MESSAGE_PATTERNS = [
    [/network request failed|failed to fetch|network error/i, 'network_error'],
    [/invalid login credentials/i, 'invalid_credentials'],
    [/user already registered/i, 'user_already_exists'],
    [/identity_banned|database error saving new user/i, 'identity_banned'],
    [/email not confirmed/i, 'email_not_confirmed'],
    [/signups not allowed for otp/i, 'otp_disabled'],
    [/token has expired or is invalid/i, 'otp_expired'],
    [/rate limit/i, 'over_request_rate_limit'],
    [/jwt expired|invalid jwt/i, 'invalid_token'],
    [/new password should be different/i, 'same_password'],
  ];

  function errorCode(error) {
    if (!error) return '';
    if (typeof error.code === 'string' && MESSAGES[error.code]) return error.code;
    var message = String((error && error.message) || error || '');
    if (MESSAGES[message]) return message;
    for (var i = 0; i < MESSAGE_PATTERNS.length; i++) {
      if (MESSAGE_PATTERNS[i][0].test(message)) return MESSAGE_PATTERNS[i][1];
    }
    return '';
  }

  function looksTechnical(message) {
    return !message
      || /^[a-z0-9_]+$/.test(message)
      || /[{}<>]|request failed|undefined|null|exception|error:|fetch/i.test(message);
  }

  function toUserMessage(error, fallback) {
    var code = errorCode(error);
    if (code) return MESSAGES[code];
    var message = String((error && error.message) || '').trim();
    return looksTechnical(message) ? (fallback || 'Une erreur est survenue. Réessaie.') : message;
  }

  function apiError(code, status, extra) {
    var e = new Error(code);
    e.code = code;
    e.status = status || 0;
    e.extra = extra || {};
    return e;
  }

  async function accessToken() {
    var res = await sb.auth.getSession();
    return res && res.data && res.data.session ? res.data.session.access_token : null;
  }

  async function api(path, options) {
    options = options || {};
    var headers = { 'Content-Type': 'application/json' };
    var token = await accessToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    var response;
    try {
      response = await fetch(CFG.API_BASE_URL + '/api' + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch (e) {
      throw apiError('network_error', 0);
    }
    var payload = null;
    try { payload = await response.json(); } catch (e) { payload = null; }
    if (!response.ok) {
      var code = (payload && payload.error) || (response.status >= 500 ? 'server_error' : 'unknown_error');
      throw apiError(code, response.status, payload || {});
    }
    return payload;
  }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $$(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  function fcfa(n) { return new Intl.NumberFormat('fr-FR').format(n).replace(/[\u202f\u00a0]/g, '\u00a0') + '\u00a0F'; }

  function formatDistance(km) {
    if (typeof km !== 'number' || !isFinite(km)) return '';
    return km < 1 ? 'moins de 1 km' : Math.round(km) + ' km';
  }

  function placeholderPhoto(name) {
    var letter = String(name || '?').trim().charAt(0).toUpperCase() || '?';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="100%" height="100%" fill="#FDF2F2"/>'
      + '<text x="50%" y="58%" font-family="sans-serif" font-size="240" fill="#E8999B" text-anchor="middle">' + esc(letter) + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function photoOf(profile, index) {
    var list = (profile && Array.isArray(profile.photos)) ? profile.photos.filter(Boolean) : [];
    return list[index || 0] || placeholderPhoto(profile && profile.name);
  }

  function toast(message) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  function closeModal() {
    var root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  }

  function openModal(html, options) {
    options = options || {};
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-wrap" role="dialog" aria-modal="true"><div class="modal-bg"></div>'
      + '<div class="modal' + (options.wide ? ' modal-wide' : '') + '">'
      + '<button class="close-x" aria-label="Fermer">&times;</button>' + html + '</div></div>';
    var closed = false;
    var close = function () {
      if (closed) return;
      closed = true;
      closeModal();
      if (options.onClose) options.onClose();
    };
    $('.modal-bg', root).addEventListener('click', close);
    $('.close-x', root).addEventListener('click', close);
    var onKey = function (e) {
      if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); close(); }
    };
    document.addEventListener('keydown', onKey);
    return { root: $('.modal', root), close: close };
  }

  function confirmDialog(title, message, confirmLabel, options) {
    options = options || {};
    return new Promise(function (resolve) {
      var settled = false;
      var m = openModal('<h3 class="modal-title">' + esc(title) + '</h3><p class="modal-text">' + esc(message) + '</p>'
        + '<div class="modal-actions"><button class="btn btn-ghost btn-sm" data-r="0">Annuler</button>'
        + '<button class="btn ' + (options.danger ? 'btn-danger' : 'btn-primary') + ' btn-sm" data-r="1">' + esc(confirmLabel || 'Confirmer') + '</button></div>',
        { onClose: function () { if (!settled) { settled = true; resolve(false); } } });
      $$('[data-r]', m.root).forEach(function (b) {
        b.addEventListener('click', function () {
          settled = true;
          closeModal();
          resolve(b.getAttribute('data-r') === '1');
        });
      });
    });
  }

  function chooseDialog(title, message, choices) {
    return new Promise(function (resolve) {
      var settled = false;
      var m = openModal('<h3 class="modal-title">' + esc(title) + '</h3>' + (message ? '<p class="modal-text">' + esc(message) + '</p>' : '')
        + '<div class="choice-stack">' + choices.map(function (c, i) {
          return '<button class="btn ' + (c.danger ? 'btn-danger' : 'btn-ghost') + ' btn-block btn-sm" data-i="' + i + '">' + esc(c.label) + '</button>';
        }).join('') + '</div>', { onClose: function () { if (!settled) { settled = true; resolve(null); } } });
      $$('[data-i]', m.root).forEach(function (b) {
        b.addEventListener('click', function () {
          settled = true;
          closeModal();
          resolve(choices[Number(b.getAttribute('data-i'))].value);
        });
      });
    });
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      if (button._label == null) button._label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + (label ? ' ' + esc(label) : '');
    } else {
      button.disabled = false;
      if (button._label != null) { button.innerHTML = button._label; button._label = null; }
    }
  }

  async function uploadImage(bucket, path, file) {
    var res = await sb.storage.from(bucket).upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false });
    if (res.error) throw res.error;
    return path;
  }

  function publicPhotoUrl(path) {
    return sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }

  async function signedUrl(bucket, path, seconds) {
    if (!path) return null;
    var res = await sb.storage.from(bucket).createSignedUrl(path, seconds || 3600);
    return res.data ? res.data.signedUrl : null;
  }

  function fileExtension(file) {
    var type = String(file && file.type || '');
    if (type === 'image/png') return 'png';
    if (type === 'image/webp') return 'webp';
    if (type.indexOf('video/') === 0) return type === 'video/quicktime' ? 'mov' : 'mp4';
    return 'jpg';
  }

  function relativeTime(iso) {
    if (!iso) return '';
    var date = new Date(iso);
    var now = new Date();
    var sameDay = date.toDateString() === now.toDateString();
    if (sameDay) return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    var yesterday = new Date(now.getTime() - 86400000);
    if (date.toDateString() === yesterday.toDateString()) return 'Hier';
    if (now - date < 6 * 86400000) return date.toLocaleDateString('fr-FR', { weekday: 'long' });
    return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  }

  document.addEventListener('error', function (event) {
    var img = event.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.fallback) return;
    img.dataset.fallback = '1';
    img.src = placeholderPhoto(img.getAttribute('alt') || '');
  }, true);

  var PUBLIC_PROFILE_COLUMNS = 'id, name, age, gender, photos, bio, interests, target_gender, city, country, is_verified, is_kyc_verified, '
    + 'is_premium, is_vip, is_admin, is_invisible, boosted_until, suspended_at, relationship_goal, photo_review_status, '
    + 'onboarding_completed, likes_count, trial_started_at, last_active_at, created_at';

  window.Yamo = {
    sb: sb,
    cfg: CFG,
    api: api,
    errorCode: errorCode,
    toUserMessage: toUserMessage,
    esc: esc,
    $: $,
    $$: $$,
    fcfa: fcfa,
    formatDistance: formatDistance,
    photoOf: photoOf,
    placeholderPhoto: placeholderPhoto,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    confirmDialog: confirmDialog,
    chooseDialog: chooseDialog,
    setBusy: setBusy,
    uploadImage: uploadImage,
    publicPhotoUrl: publicPhotoUrl,
    signedUrl: signedUrl,
    fileExtension: fileExtension,
    relativeTime: relativeTime,
    PUBLIC_PROFILE_COLUMNS: PUBLIC_PROFILE_COLUMNS,
    icons: window.YAMO_ICONS || {},
  };
})();
