import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.56.1'

Deno.serve(async (req) => {
  // Rejeita métodos não permitidos
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      headers: { 'Content-Type': 'application/json' },
      status: 405,
    })
  }

  // Verificação de autenticação: apenas admins podem chamar esta função
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      headers: { 'Content-Type': 'application/json' },
      status: 401,
    })
  }

  const token = authHeader.replace('Bearer ', '')

  // Valida o token e verifica papel de admin
  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )

  const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token)
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      headers: { 'Content-Type': 'application/json' },
      status: 401,
    })
  }

  const { data: roleData, error: roleError } = await supabaseClient
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .eq('role', 'admin')
    .single()

  if (roleError || !roleData) {
    return new Response(JSON.stringify({ error: 'Forbidden: admin only' }), {
      headers: { 'Content-Type': 'application/json' },
      status: 403,
    })
  }

  try {
    const { data: services, error: fetchError } = await supabaseClient
      .from('services')
      .select('id, title, user_id, city, uf, created_at')
      .order('created_at', { ascending: true })

    if (fetchError) throw fetchError

    // Agrupa por título + usuário + cidade + uf
    const groups = new Map<string, { id: string; title: string; user_id: string }[]>()

    for (const service of services ?? []) {
      const key = `${service.title}-${service.user_id}-${service.city}-${service.uf}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(service)
    }

    const duplicatesToRemove: string[] = []

    for (const serviceGroup of groups.values()) {
      if (serviceGroup.length > 1) {
        // Mantém o mais antigo, remove os demais
        duplicatesToRemove.push(...serviceGroup.slice(1).map(s => s.id))
      }
    }

    if (duplicatesToRemove.length > 0) {
      const { error: deleteError } = await supabaseClient
        .from('services')
        .delete()
        .in('id', duplicatesToRemove)

      if (deleteError) throw deleteError

      await supabaseClient.from('admin_audit_log').insert({
        admin_user_id: user.id,
        action_type: 'duplicate_cleanup',
        target_type: 'services',
        details: {
          total_removed: duplicatesToRemove.length,
          removed_ids: duplicatesToRemove,
          cleanup_date: new Date().toISOString(),
        },
      })
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Removidos ${duplicatesToRemove.length} serviços duplicados`,
        total_removed: duplicatesToRemove.length,
      }),
      { headers: { 'Content-Type': 'application/json' }, status: 200 }
    )
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('Erro ao limpar duplicatas:', msg)
    return new Response(
      JSON.stringify({ success: false, error: msg }),
      { headers: { 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
