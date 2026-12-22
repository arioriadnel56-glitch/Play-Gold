import { base } from '../lib/base.js';
import { traiter, corps, cle, verifier, jeton, Erreur } from '../lib/outils.js';

export const POST = traiter(async requete => {
  const d = await corps(requete);
  const pseudo = String(d.pseudo ?? '').replace(/\s+/g, ' ').trim().normalize('NFC'), mdp = String(d.motdepasse ?? '').slice(0, 72);
  const db = await base();
  const j = (await db.query('SELECT id, pseudo, pilote, mot_de_passe, bloque_jusqu > now() AS bloque FROM joueurs WHERE cle = $1', [cle(pseudo)])).rows[0];
  const refus = new Erreur(401, 'Pseudo ou mot de passe incorrect.');
  if (!j) throw refus;
  /* 8 essais manqués : le compte attend 10 minutes */
  if (j.bloque) throw new Erreur(429, 'Trop d’essais. Réessaie dans 10 minutes.');
  if (!await verifier(mdp, j.mot_de_passe)) {
    await db.query(`UPDATE joueurs SET
      bloque_jusqu = CASE WHEN echecs >= 7 THEN now() + interval '10 minutes' END,
      echecs = CASE WHEN echecs >= 7 THEN 0 ELSE echecs + 1 END WHERE id = $1`, [j.id]);
    throw refus;
  }
  await db.query('UPDATE joueurs SET echecs = 0, bloque_jusqu = NULL WHERE id = $1', [j.id]);
  return { jeton: jeton(j.id), pseudo: j.pseudo, pilote: j.pilote };
});
