import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/** Checklist: até 30 itens de texto, cada um com até 200 caracteres. */
function limparChecklist(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v.map((x) => String(x ?? '').trim().slice(0, 200)).filter(Boolean).slice(0, 30)
}

function blocoToDo(texto: string) {
  return { object: 'block', type: 'to_do', to_do: { rich_text: [{ type: 'text', text: { content: texto } }], checked: false } }
}

const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Os blocos "to-do" da página da tarefa, na ordem (até 100). */
async function lerChecklist(token: string, pageId: string): Promise<{ id: string; texto: string; feito: boolean }[]> {
  const r = await fetch(`https://api.notion.com/v1/blocks/${pageId}/children?page_size=100`, {
    headers: { 'Authorization': `Bearer ${token}`, 'Notion-Version': '2022-06-28' },
  })
  const d = await r.json()
  if (d.object === 'error') throw new Error(d.message)
  return (d.results ?? [])
    .filter((b: any) => b.type === 'to_do')
    .map((b: any) => ({
      id: b.id,
      texto: (b.to_do?.rich_text ?? []).map((t: any) => t.plain_text ?? t.text?.content ?? '').join(''),
      feito: !!b.to_do?.checked,
    }))
}

const NOTION_H = (token: string) => ({ 'Authorization': `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' })

/** Acha um item pelo id do bloco ou pelo texto (parte dele, sem maiúscula e acento). */
async function acharItem(token: string, taskId: string | null, blockId: string | null, item: string | null): Promise<string> {
  if (blockId) return blockId
  const itens = await lerChecklist(token, String(taskId))
  const alvo = normalizar(String(item ?? ''))
  const achados = itens.filter((i) => normalizar(i.texto).includes(alvo))
  if (achados.length !== 1) {
    throw new Error(achados.length ? `mais de um item com "${item}"` : `item não encontrado: "${item}". Itens: ${itens.map((i) => i.texto).join(" | ")}`)
  }
  return achados[0].id
}

/**
 * Nova ordem do checklist. O Notion não move blocos: os to-dos são recriados no fim
 * da página na ordem pedida (texto, formatação e marcação iguais) e os antigos vão
 * para a lixeira do Notion. O que não é to-do na página fica onde está.
 */
async function reordenarChecklist(token: string, pageId: string, ordem: string[]) {
  const r = await fetch(`https://api.notion.com/v1/blocks/${pageId}/children?page_size=100`, { headers: NOTION_H(token) })
  const d = await r.json()
  if (d.object === 'error') throw new Error(d.message)
  // deno-lint-ignore no-explicit-any
  const todos = (d.results ?? []).filter((b: any) => b.type === 'to_do')
  // deno-lint-ignore no-explicit-any
  const porId = new Map<string, any>(todos.map((b: any) => [b.id, b]))
  const limpar = (id: string) => id.replace(/-/g, '')
  const pedidos = ordem.map((id) => [...porId.keys()].find((k) => limpar(k) === limpar(id))).filter(Boolean) as string[]
  // Itens que a tela não mandou (criados no Notion enquanto isso) vão para o fim, na ordem de antes.
  const finais = [...pedidos, ...[...porId.keys()].filter((k) => !pedidos.includes(k))]
  if (finais.every((id, i) => id === todos[i].id)) return await lerChecklist(token, pageId)
  const novos = finais.map((id) => {
    const b = porId.get(id)
    return { object: 'block', type: 'to_do', to_do: { rich_text: b.to_do?.rich_text ?? [], checked: !!b.to_do?.checked, color: b.to_do?.color ?? 'default' } }
  })
  const a = await fetch(`https://api.notion.com/v1/blocks/${pageId}/children`, {
    method: 'PATCH', headers: NOTION_H(token), body: JSON.stringify({ children: novos }),
  })
  const ad = await a.json()
  if (ad.object === 'error') throw new Error(ad.message)
  for (const b of todos) {
    const x = await fetch(`https://api.notion.com/v1/blocks/${b.id}`, { method: 'DELETE', headers: NOTION_H(token) })
    const xd = await x.json()
    if (xd.object === 'error') throw new Error(`ordem nova criada, mas um item antigo ficou: ${xd.message}`)
  }
  return await lerChecklist(token, pageId)
}

function extractTitle(properties: any): string {
  for (const key of Object.keys(properties)) {
    const prop = properties[key]
    if (prop.type === 'title' && prop.title?.length > 0) {
      return prop.title.map((t: any) => t.plain_text).join('')
    }
  }
  return '(Sem título)'
}

function extractStatus(properties: any): string | null {
  for (const key of Object.keys(properties)) {
    const prop = properties[key]
    if (prop.type === 'status') return prop.status?.name ?? null
    if (prop.type === 'select') return prop.select?.name ?? null
  }
  return null
}

function extractDate(properties: any): string | null {
  for (const key of Object.keys(properties)) {
    const prop = properties[key]
    if (prop.type === 'date' && prop.date?.start) {
      return prop.date.start
    }
  }
  return null
}

function extractTime(properties: any): string | null {
  // 1. Procurar em propriedades específicas de data que possam ter o tempo embutido
  for (const key of Object.keys(properties)) {
    const prop = properties[key]
    if (prop.type === 'date' && prop.date?.start && prop.date.start.includes('T')) {
      return prop.date.start.split('T')[1].substring(0, 5)
    }
  }

  // 2. Procurar por propriedades com nomes comuns de hora
  const timeKeys = ['Hora', 'Time', 'Horário', 'Horario', 'When']
  for (const key of timeKeys) {
    const prop = properties[key]
    if (!prop) continue
    
    if (prop.type === 'rich_text' && prop.rich_text?.length > 0) {
      return prop.rich_text[0].plain_text
    }
    if (prop.type === 'title' && prop.title?.length > 0) {
      return prop.title[0].plain_text
    }
    if (prop.type === 'select' && prop.select) {
      return prop.select.name
    }
  }

  // 3. Busca exaustiva por qualquer campo que pareça uma hora (HH:mm)
  for (const key of Object.keys(properties)) {
    const prop = properties[key]
    let text = ''
    if (prop.type === 'rich_text' && prop.rich_text?.length > 0) text = prop.rich_text[0].plain_text
    else if (prop.type === 'select' && prop.select) text = prop.select.name
    
    if (text && /^([01]\d|2[0-3]):[0-5]\d$/.test(text)) return text
  }

  return null
}

function extractPriority(properties: any): string | null {
  for (const key of ['Prioridade', 'Priority', 'Urgência', 'Urgencia']) {
    const prop = properties[key]
    if (prop?.type === 'select') return prop.select?.name ?? null
  }
  return null
}

function extractClients(properties: any): string[] {
  for (const key of ['Clientes', 'Cliente', 'Clients', 'Client', 'Projeto', 'Project', 'Empresa', 'Company', 'Marca', 'Tags']) {
    const prop = properties[key]
    if (prop?.type === 'multi_select') return prop.multi_select.map((s: any) => s.name)
    if (prop?.type === 'relation') return prop.relation.map((r: any) => r.id) // IDs resolvidos depois
    if (prop?.type === 'select' && prop.select) return [prop.select.name]
    if (prop?.type === 'rich_text' && prop.rich_text?.length > 0) return [prop.rich_text[0].plain_text]
  }
  return []
}

// Resolve IDs de relation para títulos reais via API do Notion
async function resolveRelationTitles(ids: string[], notionToken: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  await Promise.all(ids.map(async (id) => {
    try {
      const res = await fetch(`https://api.notion.com/v1/pages/${id}`, {
        headers: {
          'Authorization': `Bearer ${notionToken}`,
          'Notion-Version': '2022-06-28',
        }
      })
      const page = await res.json()
      if (page.object !== 'error') {
        map.set(id, extractTitle(page.properties))
      }
    } catch (_) { /* ignora falhas individuais */ }
  }))
  return map
}

function extractRecurrence(properties: any): string | null {
  for (const key of ['Recorrência', 'Recorrencia', 'Recurrence', 'Repetição']) {
    const prop = properties[key]
    if (prop?.type === 'select') return prop.select?.name ?? null
    if (prop?.type === 'rich_text' && prop.rich_text?.length > 0) return prop.rich_text[0].plain_text
  }
  return null
}

function extractResponsible(properties: any): string[] {
  for (const key of ['Responsável', 'Responsavel', 'Responsible', 'Assignee']) {
    const prop = properties[key]
    if (prop?.type === 'people') return prop.people.map((p: any) => p.name || p.id)
    if (prop?.type === 'multi_select') return prop.multi_select.map((s: any) => s.name)
  }
  return []
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const adminSupabase = createClient(supabaseUrl, serviceKey)

    // Identificar o usuário pelo JWT no header
    const authHeader = req.headers.get('Authorization')!
    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await adminSupabase.auth.getUser(token)

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Não autorizado' }), { status: 401, headers: corsHeaders })
    }

    // Buscar o token do Notion para este usuário
    const { data: notionTokenRecord } = await adminSupabase
      .from('notion_tokens')
      .select('access_token')
      .eq('user_id', user.id)
      .maybeSingle()

    const notionToken = notionTokenRecord?.access_token

    if (!notionToken) {
      return new Response(
        JSON.stringify({ connected: false, tasks: [], message: 'Notion não conectado' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Buscar database_id configurado
    const url = new URL(req.url)
    let databaseId = url.searchParams.get('database_id')

    if (!databaseId) {
      const { data: config } = await adminSupabase
        .from('notion_config')
        .select('database_id')
        .single()
      databaseId = config?.database_id
    }

    // Se veio um POST com database_id ou ação
    if (req.method === 'POST') {
      const body = await req.json()
      
      // Ação de criar tarefa
      if (body.action === 'CREATE_TASK') {
        let checklist = limparChecklist(body.checklist)
        // Próxima ocorrência de tarefa recorrente: leva o checklist da anterior,
        // todo desmarcado (18/12/2026 — "Check-up campanhas dos clientes").
        // Falha ao ler não impede criar a tarefa.
        if (!checklist.length && body.copiar_checklist_de) {
          try {
            checklist = limparChecklist((await lerChecklist(notionToken, String(body.copiar_checklist_de))).map((i) => i.texto))
          } catch (e) {
            console.error('copiar checklist', e)
          }
        }
        try {
          const dbRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}`, {
            headers: {
              'Authorization': `Bearer ${notionToken}`,
              'Notion-Version': '2022-06-28',
            }
          })
          const dbDetails = await dbRes.json()
          if (dbDetails.object === 'error') throw new Error(dbDetails.message)

          const properties: any = {}
          const dbProps = dbDetails.properties

          // Título
          const titleKey = Object.keys(dbProps).find(k => dbProps[k].type === 'title')
          if (titleKey) properties[titleKey] = { title: [{ text: { content: body.title } }] }

          // Data
          const dateKey = Object.keys(dbProps).find(k => dbProps[k].type === 'date')
          if (dateKey && body.dueDate) properties[dateKey] = { date: { start: body.dueDate } }

          // Cliente
          if (body.client) {
            const clientKey = Object.keys(dbProps).find(k => 
              ['Clientes', 'Cliente', 'Clients', 'Client', 'Projeto', 'Project', 'Empresa', 'Company', 'Marca', 'Tags'].includes(k)
            )
            if (clientKey) {
              const type = dbProps[clientKey].type
              if (type === 'multi_select') properties[clientKey] = { multi_select: [{ name: body.client }] }
              else if (type === 'select') properties[clientKey] = { select: { name: body.client } }
              else if (type === 'rich_text') properties[clientKey] = { rich_text: [{ text: { content: body.client } }] }
            }
          }

          // Recorrência
          if (body.recurrence) {
            const recKey = Object.keys(dbProps).find(k => 
              ['Recorrência', 'Recorrencia', 'Recurrence', 'Repetição'].includes(k)
            )
            if (recKey) {
              const type = dbProps[recKey].type
              if (type === 'select') properties[recKey] = { select: { name: body.recurrence } }
              else if (type === 'rich_text') properties[recKey] = { rich_text: [{ text: { content: body.recurrence } }] }
            }
          }

          const createRes = await fetch('https://api.notion.com/v1/pages', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${notionToken}`,
              'Notion-Version': '2022-06-28',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              parent: { database_id: databaseId },
              properties,
              // Checklist (14/12/2026): itens "to-do" dentro da página da tarefa.
              ...(checklist.length ? { children: checklist.map(blocoToDo) } : {}),
            })
          })
          const createData = await createRes.json()
          if (createData.object === 'error') throw new Error(createData.message)

          return new Response(JSON.stringify({ success: true, id: createData.id }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }

      // Ação de atualizar tarefa
      // Checklist da tarefa: os blocos "to-do" da página, na ordem.
      if (body.action === 'GET_CHECKLIST' && body.task_id) {
        try {
          const itens = await lerChecklist(notionToken, String(body.task_id))
          return new Response(JSON.stringify({ itens }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }

      // Vários checklists numa chamada (card do dia mostra o próximo item). De 3 em 3 para
      // respeitar o limite do Notion; tarefa que falhar fica de fora.
      if (body.action === 'GET_CHECKLISTS' && Array.isArray(body.task_ids)) {
        const ids = [...new Set(body.task_ids.map(String))].filter((id) => /^[0-9a-f-]{32,36}$/i.test(id)).slice(0, 40)
        const checklists: Record<string, unknown> = {}
        for (let i = 0; i < ids.length; i += 3) {
          await Promise.all(ids.slice(i, i + 3).map(async (id) => {
            try { checklists[id] = await lerChecklist(notionToken, id) } catch { /* fica de fora */ }
          }))
        }
        return new Response(JSON.stringify({ checklists }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
      }

      // Marca ou desmarca um item: pelo id do bloco (tela) ou pelo texto do item (robôs e agentes; parte do texto basta,
      // sem diferença de maiúscula e acento).
      if (body.action === 'SET_CHECKLIST_ITEM' && (body.block_id || (body.task_id && body.item))) {
        try {
          let blockId = body.block_id ? String(body.block_id) : null
          if (!blockId) {
            const itens = await lerChecklist(notionToken, String(body.task_id))
            const alvo = normalizar(String(body.item))
            const achados = itens.filter((i) => normalizar(i.texto).includes(alvo))
            if (achados.length !== 1) {
              throw new Error(achados.length ? `mais de um item com "${body.item}"` : `item não encontrado: "${body.item}". Itens: ${itens.map((i) => i.texto).join(" | ")}`)
            }
            blockId = achados[0].id
          }
          const r = await fetch(`https://api.notion.com/v1/blocks/${blockId}`, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${notionToken}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
            body: JSON.stringify({ to_do: { checked: body.checked !== false } }),
          })
          const d = await r.json()
          if (d.object === 'error') throw new Error(d.message)
          return new Response(JSON.stringify({ success: true, id: blockId, feito: body.checked !== false }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }

      // Troca o texto de um item do checklist (mantém a marcação).
      if (body.action === 'UPDATE_CHECKLIST_TEXT' && body.block_id && typeof body.texto === 'string') {
        try {
          const texto = body.texto.trim().slice(0, 200)
          if (!texto) throw new Error('texto vazio')
          const r = await fetch(`https://api.notion.com/v1/blocks/${String(body.block_id)}`, {
            method: 'PATCH', headers: NOTION_H(notionToken),
            body: JSON.stringify({ to_do: { rich_text: [{ type: 'text', text: { content: texto } }] } }),
          })
          const d = await r.json()
          if (d.object === 'error') throw new Error(d.message)
          return new Response(JSON.stringify({ success: true, texto }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }

      // Tira um item do checklist (vai para a lixeira do Notion): pelo id do bloco ou pelo texto.
      if (body.action === 'DELETE_CHECKLIST_ITEM' && (body.block_id || (body.task_id && body.item))) {
        try {
          const blockId = await acharItem(notionToken, body.task_id ?? null, body.block_id ?? null, body.item ?? null)
          const r = await fetch(`https://api.notion.com/v1/blocks/${blockId}`, { method: 'DELETE', headers: NOTION_H(notionToken) })
          const d = await r.json()
          if (d.object === 'error') throw new Error(d.message)
          return new Response(JSON.stringify({ success: true, id: blockId }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }

      // Nova ordem do checklist (ids dos blocos na ordem); devolve a lista com os ids novos.
      if (body.action === 'REORDER_CHECKLIST' && body.task_id && Array.isArray(body.ordem)) {
        try {
          const itens = await reordenarChecklist(notionToken, String(body.task_id), body.ordem.map(String))
          return new Response(JSON.stringify({ itens }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }

      if (body.action === 'UPDATE_TASK' && body.task_id) {
        let updateRes;
        
        try {
          // Busca a pagina primeiro pra descobrir nomes e tipos de colunas de status e data
          const pageRes = await fetch(`https://api.notion.com/v1/pages/${body.task_id}`, {
            headers: {
              'Authorization': `Bearer ${notionToken}`,
              'Notion-Version': '2022-06-28',
            }
          })
          const page = await pageRes.json()
          if (page.object === 'error') throw new Error(page.message)
          
          const updates: any = {}
          
          // Atualiza status
          if (body.status !== undefined) {
             let statusPropName = null
             let isStatusType = false
             for (const [key, prop] of Object.entries<any>(page.properties)) {
                if (prop.type === 'status') { statusPropName = key; isStatusType = true; break; }
                if (prop.type === 'select' && !statusPropName) { statusPropName = key; }
             }
             if (statusPropName) {
                if (isStatusType) {
                   updates[statusPropName] = { status: { name: body.status } }
                } else {
                   updates[statusPropName] = { select: { name: body.status } }
                }
             }
          }
          
          // Atualiza Título
          if (body.title !== undefined) {
             let titlePropName = null
             for (const [key, prop] of Object.entries<any>(page.properties)) {
                if (prop.type === 'title') { titlePropName = key; break; }
             }
             if (titlePropName) {
                updates[titlePropName] = { title: [{ text: { content: body.title } }] }
             }
          }
          
          // Atualiza dueDate (jogar pra outro dia)
          if (body.dueDate !== undefined) {
             let datePropName = null
             for (const [key, prop] of Object.entries<any>(page.properties)) {
                if (prop.type === 'date') { datePropName = key; break; }
             }
             if (datePropName) {
                updates[datePropName] = { date: body.dueDate ? { start: body.dueDate } : null }
             }
          }

          // Atualiza Cliente
          if (body.client !== undefined) {
             const clientKey = Object.keys(page.properties).find(k =>
               ['Clientes', 'Cliente', 'Clients', 'Client', 'Projeto', 'Project', 'Empresa', 'Company', 'Marca', 'Tags'].includes(k)
             )
             if (clientKey) {
                const type = page.properties[clientKey].type
                if (type === 'multi_select') updates[clientKey] = { multi_select: body.client ? [{ name: body.client }] : [] }
                else if (type === 'select') updates[clientKey] = { select: body.client ? { name: body.client } : null }
                else if (type === 'rich_text') updates[clientKey] = { rich_text: body.client ? [{ text: { content: body.client } }] : [] }
             }
          }

          // Atualiza Recorrência
          if (body.recurrence !== undefined) {
             const recKey = Object.keys(page.properties).find(k =>
               ['Recorrência', 'Recorrencia', 'Recurrence', 'Repetição'].includes(k)
             )
             if (recKey) {
                const type = page.properties[recKey].type
                if (type === 'select') updates[recKey] = { select: body.recurrence ? { name: body.recurrence } : null }
                else if (type === 'rich_text') updates[recKey] = { rich_text: body.recurrence ? [{ text: { content: body.recurrence } }] : [] }
             }
          }

          Object.keys(updates).length > 0 && console.log("Atualizando Notion:", body.task_id, updates);
          
          if (Object.keys(updates).length > 0) {
            updateRes = await fetch(`https://api.notion.com/v1/pages/${body.task_id}`, {
              method: 'PATCH',
              headers: {
                'Authorization': `Bearer ${notionToken}`,
                'Notion-Version': '2022-06-28',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ properties: updates })
            })
            
            const updateData = await updateRes.json()
            if (updateData.object === 'error') throw new Error(updateData.message)
          }
          
          return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }
      
      // Ação de excluir tarefa (arquivar)
      if (body.action === 'DELETE_TASK' && body.task_id) {
        try {
          const deleteRes = await fetch(`https://api.notion.com/v1/pages/${body.task_id}`, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${notionToken}`,
              'Notion-Version': '2022-06-28',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ archived: true })
          })
          
          const deleteData = await deleteRes.json()
          if (deleteData.object === 'error') throw new Error(deleteData.message)
          
          return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        } catch (e: any) {
          return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
        }
      }
      
      // Ação de configurar database
      if (body.database_id) {
        await adminSupabase
          .from('notion_config')
          .upsert({ database_id: body.database_id, database_name: body.database_name })
        databaseId = body.database_id
      }
    }

    if (!databaseId) {
      return new Response(
        JSON.stringify({ connected: true, tasks: [], message: 'database_id não configurado' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Buscar páginas do banco Notion — busca todas as páginas com paginação
    // Filtra por data, numa janela que cobre:
    //   • início: o MAIS CEDO entre 1º de janeiro do ano corrente (o heatmap
    //     "Histórico de Produtividade" mostra o ano inteiro) e o 1º dia de
    //     3 meses atrás — senão, na virada do ano, dezembro sumia da grade;
    //   • fim: o último dia do 12º mês à frente. Antes era só 2 meses à
    //     frente, e atividade marcada para mais longe (ex.: janeiro, vista de
    //     outubro) simplesmente não aparecia no calendário.
    const now = new Date()
    const yearStart = new Date(now.getFullYear(), 0, 1)
    const threeMonthsBack = new Date(now.getFullYear(), now.getMonth() - 3, 1)
    const start = threeMonthsBack < yearStart ? threeMonthsBack : yearStart
    const twelveMonthsAhead = new Date(now.getFullYear(), now.getMonth() + 13, 0)
    const dateFrom = start.toISOString().split('T')[0]
    const dateTo = twelveMonthsAhead.toISOString().split('T')[0]

    let allResults: any[] = []
    let hasMore = true
    let startCursor: string | undefined = undefined

    while (hasMore) {
      const body: any = {
        sorts: [{ property: 'Dia', direction: 'ascending' }],
        filter: {
          and: [
            {
              property: 'Dia',
              date: { on_or_after: dateFrom }
            },
            {
              property: 'Dia',
              date: { on_or_before: dateTo }
            }
          ]
        },
        page_size: 100,
      }
      if (startCursor) body.start_cursor = startCursor

      const notionRes = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${notionToken}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      })

      const notionData = await notionRes.json()

      if (notionData.object === 'error') {
        throw new Error(notionData.message)
      }

      allResults = allResults.concat(notionData.results ?? [])
      hasMore = notionData.has_more ?? false
      startCursor = notionData.next_cursor ?? undefined
    }

    // Extrai clients de cada página (pode conter IDs de relation)
    const rawTaskClients = allResults.map((page: any) => extractClients(page.properties))

    // Coleta IDs únicos que parecem UUIDs (relation) para resolver
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const relationIds = [...new Set(rawTaskClients.flat().filter(c => uuidRe.test(c)))]
    const relationTitleMap = relationIds.length > 0
      ? await resolveRelationTitles(relationIds, notionToken)
      : new Map<string, string>()

    const tasks = allResults.map((page: any, i: number) => {
      const dueDate = extractDate(page.properties)
      const time = extractTime(page.properties)
      const clients = rawTaskClients[i].map(c => relationTitleMap.get(c) ?? c)
      return {
        id: page.id,
        title: extractTitle(page.properties),
        status: extractStatus(page.properties),
        dueDate,
        time,
        priority: extractPriority(page.properties),
        clients,
        recurrence: extractRecurrence(page.properties),
        responsible: extractResponsible(page.properties),
        url: page.url,
        lastEdited: page.last_edited_time,
      }
    })

    // Sincronizar com o banco de dados interno
    const tasksToUpsert = tasks.map(t => ({
      notion_page_id: t.id,
      title: t.title,
      status: t.status,
      due_date: (() => {
        if (!t.dueDate) return null
        if (t.dueDate.includes('T')) {
          // datetime com timezone (-03:00, +00:00, Z) → usa direto; sem timezone → assume Brasil
          const hasTimezone = /([+-]\d{2}:\d{2}|Z)$/.test(t.dueDate)
          return hasTimezone ? t.dueDate : `${t.dueDate}-03:00`
        }
        // só data: appenda horário com timezone Brasil
        if (t.time) return `${t.dueDate}T${t.time}:00-03:00`
        return `${t.dueDate}T00:00:00Z`
      })(),
      priority: t.priority,
      url: t.url,
      // Persiste os clientes da tarefa em properties.clients para que automações
      // (resumo diário, lembretes) possam exibir o cliente sem chamar a API do Notion.
      properties: { clients: t.clients ?? [] },
      synced_at: new Date().toISOString()
    })).filter(t => t.due_date !== null) // Apenas tarefas com data interessam ao lembrete

    if (tasksToUpsert.length > 0) {
      const { error: upsertError } = await adminSupabase
        .from('notion_tasks')
        .upsert(tasksToUpsert, { onConflict: 'notion_page_id' })
      
      if (upsertError) console.error("Erro ao sincronizar Notion tasks:", upsertError.message)
    }

    return new Response(
      JSON.stringify({ connected: true, tasks }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
