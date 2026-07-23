const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Método no permitido.' });

  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });
  if (usuario.rol !== 'administrador') return json(403, { error: 'El dashboard completo es solo para administradores.' });

  const [resumen, porDepartamento, porTipo, porPrioridad, porDia, porMes, comparacionMensual] = await Promise.all([
    supabase.rpc('dashboard_resumen'),
    supabase.rpc('dashboard_por_departamento'),
    supabase.rpc('dashboard_por_tipo'),
    supabase.rpc('dashboard_por_prioridad'),
    supabase.rpc('dashboard_por_dia', { dias: 14 }),
    supabase.rpc('dashboard_por_mes', { meses: 12 }),
    supabase.rpc('dashboard_comparacion_mensual')
  ]);

  const errorEncontrado = [resumen, porDepartamento, porTipo, porPrioridad, porDia, porMes, comparacionMensual]
    .find((r) => r.error);
  if (errorEncontrado) {
    return json(500, { error: 'No se pudo generar el dashboard.', detalle: errorEncontrado.error.message });
  }

  return json(200, {
    resumen: resumen.data,
    porDepartamento: porDepartamento.data,
    porTipo: porTipo.data,
    porPrioridad: porPrioridad.data,
    porDia: porDia.data,
    porMes: porMes.data,
    comparacionMensual: comparacionMensual.data,
    departamentoTop: porDepartamento.data?.[0] || null
  });
};
