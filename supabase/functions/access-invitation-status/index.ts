import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return out({ error: 'Método no permitido.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !key) return out({ error: 'Configuración incompleta.' }, 500);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return out({ error: 'Sesión inválida.' }, 401);
  const supabase = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await supabase.auth.getUser(token);
  if (authError || !auth.user) return out({ error: 'Sesión inválida.' }, 401);
  if (auth.user.invited_at && !auth.user.email_confirmed_at) return out({ error: 'No autorizado.' }, 403);

  let body: { userIds?: unknown };
  try { body = await req.json(); } catch { return out({ error: 'Solicitud inválida.' }, 400); }
  if (!body || !Array.isArray(body.userIds)) return out({ error: 'Solicitud inválida.' }, 400);
  const ids = new Set(body.userIds.filter((id): id is string => typeof id === 'string').slice(0, 200));
  // The admin-only dashboard already reads Auth invitation metadata in one query.
  const { data, error } = await supabase.rpc('get_access_management_dashboard');
  if (error) return out({ error: error.code === '42501' ? 'No autorizado.' : 'No se pudo consultar el estado de las invitaciones.' }, error.code === '42501' ? 403 : 500);
  if (!data || !Array.isArray(data.users)) return out({ error: 'Respuesta de accesos inválida.' }, 500);
  const users = data.users.filter((user: { id: string }) => ids.has(user.id)).map((user: { id: string; invitedAt: string | null; confirmationSentAt: string | null; emailConfirmedAt: string | null }) => ({
    userId: user.id,
    invitedAt: user.invitedAt,
    confirmationSentAt: user.confirmationSentAt,
    emailConfirmedAt: user.emailConfirmedAt,
  }));
  return out({ users });
});
