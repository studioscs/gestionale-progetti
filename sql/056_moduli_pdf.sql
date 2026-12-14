-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 056
-- Moduli PDF compilabili: gli abbinamenti fra campi e dati si ricordano
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Crea una tabella: dopo, come
-- sempre, si riesegue la 018 per ultima (la 018 non tocca questa tabella, che
-- ha qui le sue regole).
--
-- IL PROBLEMA
-- I moduli dei Comuni (PDF con campi da compilare) cambiano da Comune a Comune
-- e si compilavano a mano ogni volta, ricopiando committente, immobile, dati
-- catastali e dati dello studio che il gestionale ha gia'.
--
-- LA CORREZIONE
-- L'app legge i campi di un PDF compilabile, propone a quale dato abbinare
-- ciascuno e lo riempie, nel browser, senza servizi esterni. Gli abbinamenti
-- scelti si ricordano qui, uno per modulo:
-- E i dati che cliente e impresa rimandano con il link di raccolta
-- (raccolta-dati.html) si tengono nella commessa:
--   projects.dati_scia  { committente: {...}, impresa: {...} }
-- Sono dati personali del committente e dell'impresa: stanno nella commessa
-- e seguono le sue regole d'accesso.
--   public.moduli_pdf
--     impronta     l'elenco dei nomi dei campi del modulo (riassunto in un
--                  codice): lo stesso modulo, scaricato di nuovo, si riconosce;
--     nome         il nome del file, per riconoscerlo a vista;
--     abbinamenti  per ogni campo: il dato del gestionale o un testo fisso.
-- Non contiene dati dei clienti: solo quale dato va in quale campo.
-- Lo legge e lo scrive lo staff (admin e collaboratori). Entra in copia di
-- sicurezza e ripristino: public.ripristina_righe e' ridefinita con la tabella
-- in elenco.
-- =============================================================================

alter table public.projects add column if not exists dati_scia jsonb not null default '{}'::jsonb;

create table if not exists public.moduli_pdf (
  id           uuid primary key default gen_random_uuid(),
  impronta     text not null unique,
  nome         text,
  abbinamenti  jsonb not null default '{}'::jsonb,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.moduli_pdf enable row level security;

drop policy if exists "staff_read_moduli_pdf"   on public.moduli_pdf;
drop policy if exists "staff_insert_moduli_pdf" on public.moduli_pdf;
drop policy if exists "staff_update_moduli_pdf" on public.moduli_pdf;
drop policy if exists "staff_delete_moduli_pdf" on public.moduli_pdf;

create policy "staff_read_moduli_pdf" on public.moduli_pdf
  for select to authenticated using (private.is_staff());
create policy "staff_insert_moduli_pdf" on public.moduli_pdf
  for insert to authenticated with check (private.is_staff());
create policy "staff_update_moduli_pdf" on public.moduli_pdf
  for update to authenticated using (private.is_staff()) with check (private.is_staff());
create policy "staff_delete_moduli_pdf" on public.moduli_pdf
  for delete to authenticated using (private.is_staff());

grant select, insert, update, delete on public.moduli_pdf to authenticated;
revoke all on public.moduli_pdf from anon;

-- Copia di sicurezza e ripristino: la tabella nuova in elenco
create or replace function public.ripristina_righe(tabella text, righe jsonb, sovrascrivi boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  consentite constant text[] := array['enti_pa', 'clienti', 'projects', 'preventivi', 'commessa_contratti',
    'commessa_fasi', 'commessa_sal', 'commessa_varianti', 'project_fasi', 'project_sottofasi',
    'commessa_pratiche', 'tasks', 'task_messaggi', 'task_comments', 'pratica_eventi',
    'commessa_fatture', 'commessa_fattura_righe', 'commessa_spese', 'time_entries', 'files',
    'costi_generali', 'profili_costi', 'preventivo_modelli', 'pratiche_catalogo', 'studio_impostazioni', 'commessa_testatine', 'moduli_pdf'];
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
select 'dati per SCIA nella commessa' as cosa,
       case when exists (select 1 from information_schema.columns where table_schema = 'public'
            and table_name = 'projects' and column_name = 'dati_scia') then 'ok' else 'MANCANTE' end as esito
union all
select 'tabella dei moduli PDF',
       case when exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'moduli_pdf')
            then 'ok' else 'MANCANTE' end
union all
select 'regole d''accesso', (select count(*) from pg_policies where tablename = 'moduli_pdf')::text || ' (devono essere 4)'
union all
select 'ripristino', case when pg_get_functiondef('public.ripristina_righe(text,jsonb,boolean)'::regprocedure) like '%moduli_pdf%'
            then 'ok' else 'MANCANTE' end;

-- =============================================================================
-- FINE MIGRAZIONE 056 - ora riesegui la 018.
-- =============================================================================
