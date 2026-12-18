import PublicNavbar from '@/components/feature/PublicNavbar';
import Footer from '@/components/feature/Footer';
import ScrollReveal from '@/components/base/ScrollReveal';
import VideoHero from './components/VideoHero';
import ProductIntro from './components/ProductIntro';
import FeatureCards from './components/FeatureCards';
import GuestJourney from './components/GuestJourney';
import TravelConcierge from './components/TravelConcierge';
import CoupleApproval from './components/CoupleApproval';
import DashboardPreview from './components/DashboardPreview';
import Collaboration from './components/Collaboration';
import WhyVowora from './components/WhyVowora';
import FinalCTA from './components/FinalCTA';
import { usePageSeo } from '@/hooks/usePageSeo';
import { buildHomeStructuredData } from '@/lib/siteStructuredData';


const HERO_VIDEO_SRC = 'https://storage.helloreaddy.io/project_files/db465b55-2978-4a6e-8202-84a3a77c69f8/0b40fbc6-ba54-451a-b2ff-7c6a546f0a85_vowora-home-hero.mp4';
const HERO_POSTER_SRC = 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/home-hero-poster.jpg';

export default function Home() {
  usePageSeo({
    title: 'Vowora — Wedding Website, Guest List & RSVP Planner',
    description: 'Vowora helps couples build a wedding website, manage every guest, collect RSVPs and share updates, so everyone can plan the celebration with confidence.',
    path: '/',
    keywords: 'wedding planning, wedding website, guest management, RSVP, wedding organisation, wedding travel, destination wedding',
    structuredData: buildHomeStructuredData(),
  });

  return (
    <div className="min-h-screen bg-background-50">
      <PublicNavbar transparent />
      <main id="main-content" tabIndex={-1}>
        <VideoHero videoSrc={HERO_VIDEO_SRC} posterSrc={HERO_POSTER_SRC} />
        <ScrollReveal direction="up">
          <ProductIntro />
        </ScrollReveal>
        <ScrollReveal direction="up" delay={100}>
          <FeatureCards />
        </ScrollReveal>
        <ScrollReveal direction="up">
          <GuestJourney />
        </ScrollReveal>
        <ScrollReveal direction="up" delay={100}>
          <TravelConcierge />
        </ScrollReveal>
        <ScrollReveal direction="up">
          <CoupleApproval />
        </ScrollReveal>
        <ScrollReveal direction="up" delay={100}>
          <DashboardPreview />
        </ScrollReveal>
        <ScrollReveal direction="up">
          <Collaboration />
        </ScrollReveal>
        <ScrollReveal direction="up" delay={100}>
          <WhyVowora />
        </ScrollReveal>
        <ScrollReveal direction="up">
          <FinalCTA />
        </ScrollReveal>
      </main>
      <Footer />
    </div>
  );
}