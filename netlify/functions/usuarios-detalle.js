const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

exports.handler = async (event) => {
  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });
  if (usuario.rol !== 'administrador') return json(403, { error: 'Solo un administrador puede administrar usuarios.' });

  const id = event.queryStringParameters?.id;
  if (!id) return json(400, { error: 'Falta el parámetro id.' });

  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }

  if (event.httpMethod === 'PUT') return actualizarDatos(supabase, id, body);
  if (event.httpMethod === 'PATCH' && body.accion === 'activar') return cambiarActivo(supabase, id, true);
  if (event.httpMethod === 'PATCH' && body.accion === 'desactivar') return cambiarActivo(supabase, id, false);
  if (event.httpMethod === 'PATCH' && body.accion === 'password') return cambiarPassword(supabase, id, body.password);
  return json(400, { error: 'Solicitud no reconocida.' });
};

async function actualizarDatos(supabase, id, { nombre_completo, rol }) {
  const cambios = {};
  if (nombre_completo) cambios.nombre_completo = nombre_completo;
  if (rol) cambios.rol = rol;

  const { error } = await supabase.from('profiles').update(cambios).eq('id', id);
  if (error) return json(500, { error: 'No se pudo actualizar el usuario.', detalle: error.message });
  return json(200, { ok: true });
}

async function cambiarActivo(supabase, id, activo) {
  const { error } = await supabase.from('profiles').update({ activo }).eq('id', id);
  if (error) return json(500, { error: 'No se pudo actualizar el estado del usuario.' });
  return json(200, { ok: true });
}

async function cambiarPassword(supabase, id, password) {
  if (!password || password.length < 8) return json(400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
  const { error } = await supabase.auth.admin.updateUserById(id, { password });
  if (error) return json(500, { error: 'No se pudo cambiar la contraseña.', detalle: error.message });
  return json(200, { ok: true });
}
