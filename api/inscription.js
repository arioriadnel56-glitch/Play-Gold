import { base } from '../lib/base.js';
import { traiter, corps, entier, pseudoValide, motDePasseValide, cle, hacher, jeton, Erreur } from '../lib/outils.js';

export const POST = traiter(async requete => {
  const d = await corps(requete);
  const pseudo = pseudoValide(d.pseudo), mdp = motDePasseValide(d.motdepasse), pilote = entier(d.pilote, 0, 5, 'pilote');
  const db = await base();
  jeton(0); // vérifie la configuration avant de créer le compte
  const r = await db.query(
    'INSERT INTO joueurs (pseudo, cle, mot_de_passe, pilote) VALUES ($1, $2, $3, $4) ON CONFLICT (cle) DO NOTHING RETURNING id',
    [pseudo, cle(pseudo), await hacher(mdp), pilote]);
  if (!r.rows.length) throw new Erreur(409, 'Ce pseudo est déjà pris. S’il est à toi, touche « Me connecter ».');
  return { jeton: jeton(r.rows[0].id), pseudo, pilote };
});
