create table if not exists public.push_tokens (
  id bigint generated always as identity primary key,
  token text not null unique,
  plataforma text not null default 'android'
    check (plataforma in ('android', 'ios')),
  dispositivo text,
  usuario_id uuid null references auth.users(id) on delete set null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.push_tokens
  add column if not exists token text,
  add column if not exists plataforma text default 'android',
  add column if not exists dispositivo text,
  add column if not exists usuario_id uuid null references auth.users(id) on delete set null,
  add column if not exists activo boolean default true,
  add column if not exists creado_en timestamptz default now(),
  add column if not exists actualizado_en timestamptz default now();

update public.push_tokens
   set plataforma = coalesce(nullif(plataforma, ''), 'android'),
       activo = coalesce(activo, true),
       creado_en = coalesce(creado_en, now()),
       actualizado_en = coalesce(actualizado_en, now());

alter table public.push_tokens
  alter column plataforma set not null,
  alter column plataforma set default 'android',
  alter column activo set not null,
  alter column activo set default true,
  alter column creado_en set not null,
  alter column creado_en set default now(),
  alter column actualizado_en set not null,
  alter column actualizado_en set default now();

do $$
begin
  if not exists (select 1 from public.push_tokens where token is null) then
    alter table public.push_tokens
      alter column token set not null;
  end if;
end $$;

do $$
begin
  alter table public.push_tokens
    add constraint push_tokens_plataforma_check
    check (plataforma in ('android', 'ios'));
exception
  when duplicate_object then null;
end $$;

create unique index if not exists push_tokens_token_unique_idx
  on public.push_tokens (token);

create index if not exists push_tokens_activo_idx
  on public.push_tokens (activo)
  where activo = true;

create index if not exists push_tokens_usuario_id_idx
  on public.push_tokens (usuario_id);

alter table public.push_tokens enable row level security;

create table if not exists public.push_notification_deliveries (
  id bigint generated always as identity primary key,
  evento_id bigint not null references public.eventos(id) on delete cascade,
  tipo text not null default 'INTRUSION'
    check (tipo in ('INTRUSION')),
  estado text not null default 'PENDIENTE'
    check (estado in ('PENDIENTE', 'ENVIADA', 'ERROR', 'SIN_TOKENS')),
  intentos integer not null default 0,
  ultimo_error text,
  datos jsonb not null default '{}'::jsonb,
  resultado jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint push_notification_deliveries_evento_id_unique unique (evento_id)
);

create index if not exists push_notification_deliveries_estado_idx
  on public.push_notification_deliveries (estado, creado_en desc);

alter table public.push_notification_deliveries enable row level security;

update public.sistemas_alarma
   set nombre = 'Nox',
       actualizado_en = now()
 where nombre in ('ESP32 Alarma', 'ESP32Alarma');

update public.dispositivos
   set nombre = 'ESP32 alarma principal',
       actualizado_en = now()
 where nombre in ('ESP32 alarma', 'ESP32 alarma principal');

comment on table public.push_tokens is
  'Expo Push Tokens activos para notificaciones remotas de Nox. No tiene politicas de lectura publica.';

comment on table public.push_notification_deliveries is
  'Registro idempotente de entregas push por evento de intrusion.';
