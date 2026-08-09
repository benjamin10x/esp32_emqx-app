alter table public.push_tokens
  add column if not exists token text,
  add column if not exists expo_push_token text,
  add column if not exists dispositivo text,
  add column if not exists usuario_id uuid null references auth.users(id) on delete set null;

update public.push_tokens
   set token = coalesce(token, expo_push_token),
       expo_push_token = coalesce(expo_push_token, token),
       actualizado_en = coalesce(actualizado_en, now());

create unique index if not exists push_tokens_token_unique_idx
  on public.push_tokens (token)
  where token is not null;

create unique index if not exists push_tokens_expo_push_token_unique_idx
  on public.push_tokens (expo_push_token)
  where expo_push_token is not null;

create or replace function public.sync_push_token_columns()
returns trigger
language plpgsql
as $$
begin
  new.token := coalesce(new.token, new.expo_push_token);
  new.expo_push_token := coalesce(new.expo_push_token, new.token);
  new.actualizado_en := coalesce(new.actualizado_en, now());
  return new;
end;
$$;

drop trigger if exists sync_push_token_columns_before_write on public.push_tokens;

create trigger sync_push_token_columns_before_write
before insert or update on public.push_tokens
for each row
execute function public.sync_push_token_columns();
