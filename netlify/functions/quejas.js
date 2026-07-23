const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');
const { enviarCorreoQueja } = require('./_shared/mailer');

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

  if (event.httpMethod === 'GET') return listar(event, supabase, usuario);
  if (event.httpMethod === 'POST') return crear(event, supabase, usuario);
  return json(405, { error: 'Método no permitido.' });
};

async function listar(event, supabase, usuario) {
  const q = event.queryStringParameters || {};
  let query = supabase.from('quejas').select(SELECT_CON_RELACIONES).order('fecha_hora', { ascending: false });

  // Un capturista solo ve las quejas que él mismo registró
  if (usuario.rol !== 'administrador') {
    query = query.eq('capturista_id', usuario.id);
  }

  if (q.folio) query = query.ilike('folio', `%${q.folio}%`);
  if (q.huesped) query = query.ilike('huesped_nombre', `%${q.huesped}%`);
  if (q.habitacion) query = query.ilike('habitacion', `%${q.habitacion}%`);
  if (q.departamento_id) query = query.eq('departamento_id', q.departamento_id);
  if (q.estado) query = query.eq('estado', q.estado);
  if (q.prioridad) query = query.eq('prioridad', q.prioridad);
  if (q.responsable_id) query = query.eq('responsable_id', q.responsable_id);
  if (q.fecha_desde) query = query.gte('fecha_hora', `${q.fecha_desde}T00:00:00`);
  if (q.fecha_hasta) query = query.lte('fecha_hora', `${q.fecha_hasta}T23:59:59`);

  const { data, error } = await query;
  if (error) return json(500, { error: 'Error al consultar quejas.', detalle: error.message });
  return json(200, { quejas: data });
}

async function crear(event, supabase, usuario) {
  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Cuerpo de la solicitud inválido.' });
  }

  const camposObligatorios = ['huesped_nombre', 'habitacion', 'huesped_email', 'departamento_id', 'tipo_queja_id', 'prioridad', 'descripcion'];
  for (const campo of camposObligatorios) {
    if (!body[campo]) return json(400, { error: `El campo "${campo}" es obligatorio.` });
  }

  const { data, error } = await supabase
    .from('quejas')
    .insert({
      huesped_nombre: body.huesped_nombre,
      habitacion: body.habitacion,
      huesped_email: body.huesped_email,
      huesped_telefono: body.huesped_telefono || null,
      departamento_id: body.departamento_id,
      tipo_queja_id: body.tipo_queja_id,
      prioridad: body.prioridad,
      descripcion: body.descripcion,
      accion_inmediata: body.accion_inmediata || null,
      responsable_id: body.responsable_id || null,
      observaciones: body.observaciones || null,
      capturista_id: usuario.id
    })
    .select(SELECT_CON_RELACIONES)
    .single();

  if (error) return json(500, { error: 'No se pudo registrar la queja.', detalle: error.message });

  enviarCorreoQueja({
    ...data,
    departamento_nombre: data.departamentos?.nombre,
    tipo_queja_nombre: data.tipos_queja?.nombre
  }).catch((err) => console.error('No se pudo enviar el correo de la queja', data.folio, err.message));

  return json(201, { ok: true, queja: data });
}
