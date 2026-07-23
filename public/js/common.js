// ---------------------------------------------------------------
// Sesión basada en token (localStorage), en vez de cookies de servidor.
// ---------------------------------------------------------------
let USUARIO_ACTUAL = null;

function obtenerToken() {
  return localStorage.getItem('token');
}

// Wrapper de fetch que agrega el header Authorization automáticamente.
async function apiFetch(ruta, opciones = {}) {
  const token = obtenerToken();
  const headers = { ...(opciones.headers || {}) };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (opciones.body && !(opciones.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  return fetch(ruta, { ...opciones, headers });
}

async function verificarSesionYRenderLayout(paginaActiva) {
  const token = obtenerToken();
  if (!token) {
    window.location.href = 'login.html';
    return null;
  }

  try {
    const resp = await apiFetch('/.netlify/functions/me');
    if (!resp.ok) {
      localStorage.removeItem('token');
      localStorage.removeItem('usuario');
      window.location.href = 'login.html';
      return null;
    }
    const data = await resp.json();
    USUARIO_ACTUAL = data.usuario;
    localStorage.setItem('usuario', JSON.stringify(data.usuario));
    renderSidebar(paginaActiva);
    renderTopbar();
    return USUARIO_ACTUAL;
  } catch (err) {
    window.location.href = 'login.html';
    return null;
  }
}

function renderSidebar(paginaActiva) {
  const esAdmin = USUARIO_ACTUAL.rol === 'administrador';
  const items = [
    { id: 'dashboard', href: 'dashboard.html', icon: 'fa-chart-line', label: 'Dashboard', soloAdmin: true },
    { id: 'quejas', href: 'quejas.html', icon: 'fa-list-check', label: 'Quejas' },
    { id: 'nueva', href: 'nueva-queja.html', icon: 'fa-square-plus', label: 'Nueva queja' },
    { id: 'usuarios', href: 'usuarios.html', icon: 'fa-users-gear', label: 'Usuarios', soloAdmin: true }
  ];

  const html = `
    <div class="sidebar" id="sidebar">
      <div class="brand">
        Sistema de Quejas
        <small>${window.HOTEL_NAME || 'Hotel'}</small>
      </div>
      <nav class="nav flex-column py-2">
        ${items
          .filter((it) => !it.soloAdmin || esAdmin)
          .map(
            (it) => `
          <a class="nav-link ${it.id === paginaActiva ? 'active' : ''}" href="${it.href}">
            <i class="fa-solid ${it.icon}"></i> ${it.label}
          </a>`
          )
          .join('')}
      </nav>
    </div>`;
  document.body.insertAdjacentHTML('afterbegin', html);
}

function renderTopbar() {
  const iniciales = USUARIO_ACTUAL.nombre_completo
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const html = `
    <div class="topbar">
      <button class="btn btn-sm btn-outline-secondary d-md-none" onclick="document.getElementById('sidebar').classList.toggle('abierto')">
        <i class="fa-solid fa-bars"></i>
      </button>
      <div class="fw-semibold text-secondary" id="tituloPagina"></div>
      <div class="d-flex align-items-center gap-2">
        <span class="text-muted small d-none d-sm-inline">${USUARIO_ACTUAL.nombre_completo} · <em>${USUARIO_ACTUAL.rol}</em></span>
        <div class="avatar-circulo">${iniciales}</div>
        <button class="btn btn-sm btn-outline-danger" onclick="cerrarSesion()"><i class="fa-solid fa-right-from-bracket"></i></button>
      </div>
    </div>`;
  const contenedor = document.querySelector('.main-content');
  contenedor.insertAdjacentHTML('afterbegin', html);
}

async function cerrarSesion() {
  await apiFetch('/.netlify/functions/logout', { method: 'POST' }).catch(() => {});
  localStorage.removeItem('token');
  localStorage.removeItem('usuario');
  window.location.href = 'login.html';
}

function badgePrioridad(prioridad) {
  return `<span class="badge-pill badge-prioridad-${prioridad}">${prioridad}</span>`;
}

function badgeEstado(estado) {
  const clase = estado.replace(' ', '_');
  return `<span class="badge-pill badge-estado-${clase}">${estado}</span>`;
}

function formatearFecha(fecha) {
  if (!fecha) return '-';
  const d = new Date(fecha);
  return d.toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------
// Cliente de Supabase en el navegador (solo para subir evidencias
// directo a Storage; todo lo demás pasa por las Netlify Functions).
// ---------------------------------------------------------------
let SUPABASE_BROWSER = null;

async function obtenerClienteSupabase() {
  if (SUPABASE_BROWSER) return SUPABASE_BROWSER;
  const resp = await fetch('/.netlify/functions/config');
  const cfg = await resp.json();
  window.HOTEL_NAME = cfg.hotelName;
  const { createClient } = supabase; // global expuesto por el script CDN de supabase-js
  SUPABASE_BROWSER = createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  // Le damos la sesión actual (nuestro access_token) para que las políticas
  // de Storage que dependen de auth.uid() funcionen al subir el archivo.
  const token = obtenerToken();
  if (token) {
    await SUPABASE_BROWSER.auth.setSession({ access_token: token, refresh_token: localStorage.getItem('refresh_token') || '' });
  }
  return SUPABASE_BROWSER;
}
