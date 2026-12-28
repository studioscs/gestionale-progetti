-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 066
-- La squadra di una singola fase
-- =============================================================================
-- Da eseguire dopo la 065. Idempotente. Non crea tabelle e non cambia chi vede
-- le commesse: le regole d'accesso della 060 valgono anche per queste righe
-- (i nomi li vede chi vede la commessa, percentuali, mesi e costi solo
-- l'amministrazione).
--
-- IL PROBLEMA
-- La squadra (responsabile, collaboratori, esterni) era una sola per tutta la
-- disciplina. Le fasi di una disciplina possono pero' essere svolte da persone
-- diverse, anche in due o piu', o con un collaboratore esterno.
--
-- LA CORREZIONE
-- commessa_discipline.fase_id: vuoto = squadra della disciplina, che vale per
-- tutte le fasi senza una squadra propria; scritto = squadra di quella fase.
-- Un responsabile solo e nessun doppione, nella disciplina come nella fase.
-- Eliminando la fase se ne va anche la sua squadra.
-- =============================================================================

alter table public.commessa_discipline
  add column if not exists fase_id uuid references public.commessa_fasi(id) on delete cascade;

drop index if exists public.uq_disciplina_responsabile;
drop index if exists public.uq_disciplina_collaboratore;
create unique index uq_disciplina_responsabile
  on public.commessa_discipline(project_id, disciplina) where ruolo = 'responsabile' and fase_id is null;
create unique index uq_disciplina_collaboratore
  on public.commessa_discipline(project_id, disciplina, profile_id)
  where ruolo = 'collaboratore' and profile_id is not null and fase_id is null;
create unique index if not exists uq_squadra_fase_responsabile
  on public.commessa_discipline(fase_id) where ruolo = 'responsabile' and fase_id is not null;
create unique index if not exists uq_squadra_fase_persona
  on public.commessa_discipline(fase_id, profile_id) where profile_id is not null and fase_id is not null;
create index if not exists idx_squadra_fase on public.commessa_discipline(fase_id) where fase_id is not null;

-- Resoconto: tre righe, tutte "ok"
select 'colonna fase_id' as cosa, case when count(*) = 1 then 'ok' else 'MANCANTE' end as esito
  from information_schema.columns
 where table_schema = 'public' and table_name = 'commessa_discipline' and column_name = 'fase_id'
union all
select 'un responsabile e nessun doppione', case when count(*) = 4 then 'ok' else 'DA CONTROLLARE' end
  from pg_indexes where schemaname = 'public' and tablename = 'commessa_discipline'
   and indexname in ('uq_disciplina_responsabile','uq_disciplina_collaboratore','uq_squadra_fase_responsabile','uq_squadra_fase_persona')
union all
select 'regole d''accesso', case when count(*) = 4 then 'ok' else 'DA CONTROLLARE' end
  from pg_policies where schemaname = 'public' and tablename = 'commessa_discipline';
