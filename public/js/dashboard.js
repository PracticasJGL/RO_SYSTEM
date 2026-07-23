const PALETA = ['#0d3b66', '#4f9cf9', '#f4a261', '#2e7d32', '#c62828', '#6a1b9a', '#00838f', '#8d6e63'];

(async function init() {
  const usuario = await verificarSesionYRenderLayout('dashboard');
  if (!usuario) return;
  if (usuario.rol !== 'administrador') {
    document.querySelector('.page-body').innerHTML =
      '<div class="alert alert-warning">El dashboard completo solo está disponible para administradores.</div>';
    return;
  }

  const resp = await apiFetch('/.netlify/functions/dashboard');
  const data = await resp.json();
  if (!resp.ok) {
    document.querySelector('.page-body').innerHTML = `<div class="alert alert-danger">${data.error}</div>`;
    return;
  }

  document.getElementById('kpiTotal').textContent = data.resumen.total;
  document.getElementById('kpiAbiertas').textContent = data.resumen.abiertas;
  document.getElementById('kpiProceso').textContent = data.resumen.en_proceso;
  document.getElementById('kpiResueltas').textContent = data.resumen.resueltas + data.resumen.cerradas;
  document.getElementById('kpiTiempoProm').textContent =
    data.resumen.tiempo_promedio_horas !== null ? `${data.resumen.tiempo_promedio_horas} h` : 'Sin datos';
  document.getElementById('kpiPorcentaje').textContent = `${data.resumen.porcentaje_resolucion}%`;
  document.getElementById('kpiDeptoTop').textContent = data.departamentoTop ? data.departamentoTop.departamento : 'Sin datos';

  const cm = data.comparacionMensual;
  const diferencia = (cm.mes_actual || 0) - (cm.mes_anterior || 0);
  const signo = diferencia > 0 ? '+' : '';
  document.getElementById('kpiComparativo').textContent = `${cm.mes_actual || 0} (${signo}${diferencia})`;

  new Chart(document.getElementById('chartPorDia'), {
    type: 'line',
    data: {
      labels: data.porDia.map((d) => d.fecha),
      datasets: [{ label: 'Quejas', data: data.porDia.map((d) => d.total), borderColor: '#0d3b66', backgroundColor: 'rgba(13,59,102,0.1)', tension: 0.3, fill: true }]
    },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
  });

  new Chart(document.getElementById('chartPorMes'), {
    type: 'bar',
    data: { labels: data.porMes.map((m) => m.mes), datasets: [{ label: 'Quejas por mes', data: data.porMes.map((m) => m.total), backgroundColor: '#4f9cf9' }] },
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
  });

  new Chart(document.getElementById('chartDepartamento'), {
    type: 'bar',
    data: { labels: data.porDepartamento.map((d) => d.departamento), datasets: [{ data: data.porDepartamento.map((d) => d.total), backgroundColor: PALETA }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false } } }
  });

  new Chart(document.getElementById('chartTipo'), {
    type: 'pie',
    data: { labels: data.porTipo.map((t) => t.tipo), datasets: [{ data: data.porTipo.map((t) => t.total), backgroundColor: PALETA }] }
  });

  const coloresPrioridad = { Baja: '#2e7d32', Media: '#ed6c02', Alta: '#c62828', 'Crítica': '#6a1b9a' };
  new Chart(document.getElementById('chartPrioridad'), {
    type: 'doughnut',
    data: { labels: data.porPrioridad.map((p) => p.prioridad), datasets: [{ data: data.porPrioridad.map((p) => p.total), backgroundColor: data.porPrioridad.map((p) => coloresPrioridad[p.prioridad]) }] }
  });
})();
