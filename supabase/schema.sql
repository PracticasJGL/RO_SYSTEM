-- =========================================================
-- SISTEMA DE QUEJAS DE HOTEL — ESQUEMA PARA SUPABASE (Postgres)
-- Ejecutar completo en: Supabase Dashboard -> SQL Editor -> New query
-- =========================================================

-- ---------------------------------------------------------
-- CATÁLOGOS
-- ---------------------------------------------------------
create table public.departamentos (
  id serial primary key,
  nombre text not null unique,
  activo boolean not null default true
);
insert into public.departamentos (nombre) values
('Recepción'), ('Housekeeping'), ('Alimentos y Bebidas'), ('Mantenimiento'),
('Seguridad'), ('Reservaciones'), ('Concierge'), ('Spa/Gimnasio');

create table public.tipos_queja (
  id serial primary key,
  nombre text not null unique,
  activo boolean not null default true
);
insert into public.tipos_queja (nombre) values
('Limpieza'), ('Ruido'), ('Servicio al huésped'), ('Instalaciones/Mantenimiento'),
('Facturación'), ('Alimentos y Bebidas'), ('Wifi/Tecnología'), ('Otro');

create type prioridad_queja as enum ('Baja', 'Media', 'Alta', 'Crítica');
create type estado_queja as enum ('Abierta', 'En proceso', 'Resuelta', 'Cerrada');

-- ---------------------------------------------------------
-- PERFILES (extiende auth.users con nombre, rol y estado)
-- ---------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre_completo text not null,
  email text not null,
  rol text not null check (rol in ('administrador', 'capturista')) default 'capturista',
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

-- Al crear un usuario en Supabase Auth (Dashboard o admin.createUser), se crea
-- su perfil automáticamente leyendo nombre y rol desde los metadatos.
create function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, nombre_completo, email, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre_completo', new.email),
    new.email,
    coalesce(new.raw_user_meta_data->>'rol', 'capturista')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Función auxiliar para políticas RLS: ¿el usuario actual es administrador activo?
create function public.is_admin()
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and rol = 'administrador' and activo = true
  );
$$;

-- ---------------------------------------------------------
-- QUEJAS
-- ---------------------------------------------------------
create sequence public.quejas_folio_seq;

create table public.quejas (
  id uuid primary key default gen_random_uuid(),
  folio text not null unique,
  fecha_hora timestamptz not null default now(),
  huesped_nombre text not null,
  habitacion text not null,
  huesped_email text not null,
  huesped_telefono text,
  departamento_id int not null references public.departamentos(id),
  tipo_queja_id int not null references public.tipos_queja(id),
  prioridad prioridad_queja not null default 'Media',
  descripcion text not null,
  accion_inmediata text,
  responsable_id uuid references public.profiles(id),
  estado estado_queja not null default 'Abierta',
  observaciones text,
  capturista_id uuid not null references public.profiles(id),
  fecha_resolucion timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index idx_quejas_estado on public.quejas(estado);
create index idx_quejas_departamento on public.quejas(departamento_id);
create index idx_quejas_prioridad on public.quejas(prioridad);
create index idx_quejas_fecha on public.quejas(fecha_hora);
create index idx_quejas_capturista on public.quejas(capturista_id);

-- Folio automático tipo Q-YYYYMMDD-00001, generado por trigger
create function public.generar_folio()
returns trigger language plpgsql as $$
begin
  if new.folio is null then
    new.folio := 'Q-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.quejas_folio_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;

create trigger trg_folio before insert on public.quejas
  for each row execute procedure public.generar_folio();

create function public.marcar_actualizado()
returns trigger language plpgsql as $$
begin
  new.actualizado_en := now();
  if new.estado in ('Resuelta', 'Cerrada') and old.estado not in ('Resuelta', 'Cerrada') then
    new.fecha_resolucion := now();
  end if;
  return new;
end;
$$;

create trigger trg_actualizado before update on public.quejas
  for each row execute procedure public.marcar_actualizado();

-- ---------------------------------------------------------
-- EVIDENCIAS (metadatos; el archivo físico vive en Supabase Storage)
-- ---------------------------------------------------------
create table public.evidencias (
  id uuid primary key default gen_random_uuid(),
  queja_id uuid not null references public.quejas(id) on delete cascade,
  nombre_archivo text not null,
  ruta_storage text not null,
  tipo_mime text,
  subido_por uuid not null references public.profiles(id),
  subido_en timestamptz not null default now()
);

-- ---------------------------------------------------------
-- HISTORIAL DE CAMBIOS (auditoría automática vía trigger)
-- ---------------------------------------------------------
create table public.historial_cambios (
  id bigint generated always as identity primary key,
  queja_id uuid not null references public.quejas(id) on delete cascade,
  usuario_id uuid references public.profiles(id),
  campo_modificado text not null,
  valor_anterior text,
  valor_nuevo text,
  fecha_cambio timestamptz not null default now()
);

create function public.auditar_cambio_queja()
returns trigger language plpgsql security definer as $$
begin
  if tg_op = 'INSERT' then
    insert into public.historial_cambios (queja_id, usuario_id, campo_modificado, valor_anterior, valor_nuevo)
    values (new.id, new.capturista_id, 'creacion', null, 'Queja creada con folio ' || new.folio);
    return new;
  end if;

  if new.estado is distinct from old.estado then
    insert into public.historial_cambios (queja_id, usuario_id, campo_modificado, valor_anterior, valor_nuevo)
    values (new.id, coalesce(auth.uid(), new.capturista_id), 'estado', old.estado::text, new.estado::text);
  end if;
  if new.responsable_id is distinct from old.responsable_id then
    insert into public.historial_cambios (queja_id, usuario_id, campo_modificado, valor_anterior, valor_nuevo)
    values (new.id, coalesce(auth.uid(), new.capturista_id), 'responsable_id', old.responsable_id::text, new.responsable_id::text);
  end if;
  if new.descripcion is distinct from old.descripcion then
    insert into public.historial_cambios (queja_id, usuario_id, campo_modificado, valor_anterior, valor_nuevo)
    values (new.id, coalesce(auth.uid(), new.capturista_id), 'descripcion', old.descripcion, new.descripcion);
  end if;
  return new;
end;
$$;

create trigger trg_auditoria_insert after insert on public.quejas
  for each row execute procedure public.auditar_cambio_queja();
create trigger trg_auditoria_update after update on public.quejas
  for each row execute procedure public.auditar_cambio_queja();

-- =========================================================
-- ROW LEVEL SECURITY
-- Nota: las Netlify Functions usan la clave secreta (service role), que
-- salta RLS por diseño. Estas políticas quedan como segunda capa de defensa
-- y por si alguna vez se consulta Supabase directo con la clave pública.
-- =========================================================
alter table public.profiles enable row level security;
alter table public.quejas enable row level security;
alter table public.evidencias enable row level security;
alter table public.historial_cambios enable row level security;
alter table public.departamentos enable row level security;
alter table public.tipos_queja enable row level security;

create policy catalogos_select_departamentos on public.departamentos for select to authenticated using (true);
create policy catalogos_select_tipos on public.tipos_queja for select to authenticated using (true);

create policy profiles_select_self on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin());

create policy quejas_select on public.quejas for select to authenticated
  using (capturista_id = auth.uid() or public.is_admin());
create policy quejas_insert on public.quejas for insert to authenticated
  with check (capturista_id = auth.uid());
create policy quejas_update_capturista on public.quejas for update to authenticated
  using (capturista_id = auth.uid() and estado = 'Abierta')
  with check (capturista_id = auth.uid());
create policy quejas_update_admin on public.quejas for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy evidencias_select on public.evidencias for select to authenticated
  using (exists (select 1 from public.quejas q where q.id = queja_id and (q.capturista_id = auth.uid() or public.is_admin())));
create policy evidencias_insert on public.evidencias for insert to authenticated
  with check (exists (select 1 from public.quejas q where q.id = queja_id and (q.capturista_id = auth.uid() or public.is_admin())));

create policy historial_select on public.historial_cambios for select to authenticated
  using (exists (select 1 from public.quejas q where q.id = queja_id and (q.capturista_id = auth.uid() or public.is_admin())));

-- =========================================================
-- STORAGE: bucket privado para evidencias (el navegador sube directo aquí)
-- =========================================================
insert into storage.buckets (id, name, public) values ('evidencias', 'evidencias', false)
on conflict (id) do nothing;

create policy storage_evidencias_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidencias');
create policy storage_evidencias_select on storage.objects for select to authenticated
  using (bucket_id = 'evidencias');

-- =========================================================
-- FUNCIONES RPC PARA EL DASHBOARD
-- Las Netlify Functions las invocan con supabase.rpc('nombre'); Postgres hace
-- el trabajo pesado de agregación en vez de traer todas las filas a Node.
-- =========================================================
create function public.dashboard_resumen()
returns json language sql stable as $$
  select json_build_object(
    'total', count(*),
    'abiertas', count(*) filter (where estado = 'Abierta'),
    'en_proceso', count(*) filter (where estado = 'En proceso'),
    'resueltas', count(*) filter (where estado = 'Resuelta'),
    'cerradas', count(*) filter (where estado = 'Cerrada'),
    'tiempo_promedio_horas', round(extract(epoch from avg(fecha_resolucion - fecha_hora) filter (where fecha_resolucion is not null)) / 3600, 1),
    'porcentaje_resolucion', case when count(*) = 0 then 0
      else round(100.0 * count(*) filter (where estado in ('Resuelta','Cerrada')) / count(*), 1) end
  ) from public.quejas;
$$;

create function public.dashboard_por_departamento()
returns table(departamento text, total bigint) language sql stable as $$
  select d.nombre, count(*) from public.quejas q join public.departamentos d on d.id = q.departamento_id
  group by d.nombre order by count(*) desc;
$$;

create function public.dashboard_por_tipo()
returns table(tipo text, total bigint) language sql stable as $$
  select t.nombre, count(*) from public.quejas q join public.tipos_queja t on t.id = q.tipo_queja_id
  group by t.nombre order by count(*) desc;
$$;

create function public.dashboard_por_prioridad()
returns table(prioridad text, total bigint) language sql stable as $$
  select prioridad::text, count(*) from public.quejas group by prioridad;
$$;

create function public.dashboard_por_dia(dias int default 14)
returns table(fecha date, total bigint) language sql stable as $$
  select fecha_hora::date, count(*) from public.quejas
  where fecha_hora >= current_date - dias
  group by fecha_hora::date order by 1;
$$;

create function public.dashboard_por_mes(meses int default 12)
returns table(mes text, total bigint) language sql stable as $$
  select to_char(fecha_hora, 'YYYY-MM'), count(*) from public.quejas
  where fecha_hora >= current_date - (meses || ' months')::interval
  group by 1 order by 1;
$$;

create function public.dashboard_comparacion_mensual()
returns json language sql stable as $$
  select json_build_object(
    'mes_actual', count(*) filter (where to_char(fecha_hora,'YYYY-MM') = to_char(now(),'YYYY-MM')),
    'mes_anterior', count(*) filter (where to_char(fecha_hora,'YYYY-MM') = to_char(now() - interval '1 month','YYYY-MM'))
  ) from public.quejas;
$$;

-- =========================================================
-- USUARIO ADMINISTRADOR INICIAL
-- No se puede crear un usuario de Auth por SQL. Créalo desde
-- Supabase Dashboard -> Authentication -> Add user, asigna en
-- "User Metadata": { "nombre_completo": "Tu nombre", "rol": "administrador" }
-- y confirma el correo manualmente ahí mismo.
-- =========================================================
