(async function init() {
  const usuario = await verificarSesionYRenderLayout('nueva');
  if (!usuario) return;

  const resp = await apiFetch('/.netlify/functions/catalogos');
  const catalogos = await resp.json();

  const selDepto = document.getElementById('selDepartamento');
  catalogos.departamentos.forEach((d) => selDepto.insertAdjacentHTML('beforeend', `<option value="${d.id}">${d.nombre}</option>`));

  const selTipo = document.getElementById('selTipo');
  catalogos.tiposQueja.forEach((t) => selTipo.insertAdjacentHTML('beforeend', `<option value="${t.id}">${t.nombre}</option>`));

  const selResp = document.getElementById('selResponsable');
  catalogos.responsables.forEach((r) => selResp.insertAdjacentHTML('beforeend', `<option value="${r.id}">${r.nombre_completo}</option>`));

  document.getElementById('formQueja').addEventListener('submit', async (e) => {
    e.preventDefault();
    const alertaExito = document.getElementById('alertaExito');
    const alertaError = document.getElementById('alertaError');
    alertaExito.classList.add('hidden');
    alertaError.classList.add('hidden');

    const form = e.target;
    const payload = {
      huesped_nombre: form.huesped_nombre.value.trim(),
      habitacion: form.habitacion.value.trim(),
      huesped_email: form.huesped_email.value.trim(),
      huesped_telefono: form.huesped_telefono.value.trim() || null,
      departamento_id: Number(form.departamento_id.value),
      tipo_queja_id: Number(form.tipo_queja_id.value),
      prioridad: form.prioridad.value,
      responsable_id: form.responsable_id.value || null,
      descripcion: form.descripcion.value.trim(),
      accion_inmediata: form.accion_inmediata.value.trim() || null,
      observaciones: form.observaciones.value.trim() || null
    };

    try {
      const resp = await apiFetch('/.netlify/functions/quejas', { method: 'POST', body: JSON.stringify(payload) });
      const data = await resp.json();
      if (!resp.ok) {
        alertaError.textContent = data.error || 'No se pudo registrar la queja.';
        alertaError.classList.remove('hidden');
        return;
      }

      const archivos = form.evidencias.files;
      if (archivos.length > 0) {
        await subirEvidencias(data.queja.id, archivos);
      }

      alertaExito.textContent = `Queja registrada correctamente. Folio: ${data.queja.folio}. Se envió el correo de confirmación.`;
      alertaExito.classList.remove('hidden');
      form.reset();
      window.scrollTo(0, 0);
    } catch (err) {
      alertaError.textContent = 'Error de conexión con el servidor.';
      alertaError.classList.remove('hidden');
    }
  });
})();

async function subirEvidencias(quejaId, archivos) {
  const supabaseClient = await obtenerClienteSupabase();

  for (const archivo of archivos) {
    const rutaStorage = `${quejaId}/${Date.now()}-${archivo.name}`;

    const { error: errorSubida } = await supabaseClient.storage.from('evidencias').upload(rutaStorage, archivo, {
      contentType: archivo.type,
      upsert: false
    });
    if (errorSubida) {
      console.error('No se pudo subir el archivo', archivo.name, errorSubida.message);
      continue;
    }

    await apiFetch('/.netlify/functions/evidencias', {
      method: 'POST',
      body: JSON.stringify({
        queja_id: quejaId,
        nombre_archivo: archivo.name,
        ruta_storage: rutaStorage,
        tipo_mime: archivo.type
      })
    });
  }
}
