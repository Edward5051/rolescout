-- Swap the real platform IDs for fictional sample ones (see src/data/platforms.ts).
alter table public.jobs drop constraint jobs_platform_id_check;

create temporary table platform_map (old_id text primary key, new_id text not null, new_url text not null) on commit drop;
insert into platform_map values
  ('mercor',         'brightpath', 'https://brightpath.example/jobs'),
  ('micro1',         'kestrel',    'https://kestrel.example/jobs'),
  ('outlier',        'tasklane',   'https://tasklane.example/jobs'),
  ('alignerr',       'quorum',     'https://quorum.example/jobs'),
  ('dataannotation', 'inkwell',    'https://inkwell.example/jobs');

update public.jobs j set platform_id = m.new_id, source_url = m.new_url
  from platform_map m where j.platform_id = m.old_id;
update public.clicks c set platform_id = m.new_id
  from platform_map m where c.platform_id = m.old_id;

alter table public.jobs add constraint jobs_platform_id_check
  check (platform_id in ('brightpath', 'kestrel', 'tasklane', 'quorum', 'inkwell'));
