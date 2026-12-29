-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 068
-- Modello 3D e computo: modelli, libreria dei pacchetti, prezzari
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Crea tabelle: dopo, come sempre,
-- si riesegue la 018 per ultima.
--
-- IL PROBLEMA
-- Dalla pianta (PDF del CAD o planimetria catastale) al modello 3D, alle misure e
-- al computo si passava da programmi diversi, ricopiando le stesse misure.
--
-- LA CORREZIONE
--   - commessa_modelli  uno o piu' modelli per commessa (stato di fatto, progetto,
--                       un appartamento): piani, muri, aperture, pacchetti, voci;
--   - bim_libreria      materiali, pacchetti e infissi aggiunti dallo studio, che
--                       si ritrovano in tutte le commesse;
--   - prezzari          l'elenco dei prezzari caricati (XPWE); le voci stanno in
--                       un file compresso nell'archivio «modelli»;
--   - archivio (bucket) privato «modelli»: prezzari/..., <commessa>/foto/... e
--                       <commessa>/sfondi/...
-- Accessi: il modello lo vede chi vede la commessa e lo scrive lo staff; libreria
-- e prezzari li legge ogni utente attivo (prezzi compresi) e li scrive lo staff.
-- =============================================================================

create table if not exists public.commessa_modelli (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  nome        text not null default 'Modello',
  dati        jsonb not null default '{}'::jsonb,
  created_by  uuid references public.profiles(id) on delete set null,
  updated_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ix_commessa_modelli_project on public.commessa_modelli(project_id);

create table if not exists public.bim_libreria (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null check (tipo in ('materiale', 'pacchetto', 'infisso')),
  nome        text not null,
  dati        jsonb not null default '{}'::jsonb,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.prezzari (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  voci        integer not null default 0,
  percorso    text not null,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.commessa_modelli enable row level security;
drop policy if exists "bim_read_commessa_modelli"   on public.commessa_modelli;
drop policy if exists "bim_insert_commessa_modelli" on public.commessa_modelli;
drop policy if exists "bim_update_commessa_modelli" on public.commessa_modelli;
drop policy if exists "bim_delete_commessa_modelli" on public.commessa_modelli;
create policy "bim_read_commessa_modelli" on public.commessa_modelli for select to authenticated using (project_id in (select private.commesse_visibili()));
create policy "bim_insert_commessa_modelli" on public.commessa_modelli for insert to authenticated with check (private.is_staff() and project_id in (select private.commesse_visibili()));
create policy "bim_update_commessa_modelli" on public.commessa_modelli for update to authenticated using (private.is_staff() and project_id in (select private.commesse_visibili())) with check (private.is_staff() and project_id in (select private.commesse_visibili()));
create policy "bim_delete_commessa_modelli" on public.commessa_modelli for delete to authenticated using (private.is_staff() and project_id in (select private.commesse_visibili()));
grant select, insert, update, delete on public.commessa_modelli to authenticated;
revoke all on public.commessa_modelli from anon;

alter table public.bim_libreria enable row level security;
drop policy if exists "bim_read_bim_libreria"   on public.bim_libreria;
drop policy if exists "bim_insert_bim_libreria" on public.bim_libreria;
drop policy if exists "bim_update_bim_libreria" on public.bim_libreria;
drop policy if exists "bim_delete_bim_libreria" on public.bim_libreria;
create policy "bim_read_bim_libreria" on public.bim_libreria for select to authenticated using (private.utente_attivo());
create policy "bim_insert_bim_libreria" on public.bim_libreria for insert to authenticated with check (private.is_staff());
create policy "bim_update_bim_libreria" on public.bim_libreria for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "bim_delete_bim_libreria" on public.bim_libreria for delete to authenticated using (private.is_staff());
grant select, insert, update, delete on public.bim_libreria to authenticated;
revoke all on public.bim_libreria from anon;

alter table public.prezzari enable row level security;
drop policy if exists "bim_read_prezzari"   on public.prezzari;
drop policy if exists "bim_insert_prezzari" on public.prezzari;
drop policy if exists "bim_update_prezzari" on public.prezzari;
drop policy if exists "bim_delete_prezzari" on public.prezzari;
create policy "bim_read_prezzari" on public.prezzari for select to authenticated using (private.utente_attivo());
create policy "bim_insert_prezzari" on public.prezzari for insert to authenticated with check (private.is_staff());
create policy "bim_update_prezzari" on public.prezzari for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "bim_delete_prezzari" on public.prezzari for delete to authenticated using (private.is_staff());
grant select, insert, update, delete on public.prezzari to authenticated;
revoke all on public.prezzari from anon;

-- L'archivio dei file. La prima cartella dice di chi e' il file: «prezzari»
-- oppure il codice interno della commessa.
do $$
begin
  if not exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    raise notice 'Schema storage assente: salto la parte sui file.';
    return;
  end if;
  insert into storage.buckets (id, name, public) values ('modelli', 'modelli', false)
    on conflict (id) do update set public = false;
  drop policy if exists "modelli_read"   on storage.objects;
  drop policy if exists "modelli_insert" on storage.objects;
  drop policy if exists "modelli_update" on storage.objects;
  drop policy if exists "modelli_delete" on storage.objects;
  create policy "modelli_read" on storage.objects for select to authenticated
    using (bucket_id = 'modelli' and private.utente_attivo() and (split_part(name, '/', 1) = 'prezzari'
      or split_part(name, '/', 1) in (select v::text from private.commesse_visibili() v)));
  create policy "modelli_insert" on storage.objects for insert to authenticated
    with check (bucket_id = 'modelli' and private.is_staff() and (split_part(name, '/', 1) = 'prezzari'
      or split_part(name, '/', 1) in (select v::text from private.commesse_visibili() v)));
  create policy "modelli_update" on storage.objects for update to authenticated
    using (bucket_id = 'modelli' and private.is_staff() and (split_part(name, '/', 1) = 'prezzari'
      or split_part(name, '/', 1) in (select v::text from private.commesse_visibili() v)))
    with check (bucket_id = 'modelli' and private.is_staff() and (split_part(name, '/', 1) = 'prezzari'
      or split_part(name, '/', 1) in (select v::text from private.commesse_visibili() v)));
  create policy "modelli_delete" on storage.objects for delete to authenticated
    using (bucket_id = 'modelli' and private.is_staff() and (split_part(name, '/', 1) = 'prezzari'
      or split_part(name, '/', 1) in (select v::text from private.commesse_visibili() v)));
exception when insufficient_privilege then
  raise notice 'Storage non modificabile da qui: imposta le policy da Supabase - Storage - Policies.';
end $$;

-- Copia di sicurezza e ripristino: le tabelle nuove in elenco
create or replace function public.ripristina_righe(tabella text, righe jsonb, sovrascrivi boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  consentite constant text[] := array['enti_pa', 'clienti', 'projects', 'preventivi', 'commessa_contratti',
    'commessa_fasi', 'commessa_sal', 'commessa_varianti', 'project_fasi', 'project_sottofasi',
    'commessa_pratiche', 'tasks', 'task_messaggi', 'task_comments', 'pratica_eventi',
    'commessa_fatture', 'commessa_fattura_righe', 'commessa_spese', 'time_entries', 'files',
    'costi_generali', 'profili_costi', 'preventivo_modelli', 'pratiche_catalogo', 'studio_impostazioni', 'commessa_testatine', 'moduli_pdf',
    'commessa_discipline', 'commessa_discipline_costi', 'commessa_tempi', 'commessa_verifiche',
    'commessa_modelli', 'bim_libreria', 'prezzari'];
  restano_accesi constant text[] := array['trg_ricalcola_importo', 'trg_ricalcola_imponibile'];
  colonne text; aggiorna text; n integer; t record; spenti text[] := '{}';
begin
  if not coalesce(private.is_admin(), false) then
    raise exception 'Il ripristino lo fa solo un amministratore' using errcode = '42501';
  end if;
  if not (tabella = any(consentite)) then
    raise exception 'Questa tabella non si ripristina: %', tabella using errcode = '22023';
  end if;
  if righe is null or jsonb_typeof(righe) <> 'array' then
    return 0;
  end if;
  select jsonb_agg(e) into righe from jsonb_array_elements(righe) e where jsonb_typeof(e) = 'object';
  if righe is null then
    return 0;
  end if;
  if not ((righe -> 0) ? 'id') then
    raise exception 'Le righe della copia non hanno la colonna id' using errcode = '22023';
  end if;

  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position),
         string_agg(format('%1$I = excluded.%1$I', c.column_name), ', ' order by c.ordinal_position)
           filter (where c.column_name <> 'id')
    into colonne, aggiorna
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = tabella
     and c.is_generated = 'NEVER'
     and (righe -> 0) ? c.column_name;

  for t in select tgname from pg_trigger
            where tgrelid = format('public.%I', tabella)::regclass
              and not tgisinternal and tgenabled <> 'D'
              and not (tgname = any(restano_accesi)) loop
    execute format('alter table public.%I disable trigger %I', tabella, t.tgname);
    spenti := spenti || t.tgname::text;
  end loop;

  execute format(
    'insert into public.%1$I (%2$s) select %2$s from jsonb_populate_recordset(null::public.%1$I, $1) '
    || 'on conflict (id) do %3$s',
    tabella, colonne,
    case when sovrascrivi and aggiorna is not null then 'update set ' || aggiorna else 'nothing' end) using righe;
  get diagnostics n = row_count;

  for t in select unnest(spenti) as tgname loop
    execute format('alter table public.%I enable trigger %I', tabella, t.tgname);
  end loop;
  return n;
end; $$;

revoke all on function public.ripristina_righe(text, jsonb, boolean) from public, anon;
grant execute on function public.ripristina_righe(text, jsonb, boolean) to authenticated;

-- Resoconto: cinque righe, tutte "ok"
select 'tabelle del modello 3D' as cosa,
       case when (select count(*) from pg_tables where schemaname = 'public'
                   and tablename in ('commessa_modelli', 'bim_libreria', 'prezzari')) = 3 then 'ok' else 'MANCANTI' end as esito
union all
select 'regole di accesso', case when (select count(*) from pg_policies where schemaname = 'public'
         and tablename in ('commessa_modelli', 'bim_libreria', 'prezzari')) = 12 then 'ok' else 'DA CONTROLLARE' end
union all
select 'archivio dei file', case when (select count(*) from pg_policies where schemaname = 'storage'
         and tablename = 'objects' and policyname like 'modelli\_%') = 4 then 'ok' else 'MANCANTE' end
union all
select 'ripristino', case when pg_get_functiondef('public.ripristina_righe(text,jsonb,boolean)'::regprocedure) like '%commessa_modelli%'
         then 'ok' else 'MANCANTE' end
union all
select 'chiuso agli anonimi', case when not has_table_privilege('anon', 'public.prezzari', 'select')
         and not has_table_privilege('anon', 'public.commessa_modelli', 'select') then 'ok' else 'APERTO' end;

-- =============================================================================
-- FINE MIGRAZIONE 068 - ora riesegui la 018.
-- =============================================================================
