import assert from 'node:assert/strict';
import { publishedDisplayAssignments } from '../supabase/functions/_shared/publishedSeating.ts';

// Runs only in the disposable PGlite database created by check-database.
export async function checkSeatingPublication(db, owner, viewer, wedding, otherWedding) {
  const query = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const asUser = async id => {
    await db.exec('reset role; set role authenticated');
    await query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  };
  const plan = (await query("insert into public.seating_plans(wedding_id,name,status,revision,is_published) values($1,'Publication QA','draft',1,false) returning id", [wedding])).id;
  const guest = (await query("update public.guests set status='active',rsvp_status='accepted' where wedding_id=$1 returning id", [wedding])).id;
  const table = (await query("insert into public.seating_tables(wedding_id,plan_id,capacity) values($1,$2,0) returning id", [wedding,plan])).id;
  const publish = (w = wedding, rev = 1, audience = 'secure_portal') =>
    query("select public.set_seating_publication($1,$2,$3,true,$4,false) as result", [w,plan,rev,audience]);
  const disable = (rev,id) => query("select public.set_seating_publication($1,$2,$3,false,'none',false,$4) as result", [wedding,plan,rev,id]);
  await asUser(viewer);
  await assert.rejects(publish(), /edit access/);
  await asUser(owner);
  await assert.rejects(publish(otherWedding), /edit access/);
  await assert.rejects(publish(), /Confirmed guests/);
  await db.exec('reset role');
  await query("insert into public.seating_assignments(wedding_id,plan_id,guest_id,table_id) values($1,$2,$3,$4)",[wedding,plan,guest,table]);
  await asUser(owner);
  await assert.rejects(publish(), /capacity exceeded/);
  await db.exec('reset role');
  await query('update public.seating_tables set capacity=1 where id=$1',[table]);
  const pending = (await query("insert into public.guests(wedding_id,full_name,status,rsvp_status) values($1,'Pending QA','active','pending') returning id",[wedding])).id;
  // Concrete seats must match the assignment's table and cannot be blocked,
  // removed, reserved-empty or shared by two different guests.
  const otherTable = (await query("insert into public.seating_tables(wedding_id,plan_id,capacity) values($1,$2,1) returning id",[wedding,plan])).id;
  const seat = (await query("insert into public.seating_seats(wedding_id,seating_plan_id,seating_table_id,seat_status,seat_type) values($1,$2,$3,'available','standard') returning id",[wedding,plan,otherTable])).id;
  await query("update public.seating_assignments set seating_seat_id=$1 where plan_id=$2 and guest_id=$3",[seat,plan,guest]);
  await asUser(owner);
  await assert.rejects(publish(), /seat scope and availability/);
  await db.exec('reset role');
  await query("update public.seating_seats set seating_table_id=$1,seat_status='blocked' where id=$2",[table,seat]);
  await asUser(owner);
  await assert.rejects(publish(), /seat scope and availability/);
  await db.exec('reset role');
  await query("update public.seating_seats set seat_status='available',seat_type='reserved_empty' where id=$1",[seat]);
  await asUser(owner);
  await assert.rejects(publish(), /seat scope and availability/);
  await db.exec('reset role');
  await query("update public.seating_seats set seat_type='standard' where id=$1",[seat]);
  // The existing occupied_seat_unique index rejects duplicates even before
  // publication; keep the publication check as defence in depth.
  await assert.rejects(query("insert into public.seating_assignments(wedding_id,plan_id,guest_id,table_id,seating_seat_id) values($1,$2,$3,$4,$5) returning id",[wedding,plan,pending,table,seat]), /occupied_seat_unique/);
  await db.exec(`create function public.qa_fail_publication() returns trigger language plpgsql as $$
    begin raise exception 'forced publication failure'; end; $$;
    create trigger qa_fail_publication before insert on public.seating_publications
      for each row execute function public.qa_fail_publication();`);
  await asUser(owner);
  await assert.rejects(publish(), /forced publication failure/);
  await db.exec('reset role; drop trigger qa_fail_publication on public.seating_publications; drop function public.qa_fail_publication()');
  assert.deepEqual(await query(`select status, is_published,
    (select count(*)::int from public.seating_plan_versions where seating_plan_id=$1) as versions
    from public.seating_plans where id=$1`,[plan]), { status: 'draft', is_published: false, versions: 0 });
  await asUser(owner);
  const { result } = await publish();
  assert.equal(result.plan.is_published,true);
  const version = await query('select id, snapshot_data from public.seating_plan_versions where seating_plan_id=$1',[plan]);
  assert.equal(result.publication.seating_plan_version_id, version.id);
  assert.equal(result.publication.lookup_settings.mode,'secure_portal');
  const snap = JSON.parse(version.snapshot_data);
  assert.equal(snap.snapshot_version, 2);
  assert.equal(snap.assignments[0].table.id, table);
  assert.equal(snap.assignments[0].seat.id, seat);
  assert.equal(publishedDisplayAssignments(version.snapshot_data)[0].table.id, table);
  assert.equal(publishedDisplayAssignments({...snap, snapshot_version:1}), null);
  assert.equal(publishedDisplayAssignments({...snap, assignments:[snap.assignments[0],snap.assignments[0]]}), null);
  assert.equal(publishedDisplayAssignments({...snap, assignments:[{...snap.assignments[0], seat:null}]}), null);
  assert.equal(publishedDisplayAssignments({...snap, assignments:[{...snap.assignments[0], table:{...snap.assignments[0].table,id:seat}}]}), null);
  assert.equal(publishedDisplayAssignments({...snap, assignments:[{...snap.assignments[0], seat_id:null,seat:null}]})[0].seat, null);

  await db.exec('reset role');
  await query("update public.seating_tables set name='Renamed draft table' where id=$1",[table]);
  await query("update public.seating_seats set seat_label='Changed draft seat' where id=$1",[seat]);
  assert.equal((await query("select snapshot_data from public.seating_plan_versions where id=$1",[version.id])).snapshot_data,version.snapshot_data);
  await assert.rejects(query("update public.seating_plan_versions set snapshot_data='{}' where id=$1",[version.id]), /snapshot is immutable/);
  await asUser(owner);

  await assert.rejects(publish(), /Reload/);
  await assert.rejects(publish(wedding,2), /already published/);
  const off = await disable(2,result.publication.id);
  assert.equal(off.result.plan.is_published,false);
  assert.equal(off.result.publication,null);
  const again = await publish(wedding,2,'none');
  assert.equal(again.result.publication.audience_settings.emergency_disable,true);
  assert.notEqual(again.result.publication.seating_plan_version_id,version.id);
  await disable(3,again.result.publication.id);
  await db.exec('reset role');
  await query('delete from public.guests where id=$1',[pending]);
  console.log('Seating publication, permissions, UUID, rollback and republication passed.');
}
