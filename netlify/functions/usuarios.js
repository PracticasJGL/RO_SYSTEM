const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

exports.handler = async (event) => {
  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });
  if (usuario.rol !== 'administrador') return json(403, { error: 'Solo un administrador puede administrar usuarios.' });

  if (event.httpMethod === 'GET') return listar(supabase);
  if (event.httpMethod === 'POST') return crear(event, supabase);
  return json(405, { error: 'Método no permitido.' });
};

async function listar(supabase) {
  const { data, error } = await supabase.from('profiles').select('*').order('nombre_completo');
  if (error) return json(500, { error: 'Error al listar usuarios.', detalle: error.message });
  return json(200, { usuarios: data });
}

async function crear(event, supabase) {
  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }
  const { nombre_completo, email, password, rol } = body;
  if (!nombre_completo || !email || !password || !rol) {
    return json(400, { error: 'Nombre, correo, contraseña y rol son obligatorios.' });
  }
  if (password.length < 8) return json(400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
  if (!['administrador', 'capturista'].includes(rol)) return json(400, { error: 'Rol inválido.' });

  // Crear el usuario en Supabase Auth. El trigger on_auth_user_created crea
  // automáticamente su fila en "profiles" leyendo estos mismos metadatos.
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombre_completo, rol }
  });

  if (error) {
    const yaExiste = /already been registered|already exists/i.test(error.message);
    return json(yaExiste ? 409 : 500, { error: yaExiste ? 'Ya existe un usuario con ese correo.' : error.message });
  }

  return json(201, { ok: true, id: data.user.id });
}
