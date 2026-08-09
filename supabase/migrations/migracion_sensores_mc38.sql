-- Migracion aditiva para alarma MC-38.
-- No elimina tablas, sensores ni eventos existentes.

create index if not exists idx_dispositivos_mqtt_client_id
  on public.dispositivos (mqtt_client_id);

create index if not exists idx_sensores_dispositivo_gpio
  on public.sensores (dispositivo_id, pin_gpio);

create index if not exists idx_eventos_sistema_fecha
  on public.eventos (sistema_id, fecha_evento desc);

create index if not exists idx_eventos_sensor_fecha
  on public.eventos (sensor_id, fecha_evento desc);

create index if not exists idx_comandos_dispositivo_estado
  on public.comandos (dispositivo_id, estado, solicitado_en desc);

do $$
declare
  v_dispositivo_id uuid;
begin
  select id
    into v_dispositivo_id
  from public.dispositivos
  where mqtt_client_id = 'esp32_alarma_01'
  order by creado_en asc nulls last
  limit 1;

  if v_dispositivo_id is null then
    raise exception 'No existe dispositivo con mqtt_client_id=esp32_alarma_01';
  end if;

  update public.sensores
     set nombre = 'Sensor puerta principal',
         ubicacion = 'Puerta principal',
         tipo = 'MC-38',  -
         pin_gpio = 27,
         activo = true,
         actualizado_en = coalesce(now(), actualizado_en)
   where dispositivo_id = v_dispositivo_id
     and (
       pin_gpio = 27
       or lower(coalesce(ubicacion, '')) = 'puerta principal'
       or lower(coalesce(nombre, '')) like '%puerta%'
     );

  if not exists (
    select 1 from public.sensores
    where dispositivo_id = v_dispositivo_id
      and (
        pin_gpio = 27
        or lower(coalesce(ubicacion, '')) = 'puerta principal'
        or lower(coalesce(nombre, '')) like '%puerta%'
      )
  ) then
    insert into public.sensores (
      dispositivo_id,
      nombre,
      ubicacion,
      tipo,
      pin_gpio,
      estado_actual,
      activo,
      ultimo_cambio
    )
    values (
      v_dispositivo_id,
      'Sensor puerta principal',
      'Puerta principal',
      'MC-38',
      27,
      'CERRADO',
      true,
      now()
    );
  end if;

  update public.sensores
     set nombre = 'Sensor ventana',
         ubicacion = 'Ventana',
         tipo = 'MC-38',
         pin_gpio = 26,
         activo = true,
         actualizado_en = coalesce(now(), actualizado_en)
   where dispositivo_id = v_dispositivo_id
     and (
       pin_gpio = 26
       or lower(coalesce(ubicacion, '')) = 'ventana'
       or lower(coalesce(nombre, '')) like '%ventana%'
     );

  if not exists (
    select 1 from public.sensores
    where dispositivo_id = v_dispositivo_id
      and (
        pin_gpio = 26
        or lower(coalesce(ubicacion, '')) = 'ventana'
        or lower(coalesce(nombre, '')) like '%ventana%'
      )
  ) then
    insert into public.sensores (
      dispositivo_id,
      nombre,
      ubicacion,
      tipo,
      pin_gpio,
      estado_actual,
      activo,
      ultimo_cambio
    )
    values (
      v_dispositivo_id,
      'Sensor ventana',
      'Ventana',
      'MC-38',
      26,
      'CERRADO',
      true,
      now()
    );
  end if;
end $$;

create or replace function public.registrar_evento_sensor(
  p_mqtt_client_id text,
  p_estado_sensor text,
  p_gpio integer default null,
  p_sensor_id text default null,
  p_event_id text default null,
  p_origen text default 'mqtt',
  p_datos_adicionales jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dispositivo public.dispositivos%rowtype;
  v_sistema public.sistemas_alarma%rowtype;
  v_sensor public.sensores%rowtype;
  v_tipo_evento text;
  v_alarma_activada boolean := false;
  v_evento_id bigint;
  v_sensor_key text;
begin
  if p_mqtt_client_id is null or length(trim(p_mqtt_client_id)) = 0 then
    raise exception 'mqtt_client_id requerido';
  end if;

  if p_estado_sensor not in ('ABIERTO', 'CERRADO', 'DESCONOCIDO') then
    raise exception 'estado_sensor invalido: %', p_estado_sensor;
  end if;

  select *
    into v_dispositivo
  from public.dispositivos
  where mqtt_client_id = p_mqtt_client_id
    and activo = true
  order by creado_en asc nulls last
  limit 1
  for update;

  if v_dispositivo.id is null then
    raise exception 'dispositivo no registrado: %', p_mqtt_client_id;
  end if;

  select *
    into v_sistema
  from public.sistemas_alarma
  where id = v_dispositivo.sistema_id
  for update;

  if v_sistema.id is null then
    raise exception 'sistema no encontrado para dispositivo %', p_mqtt_client_id;
  end if;

  v_sensor_key := lower(replace(coalesce(p_sensor_id, ''), '_', ' '));

  select *
    into v_sensor
  from public.sensores
  where dispositivo_id = v_dispositivo.id
    and activo = true
    and (
      (p_gpio is not null and pin_gpio = p_gpio)
      or (v_sensor_key <> '' and lower(coalesce(ubicacion, '')) = v_sensor_key)
      or (v_sensor_key <> '' and lower(coalesce(nombre, '')) like '%' || v_sensor_key || '%')
    )
  order by
    case when p_gpio is not null and pin_gpio = p_gpio then 0 else 1 end,
    creado_en asc nulls last
  limit 1
  for update;

  if v_sensor.id is null then
    raise exception 'sensor no registrado para dispositivo %, gpio %, sensor %',
      p_mqtt_client_id, p_gpio, p_sensor_id;
  end if;

  update public.dispositivos
     set conectado = true,
         ultima_conexion = now(),
         actualizado_en = now()
   where id = v_dispositivo.id;

  if v_sensor.estado_actual = p_estado_sensor then
    return jsonb_build_object(
      'insertado', false,
      'motivo', 'estado_sin_cambios',
      'sensor_id', v_sensor.id,
      'estado_sensor', p_estado_sensor,
      'sistema_armado', v_sistema.armado,
      'sirena_activa', v_sistema.sirena_activa
    );
  end if;

  update public.sensores
     set estado_actual = p_estado_sensor,
         ultimo_cambio = now(),
         actualizado_en = now()
   where id = v_sensor.id;

  if p_estado_sensor = 'ABIERTO' and v_sistema.armado then
    v_tipo_evento := 'INTRUSION';
    v_alarma_activada := true;

    update public.sistemas_alarma
       set sirena_activa = true,
           actualizado_en = now()
     where id = v_sistema.id;
  elsif p_estado_sensor = 'ABIERTO' then
    v_tipo_evento := 'APERTURA';
  else
    v_tipo_evento := 'CIERRE';
  end if;

  insert into public.eventos (
    sistema_id,
    dispositivo_id,
    sensor_id,
    tipo_evento,
    estado_sensor,
    sistema_armado,
    alarma_activada,
    origen,
    fecha_evento,
    datos_adicionales
  )
  values (
    v_sistema.id,
    v_dispositivo.id,
    v_sensor.id,
    v_tipo_evento,
    p_estado_sensor,
    v_sistema.armado,
    v_alarma_activada,
    coalesce(nullif(p_origen, ''), 'mqtt'),
    now(),
    coalesce(p_datos_adicionales, '{}'::jsonb)
      || jsonb_build_object('event_id', p_event_id, 'gpio', p_gpio, 'sensor', p_sensor_id)
  )
  returning id into v_evento_id;

  return jsonb_build_object(
    'insertado', true,
    'evento_id', v_evento_id,
    'tipo_evento', v_tipo_evento,
    'sensor_id', v_sensor.id,
    'estado_sensor', p_estado_sensor,
    'sistema_armado', v_sistema.armado,
    'alarma_activada', v_alarma_activada
  );
end;
$$;

grant execute on function public.registrar_evento_sensor(
  text,
  text,
  integer,
  text,
  text,
  text,
  jsonb
) to service_role;

alter table public.sistemas_alarma enable row level security;
alter table public.dispositivos enable row level security;
alter table public.sensores enable row level security;
alter table public.eventos enable row level security;
alter table public.comandos enable row level security;

do $$
begin
  create policy "Lectura publica de sistemas"
    on public.sistemas_alarma for select
    to anon, authenticated
    using (true);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "Lectura publica de dispositivos"
    on public.dispositivos for select
    to anon, authenticated
    using (true);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "Lectura publica de sensores"
    on public.sensores for select
    to anon, authenticated
    using (true);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "Lectura publica de eventos"
    on public.eventos for select
    to anon, authenticated
    using (true);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create policy "Lectura publica de comandos"
    on public.comandos for select
    to anon, authenticated
    using (true);
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.sistemas_alarma;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.dispositivos;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.sensores;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.eventos;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.comandos;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- Consulta de verificacion:
-- select s.nombre, s.ubicacion, s.tipo, s.pin_gpio, s.estado_actual
-- from public.sensores s
-- join public.dispositivos d on d.id = s.dispositivo_id
-- where d.mqtt_client_id = 'esp32_alarma_01'
--   and s.ubicacion in ('Puerta principal', 'Ventana')
-- order by s.pin_gpio desc;
