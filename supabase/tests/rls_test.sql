\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','a@x.io'), ('00000000-0000-0000-0000-00000000000b','b@x.io');
insert into v_conversations (user_id, title) values ('00000000-0000-0000-0000-00000000000a','private');
set test.uid = '00000000-0000-0000-0000-00000000000b';
set role authenticated;
do $$ begin
  assert (select count(*) from v_conversations) = 0, 'B can read A';
  assert (select count(*) from v_profiles) = 1, 'profile isolation';
  begin update v_profiles set role='admin'; raise exception 'client could write'; exception when insufficient_privilege then null; end;
  begin perform consume_credits(auth.uid(), 1, 'x'); raise exception 'client could call rpc'; exception when insufficient_privilege then null; end;
  begin perform apply_payment(auth.uid(), 'premium', 'x'); raise exception 'client could pay'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ declare a uuid := '00000000-0000-0000-0000-00000000000a'; begin
  assert consume_credits(a, 10, 't') = 40;
  assert consume_credits(a, 100, 't') = -1;
  assert apply_payment(a, 'pro', 'ref1');
  assert not apply_payment(a, 'pro', 'ref1');
  assert (select credits from v_profiles where id=a) = 1000;
  insert into v_research_jobs (user_id, question) values (a, 'q');
  assert (select count(*) from claim_research_job()) = 1;
  assert (select count(*) from claim_research_job()) = 0;
  delete from auth.users where id = a;
  assert (select count(*) from v_conversations) = 0, 'cascade';
end $$;
select 'SQL TESTS PASSED';
