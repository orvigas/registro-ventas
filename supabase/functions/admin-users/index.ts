import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401, headers: corsHeaders });
    }

    const { data: perfil } = await supabaseAdmin
      .from('perfiles_usuarios')
      .select('rol,activo')
      .eq('id', user.id)
      .single();

    if (!perfil || perfil.activo !== true || perfil.rol !== 'administrador') {
      return new Response(JSON.stringify({ error: 'Solo administradores activos' }), { status: 403, headers: corsHeaders });
    }

    const body = await req.json();
    if (body.action === 'create') {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
      });
      if (createErr) throw createErr;

      const { error: perfErr } = await supabaseAdmin.from('perfiles_usuarios').insert([{
        id: created.user.id,
        nombre: body.nombre,
        email: body.email,
        rol: body.rol || 'operador',
        pin_admin: body.pin_admin || null,
      }]);
      if (perfErr) throw perfErr;

      return new Response(JSON.stringify({ ok: true, id: created.user.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (body.action === 'updatePassword') {
      const { error: upErr } = await supabaseAdmin.auth.admin.updateUserById(body.userId, {
        password: body.password,
      });
      if (upErr) throw upErr;
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Acción no válida' }), { status: 400, headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 400, headers: corsHeaders });
  }
});
