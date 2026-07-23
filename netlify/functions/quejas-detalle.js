const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');
const { enviarCorreoCambioEstado } = require('./_shared/mailer');

const SELECT_CON_RELACIONES = `
  *,
  departamentos ( id, nombre ),
  tipos_queja ( id, nombre ),
  responsable:profiles!quejas_responsable_id_fkey ( id, nombre_completo ),
  capturista:profiles!quejas_capturista_id_fkey ( id, nombre_completo )
`;

exports.handler = async (event) => {
  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });

  const id = event.queryStringParameters?.id;
  if (!id) return json(400, { error: 'Falta el parámetro id.' });

  if (event.httpMethod === 'GET') return obtenerDetalle(supabase, usuario, id);
  if (event.httpMethod === 'PUT') return actualizar(event, supabase, usuario, id);
  if (event.httpMethod === 'PATCH') return cambiarEstado(event, supabase, usuario, id);
  return json(405, { error: 'Método no permitido.' });
};

async function obtenerDetalle(supabase, usuario, id) {
  const { data: queja, error } = await supabase.from('quejas').select(SELECT_CON_RELACIONES).eq('id', id).single();
  if (error || !queja) return json(404, { error: 'Queja no encontrada.' });
  if (usuario.rol !== 'administrador' && queja.capturista_id !== usuario.id) {
    return json(403, { error: 'No tienes acceso a esta queja.' });
  }

  const [{ data: evidencias }, { data: historial }] = await Promise.all([
    supabase.from('evidencias').select('*').eq('queja_id', id),
    supabase.from('historial_cambios').select('*, usuario:profiles(nombre_completo)').eq('queja_id', id).order('fecha_cambio', { ascending: false })
  ]);

  return json(200, { queja, evidencias: evidencias || [], historial: historial || [] });
}

async function actualizar(event, supabase, usuario, id) {
  const { data: actual, error: errorActual } = await supabase.from('quejas').select('*').eq('id', id).single();
  if (errorActual || !actual) return json(404, { error: 'Queja no encontrada.' });

  const esCapturista = usuario.rol !== 'administrador';
  if (esCapturista) {
    if (actual.capturista_id !== usuario.id) return json(403, { error: 'No tienes acceso a esta queja.' });
    if (actual.estado !== 'Abierta') {
      return json(403, { error: 'Solo puedes editar quejas mientras estén en estado "Abierta".' });
    }
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }

  const camposEditables = [
    'huesped_nombre', 'habitacion', 'huesped_email', 'huesped_telefono',
    'departamento_id', 'tipo_queja_id', 'prioridad', 'descripcion',
    'accion_inmediata', 'observaciones'
  ];
  // Solo el administrador puede reasignar responsable desde aquí
  if (!esCapturista && body.responsable_id !== undefined) camposEditables.push('responsable_id');

  const cambios = {};
  for (const campo of camposEditables) {
    if (body[campo] !== undefined) cambios[campo] = body[campo];
  }
  if (Object.keys(cambios).length === 0) return json(200, { ok: true, queja: actual });

  const { data, error } = await supabase.from('quejas').update(cambios).eq('id', id).select(SELECT_CON_RELACIONES).single();
  if (error) return json(500, { error: 'No se pudo actualizar la queja.', detalle: error.message });

  return json(200, { ok: true, queja: data });
}

async function cambiarEstado(event, supabase, usuario, id) {
  if (usuario.rol !== 'administrador') {
    return json(403, { error: 'Solo un administrador puede cambiar el estado de una queja.' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }
  if (!body.estado) return json(400, { error: 'El campo "estado" es obligatorio.' });

  const { data, error } = await supabase
    .from('quejas')
    .update({ estado: body.estado })
    .eq('id', id)
    .select(SELECT_CON_RELACIONES)
    .single();

  if (error) return json(500, { error: 'No se pudo cambiar el estado.', detalle: error.message });

  enviarCorreoCambioEstado(data).catch((err) => console.error('No se pudo enviar correo de cambio de estado', err.message));

  return json(200, { ok: true, queja: data });
}
