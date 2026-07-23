/**
 * Extrae el token "Bearer ..." del header Authorization, lo valida contra
 * Supabase Auth y devuelve el perfil (nombre, rol, activo) del usuario.
 * Devuelve null si el token falta, es inválido, o el usuario está desactivado.
 */
async function obtenerUsuarioDesdeRequest(event, supabaseAdmin) {
  const authHeader = event.headers.authorization || event.headers.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);

  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return null;

  const { data: perfil, error: errorPerfil } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (errorPerfil || !perfil || !perfil.activo) return null;
  return perfil;
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  };
}

module.exports = { obtenerUsuarioDesdeRequest, json };
