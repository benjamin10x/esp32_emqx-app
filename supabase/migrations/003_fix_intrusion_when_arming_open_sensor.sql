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
    if p_estado_sensor = 'ABIERTO' and v_sistema.armado and not v_sistema.sirena_activa then
      update public.sistemas_alarma
         set sirena_activa = true,
             actualizado_en = now()
       where id = v_sistema.id;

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
        'INTRUSION',
        p_estado_sensor,
        true,
        true,
        coalesce(nullif(p_origen, ''), 'mqtt'),
        now(),
        coalesce(p_datos_adicionales, '{}'::jsonb)
          || jsonb_build_object('event_id', p_event_id, 'gpio', p_gpio, 'sensor', p_sensor_id, 'motivo', 'sensor_abierto_al_armar')
      )
      returning id into v_evento_id;

      return jsonb_build_object(
        'insertado', true,
        'evento_id', v_evento_id,
        'tipo_evento', 'INTRUSION',
        'sensor_id', v_sensor.id,
        'estado_sensor', p_estado_sensor,
        'sistema_armado', true,
        'alarma_activada', true
      );
    end if;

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
