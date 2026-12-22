/* Tables du jeu, créées au premier appel. construire.py en tire schema.sql. */
export default `-- Turbo Lagon : les tables sont créées automatiquement au premier appel.
-- Ce fichier sert de référence, ou pour les créer à la main dans l'éditeur SQL de Neon.
CREATE TABLE IF NOT EXISTS joueurs (
  id           SERIAL PRIMARY KEY,
  pseudo       TEXT NOT NULL,
  cle          TEXT NOT NULL UNIQUE,      -- pseudo sans accents ni majuscules
  mot_de_passe TEXT NOT NULL,             -- empreinte scrypt, jamais le mot de passe
  pilote       SMALLINT NOT NULL DEFAULT 0,
  echecs       SMALLINT NOT NULL DEFAULT 0,
  bloque_jusqu TIMESTAMPTZ,
  cree_le      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS courses (
  id        BIGSERIAL PRIMARY KEY,
  joueur_id INTEGER NOT NULL REFERENCES joueurs(id) ON DELETE CASCADE,
  temps_ms  INTEGER NOT NULL,
  niveau    SMALLINT NOT NULL,
  pilote    SMALLINT NOT NULL,
  place     SMALLINT NOT NULL,
  pieges    SMALLINT NOT NULL DEFAULT 0,
  cree_le   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS courses_niveau_temps ON courses (niveau, temps_ms);
CREATE INDEX IF NOT EXISTS courses_joueur ON courses (joueur_id, niveau, temps_ms);
`;
