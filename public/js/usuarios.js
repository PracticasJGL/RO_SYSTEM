let modalUsuario;

(async function init() {
  const usuario = await verificarSesionYRenderLayout('usuarios');
  if (!usuario) return;
  if (usuario.rol !== 'administrador') {
    document.querySelector('.page-body').innerHTML = '<div class="alert alert-warning">Acceso solo para administradores.</div>';
    return;
  }
  modalUsuario = new bootstrap.Modal(document.getElementById('modalUsuario'));
  await cargarUsuarios();
})();

async function cargarUsuarios() {
  const resp = await apiFetch('/.netlify/functions/usuarios');
  const data = await resp.json();
  const tbody = document.getElementById('tablaUsuarios');

  if (!resp.ok) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">${data.error}</td></tr>`;
    return;
  }

  tbody.innerHTML = data.usuarios
    .map(
      (u) => `
    <tr>
      <td>${u.nombre_completo}</td>
      <td>${u.email}</td>
      <td class="text-capitalize">${u.rol}</td>
      <td>${u.activo ? '<span class="badge-pill badge-estado-Resuelta">Activo</span>' : '<span class="badge-pill badge-estado-Cerrada">Inactivo</span>'}</td>
      <td class="text-end">
        <button class="btn btn-sm btn-outline-secondary" onclick='editarUsuario(${JSON.stringify(u).replace(/'/g, "&#39;")})'><i class="fa-solid fa-pen"></i></button>
        ${
          u.activo
            ? `<button class="btn btn-sm btn-outline-danger" onclick="toggleActivo('${u.id}', false)"><i class="fa-solid fa-user-slash"></i></button>`
            : `<button class="btn btn-sm btn-outline-success" onclick="toggleActivo('${u.id}', true)"><i class="fa-solid fa-user-check"></i></button>`
        }
      </td>
    </tr>`
    )
    .join('');
}

function prepararNuevoUsuario() {
  document.getElementById('tituloModalUsuario').textContent = 'Nuevo usuario';
  document.getElementById('usuarioId').value = '';
  document.getElementById('nombreCompleto').value = '';
  document.getElementById('emailUsuario').value = '';
  document.getElementById('passwordUsuario').value = '';
  document.getElementById('rolUsuario').value = 'capturista';
  document.getElementById('grupoPassword').classList.remove('hidden');
  document.getElementById('emailUsuario').disabled = false;
  document.getElementById('alertaModal').classList.add('hidden');
}

function editarUsuario(u) {
  document.getElementById('tituloModalUsuario').textContent = 'Editar usuario';
  document.getElementById('usuarioId').value = u.id;
  document.getElementById('nombreCompleto').value = u.nombre_completo;
  document.getElementById('emailUsuario').value = u.email;
  document.getElementById('emailUsuario').disabled = true; // el correo es el identificador en Supabase Auth, no se edita aquí
  document.getElementById('rolUsuario').value = u.rol;
  document.getElementById('grupoPassword').classList.add('hidden');
  document.getElementById('alertaModal').classList.add('hidden');
  modalUsuario.show();
}

async function guardarUsuario() {
  const id = document.getElementById('usuarioId').value;
  const nombre_completo = document.getElementById('nombreCompleto').value.trim();
  const email = document.getElementById('emailUsuario').value.trim();
  const password = document.getElementById('passwordUsuario').value;
  const rol = document.getElementById('rolUsuario').value;
  const alerta = document.getElementById('alertaModal');
  alerta.classList.add('hidden');

  try {
    let resp, data;
    if (id) {
      resp = await apiFetch(`/.netlify/functions/usuarios-detalle?id=${id}`, {
        method: 'PUT',
        body: JSON.stringify({ nombre_completo, rol })
      });
      data = await resp.json();
    } else {
      resp = await apiFetch('/.netlify/functions/usuarios', {
        method: 'POST',
        body: JSON.stringify({ nombre_completo, email, password, rol })
      });
      data = await resp.json();
    }
    if (!resp.ok) {
      alerta.textContent = data.error || 'No se pudo guardar el usuario.';
      alerta.classList.remove('hidden');
      return;
    }
    modalUsuario.hide();
    await cargarUsuarios();
  } catch (err) {
    alerta.textContent = 'Error de conexión con el servidor.';
    alerta.classList.remove('hidden');
  }
}

async function toggleActivo(id, activar) {
  await apiFetch(`/.netlify/functions/usuarios-detalle?id=${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ accion: activar ? 'activar' : 'desactivar' })
  });
  await cargarUsuarios();
}
