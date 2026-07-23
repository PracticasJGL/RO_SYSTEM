const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

exports.handler = async (event) => {
  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });

  if (event.httpMethod === 'POST') return registrarEvidencia(event, supabase, usuario);
  if (event.httpMethod === 'GET') return urlFirmada(event, supabase, usuario);
  return json(405, { error: 'Método no permitido.' });
};

async function verificarAccesoQueja(supabase, usuario, quejaId) {
  const { data: queja } = await supabase.from('quejas').select('id, capturista_id').eq('id', quejaId).single();
  if (!queja) return false;
  return usuario.rol === 'administrador' || queja.capturista_id === usuario.id;
}

// El navegador ya subió el archivo a Storage (bucket "evidencias") usando su
// propia sesión; aquí solo guardamos el registro en la tabla para poder
// listarlo y auditarlo junto con la queja.
async function registrarEvidencia(event, supabase, usuario) {
  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }
  const { queja_id, nombre_archivo, ruta_storage, tipo_mime } = body;
  if (!queja_id || !nombre_archivo || !ruta_storage) {
    return json(400, { error: 'Faltan datos de la evidencia.' });
  }

  if (!(await verificarAccesoQueja(supabase, usuario, queja_id))) {
    return json(403, { error: 'No tienes acceso a esta queja.' });
  }

  const { data, error } = await supabase
    .from('evidencias')
    .insert({ queja_id, nombre_archivo, ruta_storage, tipo_mime, subido_por: usuario.id })
    .select()
    .single();

  if (error) return json(500, { error: 'No se pudo registrar la evidencia.', detalle: error.message });
  return json(201, { ok: true, evidencia: data });
}

// Como el bucket es privado, generamos una URL firmada de corta duración
// para que el navegador pueda mostrar/descargar el archivo.
async function urlFirmada(event, supabase, usuario) {
  const rutaStorage = event.queryStringParameters?.ruta;
  if (!rutaStorage) return json(400, { error: 'Falta el parámetro ruta.' });

  const { data: evidencia } = await supabase.from('evidencias').select('queja_id').eq('ruta_storage', rutaStorage).single();
  if (!evidencia || !(await verificarAccesoQueja(supabase, usuario, evidencia.queja_id))) {
    return json(403, { error: 'No tienes acceso a este archivo.' });
  }

  const { data, error } = await supabase.storage.from('evidencias').createSignedUrl(rutaStorage, 60 * 5);
  if (error) return json(500, { error: 'No se pudo generar el enlace de descarga.' });

  return json(200, { url: data.signedUrl });
}
