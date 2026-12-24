# Mettre Turbo Lagon en ligne (Vercel + Neon)

## 1. La base de données (Neon)
1. Va sur https://neon.com, crée un compte, puis un projet. Région : **Francfort (eu-central-1)**, la même que
   le site (réglée dans `vercel.json`) : les courses en ligne sont alors plus réactives.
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

Les courses en ligne utilisent les liaisons WebSocket de Vercel, qui demandent **Fluid Compute**. Il est activé
par défaut sur les nouveaux projets ; sinon : Settings > Functions > Fluid Compute, puis redéploie.

## 4. Vérifier
Ouvre `https://TON-SITE.vercel.app/api/sante`.
- `{"ok":true}` : la base répond, tout est prêt.
- Un message d'erreur : relis les deux variables, corrige, puis **redéploie** (un changement de variable ne s'applique qu'au déploiement suivant).

Ensuite, ouvre le site, choisis un pseudo, ajoute un mot de passe dans ton profil : tes temps entrent au classement.

## Tester les courses en ligne
Sur un téléphone : **À plusieurs > En ligne, avec un code > Créer une salle**, puis **Inviter**.
Sur l'autre : ouvre le lien reçu. L'hôte lance la course.

## Installer le jeu (PWA)
Sur le site ouvert dans le téléphone, touche **Installer** (Android) ou, sur iPhone, **Partager > Sur l'écran
d'accueil** dans Safari. Une fois installé, le jeu se lance même sans connexion ; les temps faits hors ligne sont
envoyés au retour du réseau. Après une mise à jour du site, ferme puis rouvre le jeu.

## Ce que fait la version en ligne
- Solo, deux sur un téléphone, jusqu'à quatre sur un ordinateur, pilotes, pièges, cinq mers.
- Courses en ligne jusqu'à 4 joueurs avec un code de salle.
- Comptes par pseudo et mot de passe (le mot de passe n'est jamais stocké en clair), classement par mer et niveau.
- Seules les courses en solo et en ligne entrent au classement.
- Le temps est mesuré par le navigateur du joueur : une personne qui sait programmer peut tricher au classement.

## Essayer sur ton ordinateur
`npm install`, puis `npx vercel dev` avec un fichier `.env.local` contenant les deux variables.
