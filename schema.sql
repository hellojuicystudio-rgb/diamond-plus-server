CREATE TABLE IF NOT EXISTS addons (
  id              TEXT PRIMARY KEY,
  nome            TEXT NOT NULL,
  url             TEXT NOT NULL,
  versao          TEXT NOT NULL DEFAULT '',
  categoria       TEXT NOT NULL DEFAULT '',
  idioma          TEXT NOT NULL DEFAULT '',
  fonte_oficial   TEXT NOT NULL,
  licenca         TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pendente'
                  CHECK (status IN ('pendente', 'verificado', 'suspenso')),
  falhas          INTEGER NOT NULL DEFAULT 0,
  ultima_checagem TEXT,
  atualizado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_addons_filtro ON addons (status, categoria, idioma);
