/**
 * notes-sync-auto — cópia automática das notas para o repositório do cofre.
 *
 * O texto das notas já fica salvo no banco a cada edição. Esta função só
 * faz a CÓPIA DE SEGURANÇA no GitHub, que antes dependia do botão de
 * sincronizar em cada nota (selo "pendente"). O Gabriel pediu (18/12/2026)
 * para não ter que salvar nada à mão: o pg_cron chama esta função a cada
 * 5 minutos, e só quando existe nota pendente parada há mais de 2 minutos
 * (para não gravar um commit a cada letra enquanto ele escreve).
 *
 * Também cuida de quem mudou de pasta ou de título: grava no caminho novo e
 * apaga o arquivo antigo (o histórico do Git guarda a versão antiga).
 *
 * Serialização: cópia de notes-sync/index.ts, que por sua vez copia
 * src/features/notes/markdown.ts. As regras têm que andar juntas.
 *
 * Chamada só pelo cron: confere a chave contra o secret `cron_function_key`
 * do Vault (rpc notas_chave_cron_ok, que só o service_role executa).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { dump } from "https://esm.sh/js-yaml@4.1.0";

const GITHUB = "https://api.github.com";
const NS = "porceli";
const LOTE = 15;
const PROIBIDOS = /[*"\\/<>:|?#^[\]]/g;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function tituloParaArquivo(titulo: string): string {
  const limpo = titulo.replace(PROIBIDOS, "").replace(/\s+/g, " ").trim();
  return (limpo.replace(/\.+$/, "") || "Sem título").slice(0, 120);
}

function caminhoNoCofre(n: { title: string; folder: string }): string {
  const pasta = (n.folder ?? "")
    .split("/")
    .map((p) => p.replace(PROIBIDOS, "").trim())
    .filter(Boolean)
    .join("/");
  const arquivo = `${tituloParaArquivo(n.title)}.md`;
  return pasta ? `${pasta}/${arquivo}` : arquivo;
}

// deno-lint-ignore no-explicit-any
function toMarkdown(n: any): string {
  const fm: Record<string, unknown> = { ...(n.extra_frontmatter ?? {}) };
  if (n.tags?.length) fm.tags = [...n.tags];
  else delete fm.tags;
  const meu: Record<string, unknown> = { id: n.id };
  if (n.client_id) meu.client = n.client_id;
  if (n.lead_id) meu.lead = n.lead_id;
  if (n.created_at) meu.created = n.created_at;
  if (n.updated_at) meu.updated = n.updated_at;
  fm[NS] = meu;
  const yaml = String(dump(fm, { lineWidth: -1, noRefs: true, sortKeys: false })).trimEnd();
  return `---\n${yaml}\n---\n\n${String(n.body ?? "").trimEnd()}\n`;
}

function paraBase64(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

Deno.serve(async (req) => {
  const token = Deno.env.get("NOTES_GITHUB_TOKEN");
  const repo = Deno.env.get("NOTES_GITHUB_REPO");
  const branch = Deno.env.get("NOTES_GITHUB_BRANCH") ?? "main";
  if (!token || !repo) return json({ ok: false, error: "NOTES_GITHUB_TOKEN/REPO não configurados" }, 500);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const chave = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: ok } = await db.rpc("notas_chave_cron_ok", { k: chave });
  if (!ok) return json({ ok: false, error: "não autorizado" }, 401);

  const gh = (caminho: string, init: RequestInit = {}, query = "") =>
    fetch(`${GITHUB}/repos/${repo}/contents/${encodeURI(caminho)}${query}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    });

  const shaAtual = async (caminho: string): Promise<string | null> => {
    const r = await gh(caminho, {}, `?ref=${branch}`);
    if (!r.ok) return null;
    return (await r.json()).sha ?? null;
  };

  // Comparar duas colunas (updated_at > synced_at) não dá pelo PostgREST:
  // a rpc devolve os ids das pendentes paradas há mais de 2 minutos.
  const { data: ids, error: e0 } = await db.rpc("notas_pendentes_backup", { lim: LOTE });
  if (e0) return json({ ok: false, error: e0.message }, 500);
  const lista = (ids ?? []).map((r: { id: string }) => r.id);
  if (!lista.length) return json({ ok: true, copiadas: 0, falhas: [] });
  const { data: notas, error } = await db.from("notes").select("*").in("id", lista).order("updated_at");
  if (error) return json({ ok: false, error: error.message }, 500);
  const pendentes = notas ?? [];

  const feitas: string[] = [];
  const falhas: { titulo: string; erro: string }[] = [];

  for (const n of pendentes) {
    try {
      const caminho = caminhoNoCofre(n);
      const antigo: string | null = n.vault_path;
      const mudou = antigo !== caminho;

      if (mudou) {
        const { data: outra } = await db
          .from("notes").select("id").eq("user_id", n.user_id).eq("vault_path", caminho).neq("id", n.id).maybeSingle();
        if (outra) throw new Error(`outra nota já usa o arquivo ${caminho}`);
      }

      const corpo = { message: `notas: ${n.title}`, content: paraBase64(toMarkdown(n)), branch };
      let sha = !mudou && n.git_sha ? n.git_sha : await shaAtual(caminho);
      let put = await gh(caminho, { method: "PUT", body: JSON.stringify({ ...corpo, ...(sha ? { sha } : {}) }) });
      if (!put.ok && (put.status === 409 || put.status === 422)) {
        sha = await shaAtual(caminho);
        put = await gh(caminho, { method: "PUT", body: JSON.stringify({ ...corpo, ...(sha ? { sha } : {}) }) });
      }
      if (!put.ok) throw new Error(`GitHub ${put.status}: ${(await put.text()).slice(0, 200)}`);
      const novoSha = (await put.json())?.content?.sha ?? null;

      const { error: e2 } = await db
        .from("notes")
        .update({ vault_path: caminho, git_sha: novoSha, synced_at: new Date().toISOString() })
        .eq("id", n.id);
      if (e2) throw new Error(e2.message);

      // Só apaga o arquivo antigo se nenhuma outra nota usa aquele caminho.
      const { data: dona } = mudou && antigo
        ? await db.from("notes").select("id").eq("user_id", n.user_id).eq("vault_path", antigo).neq("id", n.id).maybeSingle()
        : { data: null };
      if (mudou && antigo && !dona) {
        const shaVelho = await shaAtual(antigo);
        if (shaVelho) {
          await gh(antigo, {
            method: "DELETE",
            body: JSON.stringify({ message: `notas: ${n.title} mudou para ${caminho}`, sha: shaVelho, branch }),
          });
        }
      }
      feitas.push(caminho);
    } catch (e) {
      console.error("notes-sync-auto:", n.title, String(e));
      falhas.push({ titulo: n.title, erro: String(e) });
    }
  }

  return json({ ok: falhas.length === 0, copiadas: feitas.length, falhas });
});
