# Goal Live — espace super administrateur

Site statique publié sur GitHub Pages : https://tumia-dev.github.io/goal-live-admin/

- Connexion : Supabase Auth (e-mail + mot de passe), un seul compte autorisé.
- Ce dépôt est public : il ne contient **aucune clé secrète**. La clé `sb_publishable_…`
  est publique par nature ; les droits sont contrôlés par la base (RLS) et les Edge Functions.
- Ne jamais ajouter ici la clé `service_role` ni la clé privée Firebase.
- `js/supabase-2.121.0.js` : bibliothèque officielle, copiée ici (aucun serveur tiers).
