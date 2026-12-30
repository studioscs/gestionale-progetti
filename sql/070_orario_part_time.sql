-- =============================================================================
-- 070 — ORARIO DI LAVORO: TEMPO PIENO O PART-TIME
--
-- IL PROBLEMA
-- La parte di guadagno di ognuno si proponeva dai mesi e dallo stipendio, ma
-- uno stipendio basso puo' voler dire due cose diverse: meno ore (part-time) o
-- una paga piu' bassa. Il gestionale non sapeva distinguerle.
--
-- LA CORREZIONE
-- Accanto al costo della persona c'e' il suo orario, in percentuale del tempo
-- pieno (100 = tempo pieno, 50 = meta'), con la stessa decorrenza del costo. Un
-- mese di chi e' al 50% vale mezzo mese pieno nella percentuale proposta. Lo
-- stipendio scritto resta quello vero: il costo delle commesse non cambia.
-- Le regole d'accesso sono quelle di profili_costi: scrive l'amministrazione,
-- legge anche il commercialista. Non serve rieseguire la 018.
-- Rieseguibile senza danni.
-- =============================================================================
alter table public.profili_costi
  add column if not exists orario_pct numeric(5,2) not null default 100;

alter table public.profili_costi drop constraint if exists orario_pct_valido;
alter table public.profili_costi add constraint orario_pct_valido
  check (orario_pct > 0 and orario_pct <= 100);

-- Resoconto
select 'colonna orario_pct' as cosa,
       case when count(*) = 1 then 'ok' else 'MANCANTE' end as esito
  from information_schema.columns
 where table_schema = 'public' and table_name = 'profili_costi' and column_name = 'orario_pct';
