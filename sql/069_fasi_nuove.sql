-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 069
-- Fasi rifatte quando cambia lo scaglione; chi puo' cambiare le fasi
-- =============================================================================
-- Da eseguire dopo la 068. Idempotente. Non crea tabelle e non cambia chi vede
-- le commesse: la 018 non va rieseguita.
--
-- IL PROBLEMA
-- 1. Modificando un atto del contratto o uno scaglione la sua fase restava quella
--    di prima. Ora il gestionale ne crea una nuova e tiene la vecchia finche' non
--    si sono portati di la' i dati dei costi: serve sapere quale sostituisce quale.
-- 2. Un collaboratore poteva, dal database, creare fasi, cambiarne titolo,
--    disciplina e responsabile, e modificare le squadre. Deve solo aggiornare
--    l'avanzamento (stato, percentuale, date, ore) e lasciare note.
--
-- LA CORREZIONE
-- commessa_fasi.sostituita_da: la fase nuova che ha preso il posto di questa. Un
--    semplice riferimento, senza vincolo: se la nuova si elimina, la vecchia torna
--    una fase come le altre.
-- private.tg_fasi_solo_admin: chi non e' amministratore non crea fasi (salvo nella
--    commessa che ha creato lui, dove nascono con il percorso) e non ne cambia
--    titolo, descrizione, disciplina, responsabile, posto e commessa.
-- commessa_discipline: le squadre le scrive solo l'amministrazione; le vede, come
--    prima, chi vede la commessa.
-- =============================================================================

alter table public.commessa_fasi add column if not exists sostituita_da uuid;

create or replace function private.tg_fasi_solo_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  /* auth.uid() vuoto = editor SQL o funzioni di servizio */
  if auth.uid() is null or private.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if exists (select 1 from public.projects p where p.id = new.project_id and p.created_by = auth.uid()) then return new; end if;
    raise exception 'Le fasi le aggiunge solo l''amministrazione' using errcode = '42501';
  end if;
  if (new.nome, new.descrizione, new.icona, new.disciplina, new.responsabile_id, new.ordine, new.fase_key, new.project_id, new.sostituita_da)
     is distinct from
     (old.nome, old.descrizione, old.icona, old.disciplina, old.responsabile_id, old.ordine, old.fase_key, old.project_id, old.sostituita_da) then
    raise exception 'Titolo, disciplina e responsabile di una fase li cambia solo l''amministrazione' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.tg_fasi_solo_admin() from public, anon, authenticated;

drop trigger if exists trg_fasi_solo_admin on public.commessa_fasi;
create trigger trg_fasi_solo_admin before insert or update on public.commessa_fasi
  for each row execute function private.tg_fasi_solo_admin();

drop policy if exists "vis_insert_discipline" on public.commessa_discipline;
drop policy if exists "vis_update_discipline" on public.commessa_discipline;
drop policy if exists "vis_delete_discipline" on public.commessa_discipline;
create policy "vis_insert_discipline" on public.commessa_discipline for insert to authenticated with check (private.is_admin());
create policy "vis_update_discipline" on public.commessa_discipline for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "vis_delete_discipline" on public.commessa_discipline for delete to authenticated using (private.is_admin());

-- Resoconto: tre righe, tutte "ok"
select 'colonna sostituita_da' as cosa, case when count(*) = 1 then 'ok' else 'MANCANTE' end as esito
  from information_schema.columns where table_schema = 'public' and table_name = 'commessa_fasi' and column_name = 'sostituita_da'
union all
select 'fasi: struttura solo amministrazione', case when count(*) = 1 then 'ok' else 'MANCANTE' end
  from pg_trigger where tgname = 'trg_fasi_solo_admin' and tgrelid = 'public.commessa_fasi'::regclass
union all
select 'squadre: scrive solo l''amministrazione', case when count(*) = 3 then 'ok' else 'DA CONTROLLARE' end
  from pg_policies where schemaname = 'public' and tablename = 'commessa_discipline' and cmd <> 'SELECT'
   and coalesce(qual, '') || coalesce(with_check, '') like '%is_admin%';
