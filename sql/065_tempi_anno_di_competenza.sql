-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 065
-- L'anno dei tempi e' quello di competenza scritto in Fatturazione
-- =============================================================================
-- Da eseguire dopo la 064. Idempotente. Non cambia chi vede le commesse.
--
-- IL PROBLEMA
-- La 064 chiedeva un anno per ogni tempo scritto su una fase o un'attivita'.
-- Due anni scritti in due posti possono non coincidere: per lo studio vale
-- sempre e solo l'anno di competenza dello scaglione, in Fatturazione.
--
-- LA CORREZIONE
-- La colonna commessa_tempi.anno non e' piu' obbligatoria e l'app non la usa
-- piu': l'anno si ricava dagli scaglioni agganciati alla fase. La colonna resta
-- per poter ripristinare le copie di sicurezza gia' fatte.
-- =============================================================================

alter table public.commessa_tempi alter column anno drop not null;
comment on column public.commessa_tempi.anno is
  'Non piu'' usato (065): vale l''anno di competenza degli scaglioni della fase';

-- Resoconto: una riga, "ok"
select 'anno non obbligatorio' as cosa,
       case when is_nullable = 'YES' then 'ok' else 'DA CONTROLLARE' end as esito
  from information_schema.columns
 where table_schema = 'public' and table_name = 'commessa_tempi' and column_name = 'anno';
