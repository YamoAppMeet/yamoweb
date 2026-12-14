# Yamo — Guide du site web

Le site **yamo.pro** est la version web de Yamo. Il utilise **la même base de données et la même API que l'application mobile** (projet Supabase `zmyulbdxbqcbzhrafwue`) : un membre a un seul compte, sur le site comme dans l'app.

## Les pages

| Page | Rôle |
|---|---|
| `index.html` | Présentation publique, tarifs, liens vers l'inscription |
| `auth.html` | Connexion et inscription (e-mail ou numéro de téléphone, avec mot de passe, sans SMS ; e-mail de secours pour les comptes téléphone), mot de passe oublié |
| `app.html` | Espace membre, aligné sur l'application : profil à compléter, découverte (glisser ou boutons, grille des profils suggérés), likes et Super Likes, messages (texte, photo, vidéo, « Lu »), communautés (membres, rôles, médias Premium), statuts (texte, photo, vidéo), notifications, profil (mode invisible, vérification d'identité, profils bloqués), Premium |
| `admin.html` | Espace administrateur, réservé aux comptes `is_admin`, au même niveau que l'admin de l'application : membres (recherche, réconciliation des profils), signalements, photos, vérifications d'identité, demandes RGPD, notifications (modèles, segments), journal d'audit (filtres) |
| `paiement-retour.html` | Page où Paystack renvoie après un paiement fait depuis l'application ; elle rouvre l'app |
| `cgu.html`, `confidentialite.html` | Textes légaux |

## Les fichiers

- `js/config.js` : adresse du projet Supabase et clé **publique** (elle peut être visible).
- `js/vendor/supabase.js` : bibliothèque Supabase (copie locale, version 2.105.4).
- `js/core.js` : connexion à Supabase, appels à l'API, messages d'erreur en français, fenêtres.
- `js/auth.js`, `js/app.js`, `js/admin.js` : logique des pages.
- `js/home.js` : animation de la page d'accueil.
- `css/style.css` (design d'origine), `css/web.css` (espace membre), `css/admin-web.css` (admin).

Le site ne contient aucune clé secrète. Les droits sont vérifiés par l'API et par la base : un membre ne peut ni se donner Premium, ni lire les données privées des autres, ni ouvrir l'admin.

## Règle d'alignement

Tout ce qu'un membre ou un admin peut faire dans l'application doit aussi être possible sur le site, et inversement. Seule exception voulue : les paiements se font uniquement sur le site.

## Paiements

Sur le site, les achats (Premium, boosts, Super Like, message direct) passent par **Paystack** : Mobile Money ou carte, en paiement unique, sans renouvellement automatique. Paystack renvoie ensuite le membre sur `app.html`, qui vérifie le paiement auprès de l'API. Le webhook Paystack active aussi l'achat si le membre ferme la page avant la fin.

## Hébergement

Le site est un dossier de fichiers statiques, hébergé sur Render (service `yamo-v2`, dépôt GitHub `YamoAppMeet/yamoweb`). Chaque fusion dans `main` est mise en ligne automatiquement.

Le fichier `sw.js` permet d'installer le site comme une application. Il sert toujours la dernière version en ligne et ne garde une copie que pour les coupures réseau.

## Réglages côté Supabase

Dans Supabase → Authentication → URL Configuration :
- **Site URL** : `https://yamo.pro`
- **Redirect URLs** : `https://yamo.pro/**` (liens de confirmation d'e-mail et de nouveau mot de passe)

## Tester en local

1. Dans le dépôt de l'application : `supabase start`, puis `supabase functions serve --env-file supabase/functions/integration.env`.
2. Dans ce dossier : `python3 -m http.server 8787`.
3. Dans la console du navigateur, sur `http://localhost:8787` :
   `localStorage.setItem('yamo_local_config', JSON.stringify({ SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_PUBLISHABLE_KEY: '<clé publishable locale>', API_BASE_URL: 'http://127.0.0.1:54321/functions/v1' }))`

Cette surcharge ne fonctionne que sur `localhost` : en ligne, le site utilise toujours le vrai projet.
