import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const digest = value => createHash('sha256').update(value).digest('hex');

export async function checkRsvpAtomicity(db, wedding, otherWedding) {
  const one = async (sql, args = []) => (await db.query(sql,args)).rows[0];
  const gen = async () => (await one('select gen_random_uuid() as id')).id;
  const guest = await gen(), otherGuest = await gen(), invitation = await gen(), token = await gen(), session = await gen(), event = await gen();
  const a = await gen(), b = await gen(), c = await gen(), d = await gen();
  const hash = digest(session);
  await db.query("insert into public.guests(id,wedding_id,full_name,status,plus_one_status,plus_one_allowed,rsvp_status) values($1,$2,'RSVP fixture','active','approved_unnamed',true,'pending'),($3,$4,'Other fixture','active',null,false,'pending')",[guest,wedding,otherGuest,otherWedding]);
  await db.query("insert into public.invitations(id,wedding_id,status) values($1,$2,'sent')",[invitation,wedding]);
  await db.query("insert into public.invitation_recipients(wedding_id,invitation_id,guest_id,recipient_role,ceremony_included,plus_one_allowed) values($1,$2,$3,'primary',true,true)",[wedding,invitation,guest]);
  await db.query("insert into public.invitation_access_tokens(id,wedding_id,invitation_id,token_hash,status,expires_at) values($1,$2,$3,$4,'active',now()+interval '1 hour')",[token,wedding,invitation,digest(token)]);
  await db.query("insert into public.guest_access_sessions(id,wedding_id,invitation_id,access_token_id,session_hash,status,expires_at) values($1,$2,$3,$4,$5,'active',now()+interval '1 hour')",[session,wedding,invitation,token,hash]);
  await db.query("update public.guest_portal_settings set portal_enabled=true,rsvp_enabled=true,allow_rsvp_updates=true,household_rsvp_enabled=true, require_meal_choices=false,portal_closes_at=null,rsvp_questions_locked_after=null where wedding_id=$1",[wedding]);
  if (!(await one('select count(*)::int as n from public.guest_portal_settings where wedding_id=$1',[wedding])).n) await db.query("insert into public.guest_portal_settings(wedding_id,portal_enabled,rsvp_enabled,allow_rsvp_updates,household_rsvp_enabled) values($1,true,true,true,true)",[wedding]);
  await db.query("insert into public.wedding_events(id,wedding_id,event_type,name,status,visibility) values($1,$2,'ceremony','RSVP fixture event','published','public')",[event,wedding]);
  const accept = { [guest]: { response_status:'attending',ceremony_attending:true,plus_one_confirmed:true,plus_one_name:'RSVP fixture plus-one',event_responses:[{event_id:event,attendance_status:'attending'}],custom_answers:[{question_key:'test',question_label:'Test',answer:'A',answer_type:'text'}] }};
  const decline = { [guest]: { response_status:'not_attending',ceremony_attending:true }};
  const rpc = async (key,payload,draft=false,submitter=guest) => (await one('select public.commit_guest_rsvp($1,$2,$3,$4,$5) as result',[hash,key,submitter,JSON.stringify(payload),draft])).result;
  const snapshot = async () => one(`select
      (select count(*)::int from public.rsvp_submissions where invitation_id=$1) submissions,
      (select count(*)::int from public.rsvp_response_revisions where invitation_id=$1) revisions,
      (select count(*)::int from public.rsvp_responses where invitation_id=$1) responses,
      (select count(*)::int from public.rsvp_event_responses where invitation_id=$1) events,
      (select count(*)::int from public.rsvp_custom_answers where invitation_id=$1) answers,
      (select count(*)::int from public.invitation_recipients where invitation_id=$1) recipients,
      (select count(*)::int from public.guest_portal_activity where invitation_id=$1) activity,
      (select count(*)::int from public.rsvp_commit_receipts where invitation_id=$1) receipts,
      (select rsvp_status from public.guests where id=$2) guest_status,
      (select attendance_status from public.rsvp_event_responses where invitation_id=$1 and guest_id=$2 limit 1) event_status,
      (select revision from public.rsvp_submissions where invitation_id=$1 limit 1) revision,
      (select named_plus_one_guest_id from public.guests where id=$2) plus_one,
      (select count(*)::int from public.guests where wedding_id=(select wedding_id from public.guests where id=$2) and full_name='RSVP fixture plus-one') plus_one_count`,[invitation,guest]);
  await db.exec('set role anon');
  await assert.rejects(rpc(a,accept),/permission denied/);
  await db.exec('reset role; set role authenticated');
  await assert.rejects(rpc(a,accept),/permission denied/);
  await db.exec('reset role; set role service_role');
  const before = await snapshot();
  // Failure on the initial submission must also remove the new plus-one,
  // custom answers, event rows, revision, response and activity.
  await db.exec(`reset role; create function public.test_rsvp_receipt_failure() returns trigger language plpgsql as $$ begin raise exception 'injected receipt failure'; end $$;
    create trigger test_rsvp_receipt_failure before insert on public.rsvp_commit_receipts for each row execute function public.test_rsvp_receipt_failure(); set role service_role`);
  await assert.rejects(rpc(a,accept),/injected receipt failure/);
  assert.deepEqual(await snapshot(),before);
  await db.exec('reset role; drop trigger test_rsvp_receipt_failure on public.rsvp_commit_receipts; drop function public.test_rsvp_receipt_failure(); set role service_role');
  const first = await rpc(a,accept);
  assert.equal(first.success,true);
  const initial = await snapshot();
  assert.equal(initial.guest_status,'accepted');
  assert.equal(initial.event_status,'attending');
  assert.equal(initial.answers,1);
  assert.equal(initial.recipients,2);
  assert.equal(initial.revisions,1);
  assert.equal(initial.receipts,1);
  assert.equal(initial.activity,1);
  assert.ok(initial.plus_one);
  assert.deepEqual(await rpc(a,accept),first);
  assert.deepEqual(await snapshot(),initial);
  await assert.rejects(db.query('update public.rsvp_commit_receipts set result=result where invitation_id=$1',[invitation]),/permission denied/);
  await assert.rejects(rpc(a,decline),/RSVP_KEY_CONFLICT/);
  await assert.rejects(rpc(b,{[otherGuest]:{response_status:'not_attending'}},false,otherGuest),/RSVP_FORBIDDEN/);
  await assert.rejects(rpc(b,accept,true),/RSVP_DRAFT_AFTER_FINAL/);
  assert.deepEqual(await snapshot(),initial);
  // Fault injection at the last write ensures all earlier relational writes roll back.
  await db.exec(`reset role; create function public.test_rsvp_receipt_failure() returns trigger language plpgsql as $$ begin raise exception 'injected receipt failure'; end $$;
    create trigger test_rsvp_receipt_failure before insert on public.rsvp_commit_receipts for each row execute function public.test_rsvp_receipt_failure(); set role service_role`);
  await assert.rejects(rpc(b,decline),/injected receipt failure/);
  assert.deepEqual(await snapshot(),initial);
  await db.exec('reset role; drop trigger test_rsvp_receipt_failure on public.rsvp_commit_receipts; drop function public.test_rsvp_receipt_failure(); set role service_role');
  const second = await rpc(b,decline);
  assert.equal(second.revision,first.revision+1);
  let changed=await snapshot();
  assert.equal(changed.guest_status,'declined');
  assert.equal(changed.event_status,'not_attending');
  assert.equal(changed.plus_one,initial.plus_one);
  assert.equal(changed.activity,2);
  assert.equal(changed.receipts,2);
  assert.deepEqual(await rpc(a,accept),first);
  assert.deepEqual(await snapshot(),changed);
  await assert.rejects(rpc(c,{[guest]:{...accept[guest],event_responses:[{event_id:otherGuest,attendance_status:'attending'}]}}),/RSVP_EVENT_FORBIDDEN/);
  await assert.rejects(rpc(null,accept),/RSVP_INVALID/);
  await assert.rejects(rpc(null,accept,true),/RSVP_INVALID/);
  await db.query("update public.guest_portal_settings set allow_rsvp_updates=false where wedding_id=$1",[wedding]);
  await assert.rejects(rpc(c,accept),/RSVP_UPDATES_DISABLED/);
  assert.deepEqual(await rpc(b,decline),second);
  await db.query("update public.guest_portal_settings set allow_rsvp_updates=true where wedding_id=$1",[wedding]);
  await rpc(c,accept);
  changed=await snapshot();
  assert.equal(changed.guest_status,'accepted');
  assert.equal(changed.recipients,2);
  assert.equal(changed.plus_one,initial.plus_one);
  assert.equal(changed.revisions,3);
  await assert.rejects(db.query("insert into public.rsvp_responses(wedding_id,invitation_id,guest_id) values($1,$2,$3)",[wedding,invitation,guest]),/unique/);
  await db.query("update public.invitation_access_tokens set status='revoked' where id=$1",[token]);
  await assert.rejects(rpc(c,accept),/RSVP_SESSION/);
  await assert.rejects(rpc(d,decline),/RSVP_SESSION/);
  assert.deepEqual(await snapshot(),changed);
  // A new guest can save a draft, replay it, then finalise; drafts never
  // change the guest's published attendance.
  await db.exec('reset role');
  const draftGuest=await gen(), draftInvite=await gen(), draftToken=await gen(), draftSession=await gen(), draftKey=await gen(), finalKey=await gen();
  const draftHash=digest(draftSession);
  await db.query("insert into public.guests(id,wedding_id,full_name,status,rsvp_status) values($1,$2,'Draft fixture','active','pending')",[draftGuest,wedding]);
  await db.query("insert into public.invitations(id,wedding_id,status) values($1,$2,'sent')",[draftInvite,wedding]);
  await db.query("insert into public.invitation_recipients(wedding_id,invitation_id,guest_id,ceremony_included) values($1,$2,$3,true)",[wedding,draftInvite,draftGuest]);
  await db.query("insert into public.invitation_access_tokens(id,wedding_id,invitation_id,token_hash,status) values($1,$2,$3,$4,'active')",[draftToken,wedding,draftInvite,digest(draftToken)]);
  await db.query("insert into public.guest_access_sessions(id,wedding_id,invitation_id,access_token_id,session_hash,status) values($1,$2,$3,$4,$5,'active')",[draftSession,wedding,draftInvite,draftToken,draftHash]);
  await db.exec('set role service_role');
  const draftPayload=JSON.stringify({[draftGuest]:{response_status:'attending',ceremony_attending:true}});
  const draftRpc=async (key,save) => (await one('select public.commit_guest_rsvp($1,$2,$3,$4,$5) as result',[draftHash,key,draftGuest,draftPayload,save])).result;
  const saved=await draftRpc(draftKey,true);
  assert.deepEqual(await draftRpc(draftKey,true),saved);
  assert.equal((await one('select rsvp_status from public.guests where id=$1',[draftGuest])).rsvp_status,'pending');
  assert.equal((await one('select count(*)::int n from public.rsvp_response_revisions where invitation_id=$1',[draftInvite])).n,0);
  await draftRpc(finalKey,false);
  assert.equal((await one('select rsvp_status from public.guests where id=$1',[draftGuest])).rsvp_status,'accepted');
  assert.equal((await one('select count(*)::int n from public.rsvp_commit_receipts where invitation_id=$1',[draftInvite])).n,2);
  await db.exec('reset role');
  console.log('Atomic RSVP receipt, replay, rollback, access and natural-key tests passed.');
}
