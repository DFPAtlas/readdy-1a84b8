// One-off migration helper: copies the images the site used to load from the
// remote image service into the project's own Supabase Storage bucket.
// Idempotent - safe to run repeatedly; already-copied files are skipped.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const BUCKET = 'public';
const FOLDER = 'site';
const MIGRATION_TOKEN = 'localize-2f9c41ab7d';
const FETCH_TIMEOUT_MS = 60_000;
const CONCURRENCY = 4;

type ImageEntry = { name: string; url: string };

const IMAGES: ImageEntry[] = [
  {
    name: 'home-hero-poster',
    url: 'https://readdy.ai/api/search-image?query=Clean%20modern%20minimalist%20wedding%20workspace%20with%20white%20laptop%20on%20light%20oak%20desk%2C%20warm%20natural%20window%20light%2C%20soft%20neutral%20beige%20and%20white%20tones%2C%20elegant%20stationery%20and%20handwritten%20notes%20scattered%2C%20calm%20organized%20aesthetic%2C%20editorial%20product%20photography%20with%20gentle%20shadows%20and%20serene%20atmosphere%2C%20no%20florals&width=1800&height=1000&seq=wedora-hero-poster&orientation=landscape&nocache=true',
  },
  {
    name: 'travel-orangery',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20orangery%20wedding%20venue%20with%20glass%20walls%20and%20chandeliers%2C%20warm%20natural%20light%2C%20garden%20views%2C%20professional%20architectural%20photography%2C%20clean%20composition&width=200&height=100&seq=the-orangery-card&orientation=landscape',
  },
  {
    name: 'travel-grand-hotel',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20luxury%20hotel%20exterior%20with%20classic%20architecture%2C%20warm%20stone%20facade%2C%20manicured%20entrance%2C%20professional%20photography%2C%20clean%20composition%2C%20soft%20natural%20light&width=200&height=100&seq=the-grand-hotel-card&orientation=landscape',
  },
  {
    name: 'travel-riverside-inn',
    url: 'https://readdy.ai/api/search-image?query=Charming%20riverside%20country%20inn%20exterior%2C%20warm%20brick%20and%20ivy%2C%20welcoming%20entrance%2C%20professional%20photography%2C%20soft%20afternoon%20light%2C%20clean%20composition&width=200&height=100&seq=riverside-inn-card&orientation=landscape',
  },
  {
    name: 'travel-ivy-brasserie',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20restaurant%20exterior%20with%20warm%20lighting%2C%20brasserie%20style%2C%20outdoor%20seating%2C%20professional%20photography%2C%20golden%20hour%20light%2C%20clean%20composition&width=200&height=100&seq=the-ivy-brasserie-card&orientation=landscape',
  },
  {
    name: 'travel-old-post-office',
    url: 'https://readdy.ai/api/search-image?query=Traditional%20English%20pub%20exterior%20with%20warm%20lighting%2C%20hanging%20baskets%2C%20brick%20and%20timber%20facade%2C%20professional%20photography%2C%20cosy%20atmosphere%2C%20clean%20composition&width=200&height=100&seq=the-old-post-office-card&orientation=landscape',
  },
  {
    name: 'travel-market-square-car-park',
    url: 'https://readdy.ai/api/search-image?query=Clean%20modern%20car%20park%20entrance%20with%20clear%20signage%2C%20landscaped%20surroundings%2C%20well%20lit%2C%20professional%20photography%2C%20daylight%2C%20clean%20composition&width=200&height=100&seq=market-square-car-park-card&orientation=landscape',
  },
  {
    name: 'travel-bath-spa-station',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20historic%20train%20station%20exterior%20with%20warm%20brick%20architecture%2C%20arched%20windows%2C%20professional%20photography%2C%20soft%20natural%20light%2C%20clean%20composition&width=200&height=100&seq=bath-spa-station-card&orientation=landscape',
  },
  {
    name: 'travel-map-preview',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20minimal%20map%20illustration%20showing%20a%20stylised%20town%20layout%20with%20subtle%20roads%20and%20landmarks%2C%20soft%20warm%20cream%20and%20taupe%20colour%20palette%2C%20clean%20cartographic%20design%2C%20no%20text%20labels%2C%20artistic%20watercolour%20wash%20style%2C%20light%20airy%20feel%2C%20elegant%20wedding%20aesthetic&width=1400&height=620&seq=travel-map-preview&orientation=landscape',
  },
  {
    name: 'home-final-cta',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20wedding%20reception%20table%20setting%20with%20soft%20candlelight%2C%20cream%20linen%2C%20fresh%20floral%20arrangements%20in%20muted%20rose%20and%20sage%20tones%2C%20delicate%20glassware%2C%20warm%20ambient%20lighting%2C%20shallow%20depth%20of%20field%2C%20romantic%20atmosphere%2C%20editorial%20photography&width=1800&height=900&seq=final-cta-bg&orientation=landscape',
  },
  {
    name: 'home-approval-hotel',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20boutique%20hotel%20exterior%20with%20warm%20lighting%2C%20Georgian%20architecture%2C%20ivy%20covered%20entrance%2C%20soft%20evening%20light%2C%20professional%20photography%2C%20clean%20composition&width=128&height=128&seq=approval-hotel-sample&orientation=landscape',
  },
  {
    name: 'seo-pricing-share',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20flat-lay%20editorial%20photograph%20of%20warm%20cream%20paper%20cards%20arranged%20on%20soft%20sage%20linen%20with%20dried%20eucalyptus%20sprigs%2C%20terracotta%20ribbon%20and%20a%20small%20brass%20ring%2C%20soft%20diffused%20natural%20window%20light%2C%20minimal%20calm%20wedding%20planning%20mood%2C%20muted%20warm%20neutral%20palette%2C%20no%20text%2C%20high%20detail%2C%20editorial%20photography%2C%20landscape%20composition&width=1200&height=630&seq=og-pricing-2026-a1&orientation=landscape',
  },
  {
    name: 'pricing-hero',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20minimal%20wedding%20table%20setting%20with%20soft%20linen%2C%20dried%20flowers%2C%20candlelight%20and%20gold%20cutlery%2C%20warm%20neutral%20cream%20and%20taupe%20tones%2C%20shallow%20depth%20of%20field%2C%20editorial%20style%20photography%2C%20serene%20luxury%20atmosphere&width=1600&height=700&seq=pricing-hero-bg-v2&orientation=landscape',
  },
  {
    name: 'seo-features-share',
    url: 'https://readdy.ai/api/search-image?query=Serene%20overhead%20workspace%20scene%20with%20a%20tidy%20planner%2C%20cream%20notebook%2C%20sage%20green%20ceramic%20mug%2C%20dried%20flowers%20and%20a%20tablet%20showing%20abstract%20soft%20charts%2C%20warm%20natural%20daylight%2C%20minimal%20calm%20aesthetic%2C%20muted%20cream%20and%20terracotta%20tones%2C%20no%20readable%20text%2C%20high%20detail%2C%20editorial%20photography%2C%20landscape%20composition&width=1200&height=630&seq=og-features-2026-b2&orientation=landscape',
  },
  {
    name: 'seo-about-share',
    url: 'https://readdy.ai/api/search-image?query=Dreamy%20English%20countryside%20hotel%20at%20golden%20hour%20with%20honey-stone%20facade%2C%20climbing%20roses%2C%20manicured%20garden%20and%20soft%20misty%20light%2C%20warm%20earthy%20tones%20of%20cream%2C%20sage%20and%20terracotta%2C%20romantic%20calm%20wedding%20venue%20mood%2C%20no%20people%2C%20high%20detail%2C%20editorial%20travel%20photography%2C%20landscape%20composition&width=1200&height=630&seq=og-about-2026-c3&orientation=landscape',
  },
  {
    name: 'wedding-public-hero',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20romantic%20English%20garden%20wedding%20scene%20with%20soft%20spring%20flowers%20in%20bloom%2C%20historic%20stone%20architecture%2C%20warm%20golden%20hour%20natural%20light%2C%20fine%20art%20editorial%20wedding%20photography%2C%20dreamy%20bokeh%20background%2C%20pastel%20color%20palette%20with%20ivory%20and%20blush%20tones%2C%20no%20people%20visible%2C%20atmospheric%20and%20serene&width=1600&height=900&seq=wedora-public-hero&orientation=landscape',
  },
  {
    name: 'guest-dashboard-hero',
    url: 'https://readdy.ai/api/search-image?query=Soft%20romantic%20floral%20wedding%20background%20with%20delicate%20blush%20pink%20roses%20and%20ivory%20peonies%20scattered%20across%20a%20cream%20canvas%2C%20subtle%20warm%20golden%20bokeh%20light%2C%20elegant%20and%20dreamy%20atmosphere%2C%20fine%20art%20wedding%20photography%20style%2C%20gentle%20organic%20composition%20with%20negative%20space%20for%20text%20overlay&width=1600&height=500&seq=wedora-hero-dashboard&orientation=landscape',
  },
  {
    name: 'seo-share-default',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20minimal%20editorial%20photograph%20of%20hands%20writing%20in%20a%20cream%20linen-bound%20wedding%20planner%20on%20a%20warm%20oak%20table%2C%20beside%20a%20sage%20green%20ceramic%20cup%20and%20a%20sprig%20of%20dried%20eucalyptus%2C%20soft%20diffused%20window%20light%20from%20the%20side%2C%20muted%20cream%20sage%20and%20terracotta%20palette%2C%20calm%20organised%20wedding%20planning%20mood%2C%20no%20readable%20text%2C%20shallow%20depth%20of%20field%2C%20high%20detail%2C%20landscape%20composition&width=1200&height=630&seq=vowora-og-shared-2026-e5&orientation=landscape',
  },
  {
    name: 'styleboard-demo-flowers-1',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20spring%20wedding%20bouquet%20with%20white%20peonies%20and%20eucalyptus%2C%20soft%20natural%20light%2C%20pastel%20background%2C%20editorial%20floral%20photography&width=600&height=800&seq=style-f1&orientation=portrait',
  },
  {
    name: 'styleboard-demo-flowers-2',
    url: 'https://readdy.ai/api/search-image?query=Romantic%20wedding%20reception%20table%20centerpiece%20with%20cascading%20greenery%20and%20candlelight%2C%20warm%20ambient%20glow%2C%20fine%20art%20photography&width=600&height=800&seq=style-f2&orientation=portrait',
  },
  {
    name: 'styleboard-demo-rings-1',
    url: 'https://readdy.ai/api/search-image?query=Two%20elegant%20wedding%20rings%20on%20soft%20velvet%20cushion%2C%20rose%20gold%20and%20platinum%20bands%2C%20macro%20photography%20with%20warm%20bokeh%20background&width=600&height=800&seq=style-r1&orientation=portrait',
  },
  {
    name: 'styleboard-demo-food-1',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20three-tier%20wedding%20cake%20with%20white%20buttercream%20and%20fresh%20flowers%2C%20minimalist%20design%2C%20soft%20studio%20lighting%2C%20editorial%20food%20photography&width=600&height=800&seq=style-fd1&orientation=portrait',
  },
  {
    name: 'styleboard-demo-food-2',
    url: 'https://readdy.ai/api/search-image?query=Beautifully%20plated%20wedding%20reception%20starter%20course%20with%20edible%20flowers%2C%20fine%20dining%20presentation%2C%20warm%20natural%20light&width=600&height=800&seq=style-fd2&orientation=portrait',
  },
  {
    name: 'styleboard-demo-bride-1',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20A-line%20wedding%20dress%20with%20lace%20bodice%20and%20long%20train%2C%20hanging%20in%20bright%20boutique%20with%20natural%20light%2C%20editorial%20bridal%20photography&width=600&height=800&seq=style-ba1&orientation=portrait',
  },
  {
    name: 'styleboard-demo-bride-2',
    url: 'https://readdy.ai/api/search-image?query=Delicate%20bridal%20veil%20with%20pearl%20embellishments%20draped%20over%20antique%20chair%2C%20soft%20window%20light%2C%20romantic%20atmosphere&width=600&height=800&seq=style-ba2&orientation=portrait',
  },
  {
    name: 'styleboard-demo-bridesmaids-1',
    url: 'https://readdy.ai/api/search-image?query=Row%20of%20sage%20green%20bridesmaid%20dresses%20hanging%20on%20brass%20rack%2C%20chiffon%20fabric%2C%20soft%20boutique%20lighting%2C%20editorial%20photography&width=600&height=800&seq=style-bma1&orientation=portrait',
  },
  {
    name: 'styleboard-demo-groom-1',
    url: 'https://readdy.ai/api/search-image?query=Tailored%20navy%20three-piece%20wedding%20suit%20on%20wooden%20hanger%20against%20neutral%20wall%2C%20classic%20menswear%20styling%2C%20clean%20editorial%20photography&width=600&height=800&seq=style-ga1&orientation=portrait',
  },
  {
    name: 'styleboard-demo-groomsmen-1',
    url: 'https://readdy.ai/api/search-image?query=Matching%20grey%20groomsmen%20suits%20with%20burgundy%20ties%20laid%20out%20on%20neutral%20linen%2C%20flat%20lay%20styling%2C%20editorial%20menswear%20photography&width=600&height=800&seq=style-gma1&orientation=portrait',
  },
  {
    name: 'styleboard-flowers-1',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20hand%20tied%20bridal%20bouquet%20with%20white%20peonies%20blush%20garden%20roses%20and%20eucalyptus%20greenery%20wrapped%20in%20ivory%20silk%20ribbon%20soft%20natural%20light%20on%20cream%20linen%20background%20fine%20art%20wedding%20photography%20style%20with%20delicate%20textures%20and%20airy%20atmosphere&width=600&height=800&seq=styleboard-flowers-1&orientation=portrait',
  },
  {
    name: 'styleboard-flowers-2',
    url: 'https://readdy.ai/api/search-image?query=Romantic%20wedding%20ceremony%20arch%20decorated%20with%20trailing%20ivy%20white%20roses%20and%20blush%20peonies%20in%20a%20garden%20setting%20with%20soft%20golden%20hour%20backlight%20lush%20green%20foliage%20and%20delicate%20floral%20arrangements%20editorial%20wedding%20photography&width=600&height=800&seq=styleboard-flowers-2&orientation=portrait',
  },
  {
    name: 'styleboard-flowers-3',
    url: 'https://readdy.ai/api/search-image?query=Luxurious%20wedding%20reception%20table%20centrepiece%20in%20gold%20mercury%20glass%20vase%20with%20cream%20roses%20blush%20peonies%20and%20sage%20green%20foliage%20surrounded%20by%20tapered%20candles%20on%20ivory%20linen%20tablecloth%20with%20gold%20cutlery%20warm%20candlelight%20ambiance&width=600&height=800&seq=styleboard-flowers-3&orientation=portrait',
  },
  {
    name: 'styleboard-rings-1',
    url: 'https://readdy.ai/api/search-image?query=Platinum%20diamond%20eternity%20wedding%20band%20with%20round%20cut%20diamonds%20set%20in%20a%20delicate%20pave%20setting%20photographed%20on%20white%20silk%20fabric%20with%20soft%20natural%20window%20light%20casting%20gentle%20shadows%20luxury%20jewelry%20editorial%20photography%20with%20clean%20minimalist%20composition&width=600&height=800&seq=styleboard-rings-1&orientation=portrait',
  },
  {
    name: 'styleboard-rings-2',
    url: 'https://readdy.ai/api/search-image?query=Brushed%20platinum%20classic%20mens%20wedding%20band%20with%20subtle%20matte%20finish%20resting%20on%20dark%20grey%20velvet%20surface%20with%20soft%20directional%20lighting%20highlighting%20the%20textured%20metal%20surface%20elegant%20masculine%20jewelry%20photography%20minimal%20and%20refined&width=600&height=800&seq=styleboard-rings-2&orientation=portrait',
  },
  {
    name: 'styleboard-food-1',
    url: 'https://readdy.ai/api/search-image?query=Three%20tier%20white%20chocolate%20and%20raspberry%20wedding%20cake%20with%20smooth%20ivory%20fondant%20fresh%20raspberries%20cascading%20down%20one%20side%20and%20delicate%20gold%20leaf%20accents%20on%20a%20marble%20cake%20stand%20soft%20natural%20light%20luxury%20wedding%20patisserie%20photography&width=600&height=800&seq=styleboard-food-1&orientation=portrait',
  },
  {
    name: 'styleboard-food-2',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20plated%20wedding%20dinner%20seared%20scallops%20with%20pea%20puree%20and%20crispy%20pancetta%20on%20white%20ceramic%20plate%20with%20gold%20rim%20garnished%20with%20micro%20greens%20and%20edible%20flowers%20fine%20dining%20presentation%20on%20dark%20wood%20table%20warm%20candlelight&width=600&height=800&seq=styleboard-food-2&orientation=portrait',
  },
  {
    name: 'styleboard-food-3',
    url: 'https://readdy.ai/api/search-image?query=Gourmet%20pizza%20station%20at%20elegant%20wedding%20evening%20reception%20with%20artisan%20wood%20fired%20pizzas%20on%20rustic%20wooden%20boards%20fresh%20basil%20and%20buffalo%20mozzarella%20warm%20string%20lights%20in%20background%20cozy%20celebration%20atmosphere%20editorial%20food%20photography&width=600&height=800&seq=styleboard-food-3&orientation=portrait',
  },
  {
    name: 'styleboard-bride-1',
    url: 'https://readdy.ai/api/search-image?query=Elegant%20A%20line%20silk%20crepe%20wedding%20dress%20with%20delicate%20lace%20bodice%20and%20chapel%20length%20train%20in%20a%20bright%20airy%20bridal%20boutique%20with%20natural%20light%20streaming%20through%20large%20windows%20minimalist%20ivory%20interior%20luxury%20bridal%20fashion%20editorial%20photography&width=600&height=800&seq=styleboard-bride-1&orientation=portrait',
  },
  {
    name: 'styleboard-bride-2',
    url: 'https://readdy.ai/api/search-image?query=Cathedral%20length%20ivory%20tulle%20wedding%20veil%20with%20delicate%20lace%20edging%20draped%20elegantly%20over%20a%20wooden%20hanger%20against%20soft%20cream%20wall%20with%20natural%20side%20lighting%20creating%20gentle%20folds%20and%20transparency%20romantic%20bridal%20detail%20photography&width=600&height=800&seq=styleboard-bride-2&orientation=portrait',
  },
  {
    name: 'styleboard-bride-3',
    url: 'https://readdy.ai/api/search-image?query=Ivory%20satin%20wedding%20shoes%20by%20luxury%20designer%20with%20pointed%20toe%20and%20delicate%20ankle%20strap%20resting%20on%20velvet%20jewelry%20box%20alongside%20pearl%20drop%20earrings%20and%20diamond%20tennis%20bracelet%20soft%20natural%20light%20elegant%20bridal%20accessories%20flat%20lay%20photography&width=600&height=800&seq=styleboard-bride-3&orientation=portrait',
  },
  {
    name: 'styleboard-bridesmaids-1',
    url: 'https://readdy.ai/api/search-image?query=Four%20bridesmaids%20in%20floor%20length%20sage%20green%20chiffon%20dresses%20with%20elegant%20cowl%20neck%20design%20standing%20together%20in%20a%20sunlit%20garden%20with%20natural%20greenery%20background%20holding%20small%20cream%20flower%20bouquets%20soft%20editorial%20wedding%20party%20photography&width=600&height=800&seq=styleboard-bridesmaids-1&orientation=portrait',
  },
  {
    name: 'styleboard-bridesmaids-2',
    url: 'https://readdy.ai/api/search-image?query=Sage%20green%20chiffon%20bridesmaid%20dress%20with%20cowl%20neck%20and%20delicate%20draping%20hanging%20on%20wooden%20hanger%20against%20soft%20cream%20backdrop%20with%20natural%20window%20light%20casting%20gentle%20shadows%20elegant%20bridal%20party%20fashion%20photography%20with%20minimalist%20composition&width=600&height=800&seq=styleboard-bridesmaids-2&orientation=portrait',
  },
  {
    name: 'styleboard-bridesmaids-3',
    url: 'https://readdy.ai/api/search-image?query=Delicate%20gold%20pendant%20necklaces%20laid%20out%20on%20white%20silk%20with%20nude%20strappy%20sandals%20and%20small%20sage%20green%20ribbon%20accents%20bridesmaid%20accessories%20flat%20lay%20with%20soft%20garden%20flowers%20scattered%20around%20romantic%20editorial%20photography%20natural%20lighting&width=600&height=800&seq=styleboard-bridesmaids-3&orientation=portrait',
  },
  {
    name: 'styleboard-groom-1',
    url: 'https://readdy.ai/api/search-image?query=Navy%20blue%20three%20piece%20wool%20bespoke%20suit%20single%20breasted%20with%20blush%20silk%20tie%20on%20tailor%20mannequin%20in%20elegant%20wood%20paneled%20Savile%20Row%20fitting%20room%20with%20warm%20ambient%20lighting%20luxury%20menswear%20editorial%20photography%20refined%20and%20timeless&width=600&height=800&seq=styleboard-groom-1&orientation=portrait',
  },
  {
    name: 'styleboard-groom-2',
    url: 'https://readdy.ai/api/search-image?query=Black%20Oxford%20leather%20dress%20shoes%20with%20silver%20engraved%20cufflinks%20and%20vintage%20gold%20pocket%20watch%20arranged%20on%20dark%20grey%20velvet%20surface%20with%20soft%20dramatic%20side%20lighting%20luxury%20groom%20accessories%20flat%20lay%20editorial%20photography&width=600&height=800&seq=styleboard-groom-2&orientation=portrait',
  },
  {
    name: 'styleboard-groomsmen-1',
    url: 'https://readdy.ai/api/search-image?query=Four%20groomsmen%20in%20matching%20navy%20blue%20two%20piece%20suits%20with%20sage%20green%20silk%20ties%20standing%20casually%20together%20in%20a%20courtyard%20with%20ivy%20covered%20stone%20walls%20natural%20daylight%20relaxed%20editorial%20wedding%20party%20photography%20stylish%20and%20coordinated&width=600&height=800&seq=styleboard-groomsmen-1&orientation=portrait',
  },
  {
    name: 'styleboard-groomsmen-2',
    url: 'https://readdy.ai/api/search-image?query=Sage%20green%20silk%20tie%20and%20silver%20cufflinks%20neatly%20arranged%20on%20navy%20blue%20wool%20fabric%20with%20white%20cotton%20pocket%20square%20on%20dark%20wood%20surface%20with%20soft%20natural%20side%20lighting%20elegant%20groomsmen%20detail%20flat%20lay%20photography&width=600&height=800&seq=styleboard-groomsmen-2&orientation=portrait',
  },
];

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-localize-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function extensionFor(contentType: string | null): string {
  const type = (contentType || '').toLowerCase();
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('avif')) return 'avif';
  if (type.includes('gif')) return 'gif';
  return 'jpg';
}

type CopyResult = {
  name: string;
  status: 'uploaded' | 'failed';
  path?: string;
  bytes?: number;
  contentType?: string;
  error?: string;
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.headers.get('x-localize-token') !== MIGRATION_TOKEN) {
    return json({ error: 'forbidden' }, 403);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) return json({ error: 'missing backend credentials' }, 500);

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const url = new URL(req.url);
  const overwrite = url.searchParams.get('overwrite') === '1';
  const limitParam = Number.parseInt(url.searchParams.get('limit') ?? '15', 10);
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 50) : 15;

  const { data: buckets } = await supabase.storage.listBuckets();
  if (!(buckets ?? []).some((bucket) => bucket.name === BUCKET)) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: true });
    if (error) return json({ error: `bucket: ${error.message}` }, 500);
  }

  const { data: existing, error: listError } = await supabase.storage.from(BUCKET).list(FOLDER, { limit: 500 });
  if (listError) return json({ error: `list: ${listError.message}` }, 500);

  const present = new Set((existing ?? []).map((object) => object.name.replace(/\.[^.]+$/, '')));
  const pending = overwrite ? IMAGES : IMAGES.filter((image) => !present.has(image.name));
  const batch = pending.slice(0, limit);

  const results: CopyResult[] = [];
  let cursor = 0;

  const copyOne = async (image: ImageEntry): Promise<CopyResult> => {
    try {
      const response = await fetch(image.url, {
        headers: { Accept: 'image/*' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        return { name: image.name, status: 'failed', error: `upstream ${response.status}` };
      }
      const contentType = response.headers.get('content-type');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength < 512) {
        return { name: image.name, status: 'failed', error: `unexpected body (${bytes.byteLength} bytes)` };
      }
      const path = `${FOLDER}/${image.name}.${extensionFor(contentType)}`;
      const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, {
        contentType: contentType ?? 'image/jpeg',
        cacheControl: '31536000',
        upsert: true,
      });
      if (error) return { name: image.name, status: 'failed', error: error.message };
      return {
        name: image.name,
        status: 'uploaded',
        path,
        bytes: bytes.byteLength,
        contentType: contentType ?? 'image/jpeg',
      };
    } catch (error) {
      return { name: image.name, status: 'failed', error: error instanceof Error ? error.message : 'unknown error' };
    }
  };

  const runWorker = async (): Promise<void> => {
    while (cursor < batch.length) {
      const current = batch[cursor];
      cursor += 1;
      results.push(await copyOne(current));
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batch.length) }, runWorker));

  const uploaded = results.filter((result) => result.status === 'uploaded').length;
  const failed = results.filter((result) => result.status === 'failed');

  return json({
    bucket: BUCKET,
    folder: FOLDER,
    total: IMAGES.length,
    alreadyStored: IMAGES.length - pending.length,
    remaining: pending.length - uploaded,
    uploaded,
    failed: failed.length,
    results,
  });
});
