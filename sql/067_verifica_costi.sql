-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 067
-- Costo previsto e verifica dei costi a fine commessa
-- =============================================================================
-- Da eseguire dopo la 066. Idempotente. Non cambia chi vede le commesse; per
-- abitudine si riesegue comunque la 018 per ultima.
--
-- IL PROBLEMA
-- Mesi e contratti si scrivono all'inizio, come previsione. A lavoro finito
-- nessuno chiedeva di aggiornarli, e correggendoli la previsione si perdeva:
-- non si poteva dire come era andata davvero.
--
-- LA CORREZIONE
-- commessa_verifiche: una riga per commessa, con il costo previsto (fissato a
-- mano o preso prima della verifica), quello finale, chi l'ha verificato e
-- quando, e nel dettaglio ogni voce prima e dopo. verificato_at vuoto = c'e'
-- solo la previsione.
-- Come gli altri costi: LEGGE chi vede l'economia (amministrazione e
-- commercialista), SCRIVE solo l'amministratore.
-- =============================================================================

create table if not exists public.commessa_verifiche (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null unique references public.projects(id) on delete cascade,
  costo_previsto numeric(12,2) check (costo_previsto >= 0),
  previsto_at    timestamptz,
  costo_finale   numeric(12,2) check (costo_finale >= 0),
  righe          jsonb not null default '[]'::jsonb,
  note           text,
  verificato_at  timestamptz,
  verificato_da  uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now()
);

alter table public.commessa_verifiche enable row level security;
drop policy if exists "eco_read_verifiche"   on public.commessa_verifiche;
drop policy if exists "eco_insert_verifiche" on public.commessa_verifiche;
drop policy if exists "eco_update_verifiche" on public.commessa_verifiche;
drop policy if exists "eco_delete_verifiche" on public.commessa_verifiche;
create policy "eco_read_verifiche" on public.commessa_verifiche for select to authenticated
  using (private.vede_economia());
create policy "eco_insert_verifiche" on public.commessa_verifiche for insert to authenticated
  with check (private.is_admin());
create policy "eco_update_verifiche" on public.commessa_verifiche for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "eco_delete_verifiche" on public.commessa_verifiche for delete to authenticated
  using (private.is_admin());
grant select, insert, update, delete on public.commessa_verifiche to authenticated;
revoke all on public.commessa_verifiche from anon;

-- Copia di sicurezza e ripristino: la tabella nuova in elenco
create or replace function public.ripristina_righe(tabella text, righe jsonb, sovrascrivi boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  consentite constant text[] := array['enti_pa', 'clienti', 'projects', 'preventivi', 'commessa_contratti',
    'commessa_fasi', 'commessa_sal', 'commessa_varianti', 'project_fasi', 'project_sottofasi',
    'commessa_pratiche', 'tasks', 'task_messaggi', 'task_comments', 'pratica_eventi',
    'commessa_fatture', 'commessa_fattura_righe', 'commessa_spese', 'time_entries', 'files',
    'costi_generali', 'profili_costi', 'preventivo_modelli', 'pratiche_catalogo', 'studio_impostazioni', 'commessa_testatine', 'moduli_pdf',
    'commessa_discipline', 'commessa_discipline_costi', 'commessa_tempi', 'commessa_verifiche'];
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
select 'tabella commessa_verifiche' as cosa,
       case when to_regclass('public.commessa_verifiche') is not null then 'ok' else 'MANCANTE' end as esito
union all
select 'regole d''accesso', case when count(*) = 4 then 'ok' else 'DA CONTROLLARE' end
  from pg_policies where schemaname = 'public' and tablename = 'commessa_verifiche'
union all
select 'ripristino', case when pg_get_functiondef('public.ripristina_righe(text,jsonb,boolean)'::regprocedure)
       like '%commessa_verifiche%' then 'ok' else 'MANCANTE' end;
