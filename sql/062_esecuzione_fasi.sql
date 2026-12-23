-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 062
-- La percentuale di esecuzione delle fasi
-- =============================================================================
-- Da eseguire dopo la 061. Idempotente. Non cambia le regole d'accesso: la
-- colonna sta in commessa_fasi, che lo staff gia' aggiorna (chi vede la
-- commessa la legge).
--
-- IL PROBLEMA
-- Fasi e scaglioni di fatturazione sono per disciplina, ma dello stato di una
-- fase si sapeva solo «non avviata / in corso / completata» e quante attivita'
-- erano spuntate. Il responsabile non poteva dire «la parte strutture e' al
-- 60%», e lo scaglione agganciato non lo sapeva.
--
-- LA CORREZIONE
-- commessa_fasi.percentuale_esecuzione (0-100): la scrive il responsabile
-- della fase; se e' vuota l'app la calcola dalle attivita' fatte, e una fase
-- completata vale 100. L'app la mostra sugli scaglioni agganciati alla fase.
-- =============================================================================

alter table public.commessa_fasi add column if not exists percentuale_esecuzione numeric(5,2);

alter table public.commessa_fasi drop constraint if exists ck_fasi_percentuale_esecuzione;
alter table public.commessa_fasi add constraint ck_fasi_percentuale_esecuzione
  check (percentuale_esecuzione is null or percentuale_esecuzione between 0 and 100);

select 'colonna percentuale_esecuzione' as cosa,
       case when count(*) = 1 then 'ok' else 'MANCANTE' end as esito
  from information_schema.columns
 where table_schema = 'public' and table_name = 'commessa_fasi' and column_name = 'percentuale_esecuzione';
