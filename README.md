# Sistema de Gestión de Quejas de Huéspedes — Netlify + Supabase

Versión 100% en la nube: sin servidor propio, sin base de datos local.
- **Frontend:** HTML + Bootstrap 5 + Chart.js (estático, en `public/`).
- **Backend:** Netlify Functions (Node.js serverless).
- **Base de datos, autenticación y archivos:** Supabase (Postgres + Auth + Storage).

## 1. Crear el proyecto en Supabase

1. Ve a [supabase.com](https://supabase.com) y crea un proyecto nuevo (plan gratis).
2. Entra a **SQL Editor** → *New query*, pega el contenido completo de `supabase/schema.sql` y ejecútalo. Esto crea las tablas, los triggers de folio/auditoría, las políticas de seguridad y el bucket de Storage para evidencias.
3. Ve a **Authentication → Users → Add user**. Crea tu usuario administrador (correo + contraseña), y en **User Metadata** agrega:
   ```json
   { "nombre_completo": "Tu nombre", "rol": "administrador" }
   ```
   El trigger crea automáticamente su fila en `profiles` con ese rol.
4. En **Project Settings → API** copia:
   - Project URL → `SUPABASE_URL`
   - la clave "publishable" (antes "anon") → `SUPABASE_PUBLISHABLE_KEY`
   - la clave "secret" (antes "service_role") → `SUPABASE_SECRET_KEY`

## 2. Subir el proyecto a GitHub

```bash
git init
git add .
git commit -m "Sistema de quejas - Netlify + Supabase"
git remote add origin <tu-repositorio>
git push -u origin main
```

## 3. Desplegar en Netlify

1. En [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project** → conecta tu repo de GitHub.
2. Build settings: Netlify detecta `netlify.toml` automáticamente (publish: `public`, functions: `netlify/functions`). No hay build command (es HTML estático + functions).
3. En **Site configuration → Environment variables**, agrega todas las de `.env.example`:
   - `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_NAME`, `SMTP_NOTIFY_TO`
   - `HOTEL_NAME`, `HOTEL_LOGO_URL`, `HOTEL_PRIMARY_COLOR`
4. Deploy. Netlify te da una URL tipo `https://tu-sitio.netlify.app`, ya con HTTPS. Todo el sistema queda ahí, sin instalar nada en ninguna computadora.

## 4. Probar

Entra a tu URL de Netlify → deberías ir a `login.html` → inicia sesión con el correo/contraseña del administrador que creaste en el paso 1.3.

## 5. Cómo quedó resuelto cada punto de tu esquema de migración

- **Rutas:** todo el frontend llama a `/.netlify/functions/...` en vez de `/api/...`.
- **Token:** el login guarda `token`, `refresh_token` y `usuario` en `localStorage`; `common.js` los adjunta automáticamente (`Authorization: Bearer ...`) en cada llamada vía el helper `apiFetch`.
- **`me`:** valida el token contra Supabase Auth y devuelve el perfil (incluye `rol`).
- **Protección de pantallas:** cada página llama primero a `verificarSesionYRenderLayout()`, que redirige a `login.html` si no hay token válido.
- **Roles:** el sistema mantiene los dos roles que ya tenías (`administrador` y `capturista`) — ajusté tu plantilla original (que asumía login solo-admin) porque los capturistas de recepción también necesitan entrar a registrar quejas; el `dashboard.html` y `usuarios.html` sí siguen bloqueados solo para administrador, ahí mismo y también en cada function correspondiente.
- **Variables de entorno:** se usan exactamente los nombres que pediste (`SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`), aunque `SUPABASE_JWKS_URL` queda reservada para una futura optimización (validar el JWT localmente con la librería `jose` en vez de llamar a Supabase Auth en cada request); por ahora se valida con `supabase.auth.getUser(token)`, que es más simple y ya es seguro.

## 6. Notas técnicas importantes

- **Evidencias (fotos/PDF):** se suben directo del navegador a Supabase Storage (bucket privado `evidencias`) usando el SDK de Supabase vía CDN — así no pasan por una Netlify Function, evitando el límite de tamaño de payload de las functions. Solo se descargan mediante URLs firmadas de 5 minutos que genera `/.netlify/functions/evidencias`.
- **Folio, auditoría y fecha de resolución:** ya no los calcula el código de Node — los generan triggers de Postgres directamente en `supabase/schema.sql` (más confiable y sin condiciones de carrera).
- **Dashboard:** las agregaciones (por depto, por mes, % de resolución, etc.) las calcula Postgres vía funciones RPC (`dashboard_resumen`, `dashboard_por_mes`, ...), no JavaScript — Node solo llama y junta los resultados.
- **Seguridad:** las Netlify Functions usan la clave secreta (que salta RLS) y validan el rol manualmente en cada endpoint, tal como pediste. Además dejé las políticas RLS activas en las tablas como segunda capa de defensa, por si algún día se consulta Supabase directo con la clave pública.
- **Sin servidor propio:** no hay Express, ni PM2, ni MySQL que mantener — Netlify y Supabase escalan y se mantienen solos.

## 7. Estructura del proyecto

```
hotel-quejas-netlify/
├── netlify.toml                  # config de Netlify (functions + publish dir)
├── supabase/schema.sql           # tablas, RLS, triggers y funciones RPC
├── netlify/functions/
│   ├── _shared/                  # cliente Supabase, validación de token, mailer
│   ├── auth.js, me.js, logout.js, config.js
│   ├── catalogos.js
│   ├── quejas.js, quejas-detalle.js, evidencias.js
│   ├── usuarios.js, usuarios-detalle.js
│   ├── dashboard.js
│   └── reportes-excel.js, reportes-pdf.js
└── public/                        # frontend estático (HTML + Bootstrap + JS)
    ├── login.html, index.html, dashboard.html, quejas.html, nueva-queja.html, usuarios.html
    ├── css/style.css
    └── js/ (common.js, login inline, dashboard.js, quejas.js, nueva-queja.js, usuarios.js)
```
