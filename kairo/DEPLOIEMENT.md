# Déployer KAIRO (Vercel + Supabase)

## Fichiers à envoyer sur GitHub (dépôt bluedu30-rgb/kairo-app)
- `kairo/index.html` (remplace l'ancien)
- `kairo/config.js` (nouveau — config PUBLIQUE : URL + clé `sb_publishable_`)
- `api/auth.js` (nouveau — à la RACINE du dépôt, à côté du dossier `kairo/`)

## Vercel
1. Settings > Environment Variables : ajoute `SUPABASE_SERVICE_ROLE_KEY` = ta clé secrète Supabase (Settings > API Keys). Jamais dans GitHub ni dans le HTML.
2. Redéploie. Si ton "Root Directory" Vercel est `kairo`, déplace `api/` dans `kairo/api/`.
3. Supabase > Authentication > Providers > Email : laisse activé. Pas besoin de confirmation e-mail (les comptes sont créés par le serveur).

## Test de bout en bout (5 min)
1. Ouvre l'URL, "Créer un compte" (pseudo + mot de passe 8+ caractères).
2. Ajoute une tâche, une habitude, un bilan, une note de journal, une photo.
3. Déconnecte-toi, reconnecte-toi (autre navigateur aussi) : tout doit être là.
4. Crée un 2e compte : il ne voit rien du 1er.
Si l'inscription affiche "Création du compte impossible", regarde Vercel > Logs (fonction `api/auth`) et envoie-moi le message.
