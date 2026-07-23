const nodemailer = require('nodemailer');

function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
  });
}

function plantillaQueja(queja) {
  const color = process.env.HOTEL_PRIMARY_COLOR || '#0d3b66';
  const hotel = process.env.HOTEL_NAME || 'Hotel';
  const logo = process.env.HOTEL_LOGO_URL || '';

  return `
  <div style="font-family: Arial, Helvetica, sans-serif; max-width:640px; margin:0 auto; border:1px solid #e0e0e0; border-radius:8px; overflow:hidden;">
    <div style="background:${color}; padding:24px; text-align:center;">
      ${logo ? `<img src="${logo}" alt="${hotel}" style="max-height:60px; margin-bottom:8px;" />` : ''}
      <h1 style="color:#ffffff; font-size:20px; margin:0;">${hotel}</h1>
      <p style="color:#e6e6e6; margin:4px 0 0;">Registro de Queja de Huésped</p>
    </div>
    <div style="padding:24px; background:#ffffff;">
      <table style="width:100%; border-collapse:collapse; font-size:14px; color:#333;">
        <tr><td style="padding:6px 0; font-weight:bold; width:180px;">Folio:</td><td>${queja.folio}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Fecha y hora:</td><td>${new Date(queja.fecha_hora).toLocaleString('es-MX')}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Huésped:</td><td>${queja.huesped_nombre}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Habitación:</td><td>${queja.habitacion}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Departamento:</td><td>${queja.departamento_nombre || ''}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Tipo de queja:</td><td>${queja.tipo_queja_nombre || ''}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Prioridad:</td><td>${queja.prioridad}</td></tr>
        <tr><td style="padding:6px 0; font-weight:bold;">Estado inicial:</td><td>${queja.estado}</td></tr>
      </table>
      <hr style="border:none; border-top:1px solid #eee; margin:16px 0;" />
      <p style="font-size:14px; color:#333;"><strong>Descripción:</strong><br/>${queja.descripcion}</p>
    </div>
    <div style="background:#f4f4f4; padding:14px; text-align:center; font-size:12px; color:#777;">
      Este es un mensaje automático del Sistema de Gestión de Quejas de ${hotel}.
    </div>
  </div>`;
}

async function enviarCorreoQueja(queja) {
  const destinatarios = [queja.huesped_email, ...(process.env.SMTP_NOTIFY_TO ? process.env.SMTP_NOTIFY_TO.split(',') : [])]
    .filter(Boolean)
    .join(',');

  return getTransporter().sendMail({
    from: `"${process.env.SMTP_FROM_NAME || 'Hotel'}" <${process.env.SMTP_USER}>`,
    to: destinatarios,
    subject: `Queja registrada - Folio ${queja.folio}`,
    html: plantillaQueja(queja)
  });
}

async function enviarCorreoCambioEstado(queja) {
  return getTransporter().sendMail({
    from: `"${process.env.SMTP_FROM_NAME || 'Hotel'}" <${process.env.SMTP_USER}>`,
    to: process.env.SMTP_NOTIFY_TO || process.env.SMTP_USER,
    subject: `Actualización de queja ${queja.folio}: ahora "${queja.estado}"`,
    html: `<p>La queja con folio <strong>${queja.folio}</strong> del huésped <strong>${queja.huesped_nombre}</strong> cambió de estado a: <strong>${queja.estado}</strong>.</p>`
  });
}

module.exports = { enviarCorreoQueja, enviarCorreoCambioEstado };
