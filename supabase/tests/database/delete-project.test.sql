begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Owner A, editor B, viewer V; A's project P with floors F1, F2, an attachment, an AI run and a file.
insert into auth.users (id, email, aud, role) values
  ('a0000000-0000-4000-8000-000000000001', 'a@test.local', 'authenticated', 'authenticated'),
  ('b0000000-0000-4000-8000-000000000002', 'b@test.local', 'authenticated', 'authenticated'),
  ('d0000000-0000-4000-8000-000000000004', 'v@test.local', 'authenticated', 'authenticated');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select public.create_project(
  '{"id":"e0000000-0000-4000-8000-000000000010","name":"Villa","kind":"home","data":{"schemaVersion":1}}',
  '[{"id":"f0000000-0000-4000-8000-000000000011","buildingId":"b1","name":"Plan 1","sortOrder":0,"data":{"schemaVersion":1}},
    {"id":"f0000000-0000-4000-8000-000000000012","buildingId":"b1","name":"Plan 2","sortOrder":1,"data":{"schemaVersion":1}}]'
);
select public.share_project('e0000000-0000-4000-8000-000000000010', 'b@test.local', 'editor');
select public.share_project('e0000000-0000-4000-8000-000000000010', 'v@test.local', 'viewer');
insert into public.attachments (project_id, floor_id, storage_path, kind)
  values ('e0000000-0000-4000-8000-000000000010', 'f0000000-0000-4000-8000-000000000011', 'e0000000-0000-4000-8000-000000000010/plan.png', 'floorplan');
insert into public.ai_runs (project_id, pass, provider, model, status)
  values ('e0000000-0000-4000-8000-000000000010', 'floorplan', 'fake', 'm', 'ok');
insert into storage.objects (bucket_id, name) values ('project-files', 'e0000000-0000-4000-8000-000000000010/plan.png');

-- The owner cannot leave their own project.
select is_empty(
  $$ delete from public.project_members where user_id = 'a0000000-0000-4000-8000-000000000001' returning user_id $$,
  'the owner cannot leave'
);

-- Viewer V cannot delete the project or remove anyone else.
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is_empty($$ delete from public.projects returning id $$, 'a viewer cannot delete the project');
select is_empty(
  $$ delete from public.project_members where user_id <> 'd0000000-0000-4000-8000-000000000004' returning user_id $$,
  'a viewer cannot remove other members'
);

-- Editor B cannot delete the project or remove V, but can leave.
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is_empty($$ delete from public.projects returning id $$, 'an editor cannot delete the project');
select is_empty(
  $$ delete from public.project_members where user_id = 'd0000000-0000-4000-8000-000000000004' returning user_id $$,
  'an editor cannot remove another member'
);
select results_eq(
  $$ with removed as (delete from public.project_members where user_id = 'b0000000-0000-4000-8000-000000000002' returning user_id) select count(*)::int from removed $$,
  $$ values (1) $$,
  'an editor leaves the project'
);
select is((select count(*) from public.projects)::int, 0, 'after leaving, the editor no longer sees the project');

-- Owner A deletes the project; everything in the database goes with it.
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select results_eq(
  $$ select user_id, role from public.project_members order by role $$,
  $$ values ('a0000000-0000-4000-8000-000000000001'::uuid, 'owner'::text), ('d0000000-0000-4000-8000-000000000004'::uuid, 'viewer'::text) $$,
  'leaving removed only the editor''s own membership'
);
select results_eq(
  $$ with removed as (delete from public.projects returning id) select count(*)::int from removed $$,
  $$ values (1) $$,
  'the owner deletes the project'
);

reset role;
select is((select count(*) from public.projects where id = 'e0000000-0000-4000-8000-000000000010')::int, 0, 'the project row is gone');
select is((select count(*) from public.floors where project_id = 'e0000000-0000-4000-8000-000000000010')::int, 0, 'its floors are gone');
select is((select count(*) from public.project_members where project_id = 'e0000000-0000-4000-8000-000000000010')::int, 0, 'its memberships are gone, other members included');
select is((select count(*) from public.attachments where project_id = 'e0000000-0000-4000-8000-000000000010')::int, 0, 'its attachments are gone');
select is((select count(*) from public.ai_runs where project_id = 'e0000000-0000-4000-8000-000000000010')::int, 0, 'its AI runs are gone');
select is(
  (select count(*) from storage.objects where name like 'e0000000-0000-4000-8000-000000000010/%')::int,
  1,
  'the cascade does not reach storage, so the repository removes the files first'
);
select is(
  (select count(*) from auth.users where id in ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004'))::int,
  3,
  'the users stay'
);

select * from finish();
rollback;
