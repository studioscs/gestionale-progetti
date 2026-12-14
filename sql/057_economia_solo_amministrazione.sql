-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 057
-- Fatture, contratti, SAL, varianti e spese anticipate: solo amministrazione
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Dopo, come sempre, si riesegue
-- la 018 per ultima (la 018 e' stata aggiornata: queste tabelle le governa
-- con le stesse regole di questo file, quindi rieseguirla non riapre niente).
--
-- IL PROBLEMA
-- I collaboratori vedevano la parte economica delle commesse a cui lavorano:
-- scaglioni e fatture, contratti, SAL, varianti, spese anticipate. Lo studio
-- ha deciso che questa parte la gestiscono solo socie e amministrazione.
--
-- LA CORREZIONE
-- Su commessa_fatture, commessa_fattura_righe, commessa_contratti,
-- commessa_sal, commessa_varianti e commessa_spese:
--   - LEGGE   l'amministratore e il commercialista (private.vede_economia());
--   - SCRIVE  solo l'amministratore (inserire, modificare, cancellare).
-- Si tolgono TUTTE le regole che c'erano (qualunque nome abbiano) e si mettono
-- queste. Le cose automatiche continuano a funzionare anche quando le fa
-- partire un collaboratore (la fase chiusa che chiede di fatturare, la quota
-- della direzione lavori, i ricalcoli): sono funzioni "security definer", che
-- scrivono con i diritti del database e non con quelli di chi le avvia.
-- L'importo della commessa (projects.amount) resta nella riga della commessa:
-- l'app non lo mostra piu' ai collaboratori.
-- =============================================================================

create schema if not exists private;

create or replace function private.vede_economia()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
                  where p.id = auth.uid() and coalesce(p.attivo, true)
                    and (p.role = 'admin' or (p.role = 'viewer' and coalesce(p.vede_tutto, false))));
$$;
revoke all on function private.vede_economia() from public, anon;
grant execute on function private.vede_economia() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['commessa_fatture','commessa_fattura_righe','commessa_contratti',
                           'commessa_sal','commessa_varianti','commessa_spese'] loop
    if to_regclass('public.' || t) is null then
      raise notice 'Tabella % assente, la salto.', t;
      continue;
    end if;
    perform public.togli_politiche(t, 'r');
    perform public.togli_politiche(t, 'a');
    perform public.togli_politiche(t, 'w');
    perform public.togli_politiche(t, 'd');
    perform public.togli_politiche(t, '*');
    execute format('create policy "eco_read_%1$s" on public.%1$I for select to authenticated
                    using (private.vede_economia())', t);
    execute format('create policy "eco_insert_%1$s" on public.%1$I for insert to authenticated
                    with check (private.is_admin())', t);
    execute format('create policy "eco_update_%1$s" on public.%1$I for update to authenticated
                    using (private.is_admin()) with check (private.is_admin())', t);
    execute format('create policy "eco_delete_%1$s" on public.%1$I for delete to authenticated
                    using (private.is_admin())', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Resoconto leggibile: l'editor SQL di Supabase mostra solo l'ultimo risultato.
-- Ogni riga deve dire "solo amministrazione".
-- -----------------------------------------------------------------------------
select c.relname as tabella,
       count(*) filter (where p.polcmd = 'r') as regole_lettura,
       count(*) filter (where p.polcmd in ('a','w','d','*')) as regole_scrittura,
       case when count(*) = 4
             and bool_and(coalesce(pg_get_expr(p.polqual, p.polrelid), '')
                          || coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')
                          ~ '^(private\.(vede_economia|is_admin)\(\))+$')
            then 'solo amministrazione' else 'DA CONTROLLARE' end as esito
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  left join pg_policy p on p.polrelid = c.oid
 where c.relname in ('commessa_fatture','commessa_fattura_righe','commessa_contratti',
                     'commessa_sal','commessa_varianti','commessa_spese')
 group by c.relname
 order by 1;
