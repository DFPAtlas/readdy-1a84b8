import { mapLinks, type MapLocation } from '@/lib/guestMap';

export default function GuestMap({ places, large = false }: { places: MapLocation[]; large?: boolean }) {
  const links = mapLinks(places, import.meta.env.VITE_PUBLIC_GOOGLE_MAPS_KEY || '');
  if (!links) {
    return (
      <div className="rounded-xl border border-secondary-200 bg-secondary-50 px-5 py-8 text-center">
        <i className="ri-map-pin-line text-2xl text-primary-600" aria-hidden="true" />
        <h3 className="mt-2 font-label font-semibold text-foreground-800">Location to be confirmed</h3>
        <p className="mt-1 text-sm text-foreground-600">Check back here for directions once the couple shares a location.</p>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-secondary-200">
      {links.embed && (
        <iframe
          className={large ? 'w-full h-[450px] md:h-[550px]' : 'w-full h-[320px] md:h-[400px]'}
          src={links.embed}
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          title="Wedding location map"
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4">
        <p className="break-words text-sm text-foreground-700">{links.query}</p>
        <a href={links.external} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-secondary-200 px-4 py-2 text-sm text-primary-700">
          <i className="ri-external-link-line" aria-hidden="true" /> Open in Google Maps
        </a>
      </div>
    </div>
  );
}
