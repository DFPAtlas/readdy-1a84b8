import { describe, expect, it } from 'vitest';
import { validRsvpGuestIds, permittedRsvpEvent } from '../../../supabase/functions/_shared/rsvpGuards';
import { publishedAssignments } from '../../../supabase/functions/_shared/publishedSeating';
const guest='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222', table='33333333-3333-4333-8333-333333333333', seat='44444444-4444-4444-8444-444444444444';
describe('VA-12 RSVP guards',()=>{
 it('rejects empty, invalid and malformed guest payloads',()=>{
   expect(validRsvpGuestIds({})).toBeNull();
   expect(validRsvpGuestIds({bad:{response_status:'attending'}})).toBeNull();
   expect(validRsvpGuestIds({[guest]:{response_status:'attending',children_attending_count:-1}})).toBeNull();
   expect(validRsvpGuestIds({[guest]:{response_status:'attending',event_responses:[{event_id:'bad'}]}})).toBeNull();
   expect(validRsvpGuestIds({[guest]:{response_status:'not_attending'}})).toEqual([guest]);
 });
 it('requires recipient flags, permitted audience and revealed active event',()=>{
   const e={status:'active',visibility:'included_guests',event_type:'ceremony'};
   const r={ceremony_included:true};
   expect(permittedRsvpEvent(e,r,[],table,guest,null,0)).toBe(true);
   expect(permittedRsvpEvent(e,{},[],table,guest,null,0)).toBe(false);
   expect(permittedRsvpEvent(e,r,[{audience_type:'guest',guest_id:other}],table,guest,null,0)).toBe(false);
   expect(permittedRsvpEvent(e,r,[{audience_type:'guest',guest_id:guest}],table,guest,null,0)).toBe(true);
   expect(permittedRsvpEvent({...e,visibility:'hidden'},r,[],table,guest,null,0)).toBe(false);
   expect(permittedRsvpEvent({...e,visibility:'reveal_on_date',reveal_at:'2030-01-01'},r,[],table,guest,null,0)).toBe(false);
 });
});
describe('VA-12 published seating',()=>{
 const row={guest_id:guest,table_id:table,seat_id:seat};
 it('uses publication snapshot assignments, rejects draft or incomplete snapshots',()=>{
   expect(publishedAssignments(JSON.stringify({action:'publish',assignments:[row]}))).toEqual([{guest_id:guest,table_id:table,seating_seat_id:seat}]);
   expect(publishedAssignments({action:'draft',assignments:[row]})).toBeNull();
   expect(publishedAssignments({action:'publish'})).toBeNull();
   expect(publishedAssignments({action:'publish',assignments:[{...row,table_id:'bad'}]})).toBeNull();
 });
 it('denies duplicate guests and occupied seats',()=>{
   expect(publishedAssignments({action:'publish',assignments:[row,row]})).toBeNull();
   expect(publishedAssignments({action:'publish',assignments:[row,{...row,guest_id:other}]})).toBeNull();
 });
});
