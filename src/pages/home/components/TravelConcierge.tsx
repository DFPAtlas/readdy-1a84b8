import { useState } from 'react';
import { travelCategories, mapPreviewListings } from '@/mocks/vowora';
import ScrollReveal from '@/components/base/ScrollReveal';

const listingImages: Record<string, string> = {
  'The Orangery': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-orangery.jpg',
  'The Grand Hotel': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-grand-hotel.jpg',
  'Riverside Inn': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-riverside-inn.jpg',
  'The Ivy Brasserie': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-ivy-brasserie.jpg',
  'The Old Post Office': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-old-post-office.jpg',
  'Market Square Car Park': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-market-square-car-park.jpg',
  'Bath Spa Station': 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-bath-spa-station.jpg',
};

export default function TravelConcierge() {
  const [activeFilter, setActiveFilter] = useState('All');

  return (
    <section className="bg-background-100 py-20 md:py-28">
      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="max-w-xl">
            <span className="section-label">Travel Concierge</span>
            <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl text-foreground-900 leading-tight mt-2">
              Help every guest get there,<br />
              <em className="font-light italic">stay nearby and enjoy the celebration</em>
            </h2>
          </div>
          <p className="text-sm text-foreground-600 max-w-sm lg:text-right">
            Add venues, discover nearby places, and approve what guests see before they go live.
          </p>
        </div>

        {/* Map preview */}
        <ScrollReveal direction="right" delay={200} duration={700}>
          <div className="bg-white border border-secondary-100 rounded-xl overflow-hidden">
            <div className="aspect-[16/7] bg-background-100 relative overflow-hidden">
              <img
                loading="lazy"
                decoding="async"
                src="https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/travel-map-preview.jpg"
                alt="Map preview showing wedding venue and nearby places"
                className="w-full h-full object-cover"
              />
              {/* Map markers overlay */}
              <div className="absolute inset-0">
                <MapMarker top="30%" left="45%" label="Venue" type="venue" />
                <MapMarker top="25%" left="35%" label="Hotel" type="hotel" />
                <MapMarker top="22%" left="55%" label="Hotel" type="hotel" />
                <MapMarker top="38%" left="60%" label="Restaurant" type="restaurant" />
                <MapMarker top="35%" left="30%" label="Pub" type="pub" />
                <MapMarker top="42%" left="50%" label="Parking" type="parking" />
                <MapMarker top="20%" left="65%" label="Station" type="station" />
              </div>
            </div>

            {/* Category filters */}
            <div className="p-4 md:p-5 border-t border-secondary-100">
              <div className="flex flex-wrap gap-2">
                {['All', 'Hotels', 'Restaurants', 'Pubs & Bars', 'Parking', 'Transport', 'Attractions'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setActiveFilter(cat)}
                    className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-label font-medium transition-colors cursor-pointer ${
                      activeFilter === cat
                        ? 'bg-primary-500 text-white'
                        : 'bg-background-100 text-foreground-600 hover:bg-background-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Listing cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 p-4 md:p-5 border-t border-secondary-100">
              {mapPreviewListings.map((listing) => (
                <div key={listing.name} className="bg-background-50 rounded-lg p-3 border border-secondary-100 hover:border-primary-200 transition-colors cursor-pointer">
                  <div className="w-full h-20 rounded-md bg-background-200 mb-2 overflow-hidden">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={listingImages[listing.name] || ''}
                      alt={listing.name}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <p className="text-xs font-label font-medium text-foreground-900 truncate">{listing.name}</p>
                  <p className="text-xs text-foreground-500 mt-0.5">{listing.category}</p>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        {/* Category chips */}
        <div className="flex flex-wrap gap-2 mt-6">
          {travelCategories.map((cat) => (
            <span key={cat} className="inline-flex items-center px-3 py-1.5 rounded-full bg-white border border-secondary-200 text-xs font-label text-foreground-600">
              {cat}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

function MapMarker({ top, left, label, type }: { top: string; left: string; label: string; type: string }) {
  const colors: Record<string, string> = {
    venue: 'bg-primary-500',
    hotel: 'bg-accent-500',
    restaurant: 'bg-secondary-700',
    pub: 'bg-secondary-600',
    parking: 'bg-secondary-500',
    station: 'bg-foreground-500',
  };

  return (
    <div className="absolute transform -translate-x-1/2 -translate-y-1/2 group cursor-pointer" style={{ top, left }}>
      <div className={`w-3 h-3 rounded-full ${colors[type] || 'bg-secondary-500'} ring-2 ring-white`} />
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
        <span className="inline-block px-2 py-0.5 rounded bg-foreground-900 text-white text-xs whitespace-nowrap font-label">{label}</span>
      </div>
    </div>
  );
}