import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';
import { WebSocketServer } from 'ws';
import { base } from '../lib/base.js';

/* Les courses en ligne. Chaque téléphone ouvre une liaison WebSocket et le serveur relaie les messages.
   Vercel peut faire tourner plusieurs copies de cette fonction à la fois : la liste des joueurs d'une salle
   est donc gardée dans Neon (table salons), et les messages passent d'une copie à l'autre par LISTEN / NOTIFY. */

const INSTANCE = crypto.randomBytes(6).toString('hex');
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans I, O, 0 ni 1, faciles à confondre
const ABSENT = 12000; // une place sans signe de vie depuis ce délai est libérée
const POUR_TOUS = new Set(['profil', 'etat', 'pose', 'touche', 'piege', 'bidon', 'pause']);
const POUR_HOTE = new Set(['mer', 'salon', 'depart']);
const salles = new Map(); // code -> { membres, liste, file, envoi } pour les joueurs reliés à cette copie

const envoyer = (l, texte) => { if (l.ws.readyState === 1) l.ws.send(texte); };
const numeros = liste => Object.keys(liste).map(Number).sort();
const hasard = () => crypto.randomBytes(9).toString('base64url');
const elaguer = (places, t) => { for (const [id, p] of Object.entries(places)) if (t - p.v > ABSENT) delete places[id]; };

/* modifie les places d'une salle sous verrou ; renvoie null si la salle n'existe pas */
async function modifier(code, fn) {
  const db = await base(), client = await db.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(
      'SELECT places, (extract(epoch FROM clock_timestamp()) * 1000)::bigint AS t FROM salons WHERE code = $1 FOR UPDATE', [code]);
    if (!r.rowCount) { await client.query('ROLLBACK'); return null; }
    const places = r.rows[0].places;
    fn(places, Number(r.rows[0].t));
    await client.query('UPDATE salons SET places = $2, maj_le = now() WHERE code = $1', [code, JSON.stringify(places)]);
    await client.query('COMMIT');
    return places;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/* ---------- entre les copies du serveur ---------- */
let ecoute = null; // promesse de la connexion réservée à LISTEN (directe : le « pooler » de Neon ne la permet pas)
function ecouteur() {
  if (ecoute) return ecoute;
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL.replace('-pooler.', '.'),
  });
  const promesse = client.connect().then(() => client);
  const tombe = () => {
    if (ecoute !== promesse) return;
    ecoute = null;
    setTimeout(() => { for (const code of salles.keys()) ecouter(code).catch(console.error); }, 1000);
  };
  client.on('notification', avis);
  client.on('error', tombe);
  client.on('end', tombe);
  promesse.catch(tombe);
  return (ecoute = promesse);
}
const ecouter = async code => (await ecouteur()).query(`LISTEN "s_${code}"`);

function avis({ channel, payload }) {
  const code = channel.slice(2), salle = salles.get(code);
  if (!salle) return;
  const o = JSON.parse(payload);
  if (o.i === INSTANCE) return;
  if (o.maj) return void rafraichir(code).catch(console.error);
  for (const m of o.m) { const t = JSON.stringify(m); for (const l of salle.membres.values()) envoyer(l, t); }
}

/* prévient les autres copies qu'un joueur est arrivé ou parti */
async function prevenir(code) {
  await (await base()).query('SELECT pg_notify($1, $2)', ['s_' + code, JSON.stringify({ i: INSTANCE, maj: 1 })]);
}

/* transmet aux joueurs reliés ailleurs ; si l'envoi précédent dure, seul le dernier état de chaque joueur est gardé */
function publier(code, salle, message) {
  if (!Object.values(salle.liste).some(p => p.i !== INSTANCE)) return;
  if (message.etat) {
    const i = salle.file.findIndex(x => x.etat && x.de === message.de);
    if (i >= 0) salle.file.splice(i, 1);
  }
  salle.file.push(message);
  vider(code, salle);
}
async function vider(code, salle) {
  if (salle.envoi) return;
  salle.envoi = true;
  try {
    const db = await base();
    while (salle.file.length) {
      const lot = [];
      for (let taille = 60; salle.file.length && taille + Buffer.byteLength(salle.file[0].brut) < 7800;) {
        const { brut } = salle.file.shift();
        lot.push(brut);
        taille += Buffer.byteLength(brut) + 1;
      }
      await db.query('SELECT pg_notify($1, $2)', ['s_' + code, `{"i":"${INSTANCE}","m":[${lot.join(',')}]}`]);
    }
  } catch (e) {
    console.error(e);
    salle.file.length = 0;
  } finally {
    salle.envoi = false;
  }
}

/* ---------- la salle vue par cette copie ---------- */
function appliquer(code, liste) {
  const salle = salles.get(code);
  if (!salle) return;
  const avant = numeros(salle.liste).join();
  salle.liste = liste;
  /* une place reprise par une autre liaison : l'ancienne est fermée */
  for (const [id, l] of salle.membres) if (liste[id]?.c !== l.cid) { salle.membres.delete(id); l.ws.close(4001, 'remplacee'); }
  if (numeros(liste).join() !== avant)
    for (const [id, l] of salle.membres) envoyer(l, JSON.stringify({ t: 'salle', toi: id, joueurs: numeros(liste), code, place: l.secret }));
}
async function rafraichir(code) {
  const r = await (await base()).query('SELECT places FROM salons WHERE code = $1', [code]);
  appliquer(code, r.rows[0]?.places || {});
  oublierSiVide(code);
}
function oublierSiVide(code) {
  const salle = salles.get(code);
  if (!salle || salle.membres.size) return;
  salles.delete(code);
  ecoute?.then(c => c.query(`UNLISTEN "s_${code}"`)).catch(() => {});
}

let battement = null;
async function battre() {
  for (const [code, salle] of salles) {
    for (const l of salle.membres.values()) {
      if (!l.vivant) l.ws.terminate(); // aucune réponse depuis le battement précédent
      else { l.vivant = false; l.ws.ping(); }
    }
    try {
      let avant = '';
      const liste = await modifier(code, (places, t) => {
        avant = numeros(places).join();
        for (const [id, l] of salle.membres) if (places[id]?.c === l.cid) places[id].v = t;
        elaguer(places, t);
      });
      appliquer(code, liste || {});
      if (liste && numeros(liste).join() !== avant) await prevenir(code);
      oublierSiVide(code);
    } catch (e) { console.error(e); }
  }
  if (!salles.size) {
    clearInterval(battement);
    battement = null;
    const fin = ecoute;
    ecoute = null;
    fin?.then(c => c.end()).catch(() => {});
  }
}

/* ---------- arrivées, départs, messages ---------- */
function refuser(ws, motif) {
  if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'refus', motif }));
  ws.close(4002, motif);
  return null;
}

async function entrer(ws, m) {
  const db = await base();
  let code = String(m.code || '').toUpperCase();
  if (code && !/^[A-Z2-9]{4}$/.test(code)) return refuser(ws, 'absente');
  if (!code) {
    await db.query("DELETE FROM salons WHERE maj_le < now() - interval '1 hour'");
    for (let essai = 0; essai < 6 && !code; essai++) {
      const tirage = Array.from({ length: 4 }, () => LETTRES[crypto.randomInt(LETTRES.length)]).join('');
      const r = await db.query('INSERT INTO salons (code) VALUES ($1) ON CONFLICT DO NOTHING RETURNING code', [tirage]);
      if (r.rowCount) code = tirage;
    }
    if (!code) return refuser(ws, 'erreur');
  }
  await ecouter(code);
  const cid = hasard();
  let id, secret, nouveau = true;
  const liste = await modifier(code, (places, t) => {
    elaguer(places, t);
    /* un joueur qui revient (coupure, renouvellement de la liaison) reprend sa place avec son jeton de place */
    const ancienne = m.place && Object.keys(places).find(k => places[k].s === m.place);
    if (ancienne) { id = Number(ancienne); secret = m.place; nouveau = false; }
    else {
      /* sa place d'avant si elle est libre, sinon après les autres : un nouveau venu ne devient pas l'hôte */
      const suivante = Math.max(-1, ...Object.keys(places).map(Number)) + 1;
      id = [m.toi, suivante, 0, 1, 2, 3].find(k => Number.isInteger(k) && k >= 0 && k < 4 && !places[k]);
      if (id === undefined) return;
      secret = hasard();
    }
    places[id] = { i: INSTANCE, c: cid, s: secret, v: t };
  });
  if (!liste) return refuser(ws, 'absente');
  if (id === undefined) return refuser(ws, 'complet');
  await ecouter(code); // au cas où la salle aurait été oubliée pendant l'entrée
  if (ws.readyState !== 1) { // parti entre-temps : la place expire toute seule
    await modifier(code, (places, t) => { if (places[id]?.c === cid) places[id].v = t - (ABSENT - 4000); });
    return null;
  }
  if (!salles.has(code)) salles.set(code, { membres: new Map(), liste: {}, file: [], envoi: false });
  appliquer(code, liste);
  const l = { ws, code, id, cid, secret, vivant: true };
  salles.get(code).membres.set(id, l);
  battement ||= setInterval(battre, 4000);
  envoyer(l, JSON.stringify({ t: 'salle', toi: id, joueurs: numeros(liste), code, place: secret, nouveau }));
  await prevenir(code);
  return l;
}

/* franc : le joueur a touché « Quitter ». Sinon on garde sa place quelques secondes, le temps qu'il revienne. */
async function lacher(l, franc) {
  const salle = salles.get(l.code);
  if (!salle || salle.membres.get(l.id) !== l) return;
  salle.membres.delete(l.id);
  const liste = await modifier(l.code, (places, t) => {
    if (places[l.id]?.c !== l.cid) return;
    if (franc) delete places[l.id]; else places[l.id].v = t - (ABSENT - 4000);
  });
  if (liste) {
    appliquer(l.code, liste);
    if (franc) await prevenir(l.code);
  }
  oublierSiVide(l.code);
}

function relayer(l, m) {
  const salle = salles.get(l.code);
  if (!salle || salle.membres.get(l.id) !== l) return;
  if (POUR_HOTE.has(m.t)) { if (l.id !== numeros(salle.liste)[0]) return; }
  else if (!POUR_TOUS.has(m.t)) return;
  if (m.t === 'profil') m.k = l.id;
  if (m.t === 'depart') m.joueurs = numeros(salle.liste);
  const brut = JSON.stringify(m);
  for (const [id, autre] of salle.membres) if (id !== l.id || m.t === 'depart') envoyer(autre, brut);
  publier(l.code, salle, { de: l.id, etat: m.t === 'etat', brut });
}

const serveur = http.createServer((requete, reponse) => {
  reponse.writeHead(426, { 'Content-Type': 'application/json; charset=utf-8' });
  reponse.end('{"erreur":"Cette adresse attend une liaison WebSocket."}');
});
const wss = new WebSocketServer({ server: serveur, maxPayload: 4096 });

wss.on('connection', ws => {
  let l = null, entree = false, compte = 0, depuis = 0;
  const delai = setTimeout(() => ws.close(4000), 8000);
  ws.on('error', () => {});
  ws.on('pong', () => { if (l) l.vivant = true; });
  ws.on('message', async (donnees, binaire) => {
    const t = Date.now();
    if (t - depuis > 1000) { depuis = t; compte = 0; }
    if (binaire || ++compte > 90) return;
    let m;
    try { m = JSON.parse(donnees); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (l) l.vivant = true;
    try {
      if (m.t === 'ping') ws.send(JSON.stringify({ t: 'pong', n: Number(m.n) || 0 }));
      else if (m.t === 'entrer') {
        if (entree) return;
        entree = true;
        clearTimeout(delai);
        l = await entrer(ws, m);
      } else if (!l) return;
      else if (m.t === 'quitter') { await lacher(l, true); ws.close(1000); }
      else relayer(l, m);
    } catch (e) {
      console.error(e);
      if (m.t === 'entrer') refuser(ws, 'erreur');
    }
  });
  ws.on('close', () => {
    clearTimeout(delai);
    if (l) lacher(l, false).catch(console.error);
  });
});

export default serveur;
