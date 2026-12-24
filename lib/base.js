import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';
import { Erreur } from './outils.js';
import SCHEMA from './schema.js';

let reserve, pret;

/* renvoie la connexion à Neon, en créant les tables au premier appel */
export async function base() {
  if (!reserve) {
    if (!process.env.DATABASE_URL) throw new Erreur(500, 'La base de données n’est pas configurée (DATABASE_URL).');
    reserve = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    reserve.on('error', e => console.error(e)); // une connexion au repos coupée ne doit pas arrêter le serveur
    attachDatabasePool(reserve);
  }
  /* deux créations simultanées peuvent se gêner : on réessaie une fois */
  pret ||= reserve.query(SCHEMA).catch(() => reserve.query(SCHEMA)).catch(e => { pret = null; throw e; });
  await pret;
  return reserve;
}
