-- =============================================================================
-- SCS Gestionale Progetti - Migrazione 059
-- Vecchi commenti delle attivita' (task_comments): solo chi vede la commessa
-- =============================================================================
-- Da eseguire dopo le precedenti. Idempotente. Dopo, come sempre, si riesegue
-- la 018 per ultima (la 018 non tocca questa tabella).
--
-- IL PROBLEMA
-- La tabella task_comments (i commenti della prima versione, oggi l'app usa
-- task_messaggi) aveva la regola di lettura "basta aver fatto l'accesso":
-- chiunque entrasse, anche un utente senza accesso alle commesse, avrebbe
-- potuto leggere i commenti di qualsiasi attivita'. Oggi la tabella e' vuota,
-- ma la regola va chiusa.
--
-- LA CORREZIONE
--   - LEGGE   chi vede la commessa dell'attivita' (come task_messaggi);
--   - SCRIVE  admin e collaboratori, solo a proprio nome e su attivita' di
--             commesse che vedono;
--   - CANCELLA l'autore o l'amministratore (come prima).
-- =============================================================================

alter table public.task_comments enable row level security;

drop policy if exists "Leggi commenti" on public.task_comments;
drop policy if exists "Admin e collaboratore commentano" on public.task_comments;
drop policy if exists "Elimina proprio commento o admin" on public.task_comments;
drop policy if exists vis_read_comments on public.task_comments;
drop policy if exists insert_staff_comments on public.task_comments;
drop policy if exists delete_own_comments on public.task_comments;

create policy vis_read_comments on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t
                 where t.id = task_comments.task_id
                   and t.project_id in (select private.commesse_visibili())));

create policy insert_staff_comments on public.task_comments for insert to authenticated
  with check (private.is_staff() and author_id = auth.uid()
              and exists (select 1 from public.tasks t
                          where t.id = task_comments.task_id
                            and t.project_id in (select private.commesse_visibili())));

create policy delete_own_comments on public.task_comments for delete to authenticated
  using (author_id = auth.uid() or private.is_admin());

select 'task_comments: ' || string_agg(policyname || ' (' || cmd || ')', ', ' order by cmd) as resoconto
from pg_policies where schemaname = 'public' and tablename = 'task_comments';
