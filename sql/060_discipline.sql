-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 060
-- Le discipline della commessa: responsabili, collaboratori, costi e ricavi
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Crea due tabelle e cambia la
-- regola «quali commesse si vedono»: dopo, come sempre, si riesegue la 018 per
-- ultima (la 018 contiene gia' la stessa regola).
--
-- IL PROBLEMA
-- Le fasi erano un elenco solo, senza dire di quale disciplina fossero
-- (architettonico, strutture, impianti...). Non si poteva indicare un
-- responsabile per disciplina ne' chi ci lavora, e non si sapeva quanto una
-- disciplina rende e quanto costa.
--
-- LA CORREZIONE
--   commessa_fasi.disciplina            la disciplina della fase
--   commessa_fatture.disciplina         la disciplina dello scaglione
--   commessa_fattura_righe.disciplina   ... o della singola voce
--   profili_costi.stipendio_mensile     costo mensile della persona
--   commessa_discipline                 chi: responsabile e collaboratori,
--                                       interni (profile_id) o esterni (nome)
--   commessa_discipline_costi           quanto: % del lavoro, mesi, costo da
--                                       contratto degli esterni
-- Chi e quanto stanno in due tabelle apposta: i nomi li vede chi lavora alla
-- commessa, le percentuali e i costi solo l'amministrazione (e il
-- commercialista), come fatture e contratti (057).
-- Chi e' responsabile o collaboratore di una disciplina vede la commessa.
-- Le righe gia' presenti non si toccano: dove la disciplina manca, l'app la
-- propone dal tipo di fase.
-- =============================================================================

alter table public.commessa_fasi          add column if not exists disciplina text;
alter table public.commessa_fatture       add column if not exists disciplina text;
alter table public.commessa_fattura_righe add column if not exists disciplina text;
alter table public.profili_costi          add column if not exists stipendio_mensile numeric(10,2);

create table if not exists public.commessa_discipline (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  disciplina  text not null,
  ruolo       text not null default 'collaboratore' check (ruolo in ('responsabile','collaboratore')),
  profile_id  uuid references public.profiles(id) on delete set null,
  esterno     text,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint ck_disciplina_interno_o_esterno check (profile_id is null or esterno is null)
);
create unique index if not exists uq_disciplina_responsabile
  on public.commessa_discipline(project_id, disciplina) where ruolo = 'responsabile';
create unique index if not exists uq_disciplina_collaboratore
  on public.commessa_discipline(project_id, disciplina, profile_id)
  where ruolo = 'collaboratore' and profile_id is not null;
create index if not exists idx_disciplina_persona on public.commessa_discipline(profile_id) where profile_id is not null;

create table if not exists public.commessa_discipline_costi (
  id              uuid primary key default gen_random_uuid(),
  assegnazione_id uuid not null unique references public.commessa_discipline(id) on delete cascade,
  percentuale     numeric(5,2)  check (percentuale between 0 and 100),
  mesi            numeric(6,2)  check (mesi >= 0),
  costo_contratto numeric(12,2) check (costo_contratto >= 0),
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Quali commesse si vedono: anche quelle in cui si ha una disciplina
-- -----------------------------------------------------------------------------
create or replace function private.commesse_visibili()
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id
  from public.projects p
  -- solo per gli utenti attivi (migrazione 046)
  where exists (select 1 from public.profiles u where u.id = auth.uid() and coalesce(u.attivo, true))
    and (private.vede_tutte_commesse()
     or p.owner_id   = auth.uid()
     or p.created_by = auth.uid()
     or exists (select 1 from public.tasks t
                where t.project_id = p.id
                  and (t.assignee_id = auth.uid() or t.responsabile_id = auth.uid()))
     or exists (select 1 from public.commessa_fasi f
                where f.project_id = p.id and f.responsabile_id = auth.uid())
     or exists (select 1 from public.commessa_pratiche c
                where c.project_id = p.id and c.responsabile_id = auth.uid())
     or exists (select 1 from public.time_entries e
                where e.project_id = p.id and e.operator_id = auth.uid())
     or exists (select 1 from public.commessa_discipline d
                where d.project_id = p.id and d.profile_id = auth.uid()));
$$;

revoke all on function private.commesse_visibili() from public;
grant execute on function private.commesse_visibili() to authenticated;

-- -----------------------------------------------------------------------------
-- Regole d'accesso
-- -----------------------------------------------------------------------------
alter table public.commessa_discipline       enable row level security;
alter table public.commessa_discipline_costi enable row level security;

drop policy if exists "vis_read_discipline"   on public.commessa_discipline;
drop policy if exists "vis_insert_discipline" on public.commessa_discipline;
drop policy if exists "vis_update_discipline" on public.commessa_discipline;
drop policy if exists "vis_delete_discipline" on public.commessa_discipline;
create policy "vis_read_discipline" on public.commessa_discipline for select to authenticated
  using (project_id in (select private.commesse_visibili()));
create policy "vis_insert_discipline" on public.commessa_discipline for insert to authenticated
  with check (private.is_staff() and project_id in (select private.commesse_visibili()));
create policy "vis_update_discipline" on public.commessa_discipline for update to authenticated
  using (private.is_staff() and project_id in (select private.commesse_visibili()))
  with check (private.is_staff() and project_id in (select private.commesse_visibili()));
create policy "vis_delete_discipline" on public.commessa_discipline for delete to authenticated
  using (private.is_staff() and project_id in (select private.commesse_visibili()));

drop policy if exists "eco_read_disc_costi"   on public.commessa_discipline_costi;
drop policy if exists "eco_insert_disc_costi" on public.commessa_discipline_costi;
drop policy if exists "eco_update_disc_costi" on public.commessa_discipline_costi;
drop policy if exists "eco_delete_disc_costi" on public.commessa_discipline_costi;
create policy "eco_read_disc_costi" on public.commessa_discipline_costi for select to authenticated
  using (private.vede_economia());
create policy "eco_insert_disc_costi" on public.commessa_discipline_costi for insert to authenticated
  with check (private.is_admin());
create policy "eco_update_disc_costi" on public.commessa_discipline_costi for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "eco_delete_disc_costi" on public.commessa_discipline_costi for delete to authenticated
  using (private.is_admin());

grant select, insert, update, delete on public.commessa_discipline, public.commessa_discipline_costi to authenticated;
revoke all on public.commessa_discipline, public.commessa_discipline_costi from anon;

-- Copia di sicurezza e ripristino: le tabelle nuove in elenco
create or replace function public.ripristina_righe(tabella text, righe jsonb, sovrascrivi boolean default false)
returns integer language plpgsql security definer set search_path = public as $$
declare
  consentite constant text[] := array['enti_pa', 'clienti', 'projects', 'preventivi', 'commessa_contratti',
    'commessa_fasi', 'commessa_sal', 'commessa_varianti', 'project_fasi', 'project_sottofasi',
    'commessa_pratiche', 'tasks', 'task_messaggi', 'task_comments', 'pratica_eventi',
    'commessa_fatture', 'commessa_fattura_righe', 'commessa_spese', 'time_entries', 'files',
    'costi_generali', 'profili_costi', 'preventivo_modelli', 'pratiche_catalogo', 'studio_impostazioni', 'commessa_testatine', 'moduli_pdf',
    'commessa_discipline', 'commessa_discipline_costi'];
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
select 'colonne nuove' as cosa, count(*)::text || ' (devono essere 4)' as esito
  from information_schema.columns where table_schema = 'public'
   and ((table_name in ('commessa_fasi','commessa_fatture','commessa_fattura_righe') and column_name = 'disciplina')
     or (table_name = 'profili_costi' and column_name = 'stipendio_mensile'))
union all
select 'regole d''accesso', count(*)::text || ' (devono essere 8)' from pg_policies
 where tablename in ('commessa_discipline','commessa_discipline_costi')
union all
select 'chi ha una disciplina vede la commessa',
       case when pg_get_functiondef('private.commesse_visibili()'::regprocedure) like '%commessa_discipline%' then 'ok' else 'MANCANTE' end
union all
select 'ripristino', case when pg_get_functiondef('public.ripristina_righe(text,jsonb,boolean)'::regprocedure)
            like '%commessa_discipline_costi%' then 'ok' else 'MANCANTE' end;

-- =============================================================================
-- FINE MIGRAZIONE 060 - ora riesegui la 018.
-- =============================================================================
