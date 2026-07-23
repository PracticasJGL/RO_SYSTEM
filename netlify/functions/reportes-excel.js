const ExcelJS = require('exceljs');
const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

const SELECT_CON_RELACIONES = `
  *,
  departamentos ( nombre ),
  tipos_queja ( nombre ),
  responsable:profiles!quejas_responsable_id_fkey ( nombre_completo ),
  capturista:profiles!quejas_capturista_id_fkey ( nombre_completo )
`;

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Método no permitido.' });

  const supabase = getSupabaseAdmin();
  const usuario = await obtenerUsuarioDesdeRequest(event, supabase);
  if (!usuario) return json(401, { error: 'No autenticado.' });
  if (usuario.rol !== 'administrador') return json(403, { error: 'Solo un administrador puede exportar reportes.' });

  const q = event.queryStringParameters || {};
  let query = supabase.from('quejas').select(SELECT_CON_RELACIONES).order('fecha_hora', { ascending: false });
  if (q.departamento_id) query = query.eq('departamento_id', q.departamento_id);
  if (q.estado) query = query.eq('estado', q.estado);
  if (q.prioridad) query = query.eq('prioridad', q.prioridad);
  if (q.fecha_desde) query = query.gte('fecha_hora', `${q.fecha_desde}T00:00:00`);
  if (q.fecha_hasta) query = query.lte('fecha_hora', `${q.fecha_hasta}T23:59:59`);

  const { data: quejas, error } = await query;
  if (error) return json(500, { error: 'No se pudo generar el reporte.' });

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Quejas');
  sheet.columns = [
    { header: 'Folio', key: 'folio', width: 18 },
    { header: 'Fecha', key: 'fecha_hora', width: 20 },
    { header: 'Huésped', key: 'huesped_nombre', width: 25 },
    { header: 'Habitación', key: 'habitacion', width: 12 },
    { header: 'Departamento', key: 'departamento', width: 20 },
    { header: 'Tipo de queja', key: 'tipo', width: 20 },
    { header: 'Prioridad', key: 'prioridad', width: 12 },
    { header: 'Estado', key: 'estado', width: 14 },
    { header: 'Responsable', key: 'responsable', width: 20 },
    { header: 'Capturado por', key: 'capturista', width: 20 },
    { header: 'Descripción', key: 'descripcion', width: 40 }
  ];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D3B66' } };

  quejas.forEach((q) =>
    sheet.addRow({
      folio: q.folio,
      fecha_hora: new Date(q.fecha_hora).toLocaleString('es-MX'),
      huesped_nombre: q.huesped_nombre,
      habitacion: q.habitacion,
      departamento: q.departamentos?.nombre,
      tipo: q.tipos_queja?.nombre,
      prioridad: q.prioridad,
      estado: q.estado,
      responsable: q.responsable?.nombre_completo || '',
      capturista: q.capturista?.nombre_completo || '',
      descripcion: q.descripcion
    })
  );

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="reporte_quejas.xlsx"'
    },
    body: buffer.toString('base64'),
    isBase64Encoded: true
  };
};
