const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

const ESTADOS = ['Abierta', 'En proceso', 'Resuelta', 'Cerrada'];

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Método no permitido.' });

  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });

  const [{ data: departamentos }, { data: tiposQueja }, { data: responsables }] = await Promise.all([
    supabase.from('departamentos').select('id, nombre').eq('activo', true).order('nombre'),
    supabase.from('tipos_queja').select('id, nombre').eq('activo', true).order('nombre'),
    supabase.from('profiles').select('id, nombre_completo').eq('activo', true).order('nombre_completo')
  ]);

  return json(200, {
    departamentos: departamentos || [],
    tiposQueja: tiposQueja || [],
    estados: ESTADOS,
    responsables: responsables || []
  });
};
