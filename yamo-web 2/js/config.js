/* Configuration du site Yamo : même projet Supabase que l'application mobile.
   La clé ci-dessous est la clé publique (publishable) : elle peut être visible. */
window.YAMO_CONFIG = {
  SUPABASE_URL: 'https://zmyulbdxbqcbzhrafwue.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_62-f8aopX0Gzkp0Q8OZgFw_jTFhOH3b',
  API_BASE_URL: 'https://zmyulbdxbqcbzhrafwue.supabase.co/functions/v1',
  TERMS_URL: 'cgu.html',
  PRIVACY_URL: 'confidentialite.html',
  CONTACT_EMAIL: 'confidentialite@yamo.pro',
  LEGAL_TERMS_VERSION: '2026-12-12',
  PHONE_AUTH_ENABLED: false,
};

(function () {
  if (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  try {
    var local = JSON.parse(localStorage.getItem('yamo_local_config') || 'null');
    if (local && typeof local === 'object') Object.assign(window.YAMO_CONFIG, local);
  } catch (e) {}
})();
