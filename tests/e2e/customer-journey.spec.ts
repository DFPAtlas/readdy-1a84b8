import { test, expect, type Page } from '@playwright/test';

const id = '10000000-0000-4000-8000-000000000001';
const token = (id: string) => [btoa(JSON.stringify({alg:'HS256',typ:'JWT'})), btoa(JSON.stringify({sub:id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})), 'test-signature'].join('.');
async function mockAccount(page: Page, completed = false, workspace = false, accessPlan: 'free' | 'essential' | 'complete' | 'luxury' = 'complete', role: 'owner' | 'planner' = 'owner', account: {
  id: string;
  weddings: { id: string; title: string; role?: 'partner' | 'viewer' }[];
} = {
  id,
  weddings: [{ id: '20000000-0000-4000-8000-000000000001', title: 'Alex & Sam' }],
}) {
  const { id } = account;
  const user = {id,aud:'authenticated',role:'authenticated',email:'fixture@example.com',email_confirmed_at:new Date().toISOString(),user_metadata:{selected_plan:'complete'},app_metadata:{provider:'email'},created_at:new Date().toISOString()};
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'example.supabase.co') {
      let body: unknown = [];
      if (url.pathname.includes('/auth/v1/user')) body = user;
      if (url.pathname.includes('/auth/v1/token') || url.pathname.includes('/auth/v1/verify')) body = {access_token:token(id),refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,user};
      if (url.pathname.includes('/rest/v1/profiles')) body = [{id,email:user.email,onboarding_completed:completed}];
      if (url.pathname.includes('/rest/v1/wedding_members') && workspace) {
        const memberUser = url.searchParams.get('user_id');
        const weddingFilter = url.searchParams.get('wedding_id');
        const memberships = memberUser === `eq.${id}` ? account.weddings
          .filter(wedding => !weddingFilter || weddingFilter === `eq.${wedding.id}`)
          .map(wedding => ({
            id: `member-${wedding.id}`, wedding_id: wedding.id, user_id: id, role: wedding.role ?? role, status: 'active',
            weddings: { ...wedding, partner_one_name: 'Alex', partner_two_name: 'Sam', slug: 'alex-sam', status: 'active', timezone: 'Europe/London' },
          })) : [];
        body = weddingFilter ? memberships[0] ?? null : memberships;
      }
      if (url.pathname.includes('/rest/v1/rpc/get_wedding_entitlements')) body = {
        planKey: accessPlan, accessUntil: accessPlan === 'free' ? null : new Date(Date.now()+86400000).toISOString(),
        features: { invitations: accessPlan !== 'free', communications: accessPlan !== 'free', travel: accessPlan !== 'free', gallery: accessPlan !== 'free', planning: ['complete','luxury'].includes(accessPlan), suppliers: ['complete','luxury'].includes(accessPlan), budget: ['complete','luxury'].includes(accessPlan), seating: ['complete','luxury'].includes(accessPlan), weddingDay: accessPlan === 'luxury' },
        usage: {maxGuests:4,maxCollaborators:0,maxAlbums:0,maxInvitations:0,maxEmailCampaigns:0,maxCustomSections:0,galleryStorageMb:0}
      };
      if (url.pathname.includes('/rest/v1/platform_admins')) body = null;
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body),headers:{'content-range':'0-0/0'}});
    }
    if (!['localhost','127.0.0.1'].includes(url.hostname)) return route.fulfill({status:200,body:''});
    return route.continue();
  });
}

async function signIn(page: Page) {
 await page.goto('/login');
 await page.getByRole('button',{name:'Reject all',exact:true}).waitFor({state:'visible',timeout:3000}).then(()=>page.getByRole('button',{name:'Reject all',exact:true}).click()).catch(()=>{});
 await page.locator('input[name="email"]').fill('fixture@example.com');
 await page.locator('input[name="password"]').fill('fixture-password');
 await page.getByRole('button',{name:'Log in',exact:true}).click();
}
test('wedding selection persists through refresh and login on a shared browser', async ({ page }) => {
  test.setTimeout(60_000);
  const firstAccount = {
    id,
    weddings: [
      { id: '20000000-0000-4000-8000-000000000001', title: 'First account first wedding' },
      { id: '20000000-0000-4000-8000-000000000002', title: 'First account second wedding' },
    ],
  };
  const secondAccount = {
    id: '10000000-0000-4000-8000-000000000002',
    weddings: [
      { id: '20000000-0000-4000-8000-000000000003', title: 'Second account first wedding' },
      { id: '20000000-0000-4000-8000-000000000004', title: 'Second account second wedding' },
    ],
  };
  const logout = async () => {
    await page.getByTitle('Account', { exact: true }).click();
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
  };
  const signInAs = async (account: typeof firstAccount) => {
    await page.unroute('**/*');
    await mockAccount(page, true, true, 'complete', 'owner', account);
    await signIn(page);
    await expect(page).toHaveURL(/\/app\/dashboard$/);
  };

  await signInAs(firstAccount);
  await page.getByRole('button', { name: 'Select a wedding', exact: true }).click();
  await page.getByRole('button', { name: /First account second wedding/ }).click();
  await expect(page.getByRole('button', { name: 'Current wedding: First account second wedding' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Current wedding: First account second wedding' })).toBeVisible();
  await logout();

  await signInAs(secondAccount);
  await page.getByRole('button', { name: 'Select a wedding', exact: true }).click();
  await expect(page.getByRole('button', { name: /First account .* wedding/ })).toHaveCount(0);
  await page.getByRole('button', { name: /Second account first wedding/ }).click();
  await expect(page.getByRole('button', { name: 'Current wedding: Second account first wedding' })).toBeVisible();
  await logout();

  await signInAs(firstAccount);
  await expect(page.getByRole('button', { name: 'Current wedding: First account second wedding' })).toBeVisible();
  await page.goto('/app/tasks');
  await page.getByRole('button', { name: 'Current wedding: First account second wedding' }).click();
  await page.getByRole('button', { name: /First account first wedding/ }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  await expect(page.getByRole('button', { name: 'Current wedding: First account first wedding' })).toBeVisible();
});

test('unfinished customer saves setup without a dashboard redirect',async({page})=>{
 await mockAccount(page);
 await signIn(page);
 await expect(page).toHaveURL(/\/app\/onboarding$/);
 await page.getByRole('button',{name:'Save & finish later',exact:true}).click();
 await expect(page).toHaveURL(/\/app\/onboarding$/);
 await expect(page.getByText('Setup progress saved.',{exact:false})).toBeVisible();
});
test('an active planner can open the dashboard without owner onboarding', async ({ page }) => {
 await mockAccount(page, false, true, 'luxury', 'planner');
 await signIn(page);
 await expect(page).toHaveURL(/\/app\/dashboard$/);
 await expect(page.getByText('Private draft', { exact: true })).toBeVisible();
 await page.goto('/app/onboarding');
 await page.getByRole('button', { name: /Go to dashboard/ }).click();
 await expect(page).toHaveURL(/\/app\/dashboard$/);
});
test('completed customer dashboard and core planning routes render',async({page})=>{
 // Visits 11 routes; on a cold dev server that takes ~23s, too close to the 30s default.
 test.setTimeout(60_000);
 await mockAccount(page,true,true);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await signIn(page);
 await expect(page).toHaveURL(/\/app\/dashboard$/);
 await expect(page.getByText('Private draft', {exact:true})).toBeVisible();
 await expect(page.getByText('Date not set', {exact:true})).toBeVisible();
 await expect(page.getByText('Your guest page is live', {exact:true})).toHaveCount(0);
 await expect(page.getByRole('link', {name:'Email your guests',exact:false})).toHaveCount(0);
 await expect(page.getByRole('button', {name:'Notifications — 8 unread',exact:true})).toHaveCount(0);
 await expect(page.getByText('70%', {exact:true})).toHaveCount(0);
 for(const path of ['/app/dashboard','/app/getting-started','/app/guests','/app/guests/export','/app/guests/new','/app/tasks','/app/budget','/app/invitations','/app/rsvp-settings','/app/billing','/app/support']) {
  await page.goto(path);
  await expect(page.locator('h1,h2').first(),path).toBeVisible();
  expect(errors, path).toEqual([]);
  await expect(page.locator('a[href="/app/admin/operations"]')).toHaveCount(0);
 }
});
test('guest email edits survive rerenders and save the entered address',async({page})=>{
 await mockAccount(page,true,true);
 const guestId='40000000-0000-4000-8000-000000000002';
 let guest={id:guestId,wedding_id:'20000000-0000-4000-8000-000000000001',full_name:'Taylor',last_name:'Test',email:'',status:'active',guest_type:'adult'};
 let reads=0;
 let savedEmail='';
 await page.route('**/rest/v1/guests?**',async route=>{
  if(route.request().method()==='PATCH') {
   const payload=route.request().postDataJSON(); savedEmail=payload.email;
   guest={...guest,...payload};
   return route.fulfill({status:200,contentType:'application/json',body:'[]'});
  }
  reads++;
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(guest)});
 });
 await signIn(page);
 await expect(page).toHaveURL(/\/app\/dashboard$/);
 await page.goto(`/app/guests/${guestId}/edit`);
 const email=page.getByPlaceholder('guest@email.com');
 await expect(email).toBeVisible();
 const initialReads=reads;
 await email.fill('uat@example.com');
 await page.getByPlaceholder('e.g. Williams').fill('Updated');
 await expect(email).toHaveValue('uat@example.com');
 expect(reads).toBe(initialReads);
 await page.getByRole('button',{name:'Save changes',exact:true}).click();
 await expect(page).toHaveURL(new RegExp(`/app/guests/${guestId}$`));
 expect(savedEmail).toBe('uat@example.com');
 await expect(page.getByText('uat@example.com',{exact:true})).toBeVisible();
});
test('checkout failure remains visible and can be retried',async({page})=>{
 await mockAccount(page,true,true,'free');
 await page.route('**/functions/v1/create-subscription-checkout',route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({error:'Checkout unavailable'})}));
 await signIn(page);
 await expect(page).toHaveURL(/\/app\/dashboard$/);
 await page.goto('/app/billing');
 await page.getByRole('button',{name:'Upgrade plan',exact:true}).click();
 await page.getByRole('button',{name:'Upgrade',exact:true}).nth(1).click();
 await page.getByRole('button',{name:'Continue to checkout',exact:true}).click();
 await expect(page.getByText("We couldn't reach our payment provider. Please try again in a moment.",{exact:true})).toBeVisible();
 await expect(page.getByText('Edge Function returned a non-2xx status code')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Continue to checkout',exact:true})).toBeEnabled();
 await expect(page.getByRole('button',{name:'Go back',exact:true})).toBeVisible();
});
test('signup hides verification recovery until an account is created',async({page})=>{
 await page.goto('/signup');
 await expect(page.getByRole('button',{name:'Resend verification email'})).toHaveCount(0);
});

const guestSecret='a'.repeat(64);
const guestData={valid:true,wedding_id:'20000000-0000-4000-8000-000000000001',session_id:guestSecret,data:{wedding:{id:'20000000-0000-4000-8000-000000000001',title:'Alex & Sam',partner_one_name:'Alex',partner_two_name:'Sam',wedding_date:'2027-06-20',timezone:'Europe/London'},invitation:{id:'30000000-0000-4000-8000-000000000001',status:'sent',rsvp_deadline:'2027-05-20',design_document:{canvas:{width:400,height:600,background:{color:'#faf5ef'}},layers:[]}},recipients:[{guest_id:'40000000-0000-4000-8000-000000000001',guest_name:'Test Guest',recipient_role:'primary',ceremony_invited:true,reception_invited:true}],events:[],portal_settings:{portal_enabled:true,rsvp_enabled:true,household_rsvp_enabled:false},rsvp_responses:{}}};
test('personal invitation Respond opens RSVP without crashing',async({page})=>{
 await mockAccount(page);
 await page.route('**/functions/v1/validate-invitation',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(guestData)}));
 await page.route('**/functions/v1/guest-portal-loader',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(guestData)}));
 await page.goto('/invite/'+ 'b'.repeat(64));
 await page.getByRole('button',{name:'Reject all',exact:true}).waitFor({state:'visible',timeout:3000}).then(()=>page.getByRole('button',{name:'Reject all',exact:true}).click()).catch(()=>{});
 const respond=page.getByRole('button',{name:'Respond to invitation',exact:false});
 await expect(respond).toBeEnabled();
 await respond.click();
 await expect(page).toHaveURL(new RegExp('/guest/'+guestSecret+'/rsvp$'));
 await expect(page.getByRole('heading',{name:'You are invited',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Something went wrong'})).toHaveCount(0);
 await page.getByRole('button',{name:'Get started',exact:false}).first().click();
 await expect(page.getByRole('heading',{name:'Your response',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Joyfully accept',exact:false}).click();
 await page.getByRole('button',{name:'Dashboard',exact:true}).first().click();
 await expect(page.getByRole('button',{name:'Keep editing',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Keep editing',exact:true}).click();
 await expect(page).toHaveURL(new RegExp('/guest/'+guestSecret+'/rsvp$'));
 await page.getByRole('button',{name:'Dashboard',exact:true}).first().click();
 await page.getByRole('button',{name:'Leave page',exact:true}).click();
 await expect(page).toHaveURL(new RegExp('/guest/'+guestSecret+'$'));
});

test('declining skips attendance-only steps and goes directly to review',async({page})=>{
 await mockAccount(page);
 await page.route('**/functions/v1/guest-portal-loader',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(guestData)}));
 await page.goto('/guest/'+guestSecret+'/rsvp');
 await page.getByRole('button',{name:'Reject all',exact:true}).waitFor({state:'visible',timeout:3000}).then(()=>page.getByRole('button',{name:'Reject all',exact:true}).click()).catch(()=>{});
 await page.getByRole('button',{name:'Get started',exact:false}).first().click();
 await page.getByRole('button',{name:'Joyfully accept',exact:false}).click();
 await expect(page.getByRole('button',{name:/Events/})).toBeVisible();
 await page.getByRole('button',{name:'Regretfully decline',exact:false}).click();
 await expect(page.getByRole('button',{name:/Events|Dietary|Travel|Extras/})).toHaveCount(0);
 await expect(page.getByText('You can review and submit your response next.')).toBeVisible();
 await page.getByRole('button',{name:'Next',exact:false}).click();
 await expect(page.getByRole('heading',{name:'Review your response',exact:true})).toBeVisible();
 await expect(page.getByText('Regretfully declined',{exact:false})).toBeVisible();
 await expect(page.getByRole('button',{name:'Submit RSVP',exact:false})).toBeEnabled();
});

async function openGuestRsvp(page: Page, data = guestData) {
 await mockAccount(page);
 await page.route('**/functions/v1/guest-portal-loader',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)}));
 await page.goto('/guest/'+guestSecret+'/rsvp');
 await page.getByRole('button',{name:'Reject all',exact:true}).waitFor({state:'visible',timeout:3000}).then(()=>page.getByRole('button',{name:'Reject all',exact:true}).click()).catch(()=>{});
}
test('RSVP validation is visible and successful drafts show confirmation',async({page})=>{
 await openGuestRsvp(page);
 let submissions=0;
 await page.route('**/functions/v1/submit-rsvp',async route=>{
  const body=route.request().postDataJSON();
  expect(body.session_hash).toBe(guestSecret);
  expect(body.save_draft).toBe(true);
  submissions++;
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true})});
 });
 await page.getByRole('button',{name:/Review/}).click();
 await page.getByRole('button',{name:/Submit RSVP/}).click();
 await expect(page.getByText('Please choose whether you can attend before submitting.')).toBeVisible();
 expect(submissions).toBe(0);
 await page.getByRole('button',{name:/Attendance/}).click();
 await page.getByRole('button',{name:/Joyfully accept/}).click();
 await page.getByRole('button',{name:/Review/}).click();
 await page.getByRole('button',{name:/Submit RSVP/}).click();
 await expect(page.getByText('Please select at least one event you plan to attend.')).toBeVisible();
 await page.getByRole('button',{name:'Save draft',exact:true}).click();
 await expect(page.getByRole('status')).toHaveText('Your draft has been saved.');
 expect(submissions).toBe(1);
});
test('saving one household member preserves warnings for other unsaved answers',async({page})=>{
 const household={...guestData,data:{...guestData.data,portal_settings:{...guestData.data.portal_settings,household_rsvp_enabled:true},recipients:[...guestData.data.recipients,{...guestData.data.recipients[0],guest_id:'40000000-0000-4000-8000-000000000002',guest_name:'Second Guest'}]}};
 await openGuestRsvp(page,household);
 await page.route('**/functions/v1/submit-rsvp',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true})}));
 await page.getByRole('button',{name:/Attendance/}).click();
 await page.getByRole('button',{name:/Regretfully decline/}).click();
 await page.getByRole('button',{name:/Household/}).click();
 await page.getByRole('button',{name:/Second Guest Not yet started/}).click();
 await page.getByRole('button',{name:/Attendance/}).click();
 await page.getByRole('button',{name:/Regretfully decline/}).click();
 await page.getByRole('button',{name:/Review/}).click();
 await page.getByRole('button',{name:'Save draft',exact:true}).click();
 await expect(page.getByRole('status')).toHaveText('Your draft has been saved.');
 await page.getByRole('button',{name:'Dashboard',exact:true}).first().click();
 await expect(page.getByRole('button',{name:'Keep editing',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Keep editing',exact:true}).click();
 await page.getByRole('button',{name:/Submit RSVP/}).click();
 await expect(page.getByRole('button',{name:'Respond for another household member'})).toBeVisible();
 await page.getByRole('button',{name:'Respond for another household member'}).click();
 await expect(page.getByRole('heading',{name:'Your household'})).toBeVisible();
});


test('Free customer is blocked from paid routes while core pages remain usable', async ({page}) => {
 await mockAccount(page,true,true,'free'); await signIn(page);
 for (const path of ['/app/budget','/app/tasks','/app/invitations/new','/app/travel','/app/gallery','/app/gallery-control','/app/updates','/app/seating','/app/styleboard']) {
  await page.goto(path);
  await expect(page.getByRole('heading',{name:'Upgrade to unlock this feature'})).toBeVisible();
  await expect(page.getByRole('link',{name:'View plans',exact:true})).toBeVisible();
 }
 await page.goto('/app/guests');
 await expect(page.getByRole('heading',{name:'Upgrade to unlock this feature'})).toHaveCount(0);
 await page.goto('/app/billing');
 await expect(page.getByText('Vowora Free',{exact:true}).first()).toBeVisible();
});
test('Essential blocks Complete tools and subscription lookup errors fail closed',async({page})=>{
 await mockAccount(page,true,true,'essential'); await signIn(page);
 await page.goto('/app/budget');
 await expect(page.getByRole('heading',{name:'Upgrade to unlock this feature'})).toBeVisible();
 await page.route('**/rest/v1/rpc/get_wedding_entitlements',route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({message:'Temporary outage'})}));
 await page.goto('/app/invitations');
 await expect(page.getByRole('heading',{name:'Unable to check access'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
});
test('An expired paid snapshot cannot open a paid page even before a webhook',async({page})=>{
 await mockAccount(page,true,true); await signIn(page);
 await page.route('**/rest/v1/rpc/get_wedding_entitlements',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({planKey:'complete',accessUntil:new Date(Date.now()-1000).toISOString(),features:{budget:true},usage:{}})}));
 await page.goto('/app/budget');
 await expect(page.getByRole('heading',{name:'Upgrade to unlock this feature'})).toBeVisible();
});

test('a partner can choose a wedding and switch to a read-only viewer dashboard', async ({ page }) => {
  test.setTimeout(90_000);
  await mockAccount(page, false, true, 'luxury', 'owner', {
    id,
    weddings: [
      { id: '20000000-0000-4000-8000-000000000001', title: 'Wedding A', role: 'partner' },
      { id: '20000000-0000-4000-8000-000000000002', title: 'Wedding B', role: 'viewer' },
    ],
  });
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Choose a wedding' })).toBeVisible();
  await expect(page.getByText('Create your first wedding workspace')).toHaveCount(0);
  await page.getByLabel('Wedding and role').selectOption({ label: 'Wedding A · Partner' });
  await page.getByRole('button', { name: 'Open dashboard' }).click();
  const manage = page.getByRole('button', { name: /Manage guests/ });
  await expect(manage).toBeVisible();
  await page.getByRole('button', { name: 'Current wedding: Wedding A' }).click();
  await page.getByRole('button', { name: /Wedding B Viewer/ }).click();
  const viewer = page.getByText('Viewer · Read only', { exact: true });
  await expect(viewer).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Wedding B' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Manage guests|Edit wedding details|Send invitations|Create design/ })).toHaveCount(0);
  await page.reload();
  await expect(viewer).toBeVisible();
  // On large screens the sidebar is always shown and the menu button is hidden.
  const openMenu = page.getByRole('button', { name: 'Open menu', exact: true });
  if (await openMenu.isVisible()) await openMenu.click();
  const nav = page.getByRole('navigation', { name: 'App navigation' });
  await expect(nav).toBeVisible();
  await expect(nav.locator('a[href^="/app/guests"], a[href^="/app/invitations"], a[href="/app/exports"]')).toHaveCount(0);
  for (const path of ['guests', 'guests/new', 'guests/import', 'guests/export', 'invitations', 'wedding', 'exports']) {
    await page.goto('/app/' + path);
    await expect(viewer).toBeVisible();
    await expect(page).toHaveURL(/\/app\/dashboard$/);
    await expect(page.getByRole('button', { name: /Add guest|Import|Export/ })).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Current wedding: Wedding B' }).click();
  await page.getByRole('button', { name: /Wedding A Partner/ }).click();
  await expect(manage).toBeVisible();
  await page.reload();
  await expect(manage).toBeVisible();
});

test('guest travel and map show a useful empty state and directions for shared event venues', async ({ page }) => {
  test.setTimeout(60_000);
  await mockAccount(page);
  let shareVenue = false;
  await page.route('**/functions/v1/guest-portal-loader', route => route.fulfill({ json: {
    ...guestData, data: { ...guestData.data,
      features: { travel: true },
      portal_settings: { ...guestData.data.portal_settings, show_travel: true },
      events: shareVenue ? [{ id: 'ceremony', name: 'Ceremony', event_type: 'ceremony',
        status: 'active', venue: { id: 'venue', name: 'Rose & Ivy', city: 'St Albans' } }] : [],
    },
  } }));
  const travel = '/guest/' + guestSecret + '/travel';
  for (const path of [travel, travel + '/map']) {
    await page.goto(path);
    await expect(page.getByText('Location to be confirmed', { exact: true })).toBeVisible();
    await expect(page.locator('iframe[title="Wedding location map"]')).toHaveCount(0);
    await expect(page.getByText(/Google Maps configuration|Google Maps is not yet configured/)).toHaveCount(0);
  }
  shareVenue = true;
  for (const path of [travel, travel + '/map']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: /Open in Google Maps/ })).toHaveAttribute('href',
      'https://www.google.com/maps/search/?api=1&query=Rose%20%26%20Ivy%2C%20St%20Albans');
  }
  await expect(page.getByRole('link', { name: /Directions/ }).first()).toHaveAttribute('href', /destination=Rose%20%26%20Ivy/);
});

test('first RSVP sends a single final response and displays confirmation with a simulated endpoint', async ({ page }) => {
  await openGuestRsvp(page);
  const sent: unknown[] = [];
  await page.route('**/functions/v1/submit-rsvp', async route => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { success: true, is_update: false } });
  });
  await page.getByRole('button', { name: /Attendance/ }).click();
  await page.getByRole('button', { name: /Regretfully decline/ }).click();
  await page.getByRole('button', { name: /Review/ }).click();
  await page.getByRole('button', { name: /Submit RSVP/ }).click();
  await expect(page.getByRole('heading', { name: /your RSVP has been received/i })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    save_draft: false,
    idempotency_key: expect.any(String),
    guest_responses: { [guestData.data.recipients[0].guest_id]: { response_status: 'not_attending' } },
  });
});
