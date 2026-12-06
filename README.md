# Diamond Plus Server (Cloudflare Workers + D1)

Servidor de metadados para addons verificados e diretório de serviços oficiais. Não hospeda nem retransmite vídeos.

## Deploy
    npm install
    npx wrangler d1 create diamond-plus      # copie o database_id para o wrangler.toml
    npm run db:remote                        # cria as tabelas e os serviços iniciais
    npx wrangler secret put ADMIN_KEY        # chave do painel admin
    npm run deploy

Para um banco já existente, aplique primeiro a migration:
    npx wrangler d1 execute diamond-plus --remote --file=migrations/0002_servicos.sql

## Rotas públicas
    GET /addons?categoria=&idioma=           # só addons com status = verificado
    GET /addons/:id
    GET /servicos?regiao=BR                  # diretório de serviços oficiais; não são fontes diretas do player

## Serviços oficiais cadastrados
- Pluto TV — https://pluto.tv/
- Plex — https://watch.plex.tv/pt-BR/on-demand
- Mercado Play — https://play.mercadolivre.com.br/

O endpoint /servicos informa o link oficial e avisa que áudio/legendas variam por título. A integração atual abre o serviço oficial; não extrai streams, não contorna autenticação/DRM e não garante faixa PT-BR.

## Rotas admin (Authorization: Bearer <ADMIN_KEY>)
    GET    /admin/addons                     # todos, qualquer status
    POST   /admin/addons                     # cadastra/atualiza (entra como "pendente")
    POST   /admin/addons/:id/aprovar         # pendente -> verificado
    POST   /admin/addons/:id/suspender
    DELETE /admin/addons/:id

Exemplo:
    curl -X POST https://SEU-WORKER.workers.dev/admin/addons \
      -H "Authorization: Bearer $ADMIN_KEY" -H "content-type: application/json" \
      -d '{"id":"exemplo","nome":"Exemplo","url":"https://addon.exemplo.com","categoria":"filmes","idioma":"pt-BR","fonte_oficial":"https://github.com/org/addon","licenca":"MIT"}'

## Verificação
- Todo addon novo entra "pendente" e só aparece no app depois de aprovado manualmente.
- Um cron a cada 6h testa cada addon verificado; após 3 falhas seguidas ele vira "suspenso".
- Exigimos fonte oficial e licença em todo cadastro.
- Serviços comerciais/AVOD são listados separadamente; não são tratados como addons nem como streams diretos.

## Autenticação (admin)
Token opaco (256 bits aleatórios em hex), sem dados dentro. O Worker compara o valor do header
`Authorization: Bearer <token>` com o secret `ADMIN_KEY`. Nunca commite a chave.
Rotas públicas não exigem token.
