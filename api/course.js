import { base } from '../lib/base.js';
import { traiter, corps, entier, joueurDe, Erreur } from '../lib/outils.js';

/* Trois tours à la vitesse maximale : rien de plus court n'est accepté, selon la mer.
   Le temps vient du navigateur du joueur, une personne qui bricole le jeu peut donc encore tricher. */
const MINIMUM = [52000, 52000, 60000, 63000, 55000]; // millisecondes, une valeur par mer

export const POST = traiter(async requete => {
  const id = joueurDe(requete), d = await corps(requete);
  const mer = entier(d.mer ?? 0, 0, MINIMUM.length - 1, 'mer');
  const temps = entier(d.temps, MINIMUM[mer], 3600000, 'temps'), niveau = entier(d.niveau, 0, 2, 'niveau'),
    pilote = entier(d.pilote, 0, 5, 'pilote'), place = entier(d.place, 1, 4, 'place'), pieges = entier(d.pieges, 0, 999, 'pièges');
  const db = await base();
  /* une course dure plus de 50 s : pas deux envois coup sur coup */
  const r = await db.query(
    `INSERT INTO courses (joueur_id, temps_ms, niveau, pilote, place, pieges, mer)
     SELECT id, $2, $3, $4, $5, $6, $7 FROM joueurs WHERE id = $1
       AND NOT EXISTS (SELECT 1 FROM courses WHERE joueur_id = $1 AND cree_le > now() - interval '40 seconds')
     RETURNING id`, [id, temps, niveau, pilote, place, pieges, mer]);
  if (!r.rowCount) throw new Erreur(429, 'Temps non enregistré : envois trop rapprochés.');
  await db.query('UPDATE joueurs SET pilote = $2 WHERE id = $1', [id, pilote]);
  const avant = (await db.query('SELECT min(temps_ms) AS t FROM courses WHERE joueur_id = $1 AND niveau = $2 AND mer = $3 AND id <> $4', [id, niveau, mer, r.rows[0].id])).rows[0].t;
  const meilleur = avant === null ? temps : Math.min(avant, temps);
  const rang = (await db.query(
    'SELECT count(DISTINCT joueur_id)::int + 1 AS n FROM courses WHERE niveau = $1 AND temps_ms < $2 AND joueur_id <> $3 AND mer = $4',
    [niveau, meilleur, id, mer])).rows[0].n;
  return { record: avant === null || temps < avant, meilleur, rang };
});
