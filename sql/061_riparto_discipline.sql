-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 061
-- Uno scaglione diviso fra piu' discipline
-- =============================================================================
-- Da eseguire dopo la 060. Idempotente. Non cambia le regole d'accesso: la
-- colonna sta in commessa_fatture, che legge solo l'amministrazione (057).
--
-- IL PROBLEMA
-- Gli scaglioni nati prima delle discipline coprono spesso piu' discipline
-- insieme. Quelli ancora da fatturare si possono separare; una fattura gia'
-- emessa no: il documento e' quello, ma si vuole lo stesso sapere quanto e' di
-- ogni disciplina.
--
-- LA CORREZIONE
-- commessa_fatture.riparto_discipline = {"strutture": 2000, "acustica": 500}:
-- la divisione vale solo per i conti interni, sulla fattura non compare niente.
-- =============================================================================

alter table public.commessa_fatture add column if not exists riparto_discipline jsonb;

alter table public.commessa_fatture drop constraint if exists ck_riparto_discipline_oggetto;
alter table public.commessa_fatture add constraint ck_riparto_discipline_oggetto
  check (riparto_discipline is null or jsonb_typeof(riparto_discipline) = 'object');

select 'colonna riparto_discipline' as cosa,
       case when count(*) = 1 then 'ok' else 'MANCANTE' end as esito
  from information_schema.columns
 where table_schema = 'public' and table_name = 'commessa_fatture' and column_name = 'riparto_discipline';
