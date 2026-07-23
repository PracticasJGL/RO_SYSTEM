let CATALOGOS = null;

(async function init() {
  const usuario = await verificarSesionYRenderLayout('quejas');
  if (!usuario) return;

  if (usuario.rol !== 'administrador') {
    document.getElementById('botonesReporte').querySelectorAll('#btnExcel, #btnPdf').forEach((el) => el.classList.add('hidden'));
  }

  await cargarCatalogos();
  await cargarQuejas();

  document.getElementById('formFiltros').addEventListener('submit', async (e) => {
    e.preventDefault();
    await cargarQuejas();
  });
  document.getElementById('btnLimpiar').addEventListener('click', async () => {
    document.getElementById('formFiltros').reset();
    await cargarQuejas();
  });
  document.getElementById('btnExcel').addEventListener('click', () => descargarReporte('excel'));
  document.getElementById('btnPdf').addEventListener('click', () => descargarReporte('pdf'));
})();

async function cargarCatalogos() {
  const resp = await apiFetch('/.netlify/functions/catalogos');
  CATALOGOS = await resp.json();

  const selDepto = document.querySelector('select[name="departamento_id"]');
  CATALOGOS.departamentos.forEach((d) => selDepto.insertAdjacentHTML('beforeend', `<option value="${d.id}">${d.nombre}</option>`));

  const selEstado = document.querySelector('select[name="estado_id"]');
  selEstado.name = 'estado'; // la API ahora filtra por el texto del estado, no por un id numérico
  CATALOGOS.estados.forEach((e) => selEstado.insertAdjacentHTML('beforeend', `<option value="${e}">${e}</option>`));
}

function construirQueryFiltros() {
  const form = document.getElementById('formFiltros');
  const datos = new FormData(form);
  const params = new URLSearchParams();
  for (const [k, v] of datos.entries()) {
    if (v) params.append(k, v);
  }
  return params.toString();
}

async function cargarQuejas() {
  const query = construirQueryFiltros();
  const resp = await apiFetch(`/.netlify/functions/quejas?${query}`);
  const data = await resp.json();
  const tbody = document.getElementById('tablaBody');

  if (!resp.ok) {
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-4">${data.error}</td></tr>`;
    return;
  }
  if (!data.quejas || data.quejas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4">No se encontraron quejas.</td></tr>';
    return;
  }

  tbody.innerHTML = data.quejas
    .map(
      (q) => `
    <tr onclick="verDetalle('${q.id}')">
      <td class="fw-semibold">${q.folio}</td>
      <td>${formatearFecha(q.fecha_hora)}</td>
      <td>${q.huesped_nombre}</td>
      <td>${q.habitacion}</td>
      <td>${q.departamentos?.nombre || ''}</td>
      <td>${badgePrioridad(q.prioridad)}</td>
      <td>${badgeEstado(q.estado)}</td>
      <td>${q.responsable?.nombre_completo || '<span class="text-muted">Sin asignar</span>'}</td>
    </tr>`
    )
    .join('');
}

async function descargarReporte(tipo) {
  const query = construirQueryFiltros();
  const resp = await apiFetch(`/.netlify/functions/reportes-${tipo}?${query}`);
  if (!resp.ok) {
    alert('No se pudo generar el reporte.');
    return;
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tipo === 'excel' ? 'reporte_quejas.xlsx' : 'reporte_quejas.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function verDetalle(id) {
  const modalEl = document.getElementById('modalDetalle');
  const modal = new bootstrap.Modal(modalEl);
  const body = document.getElementById('modalDetalleBody');
  body.innerHTML = 'Cargando...';
  modal.show();

  const resp = await apiFetch(`/.netlify/functions/quejas-detalle?id=${id}`);
  const data = await resp.json();
  if (!resp.ok) {
    body.innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
    return;
  }

  const q = data.queja;
  const esAdmin = USUARIO_ACTUAL.rol === 'administrador';

  const opcionesEstado = CATALOGOS.estados
    .map((e) => `<option value="${e}" ${e === q.estado ? 'selected' : ''}>${e}</option>`)
    .join('');

  const evidenciasHtml = data.evidencias.length
    ? data.evidencias
        .map((ev) => `<button type="button" class="btn btn-sm btn-outline-secondary me-1 mb-1" onclick="abrirEvidencia('${ev.ruta_storage}')"><i class="fa-solid fa-paperclip me-1"></i>${ev.nombre_archivo}</button>`)
        .join('')
    : '<span class="text-muted">Sin evidencias adjuntas</span>';

  const historialHtml = data.historial
    .map((h) => `<li class="mb-1"><small class="text-muted">${formatearFecha(h.fecha_cambio)}</small> — <strong>${h.usuario?.nombre_completo || 'Sistema'}</strong> modificó <em>${h.campo_modificado}</em>${h.valor_nuevo ? `: ${h.valor_nuevo}` : ''}</li>`)
    .join('');

  body.innerHTML = `
    <div class="d-flex justify-content-between mb-3">
      <div><span class="fw-bold fs-5">${q.folio}</span> ${badgePrioridad(q.prioridad)} ${badgeEstado(q.estado)}</div>
      <small class="text-muted">${formatearFecha(q.fecha_hora)}</small>
    </div>
    <div class="row g-2 mb-2 small">
      <div class="col-6"><strong>Huésped:</strong> ${q.huesped_nombre}</div>
      <div class="col-6"><strong>Habitación:</strong> ${q.habitacion}</div>
      <div class="col-6"><strong>Correo:</strong> ${q.huesped_email}</div>
      <div class="col-6"><strong>Teléfono:</strong> ${q.huesped_telefono || '-'}</div>
      <div class="col-6"><strong>Departamento:</strong> ${q.departamentos?.nombre || ''}</div>
      <div class="col-6"><strong>Tipo:</strong> ${q.tipos_queja?.nombre || ''}</div>
      <div class="col-6"><strong>Responsable:</strong> ${q.responsable?.nombre_completo || 'Sin asignar'}</div>
      <div class="col-6"><strong>Capturado por:</strong> ${q.capturista?.nombre_completo || ''}</div>
    </div>
    <p><strong>Descripción:</strong><br>${q.descripcion}</p>
    ${q.accion_inmediata ? `<p><strong>Acción inmediata:</strong><br>${q.accion_inmediata}</p>` : ''}
    ${q.observaciones ? `<p><strong>Observaciones:</strong><br>${q.observaciones}</p>` : ''}
    <p><strong>Evidencias:</strong><br>${evidenciasHtml}</p>

    ${
      esAdmin
        ? `<div class="border rounded p-3 mb-3 bg-light">
            <strong>Gestión (administrador)</strong>
            <div class="row g-2 mt-1">
              <div class="col-6">
                <label class="form-label small mb-1">Cambiar estado</label>
                <select class="form-select form-select-sm" id="selEstadoNuevo">${opcionesEstado}</select>
              </div>
              <div class="col-6">
                <label class="form-label small mb-1">Asignar responsable</label>
                <select class="form-select form-select-sm" id="selResponsable">
                  <option value="">Sin asignar</option>
                  ${CATALOGOS.responsables.map((r) => `<option value="${r.id}" ${r.id === q.responsable_id ? 'selected' : ''}>${r.nombre_completo}</option>`).join('')}
                </select>
              </div>
            </div>
            <button class="btn btn-sm btn-primario-hotel mt-2" onclick="guardarGestion('${q.id}')">Guardar cambios</button>
          </div>`
        : ''
    }

    <strong>Historial de cambios</strong>
    <ul class="small mt-2">${historialHtml || '<li class="text-muted">Sin cambios registrados.</li>'}</ul>
  `;
}

async function abrirEvidencia(rutaStorage) {
  const resp = await apiFetch(`/.netlify/functions/evidencias?ruta=${encodeURIComponent(rutaStorage)}`);
  const data = await resp.json();
  if (!resp.ok) {
    alert(data.error || 'No se pudo abrir el archivo.');
    return;
  }
  window.open(data.url, '_blank');
}

async function guardarGestion(id) {
  const estado = document.getElementById('selEstadoNuevo').value;
  const responsable_id = document.getElementById('selResponsable').value || null;

  await apiFetch(`/.netlify/functions/quejas-detalle?id=${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ estado })
  });
  await apiFetch(`/.netlify/functions/quejas-detalle?id=${id}`, {
    method: 'PUT',
    body: JSON.stringify({ responsable_id })
  });

  bootstrap.Modal.getInstance(document.getElementById('modalDetalle')).hide();
  await cargarQuejas();
}
