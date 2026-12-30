import { Link } from 'react-router-dom';
import { Award, BarChart3, Settings, ArrowRight } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import { useBrand } from '../context/BrandContext';
import { isSupabaseConfigured } from '../lib/supabase';

export default function Home() {
  const { brand } = useBrand();

  const cards = [
    {
      to: '/results',
      title: 'Live Results',
      desc: 'Watch 3 KM & 6 KM rankings, finish times in minutes, and average pace update live.',
      icon: BarChart3,
      cta: 'View Leaderboard',
    },
    {
      to: '/certificate',
      title: 'Get E-Certificate',
      desc: 'Verify with your Bib Number & last 4 digits of WhatsApp to download your certificate.',
      icon: Award,
      cta: 'Download Certificate',
    },
    {
      to: '/admin',
      title: 'Admin Panel',
      desc: 'Manage race timers, runners, checker links, Canva certificate layout & site branding.',
      icon: Settings,
      cta: 'Open Admin',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50">
      <SiteHeader />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-20">
        {!isSupabaseConfigured && (
          <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Setup required:</strong> Add your Supabase URL and Anon Key to{' '}
            <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">.env</code>{' '}
            (see <code className="font-mono text-xs">README.md</code>) and restart the dev server.
          </div>
        )}

        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <div
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium mb-5 border"
            style={{
              borderColor: `${brand.brand_color_hex}33`,
              backgroundColor: `${brand.brand_color_hex}12`,
              color: brand.brand_color_hex,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full animate-soft-pulse"
              style={{ backgroundColor: brand.brand_color_hex }}
            />
            3 KM &amp; 6 KM Official Timing Portal
          </div>

          <h1
            className="text-3xl sm:text-5xl font-bold tracking-tight mb-4"
            style={{ color: brand.main_color_hex }}
          >
            {brand.header_text}
          </h1>

          <p className="text-neutral-500 text-base sm:text-lg leading-relaxed">
            Real-time finish line tracking, live leaderboards, and instant personalized
            e-certificates for every finisher.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {cards.map(({ to, title, desc, icon: Icon, cta }) => (
            <Link
              key={to}
              to={to}
              className="group bg-white rounded-2xl border border-neutral-200 p-6 flex flex-col justify-between hover:border-neutral-300 hover:shadow-md transition"
            >
              <div>
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center mb-5 text-white"
                  style={{
                    backgroundColor:
                      to === '/certificate' ? brand.brand_color_hex : brand.main_color_hex,
                  }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-semibold text-neutral-900 mb-2">{title}</h2>
                <p className="text-sm text-neutral-500 leading-relaxed mb-6">{desc}</p>
              </div>
              <span
                className="inline-flex items-center gap-1.5 text-sm font-medium group-hover:translate-x-0.5 transition"
                style={{ color: brand.brand_color_hex }}
              >
                {cta}
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          ))}
        </div>
      </main>

      <footer className="py-6 text-center text-xs text-neutral-400 border-t border-neutral-200/70">
        {brand.header_text} · Powered by Supabase &amp; Modern Minimalist Timing
      </footer>
    </div>
  );
}
