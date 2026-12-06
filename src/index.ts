export interface Env {
  DB: D1Database;
  ADMIN_KEY: string; // wrangler secret put ADMIN_KEY
}

const MAX_FALHAS = 3;
const CAMPOS_PUBLICOS =
  "id, nome, url, versao, categoria, idioma, fonte_oficial, licenca, status, ultima_checagem";

type AddonInput = {
  id: string; nome: string; url: string; versao?: string; categoria?: string;
  idioma?: string; fonte_oficial: string; licenca: string;
};

const json = (data: unknown, status = 200, extra: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extra },
  });

const erro = (status: number, mensagem: string) => json({ erro: mensagem }, status);

function igualConstante(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.length !== eb.length) return false;
  let diff = 0;
  for (let i = 0; i < ea.length; i++) diff |= ea[i] ^ eb[i];
  return diff === 0;
}

function autorizado(req: Request, env: Env): boolean {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\\s+/i, "");
  return !!env.ADMIN_KEY && igualConstante(token, env.ADMIN_KEY);
}

function validar(body: any): AddonInput | string {
  if (!body || typeof body !== "object") return "corpo inválido";
  const obrigatorios = ["id", "nome", "url", "fonte_oficial", "licenca"] as const;
  for (const c of obrigatorios) {
    if (typeof body[c] !== "string" || !body[c].trim()) return `campo obrigatório: ${c}`;
  }
  if (!/^[a-z0-9-]{2,64}$/.test(body.id)) return "id deve ser slug (a-z, 0-9, hífen)";
  try {
    if (new URL(body.url).protocol !== "https:") return "url deve ser https";
  } catch { return "url inválida"; }
  return body as AddonInput;
}

async function listar(url: URL, env: Env): Promise<Response> {
  const where = ["status = 'verificado'"];
  const args: string[] = [];
  const categoria = url.searchParams.get("categoria");
  const idioma = url.searchParams.get("idioma");
  if (categoria) { where.push("categoria = ?"); args.push(categoria); }
  if (idioma) { where.push("idioma = ?"); args.push(idioma); }
  const { results } = await env.DB
    .prepare(`SELECT ${CAMPOS_PUBLICOS} FROM addons WHERE ${where.join(" AND ")} ORDER BY nome`)
    .bind(...args).all();
  return json(results, 200, { "cache-control": "public, max-age=300" });
}

async function listarServicos(url: URL, env: Env): Promise<Response> {
  const region = url.searchParams.get("regiao") ?? "BR";
  const { results } = await env.DB
    .prepare(
      "SELECT id, nome, url, regiao, categoria, modo_integracao, nota_audio, status " +
      "FROM servicos WHERE status = 'ativo' AND (regiao = ? OR regiao = 'GLOBAL') ORDER BY nome",
    )
    .bind(region)
    .all();
  return json(results, 200, { "cache-control": "public, max-age=300" });
}

async function detalhe(id: string, env: Env): Promise<Response> {
  const row = await env.DB
    .prepare(`SELECT ${CAMPOS_PUBLICOS} FROM addons WHERE id = ? AND status = 'verificado'`)
    .bind(id).first();
  return row ? json(row, 200, { "cache-control": "public, max-age=300" }) : erro(404, "addon não encontrado");
}

async function admin(req: Request, url: URL, env: Env): Promise<Response> {
  if (!autorizado(req, env)) return erro(401, "não autorizado");
  const partes = url.pathname.split("/").filter(Boolean);

  if (req.method === "GET" && partes.length === 2) {
    const { results } = await env.DB.prepare("SELECT * FROM addons ORDER BY atualizado_em DESC").all();
    return json(results);
  }

  if (req.method === "POST" && partes.length === 2) {
    const v = validar(await req.json().catch(() => null));
    if (typeof v === "string") return erro(400, v);
    await env.DB.prepare(
      `INSERT INTO addons (id, nome, url, versao, categoria, idioma, fonte_oficial, licenca)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, url=excluded.url, versao=excluded.versao,
         categoria=excluded.categoria, idioma=excluded.idioma, fonte_oficial=excluded.fonte_oficial,
         licenca=excluded.licenca, status='pendente', falhas=0, atualizado_em=datetime('now')`,
    ).bind(v.id, v.nome, v.url, v.versao ?? "", v.categoria ?? "", v.idioma ?? "", v.fonte_oficial, v.licenca).run();
    return json({ ok: true, id: v.id, status: "pendente" }, 201);
  }

  if (req.method === "POST" && partes.length === 4) {
    const [, , id, acao] = partes;
    const novo = acao === "aprovar" ? "verificado" : acao === "suspender" ? "suspenso" : null;
    if (!novo) return erro(400, "ação inválida");
    const r = await env.DB
      .prepare("UPDATE addons SET status = ?, falhas = 0, atualizado_em = datetime('now') WHERE id = ?")
      .bind(novo, id).run();
    return r.meta.changes ? json({ ok: true, id, status: novo }) : erro(404, "addon não encontrado");
  }

  if (req.method === "DELETE" && partes.length === 3) {
    await env.DB.prepare("DELETE FROM addons WHERE id = ?").bind(partes[2]).run();
    return json({ ok: true });
  }

  return erro(404, "rota não encontrada");
}

async function checarAddons(env: Env): Promise<void> {
  const { results } = await env.DB
    .prepare("SELECT id, url, falhas FROM addons WHERE status = 'verificado'")
    .all<{ id: string; url: string; falhas: number }>();

  await Promise.allSettled(results.map(async (a) => {
    let ok = false;
    try {
      const r = await fetch(a.url, { signal: AbortSignal.timeout(8000), redirect: "follow" });
      ok = r.ok;
    } catch { ok = false; }

    const falhas = ok ? 0 : a.falhas + 1;
    const status = falhas >= MAX_FALHAS ? "suspenso" : "verificado";
    await env.DB
      .prepare("UPDATE addons SET falhas = ?, status = ?, ultima_checagem = datetime('now') WHERE id = ?")
      .bind(falhas, status, a.id).run();
  }));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith("/admin/")) return await admin(req, url, env);
      if (req.method === "GET" && url.pathname === "/addons") return await listar(url, env);
      if (req.method === "GET" && url.pathname === "/servicos") return await listarServicos(url, env);
      const m = url.pathname.match(/^\\/addons\\/([a-z0-9-]+)$/);
      if (req.method === "GET" && m) return await detalhe(m[1], env);
      if (req.method === "GET" && url.pathname === "/") {
        return json({ servico: "Diamond Plus Server", ok: true, rotas: ["/addons", "/servicos"] });
      }
      return erro(404, "rota não encontrada");
    } catch (e) {
      console.error(e);
      return erro(500, "erro interno");
    }
  },

  async scheduled(_evt: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(checarAddons(env));
  },
} satisfies ExportedHandler<Env>;
