/* KAIRO — connexion par pseudo + mot de passe (fonction serveur Vercel).
   Les e-mails techniques des comptes ne sortent JAMAIS de ce fichier.
   Variable d'environnement obligatoire (Vercel > Settings > Environment Variables) :
     SUPABASE_SERVICE_ROLE_KEY  (clé secrète, côté serveur uniquement)
   Optionnelles : SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, KAIRO_AUTH_EMAIL_DOMAIN */
const crypto = require('crypto');

const URL_ = (process.env.SUPABASE_URL || 'https://uobbswdcwmhmorfxiwns.supabase.co').replace(/\/$/, '');
const PUB = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_2Y-6DAfdWnEBddIm5Sdbwg_jsDsHYrs';
const SVC = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const DOMAIN = process.env.KAIRO_AUTH_EMAIL_DOMAIN || 'kairo.invalid';
const PSEUDO_RE = /^[A-Za-z0-9_]{3,20}$/;

const svcHeaders = () => {
  const h = { apikey: SVC, 'Content-Type': 'application/json' };
  if (SVC.startsWith('eyJ')) h.Authorization = 'Bearer ' + SVC; // clé JWT historique ; les clés sb_secret_ vont seulement dans apikey
  return h;
};
const send = (res, code, obj) => { res.status(code).setHeader('Cache-Control', 'no-store'); res.json(obj); };

async function findProfile(lc) {
  const r = await fetch(`${URL_}/rest/v1/profiles?pseudo_lc=eq.${encodeURIComponent(lc)}&select=id&limit=1`, { headers: svcHeaders() });
  if (!r.ok) throw new Error('profiles ' + r.status);
  const rows = await r.json();
  return rows[0] ? rows[0].id : null;
}
async function passwordToken(email, password, ip) {
  const headers = { apikey: PUB, 'Content-Type': 'application/json' };
  if (ip) headers['X-Forwarded-For'] = ip;
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers, body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return null;
  return { access_token: j.access_token, refresh_token: j.refresh_token };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Méthode non autorisée.' });
  if (!SVC) return send(res, 500, { error: 'Serveur mal configuré (clé serveur absente).' });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return send(res, 400, { error: 'Requête invalide.' });

  const action = b.action, pseudo = typeof b.pseudo === 'string' ? b.pseudo.trim() : '', password = typeof b.password === 'string' ? b.password : '';
  if (!PSEUDO_RE.test(pseudo)) return send(res, 400, { error: 'Utilise 3 à 20 lettres, chiffres ou _.' });
  const lc = pseudo.toLowerCase();
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();

  try {
    if (action === 'signup') {
      if (password.length < 8 || password.length > 72) return send(res, 400, { error: 'Le mot de passe doit faire entre 8 et 72 caractères.' });
      if (await findProfile(lc)) return send(res, 409, { error: 'Ce pseudo est déjà pris.' });

      const email = `${crypto.randomUUID()}@${DOMAIN}`;
      const cr = await fetch(`${URL_}/auth/v1/admin/users`, {
        method: 'POST', headers: svcHeaders(),
        body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { pseudo, pseudo_lc: lc, username: pseudo, name: pseudo } })
      });
      const user = await cr.json().catch(() => ({}));
      if (!cr.ok || !user.id) { console.error('createUser', cr.status, JSON.stringify(user)); return send(res, 500, { error: 'Création du compte impossible.' }); }

      // Garantit la ligne profiles (le trigger handle_new_user a pu la créer déjà).
      const up = await fetch(`${URL_}/rest/v1/profiles?on_conflict=id`, {
        method: 'POST', headers: Object.assign(svcHeaders(), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ id: user.id, pseudo, pseudo_lc: lc })
      });
      if (!up.ok) {
        console.error('profile upsert', up.status, await up.text().catch(() => ''));
        await fetch(`${URL_}/auth/v1/admin/users/${user.id}`, { method: 'DELETE', headers: svcHeaders() }).catch(() => {});
        return send(res, 500, { error: 'Création du profil impossible.' });
      }
      const t = await passwordToken(email, password, ip);
      if (!t) return send(res, 500, { error: 'Compte créé, mais connexion impossible. Réessaie de te connecter.' });
      return send(res, 200, Object.assign({ user_id: user.id }, t));
    }

    if (action === 'login') {
      const bad = () => send(res, 401, { error: 'Pseudo ou mot de passe incorrect.' });
      if (!password) return bad();
      const id = await findProfile(lc);
      if (!id) return bad();
      const ur = await fetch(`${URL_}/auth/v1/admin/users/${id}`, { headers: svcHeaders() });
      const u = await ur.json().catch(() => ({}));
      if (!ur.ok || !u.email) return bad();
      const t = await passwordToken(u.email, password, ip);
      if (!t) return bad();
      return send(res, 200, Object.assign({ user_id: id }, t));
    }

    return send(res, 400, { error: 'Action inconnue.' });
  } catch (e) {
    console.error('auth api', e);
    return send(res, 500, { error: 'Erreur serveur, réessaie.' });
  }
};
