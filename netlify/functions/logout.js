const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { json } = require('./_shared/auth');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido.' });

  const authHeader = event.headers.authorization || event.headers.Authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (token) {
    const supabase = getSupabaseAdmin();
    // Invalida la sesión del lado de Supabase (best-effort; el frontend borra
    // el token de localStorage de todas formas).
    await supabase.auth.admin.signOut(token).catch(() => {});
  }

  return json(200, { ok: true });
};
