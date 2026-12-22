import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const DUREE_SESSION = 90 * 24 * 3600; // secondes

export class Erreur extends Error {
  constructor(statut, message) { super(message); this.statut = statut; }
}

/* toutes les réponses sont en JSON ; les erreurs imprévues ne montrent aucun détail */
export const traiter = fn => async requete => {
  try {
    return Response.json(await fn(requete), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (!e.statut) console.error(e);
    return Response.json({ erreur: e.statut ? e.message : 'Erreur du serveur. Réessaie dans un instant.' }, { status: e.statut || 500 });
  }
};

export async function corps(requete) {
  const texte = await requete.text();
  if (texte.length > 2000) throw new Erreur(413, 'Demande trop grande.');
  try {
    const o = JSON.parse(texte);
    if (o && typeof o === 'object') return o;
  } catch (e) { /* message commun ci-dessous */ }
  throw new Erreur(400, 'Demande illisible.');
}

export const entier = (v, min, max, nom) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new Erreur(400, 'Valeur refusée : ' + nom + '.');
  return v;
};

export function pseudoValide(v) {
  const p = String(v ?? '').replace(/\s+/g, ' ').trim().normalize('NFC');
  if (p.length < 3 || p.length > 14 || !/^[\p{L}\p{M}\p{N} _.'’-]+$/u.test(p))
    throw new Erreur(400, 'Pseudo : 3 à 14 lettres, chiffres, espaces ou _ - .');
  return p;
}
/* « Sègbé » et « segbe » désignent le même compte */
export const cle = pseudo => pseudo.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export function motDePasseValide(v) {
  if (typeof v !== 'string' || v.length < 6 || v.length > 72) throw new Erreur(400, 'Le mot de passe doit faire de 6 à 72 caractères.');
  return v;
}

export async function hacher(motDePasse) {
  const sel = crypto.randomBytes(16);
  return sel.toString('hex') + ':' + (await scrypt(motDePasse, sel, 32)).toString('hex');
}
export async function verifier(motDePasse, empreinte) {
  const [sel, attendu] = empreinte.split(':');
  return crypto.timingSafeEqual(await scrypt(motDePasse, Buffer.from(sel, 'hex'), 32), Buffer.from(attendu, 'hex'));
}

function signer(texte) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) throw new Erreur(500, 'Le serveur n’est pas configuré (SESSION_SECRET, 16 caractères au moins).');
  return crypto.createHmac('sha256', secret).update(texte).digest('base64url');
}
export function jeton(id) {
  const charge = id + '.' + (Math.floor(Date.now() / 1000) + DUREE_SESSION);
  return charge + '.' + signer(charge);
}
export function joueurDe(requete) {
  const [id, fin, signature = ''] = (requete.headers.get('authorization') || '').replace(/^Bearer /, '').split('.');
  if (id && fin) {
    const a = Buffer.from(signature), b = Buffer.from(signer(id + '.' + fin));
    if (a.length === b.length && crypto.timingSafeEqual(a, b) && Number(fin) > Date.now() / 1000) return Number(id);
  }
  throw new Erreur(401, 'Ta session a expiré. Reconnecte-toi.');
}
