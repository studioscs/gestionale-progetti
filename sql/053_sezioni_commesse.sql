-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 053
-- Le commesse divise in sezioni
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Aggiunge solo una colonna:
-- non crea tabelle e non tocca le regole d'accesso (la 018 non serve
-- rieseguirla; copia e ripristino prendono la colonna da soli).
--
-- IL PROBLEMA
-- Tutte le commesse stavano in un unico elenco: progetti e direzioni lavori
-- insieme a perizie, CTU, gare e semplici accessi agli atti fatti prima che
-- l'incarico sia conferito.
--
-- LA CORREZIONE
-- projects.sezione, una delle cinque sezioni della pagina Progetti:
--   progetti       Progetti, direzione lavori, consulenze
--   perizie        Perizie immobiliari
--   ctu            CTU e CTP
--   gare           Gare e consulenze per imprese
--   propedeutiche  Accessi agli atti e attivita' propedeutiche senza incarico
-- Le commesse che ci sono partono tutte da «progetti»: si spostano dalla
-- commessa (Modifica → Sezione).
-- =============================================================================

alter table public.projects add column if not exists sezione text not null default 'progetti';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ck_projects_sezione') then
    alter table public.projects add constraint ck_projects_sezione
      check (sezione in ('progetti', 'perizie', 'ctu', 'gare', 'propedeutiche'));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Resoconto leggibile: l'editor SQL di Supabase mostra solo l'ultimo risultato.
-- -----------------------------------------------------------------------------
select sezione as cosa, count(*)::text as esito from public.projects group by sezione
union all
select 'colonna sezione', case when exists (select 1 from information_schema.columns where table_schema = 'public'
       and table_name = 'projects' and column_name = 'sezione') then 'ok' else 'MANCANTE' end;

-- =============================================================================
-- FINE MIGRAZIONE 053
-- =============================================================================
