import assert from 'node:assert/strict';

// Isolated fixtures; roll back all data and temporary membership changes.
export async function checkTaskVisibility(db, owner, viewer, stranger, wedding, otherWedding) {
  await db.exec('reset role; begin');
  try {
    const fixtures = [
      ['private-owner', 'private', owner, owner],
      ['public-owner', 'public', owner, owner],
      ['private-assigned', 'private', owner, viewer],
      ['private-created', 'private', viewer, owner],
      ['unknown', null, owner, owner],
    ];
    for (const [title, visibility, creator, assignee] of fixtures) {
      const id = (await db.query(
        "insert into public.wedding_tasks(wedding_id,title,visibility,created_by,assigned_to) values($1,$2,$3,$4,$5) returning id",
        [wedding, title, visibility, creator, assignee],
      )).rows[0].id;
      await db.query("insert into public.wedding_task_items(wedding_id,task_id,content) values($1,$2,$3)", [wedding,id,title]);
      await db.query("insert into public.task_activity_log(wedding_id,task_id,action) values($1,$2,$3)", [wedding,id,'fixture-'+title]);
    }
    // The second wedding also requires a paid plan before seeded task writes.
    await db.query("insert into public.wedora_subscriptions(wedding_id,user_id,plan_key,status,stripe_subscription_id,current_period_end) values($1,$2,'luxury','active','sub_task_other_fixture',now()+interval '1 month')", [otherWedding, stranger]);
    await db.query("insert into public.wedding_tasks(wedding_id,title,visibility,created_by) values($1,'other-wedding','public',$2)", [otherWedding, stranger]);
    for (const visibility of ['private','collaborator','guest']) {
      await db.query("insert into public.wedding_timeline_items(wedding_id,title,visibility,internal_notes) values($1,$2,$2,'fixture private note')", [wedding, visibility]);
    }
    const asUser = async (id) => {
      await db.exec('reset role; set local role authenticated');
      await db.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
    };
    const check = async (titles, timeline) => {
      const expected = [...titles].sort();
      assert.deepEqual((await db.query("select title from public.wedding_tasks where wedding_id=$1 order by title", [wedding])).rows.map(r=>r.title), expected);
      assert.deepEqual((await db.query("select content from public.wedding_task_items where wedding_id=$1 order by content", [wedding])).rows.map(r=>r.content), expected);
      assert.deepEqual((await db.query("select action from public.task_activity_log where wedding_id=$1 and action like 'fixture-%' order by action", [wedding])).rows.map(r=>r.action.slice(8)), expected);
      assert.deepEqual((await db.query("select title from public.wedding_timeline_items where wedding_id=$1 order by title", [wedding])).rows.map(r=>r.title), [...timeline].sort());
      assert.equal((await db.query("select count(*)::int as n from public.wedding_tasks where wedding_id=$1", [otherWedding])).rows[0].n, 0);
    };
    await asUser(owner);
    await check(fixtures.map(f=>f[0]), ['private','collaborator','guest']);
    assert.equal((await db.query("select count(*)::int as n from public.get_wedding_timeline_internal_notes($1) where internal_notes='fixture private note'",[wedding])).rows[0].n,3);
    assert.equal((await db.query("select has_column_privilege(current_user,'public.wedding_timeline_items','internal_notes','select') as allowed")).rows[0].allowed,false);
    await asUser(viewer);
    const shared = ['public-owner','private-assigned','private-created'];
    await check(shared, ['guest']);
    assert.equal((await db.query("select count(*)::int as n from public.get_wedding_timeline_internal_notes($1)",[wedding])).rows[0].n,0);
    assert.equal((await db.query("update public.wedding_tasks set title='forbidden' where wedding_id=$1 and title='public-owner' returning id",[wedding])).rows.length,0);
    await db.exec('reset role');
    await db.query("update public.wedding_members set role='collaborator' where wedding_id=$1 and user_id=$2",[wedding,viewer]);
    await asUser(viewer);
    await check(shared, ['collaborator','guest']);
    assert.equal((await db.query("select count(*)::int as n from public.get_wedding_timeline_internal_notes($1)",[wedding])).rows[0].n,0);
    assert.equal((await db.query("update public.wedding_tasks set title='forbidden' where wedding_id=$1 and title='private-owner' returning id",[wedding])).rows.length,0);
    await asUser(stranger);
    await check([], []);
    assert.equal((await db.query("select count(*)::int as n from public.get_wedding_timeline_internal_notes($1)",[wedding])).rows[0].n,0);
    console.log('Task/checklist/activity and timeline visibility checks passed');
  } finally {
    await db.exec('rollback; reset role');
  }
}
