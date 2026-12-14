-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 055
-- Le testatine degli elaborati di una commessa
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Crea una tabella: dopo, come
-- sempre, si riesegue la 018 per ultima (la 018 non tocca questa tabella, che
-- ha qui le sue regole).
--
-- IL PROBLEMA
-- La testatina (il frontespizio) di ogni elaborato di progetto si compilava a
-- mano, elaborato per elaborato, ricopiando committente, oggetto, comune,
-- progettisti, revisioni: dieci elaborati, dieci copie dello stesso lavoro.
--
-- LA CORREZIONE
-- public.commessa_testatine, una riga per commessa:
--   - dati       i dati comuni (comune, luogo, catasto, oggetto, progettisti,
--                scala, data, revisioni), la misura dei riquadri e l'elenco
--                degli elaborati (numero, categoria, nome);
--   - immagine   l'immagine dello spazio in alto, gia' ridotta dall'app
--                (qualche centinaio di KB), cosi' entra anche nella copia di
--                sicurezza.
-- Il committente non si salva qui: lo si legge dalla commessa.
-- Regole d'accesso come le altre tabelle della commessa: la legge chi vede la
-- commessa, la scrive lo staff. Entra in copia di sicurezza e ripristino:
-- public.ripristina_righe e' ridefinita con la tabella in elenco.
-- =============================================================================

create table if not exists public.commessa_testatine (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null unique references public.projects(id) on delete cascade,
  dati        jsonb not null default '{}'::jsonb,
  immagine    text,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.commessa_testatine enable row level security;

drop policy if exists "vis_read_commessa_testatine"   on public.commessa_testatine;
drop policy if exists "vis_insert_commessa_testatine" on public.commessa_testatine;
drop policy if exists "vis_update_commessa_testatine" on public.commessa_testatine;
drop policy if exists "vis_delete_commessa_testatine" on public.commessa_testatine;

create policy "vis_read_commessa_testatine" on public.commessa_testatine
  for select to authenticated
  using (project_id in (select private.commesse_visibili()));
create policy "vis_insert_commessa_testatine" on public.commessa_testatine
  for insert to authenticated
  with check (private.is_staff() and project_id in (select private.commesse_visibili()));
create policy "vis_update_commessa_testatine" on public.commessa_testatine
  for update to authenticated
  using (private.is_staff() and project_id in (select private.commesse_visibili()))
  with check (private.is_staff());
create policy "vis_delete_commessa_testatine" on public.commessa_testatine
  for delete to authenticated
  using (private.is_staff() and project_id in (select private.commesse_visibili()));

grant select, insert, update, delete on public.commessa_testatine to authenticated;
revoke all on public.commessa_testatine from anon;

-- Copia di sicurezza e ripristino: la tabella nuova in elenco
create or replace function public.ripristina_righe(tabella text, righe jsonb, sovrascrivi boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  consentite constant text[] := array['enti_pa', 'clienti', 'projects', 'preventivi', 'commessa_contratti',
    'commessa_fasi', 'commessa_sal', 'commessa_varianti', 'project_fasi', 'project_sottofasi',
    'commessa_pratiche', 'tasks', 'task_messaggi', 'task_comments', 'pratica_eventi',
    'commessa_fatture', 'commessa_fattura_righe', 'commessa_spese', 'time_entries', 'files',
    'costi_generali', 'profili_costi', 'preventivo_modelli', 'pratiche_catalogo', 'studio_impostazioni', 'commessa_testatine'];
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

-- -----------------------------------------------------------------------------
-- Resoconto leggibile: l'editor SQL di Supabase mostra solo l'ultimo risultato.
-- -----------------------------------------------------------------------------
select 'tabella delle testatine' as cosa,
       case when exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'commessa_testatine')
            then 'ok' else 'MANCANTE' end as esito
union all
select 'regole d''accesso', (select count(*) from pg_policies where tablename = 'commessa_testatine')::text || ' (devono essere 4)'
union all
select 'ripristino', case when pg_get_functiondef('public.ripristina_righe(text,jsonb,boolean)'::regprocedure) like '%commessa_testatine%'
            then 'ok' else 'MANCANTE' end;

-- =============================================================================
-- FINE MIGRAZIONE 055 - ora riesegui la 018.
-- =============================================================================
