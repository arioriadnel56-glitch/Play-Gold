import { base } from '../lib/base.js';
import { traiter, entier } from '../lib/outils.js';

/* les 20 meilleurs joueurs d'un niveau, chacun avec son meilleur temps */
export const GET = traiter(async requete => {
  const niveau = entier(Number(new URL(requete.url, 'http://x').searchParams.get('niveau') ?? 1), 0, 2, 'niveau');
  const db = await base();
  const r = await db.query(
    `SELECT j.pseudo, c.pilote, c.temps_ms AS temps FROM (
       SELECT DISTINCT ON (joueur_id) joueur_id, pilote, temps_ms, cree_le FROM courses
       WHERE niveau = $1 ORDER BY joueur_id, temps_ms, cree_le
     ) c JOIN joueurs j ON j.id = c.joueur_id ORDER BY c.temps_ms, c.cree_le LIMIT 20`, [niveau]);
  return { temps: r.rows };
});
