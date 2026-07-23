const PDFDocument = require('pdfkit');
const { getSupabaseAdmin } = require('./_shared/supabaseAdmin');
const { obtenerUsuarioDesdeRequest, json } = require('./_shared/auth');

const SELECT_CON_RELACIONES = `
  *,
  departamentos ( nombre ),
  tipos_queja ( nombre )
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

  const buffer = await generarPdf(quejas);

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="reporte_quejas.pdf"'
    },
    body: buffer.toString('base64'),
    isBase64Encoded: true
  };
};

function generarPdf(quejas) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).fillColor('#0d3b66').text(`Reporte de Quejas - ${process.env.HOTEL_NAME || 'Hotel'}`, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(9).fillColor('#555').text(`Generado el ${new Date().toLocaleString('es-MX')} | Total de registros: ${quejas.length}`, { align: 'center' });
    doc.moveDown(1);

    const headers = ['Folio', 'Fecha', 'Huésped', 'Hab.', 'Depto.', 'Prioridad', 'Estado'];
    const colWidths = [90, 90, 140, 40, 110, 70, 90];
    let y = doc.y;
    let x = doc.page.margins.left;
    headers.forEach((h, i) => {
      doc.rect(x, y, colWidths[i], 20).fill('#0d3b66');
      doc.fillColor('#fff').fontSize(9).text(h, x + 4, y + 6, { width: colWidths[i] - 8 });
      x += colWidths[i];
    });
    y += 20;

    doc.fontSize(8);
    quejas.forEach((q, idx) => {
      if (y > doc.page.height - 60) {
        doc.addPage();
        y = doc.page.margins.top;
      }
      x = doc.page.margins.left;
      const fila = [q.folio, new Date(q.fecha_hora).toLocaleString('es-MX').slice(0, 16), q.huesped_nombre, q.habitacion, q.departamentos?.nombre, q.prioridad, q.estado];
      if (idx % 2 === 0) doc.rect(x, y, colWidths.reduce((a, b) => a + b, 0), 18).fill('#f4f4f4');
      fila.forEach((val, i) => {
        doc.fillColor('#222').text(String(val ?? ''), x + 4, y + 5, { width: colWidths[i] - 8, height: 14, ellipsis: true });
        x += colWidths[i];
      });
      y += 18;
    });

    doc.end();
  });
}
