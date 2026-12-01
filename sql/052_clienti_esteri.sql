-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 052
-- Clienti stranieri: la nazione del cliente
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Aggiunge solo colonne e
-- ridefinisce il trigger della 041: non crea tabelle e non tocca le regole
-- d'accesso (la 018 non serve rieseguirla; copia e ripristino prendono le
-- colonne nuove da soli).
--
-- IL PROBLEMA
-- Il gestionale pensava solo a clienti italiani: nella fattura elettronica
-- il cliente era sempre in Italia (Nazione IT, CAP di 5 cifre, provincia,
-- partita IVA o codice fiscale italiani). Per un cliente straniero la fattura
-- usciva sbagliata.
--
-- LA CORREZIONE
-- La nazione del cliente (codice ISO di 2 lettere, IT se non detto):
--   - clienti.nazione, in anagrafica;
--   - projects.cliente_nazione, nella commessa (come gli altri dati del
--     committente);
--   - il trigger della 041 la porta dall'anagrafica alle commesse.
-- Con una nazione diversa da IT l'app compila la fattura come chiedono le
-- FAQ dell'Agenzia delle Entrate sulle fatture verso soggetti stranieri:
-- codice destinatario XXXXXXX, IdPaese estero con un identificativo, niente
-- codice fiscale, CAP 00000, niente provincia.
-- =============================================================================

alter table public.clienti  add column if not exists nazione text not null default 'IT';
alter table public.projects add column if not exists cliente_nazione text not null default 'IT';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ck_clienti_nazione') then
    alter table public.clienti add constraint ck_clienti_nazione check (nazione ~ '^[A-Z]{2}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ck_projects_cliente_nazione') then
    alter table public.projects add constraint ck_projects_cliente_nazione check (cliente_nazione ~ '^[A-Z]{2}$');
  end if;
end $$;

create or replace function private.tg_cliente_propaga()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  nome_cambiato boolean := old.denominazione is distinct from new.denominazione;
  vecchio text := coalesce(old.denominazione, '');
begin
  update public.projects p set
    client              = case when nome_cambiato then new.denominazione else p.client end,
    -- il nome del cliente dentro il nome della commessa (una volta, senza
    -- badare a maiuscole); solo nomi di almeno 4 lettere, per non toccare
    -- per caso un pezzo di parola
    name                = case when nome_cambiato and length(vecchio) >= 4
                                 and position(upper(vecchio) in upper(p.name)) > 0
                               then overlay(p.name placing new.denominazione
                                            from position(upper(vecchio) in upper(p.name)) for length(vecchio))
                               else p.name end,
    cliente_piva        = case when old.piva       is distinct from new.piva       then new.piva       else p.cliente_piva end,
    cliente_cf          = case when old.cf         is distinct from new.cf         then new.cf         else p.cliente_cf end,
    cliente_sdi         = case when old.sdi        is distinct from new.sdi        then new.sdi        else p.cliente_sdi end,
    cliente_pec         = case when old.pec        is distinct from new.pec        then new.pec        else p.cliente_pec end,
    cliente_indirizzo   = case when old.indirizzo  is distinct from new.indirizzo  then new.indirizzo  else p.cliente_indirizzo end,
    cliente_cap         = case when old.cap        is distinct from new.cap        then new.cap        else p.cliente_cap end,
    cliente_comune      = case when old.comune     is distinct from new.comune     then new.comune     else p.cliente_comune end,
    cliente_prov        = case when old.provincia  is distinct from new.provincia  then new.provincia  else p.cliente_prov end,
    cliente_nazione     = case when old.nazione    is distinct from new.nazione    then new.nazione    else p.cliente_nazione end,
    referente           = case when old.referente           is distinct from new.referente           then new.referente           else p.referente end,
    referente_ruolo     = case when old.referente_ruolo     is distinct from new.referente_ruolo     then new.referente_ruolo     else p.referente_ruolo end,
    referente_email     = case when old.referente_email     is distinct from new.referente_email     then new.referente_email     else p.referente_email end,
    referente_tel       = case when old.referente_tel       is distinct from new.referente_tel       then new.referente_tel       else p.referente_tel end,
    referente_tec       = case when old.referente_tec       is distinct from new.referente_tec       then new.referente_tec       else p.referente_tec end,
    referente_tec_ruolo = case when old.referente_tec_ruolo is distinct from new.referente_tec_ruolo then new.referente_tec_ruolo else p.referente_tec_ruolo end,
    referente_tec_email = case when old.referente_tec_email is distinct from new.referente_tec_email then new.referente_tec_email else p.referente_tec_email end,
    referente_tec_tel   = case when old.referente_tec_tel   is distinct from new.referente_tec_tel   then new.referente_tec_tel   else p.referente_tec_tel end
  where p.cliente_id = new.id;

  -- preventivi in bozza: tutti i dati cambiati
  update public.preventivi v set
    cliente_nome      = case when nome_cambiato then new.denominazione else v.cliente_nome end,
    cliente_piva      = case when old.piva      is distinct from new.piva      then new.piva      else v.cliente_piva end,
    cliente_cf        = case when old.cf        is distinct from new.cf        then new.cf        else v.cliente_cf end,
    cliente_pec       = case when old.pec       is distinct from new.pec       then coalesce(new.pec, v.cliente_pec) else v.cliente_pec end,
    cliente_indirizzo = case when old.indirizzo is distinct from new.indirizzo then new.indirizzo else v.cliente_indirizzo end,
    cliente_cap       = case when old.cap       is distinct from new.cap       then new.cap       else v.cliente_cap end,
    cliente_comune    = case when old.comune    is distinct from new.comune    then new.comune    else v.cliente_comune end,
    cliente_prov      = case when old.provincia is distinct from new.provincia then new.provincia else v.cliente_prov end,
    cliente_tel       = case when old.referente_tel is distinct from new.referente_tel
                             then coalesce(new.referente_tel, v.cliente_tel) else v.cliente_tel end
  where v.cliente_id = new.id and v.stato = 'bozza';

  -- preventivi gia' inviati o accettati: sono documenti mandati, cambia solo
  -- il nome (la correzione di un refuso), il resto resta quello inviato
  if nome_cambiato then
    update public.preventivi v set cliente_nome = new.denominazione
     where v.cliente_id = new.id and v.stato <> 'bozza' and v.cliente_nome is distinct from new.denominazione;
  end if;

  return new;
end; $$;

revoke all on function private.tg_cliente_propaga() from public, anon, authenticated;

drop trigger if exists trg_cliente_propaga on public.clienti;
create trigger trg_cliente_propaga
  after update on public.clienti
  for each row execute function private.tg_cliente_propaga();

-- -----------------------------------------------------------------------------
-- Resoconto leggibile: l'editor SQL di Supabase mostra solo l'ultimo risultato.
-- -----------------------------------------------------------------------------
select 'nazione in anagrafica' as cosa,
       case when exists (select 1 from information_schema.columns where table_schema = 'public'
                         and table_name = 'clienti' and column_name = 'nazione') then 'ok' else 'MANCANTE' end as esito
union all
select 'nazione nelle commesse',
       case when exists (select 1 from information_schema.columns where table_schema = 'public'
                         and table_name = 'projects' and column_name = 'cliente_nazione') then 'ok' else 'MANCANTE' end
union all
select 'clienti stranieri', (select count(*) from public.clienti where nazione <> 'IT')::text;

-- =============================================================================
-- FINE MIGRAZIONE 052
-- =============================================================================
