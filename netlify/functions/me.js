const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Método no permitido.' });

  const supabase = getSupabaseAdmin();
  const perfil = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!perfil) return json(401, { error: 'No autenticado.' });

  return json(200, { usuario: perfil });
};
