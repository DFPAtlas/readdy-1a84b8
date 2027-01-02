import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

// Disposable PostgreSQL CI service only. Never run against a hosted database.
const url = process.env.RSVP_TEST_DATABASE_URL;
assert.equal(url, 'postgresql://postgres@127.0.0.1:5432/rsvp_ci', 'Only the isolated CI database is permitted');
const args = ['-X','-qAt','-v','ON_ERROR_STOP=1',url];
const sql = input => execFileSync('psql', args, {input,encoding:'utf8'}).trim();
const migration = await readFile(new URL('../supabase/migrations/20270102150424_atomic_rsvp_receipts.sql',import.meta.url),'utf8');
const schema = await readFile(new URL('./fixtures/rsvp-concurrency-schema.sql',import.meta.url),'utf8');
sql('create role anon; create role authenticated; create role service_role bypassrls;'+schema+
  'grant usage on schema public to service_role; grant select,insert,update,delete on all tables in schema public to service_role;'+migration);
const wedding='11000000-0000-4000-8000-000000000001', guest='11000000-0000-4000-8000-000000000002', invitation='11000000-0000-4000-8000-000000000003', token='11000000-0000-4000-8000-000000000004', session='11000000-0000-4000-8000-000000000005';
const hash='f'.repeat(64), key='11000000-0000-4000-8000-000000000006', next='11000000-0000-4000-8000-000000000007';
sql(`insert into public.weddings(id,title) values('${wedding}','CI fixture');
insert into public.guests(id,wedding_id,full_name,status,plus_one_status,plus_one_allowed) values('${guest}','${wedding}','CI guest','active','approved_unnamed',true);
insert into public.invitations(id,wedding_id,status) values('${invitation}','${wedding}','sent');
insert into public.invitation_recipients(wedding_id,invitation_id,guest_id,ceremony_included,plus_one_allowed) values('${wedding}','${invitation}','${guest}',true,true);
insert into public.invitation_access_tokens(id,wedding_id,invitation_id,token_hash,status,expires_at) values('${token}','${wedding}','${invitation}','${'a'.repeat(64)}','active',now()+interval '1 hour');
insert into public.guest_access_sessions(id,wedding_id,invitation_id,access_token_id,session_hash,status,expires_at) values('${session}','${wedding}','${invitation}','${token}','${hash}','active',now()+interval '1 hour');
insert into public.guest_portal_settings(wedding_id,portal_enabled,rsvp_enabled,allow_rsvp_updates) values('${wedding}',true,true,true);`);
const accept = {[guest]:{response_status:'attending',ceremony_attending:true,plus_one_confirmed:true,plus_one_name:'CI plus-one'}};
const decline = {[guest]:{response_status:'not_attending'}};
const call = (k,p) => `select public.commit_guest_rsvp('${hash}','${k}','${guest}', $payload$${JSON.stringify(p)}$payload$::jsonb,false);`;
function run(input, onReady) {
  return new Promise((resolve,reject) => {
    const child=spawn('psql',args,{stdio:['pipe','pipe','pipe']});
    let out='',err='',ready=false;
    child.stdout.on('data',d=>{out+=d;if(!ready&&out.includes('READY')){ready=true;onReady?.();}});
    child.stderr.on('data',d=>{err+=d;});
    child.on('error',reject);
    child.on('close',code=>code===0?resolve(out):reject(new Error(err||'psql failed')));
    child.stdin.end(input);
  });
}
const replay = async (firstKey, firstPayload, secondKey, secondPayload) => {
  let resolveReady, rejectReady;
  const ready = new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
  const first = run('begin; set role service_role;\n'+call(firstKey,firstPayload)+'\n\\echo READY\nselect pg_sleep(2); commit;\n',resolveReady);
  first.catch(rejectReady);
  await ready;
  const second = run('set role service_role;\n'+call(secondKey,secondPayload));
  const results=await Promise.all([first,second]);
  return results.map(output=>JSON.parse(output.split('\n').find(line=>line.startsWith('{'))));
};
const [x,y]=await replay(key,accept,key,accept);
assert.deepEqual(x,y);
assert.equal(sql("select count(*) from public.rsvp_response_revisions"),'1');
assert.equal(sql("select count(*) from public.rsvp_commit_receipts"),'1');
assert.equal(sql("select count(*) from public.guests where guest_type='plus_one'"),'1');
const next2='11000000-0000-4000-8000-000000000008';
const [z,q]=await replay(next,decline,next2,accept);
assert.equal(z.revision,2);
assert.equal(q.revision,3);
assert.equal(sql("select count(*) from public.rsvp_responses"),'1');
assert.equal(sql("select count(*) from public.rsvp_response_revisions"),'3');
assert.equal(sql("select count(*) from public.rsvp_commit_receipts"),'3');
assert.equal(sql("select count(*) from public.guest_portal_activity"),'3');
assert.equal(sql("select count(*) from public.guests where guest_type='plus_one'"),'1');
assert.equal(sql(`select rsvp_status from public.guests where id='${guest}'`),'accepted');
console.log('Real PostgreSQL overlapping-session receipt and amendment checks passed.');
