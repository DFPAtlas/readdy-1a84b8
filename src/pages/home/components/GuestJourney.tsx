import { guestJourneySteps } from '@/mocks/vowora';
import ScrollReveal from '@/components/base/ScrollReveal';
import { Link } from 'react-router-dom';
import { GOOGLE_MAPS_KEY } from '@/lib/env';

const SAMPLE_VENUE = '52.2053,0.1218';
const sampleMapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(SAMPLE_VENUE)}`;

export default function GuestJourney() {
  return (
    <section className="bg-background-50 py-20 md:py-28">
      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-12 lg:gap-20">
          {/* Left: Journey steps */}
          <div className="w-full lg:w-3/5">
            <span className="section-label">Guest Experience</span>
            <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl text-foreground-900 leading-tight">
              A journey designed<br />
              <em className="font-light italic">for every guest</em>
            </h2>

            <div className="mt-10 space-y-1">
              {guestJourneySteps.map((step, i) => (
                <div key={step.step} className="flex gap-4 py-4 group">
                  <ScrollReveal direction="none" delay={i * 180} duration={600}>
                    <div className="flex-shrink-0 w-8 h-8 flex items-center justify-center rounded-full border-2 border-primary-200 text-primary-600 font-label text-sm font-medium group-hover:bg-primary-50 transition-colors">
                      {step.step}
                    </div>
                  </ScrollReveal>
                  <div>
                    <h3 className="font-label text-sm font-semibold text-foreground-900">{step.title}</h3>
                    <p className="text-sm text-foreground-600 mt-0.5">{step.description}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-3 mt-8">
              <Link to="/guest-experience" className="btn-primary">View guest portal</Link>
              <Link to="/features" className="btn-outline">Explore the journey</Link>
            </div>
          </div>

          {/* Right: Venue map preview */}
          <div className="w-full lg:w-2/5 flex items-start lg:pt-10">
            <ScrollReveal direction="right" delay={300} duration={700}>
              <div className="w-full rounded-xl overflow-hidden border border-secondary-100 shadow-sm">
                <div className="relative w-full aspect-[4/3] bg-secondary-50">
                  {GOOGLE_MAPS_KEY.trim() ? (
                    <iframe
                      src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(GOOGLE_MAPS_KEY.trim())}&q=${encodeURIComponent(SAMPLE_VENUE)}&zoom=13`}
                      width="100%" height="100%" style={{ border: 0 }} loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade" title="Example wedding venue map"
                      className="absolute inset-0 w-full h-full"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-primary-600">
                      <i className="ri-map-pin-line text-5xl" aria-hidden="true" />
                      <p className="font-label text-sm">Example wedding venue</p>
                    </div>
                  )}
                  <a href={sampleMapUrl} target="_blank" rel="noopener noreferrer" className="absolute bottom-3 left-3 bg-white px-3 py-2 rounded-md shadow text-primary-700 text-sm font-medium">Open example in Google Maps</a>
                </div>
                <div className="bg-white px-5 py-4 border-t border-secondary-100">
                  <div className="flex items-center gap-2 text-sm text-primary-600 font-label font-medium">
                    <div className="w-5 h-5 flex items-center justify-center">
                      <i className="ri-map-pin-line" />
                    </div>
                    <span>Guests can view directions to your venue</span>
                  </div>
                  <p className="text-xs text-foreground-500 mt-1.5 ml-7">
                    Your wedding website includes an interactive map so every guest knows exactly where to go.
                  </p>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
}