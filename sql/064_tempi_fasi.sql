-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 064
-- Il tempo lavorato in ogni fase e in ogni attivita'
-- =============================================================================
-- Da eseguire dopo la 063. Idempotente. Non cambia chi vede le commesse; per
-- abitudine si riesegue comunque la 018 per ultima.
--
-- IL PROBLEMA
-- Il tempo (mesi) si scriveva solo nella squadra della disciplina: un numero
-- solo per tutta la commessa, senza dire in quale fase e in quale anno. Una
-- commessa che dura piu' anni non si poteva dividere anno per anno.
--
-- LA CORREZIONE
-- commessa_tempi: una riga per fase, o per attivita' della fase, con i mesi
-- lavorati e l'anno. Chi ha lavorato non si ripete qui: e' il responsabile
-- della fase o l'assegnatario dell'attivita'. Per quella persona e disciplina
-- questi tempi prendono il posto dei mesi scritti nella squadra (060).
-- Come i costi delle discipline: LEGGE chi vede l'economia (amministrazione e
-- commercialista), SCRIVE solo l'amministratore.
-- =============================================================================

create table if not exists public.commessa_tempi (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  fase_id     uuid references public.commessa_fasi(id) on delete cascade,
  task_id     uuid references public.tasks(id) on delete cascade,
  mesi        numeric(6,2) not null check (mesi > 0),
  anno        integer not null check (anno between 2000 and 2100),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint ck_tempo_di_fase_o_attivita check ((fase_id is null) <> (task_id is null))
);
create unique index if not exists uq_tempo_fase on public.commessa_tempi(fase_id) where fase_id is not null;
create unique index if not exists uq_tempo_task on public.commessa_tempi(task_id) where task_id is not null;
create index if not exists idx_tempi_commessa on public.commessa_tempi(project_id);

alter table public.commessa_tempi enable row level security;
drop policy if exists "eco_read_tempi"   on public.commessa_tempi;
drop policy if exists "eco_insert_tempi" on public.commessa_tempi;
drop policy if exists "eco_update_tempi" on public.commessa_tempi;
drop policy if exists "eco_delete_tempi" on public.commessa_tempi;
create policy "eco_read_tempi" on public.commessa_tempi for select to authenticated
  using (private.vede_economia());
create policy "eco_insert_tempi" on public.commessa_tempi for insert to authenticated
  with check (private.is_admin());
create policy "eco_update_tempi" on public.commessa_tempi for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "eco_delete_tempi" on public.commessa_tempi for delete to authenticated
  using (private.is_admin());
grant select, insert, update, delete on public.commessa_tempi to authenticated;
revoke all on public.commessa_tempi from anon;

-- Copia di sicurezza e ripristino: la tabella nuova in elenco
create or replace function public.ripristina_righe(tabella text, righe jsonb, sovrascrivi boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  consentite constant text[] := array['enti_pa', 'clienti', 'projects', 'preventivi', 'commessa_contratti',
    'commessa_fasi', 'commessa_sal', 'commessa_varianti', 'project_fasi', 'project_sottofasi',
    'commessa_pratiche', 'tasks', 'task_messaggi', 'task_comments', 'pratica_eventi',
    'commessa_fatture', 'commessa_fattura_righe', 'commessa_spese', 'time_entries', 'files',
    'costi_generali', 'profili_costi', 'preventivo_modelli', 'pratiche_catalogo', 'studio_impostazioni', 'commessa_testatine', 'moduli_pdf',
    'commessa_discipline', 'commessa_discipline_costi', 'commessa_tempi'];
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

-- Resoconto: tre righe, tutte "ok"
select 'tabella commessa_tempi' as cosa,
       case when to_regclass('public.commessa_tempi') is not null then 'ok' else 'MANCANTE' end as esito
union all
select 'regole d''accesso', case when count(*) = 4 then 'ok' else 'DA CONTROLLARE' end
  from pg_policies where schemaname = 'public' and tablename = 'commessa_tempi'
union all
select 'ripristino', case when pg_get_functiondef('public.ripristina_righe(text,jsonb,boolean)'::regprocedure)
       like '%commessa_tempi%' then 'ok' else 'MANCANTE' end;
