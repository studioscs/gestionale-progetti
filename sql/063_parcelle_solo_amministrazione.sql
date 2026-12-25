-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 063
-- Le parcelle dei collaboratori esterni: solo amministrazione
-- =============================================================================
-- Da eseguire dopo la 062. Idempotente. La 018 e' stata aggiornata con le stesse
-- regole: rieseguirla non riapre niente.
--
-- IL PROBLEMA
-- I collaboratori non devono vedere quanto costa una commessa. Fatture,
-- percentuali, mesi e stipendi erano gia' chiusi (057, 060), ma le parcelle
-- degli esterni stanno in time_entries insieme alle ore, e chi vede la commessa
-- leggeva anche quelle, con l'importo.
--
-- LA CORREZIONE
-- Le righe di time_entries con un nome in "esterno":
--   - LEGGE   l'amministratore e il commercialista (private.vede_economia());
--   - SCRIVE  solo l'amministratore.
-- Le ore di chi lavora in studio restano come prima: le legge e le registra chi
-- vede la commessa.
-- =============================================================================

drop policy if exists "vis_read_time_entries" on public.time_entries;
create policy "vis_read_time_entries" on public.time_entries for select to authenticated
  using (project_id in (select private.commesse_visibili())
         and (coalesce(btrim(esterno), '') = '' or private.vede_economia()));

drop policy if exists "vis_insert_time_entries" on public.time_entries;
create policy "vis_insert_time_entries" on public.time_entries for insert to authenticated
  with check (private.is_staff() and project_id in (select private.commesse_visibili())
              and (coalesce(btrim(esterno), '') = '' or private.is_admin()));

drop policy if exists "vis_update_time_entries" on public.time_entries;
create policy "vis_update_time_entries" on public.time_entries for update to authenticated
  using (private.is_staff() and project_id in (select private.commesse_visibili())
         and (coalesce(btrim(esterno), '') = '' or private.is_admin()))
  with check (private.is_staff() and (coalesce(btrim(esterno), '') = '' or private.is_admin()));

-- Resoconto: tre righe, tutte "parcelle protette"
select p.polname as regola,
       case when coalesce(pg_get_expr(p.polqual, p.polrelid), '')
                 || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '') like '%esterno%'
            then 'parcelle protette' else 'DA CONTROLLARE' end as esito
  from pg_policy p
 where p.polrelid = 'public.time_entries'::regclass and p.polcmd in ('r', 'a', 'w')
 order by 1;
