const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { json } = require('./_shared/auth');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido.' });

  let email, password;
  try {
    ({ email, password } = JSON.parse(event.body || '{}'));
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }
  if (!email || !password) return json(400, { error: 'Correo y contraseña son obligatorios.' });

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    return json(401, { error: 'Credenciales inválidas.' });
  }

  const { data: perfil, error: errorPerfil } = await supabase
    .from('profiles')
    .select('id, nombre_completo, email, rol, activo')
    .eq('id', data.user.id)
    .single();

  if (errorPerfil || !perfil) {
    return json(403, { error: 'No se encontró un perfil para este usuario. Contacta al administrador.' });
  }
  if (!perfil.activo) {
    return json(403, { error: 'Tu cuenta está desactivada. Contacta al administrador.' });
  }

  // Nota: este sistema tiene dos roles (administrador y capturista) y ambos
  // deben poder iniciar sesión -- solo ciertas pantallas/acciones se restringen
  // a "administrador" más adelante, tanto en el frontend como en cada function.
  return json(200, {
    token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    usuario: perfil
  });
};
