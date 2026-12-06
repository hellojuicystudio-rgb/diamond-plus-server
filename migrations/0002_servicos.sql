CREATE TABLE IF NOT EXISTS servicos (
  id              TEXT PRIMARY KEY,
  nome            TEXT NOT NULL,
  url             TEXT NOT NULL,
  regiao          TEXT NOT NULL DEFAULT 'BR',
  categoria       TEXT NOT NULL DEFAULT 'streaming-gratuito',
  modo_integracao TEXT NOT NULL DEFAULT 'abrir-servico-oficial',
  nota_audio      TEXT NOT NULL DEFAULT 'O idioma e as faixas de áudio variam por título.',
  status          TEXT NOT NULL DEFAULT 'ativo'
                  CHECK (status IN ('ativo', 'inativo')),
  atualizado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO servicos (id, nome, url, regiao, nota_audio) VALUES
  ('pluto-tv', 'Pluto TV', 'https://pluto.tv/', 'BR',
   'Áudio e legendas variam por título; confirmar na ficha e no player oficial.'),
  ('plex', 'Plex', 'https://watch.plex.tv/pt-BR/on-demand', 'BR',
   'O catálogo e os idiomas variam por país e título; confirmar no player oficial.'),
  ('mercado-play', 'Mercado Play', 'https://play.mercadolivre.com.br/', 'BR',
   'Áudio e legendas variam por título; confirmar na ficha e no player oficial.')
ON CONFLICT(id) DO UPDATE SET
  nome=excluded.nome, url=excluded.url, regiao=excluded.regiao,
  nota_audio=excluded.nota_audio, status='ativo', atualizado_em=datetime('now');
