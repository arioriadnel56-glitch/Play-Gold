import { base } from '../lib/base.js';
import { traiter, jeton } from '../lib/outils.js';

/* à ouvrir après le déploiement : {"ok":true} veut dire que la base et le secret sont en place */
export const GET = traiter(async () => {
  await (await base()).query('SELECT 1');
  jeton(0);
  return { ok: true };
});
