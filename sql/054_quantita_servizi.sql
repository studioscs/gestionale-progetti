-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 054
-- La quantita' nelle righe dei servizi di fattura e proforma
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Aggiunge solo una colonna:
-- non crea tabelle e non tocca le regole d'accesso (la 018 non serve
-- rieseguirla; copia e ripristino prendono la colonna da soli).
--
-- IL PROBLEMA
-- Una riga di servizio aveva solo descrizione e importo: due dichiarazioni
-- ENEA da 300 € si scrivevano come una riga da 600 €, e in fattura e proforma
-- usciva «quantita' 1 × 600,00».
--
-- LA CORREZIONE
-- commessa_fattura_righe.quantita (1 se non detto, sempre maggiore di zero).
-- L'importo della riga resta il TOTALE della riga (quantita' × prezzo
-- unitario): cosi' tutti i conti che sommano le righe (imponibile dello
-- scaglione, ISA, competenza) non cambiano. Il prezzo unitario e' importo /
-- quantita', e va in XML (<Quantita>, <PrezzoUnitario>) e nel PDF.
-- =============================================================================

alter table public.commessa_fattura_righe add column if not exists quantita numeric(12,4) not null default 1;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ck_fattura_righe_quantita') then
    alter table public.commessa_fattura_righe add constraint ck_fattura_righe_quantita check (quantita > 0);
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- Resoconto leggibile: l'editor SQL di Supabase mostra solo l'ultimo risultato.
-- -----------------------------------------------------------------------------
select 'quantita nelle righe dei servizi' as cosa,
       case when exists (select 1 from information_schema.columns where table_schema = 'public'
            and table_name = 'commessa_fattura_righe' and column_name = 'quantita') then 'ok' else 'MANCANTE' end as esito
union all
select 'righe con quantita diversa da 1', (select count(*) from public.commessa_fattura_righe where quantita <> 1)::text;

-- =============================================================================
-- FINE MIGRAZIONE 054
-- =============================================================================
