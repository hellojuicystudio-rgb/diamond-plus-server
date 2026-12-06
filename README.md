# Diamond Plus Server (Cloudflare Workers + D1)

Catálogo de addons de streaming verificados. Guarda só metadados e links.

## Deploy
    npm install
    npx wrangler d1 create diamond-plus      # copie o database_id para o wrangler.toml
    npm run db:remote                        # cria a tabela
    npx wrangler secret put ADMIN_KEY        # chave do painel admin
    npm run deploy

## Rotas públicas (usadas pelo app)
    GET /addons?categoria=&idioma=           # só status = verificado
    GET /addons/:id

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
- Todo cadastro entra "pendente" e só aparece no app depois de aprovado manualmente.
- Um cron a cada 6h testa cada addon verificado; após 3 falhas seguidas ele vira "suspenso".
- Exigimos fonte_oficial e licenca em todo cadastro.

## Autenticação (admin)
Token opaco (256 bits aleatórios em hex), sem dados dentro. O Worker compara o valor do header
`Authorization: Bearer <token>` com o secret `ADMIN_KEY`. Nunca commite a chave.
Rotas públicas (`GET /addons`) não exigem token.
