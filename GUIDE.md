# Mettre Turbo Lagon en ligne (Vercel + Neon)

## 1. La base de données (Neon)
1. Va sur https://neon.com, crée un compte, puis un projet (choisis une région proche de tes joueurs, par exemple en Europe).
2. Sur la page du projet, ouvre **Connect** et copie la chaîne de connexion (elle commence par `postgresql://`), avec l'option « Connection pooling » activée.

Tu n'as aucune table à créer : le jeu les crée au premier appel.

## 2. Le code sur GitHub
Crée un dépôt, puis envoie-y **le contenu de ce dossier** (`package.json` doit être à la racine).
N'envoie jamais de fichier `.env` avec tes vrais mots de passe.

## 3. Le site sur Vercel
1. Sur https://vercel.com : **Add New > Project**, choisis ton dépôt. Framework : **Other**. Ne change rien d'autre.
2. Avant de déployer, ouvre **Environment Variables** et ajoute :
   - `DATABASE_URL` : la chaîne copiée chez Neon ;
   - `SESSION_SECRET` : une longue suite de caractères au hasard (32 ou plus).
3. **Deploy**.

## 4. Vérifier
Ouvre `https://TON-SITE.vercel.app/api/sante`.
- `{"ok":true}` : la base répond, tout est prêt.
- Un message d'erreur : relis les deux variables, corrige, puis **redéploie** (un changement de variable ne s'applique qu'au déploiement suivant).

Ensuite, ouvre le site, choisis un pseudo, ajoute un mot de passe dans ton profil : tes temps entrent au classement.

## Ce que fait la version en ligne
- Course en solo ou à 2, 3, 4 sur le même écran, pilotes, pièges.
- Comptes par pseudo et mot de passe (le mot de passe n'est jamais stocké en clair), classement par niveau.
- Seules les courses en solo entrent au classement.
- Il n'y a **pas** de course en ligne entre appareils éloignés. Pour jouer chacun sur son téléphone : l'application Android (Bluetooth) ou `serveur.js` en Wi-Fi.
- Le temps est mesuré par le navigateur du joueur : une personne qui sait programmer peut tricher au classement.

## Essayer sur ton ordinateur
`npm install`, puis `npx vercel dev` avec un fichier `.env.local` contenant les deux variables.
