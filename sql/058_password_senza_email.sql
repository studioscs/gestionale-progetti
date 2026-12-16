-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 058
-- Utenti e password senza email: li sistema l'amministratore dal gestionale
-- =============================================================================
-- Da eseguire dopo le precedenti, e poi la 018 per ultima come sempre.
-- Idempotente.
--
-- IL PROBLEMA
-- Con il piano gratuito di Supabase le email (recupero password, inviti)
-- partono col contagocce: poche all'ora, poi «email rate limit exceeded».
-- L'iscrizione libera e' chiusa (giusto, 046). Risultato: chi dimentica la
-- password non riesce a riaverla, e un utente cancellato non si puo' piu'
-- ricreare (l'invito non parte, l'iscrizione e' chiusa).
--
-- LA CORREZIONE
-- Due funzioni che puo' usare SOLO un amministratore (Gestione utenti):
--   - admin_imposta_password(utente, password): da' una password
--     provvisoria a un utente che c'e' gia';
--   - admin_crea_utente(email, nome, password): crea l'account (se l'email
--     c'e' gia', le da' la password provvisoria). Il profilo nasce viewer non
--     abilitato (046): ruolo e abilitazione li da' l'amministratore.
-- In entrambi i casi l'account e' segnato «password da scegliere»: al primo
-- accesso con la password provvisoria il gestionale chiede subito di
-- sceglierne una nuova, cosi' la provvisoria la conosce solo chi l'ha data
-- per pochi minuti. Nessuna email parte. Un utente disattivato resta
-- bloccato: la password non lo riattiva.
-- =============================================================================

create or replace function public.admin_imposta_password(p_utente uuid, p_password text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_email text;
begin
  if not private.is_admin() then
    raise exception 'Solo un amministratore può impostare la password di un altro utente';
  end if;
  if coalesce(length(p_password), 0) < 8 then
    raise exception 'La password provvisoria deve avere almeno 8 caratteri';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"pwd_da_scegliere": true}'::jsonb,
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         recovery_token = '',
         updated_at = now()
   where id = p_utente
  returning email into v_email;
  if v_email is null then
    raise exception 'Utente non trovato';
  end if;
  return v_email;
end; $$;

create or replace function public.admin_crea_utente(p_email text, p_nome text, p_password text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id uuid;
begin
  if not private.is_admin() then
    raise exception 'Solo un amministratore può creare utenti';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Email non valida';
  end if;
  if coalesce(length(p_password), 0) < 8 then
    raise exception 'La password provvisoria deve avere almeno 8 caratteri';
  end if;
  -- c'e' gia': solo la password provvisoria
  select id into v_id from auth.users where lower(email) = v_email;
  if v_id is not null then
    perform public.admin_imposta_password(v_id, p_password);
    return v_id;
  end if;
  v_id := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change,
                          email_change_token_current, reauthentication_token, phone_change, phone_change_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider": "email", "providers": ["email"]}'::jsonb,
          jsonb_build_object('full_name', coalesce(nullif(trim(p_nome), ''), split_part(v_email, '@', 1)),
                             'email', v_email, 'email_verified', true, 'pwd_da_scegliere', true),
          now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', null, now(), now());
  -- il profilo lo crea il trigger handle_new_user (viewer); se mancasse, lo si crea qui
  insert into public.profiles (id, full_name, email, role)
  values (v_id, coalesce(nullif(trim(p_nome), ''), split_part(v_email, '@', 1)), v_email, 'viewer')
  on conflict (id) do nothing;
  return v_id;
end; $$;

revoke all on function public.admin_imposta_password(uuid, text) from public, anon;
revoke all on function public.admin_crea_utente(text, text, text) from public, anon;
grant execute on function public.admin_imposta_password(uuid, text) to authenticated;
grant execute on function public.admin_crea_utente(text, text, text) to authenticated;

-- resoconto
select p.proname as funzione,
       has_function_privilege('anon', p.oid, 'execute') as anonimi_possono,
       has_function_privilege('authenticated', p.oid, 'execute') as utenti_collegati_possono
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('admin_imposta_password', 'admin_crea_utente');
