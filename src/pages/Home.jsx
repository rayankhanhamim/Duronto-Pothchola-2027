import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Award, BarChart3, Settings } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { elapsedSecondsBetween, formatElapsedTime, formatOfficialDate } from '../lib/timeUtils';

export default function Home() {
  const { brand } = useBrand();
  const [races, setRaces] = useState([]);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    if (!isSupabaseConfigured || !supabase) return () => clearInterval(tick);

    const loadRaces = async () => {
      const { data } = await supabase.from('races').select('*').order('id');
      if (data) setRaces(data);
    };
    loadRaces();

    const ch = supabase
      .channel('home_race_status')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'races' }, loadRaces)
      .subscribe();

    return () => {
      clearInterval(tick);
      supabase.removeChannel(ch);
    };
  }, []);

  const cards = [
    {
      index: '01',
      to: '/results',
      title: 'Live Results Sheet',
      bn: 'লাইভ ফলাফল তালিকা',
      desc: 'Official 3 KM and 6 KM standings with rank, elapsed finish time in minutes, and average pace.',
      icon: BarChart3,
      cta: 'Open Leaderboard',
    },
    {
      index: '02',
      to: '/certificate',
      title: 'E-Certificate Desk',
      bn: 'ই-সার্টিফিকেট সংগ্রহ',
      desc: 'Verify with your BIB number and last 4 WhatsApp digits to edit your name spelling and download PNG or PDF.',
      icon: Award,
      cta: 'Claim Certificate',
    },
    {
      index: '03',
      to: '/admin',
      title: 'Race Control',
      bn: 'অ্যাডমিন প্যানেল',
      desc: 'Start or end races, manage 3K/6K runners, issue volunteer checker links, layout certificates, and set branding.',
      icon: Settings,
      cta: 'Enter Admin',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col program-grid-bg">
      <div className="program-content flex flex-col min-h-screen">
        <SiteHeader />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-10">
          {!isSupabaseConfigured && (
            <div className="border border-signal/30 bg-red-50/40 px-4 py-3 text-sm text-signal">
              <strong>Setup required:</strong> Add your Supabase URL and publishable key to{' '}
              <code className="px-1 py-0.5 bg-white border border-rule font-mono text-xs">.env</code>{' '}
              and restart the dev server.
            </div>
          )}

          {/* Left-aligned Editorial Masthead */}
          <section className="border border-rule bg-white">
            <div className="border-b border-rule px-6 py-3 flex flex-wrap items-center justify-between gap-2 bg-paper">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                Race Program · Issue 2027 · 3 KM &amp; 6 KM
              </span>
              <span className="font-bangla text-xs font-medium text-forest">
                দুরন্ত পথচলা ২০২৭
              </span>
            </div>

            <div className="p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-8 space-y-4">
                <p className="font-bangla text-sm sm:text-base font-semibold text-muted">
                  অফিসিয়াল টাইমিং ও ই-সার্টিফিকেট প্রোগ্রাম
                </p>
                <h1
                  className="font-display text-4xl sm:text-6xl font-bold tracking-tight leading-[1.02]"
                  style={{ color: brand.main_color_hex }}
                >
                  {brand.header_text}
                </h1>
                <p className="text-muted text-base sm:text-lg max-w-2xl leading-relaxed">
                  Editorial finish-line record for the 3 KM and 6 KM road runs. Live splits during the race, permanently archived official results after the finish, and instant finisher certificates.
                </p>
              </div>

              <div className="lg:col-span-4 flex flex-wrap lg:flex-col gap-2.5">
                <Link
                  to="/results"
                  className="inline-flex items-center justify-between gap-3 px-5 py-3 text-white text-sm font-semibold transition hover:opacity-95"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  <span>View Official Results</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/certificate"
                  className="inline-flex items-center justify-between gap-3 px-5 py-3 border border-rule bg-mint-wash text-forest text-sm font-semibold hover:bg-mint/50 transition"
                >
                  <span>Download Certificate</span>
                  <Award className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Live / Official Race Status Strip */}
            {races.length > 0 && (
              <div className="border-t border-rule grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rule">
                {races.map((race) => {
                  const isEnded = Boolean(race.end_time);
                  const isLive = Boolean(race.start_time && !race.end_time);
                  const elapsed = race.start_time
                    ? elapsedSecondsBetween(
                        race.start_time,
                        race.end_time ? new Date(race.end_time).getTime() : nowMs
                      )
                    : null;

                  return (
                    <div
                      key={race.id}
                      className="px-6 py-4 flex items-center justify-between gap-4 bg-paper/60"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {isLive ? (
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-signal">
                              <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                              LIVE
                            </span>
                          ) : isEnded ? (
                            <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 bg-mint-wash border border-forest/20 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-forest">
                              OFFICIAL · ENDED
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-muted">
                              SCHEDULED
                            </span>
                          )}
                          <span className="text-xs font-semibold text-ink">
                            {race.name}
                          </span>
                        </div>
                        {isEnded && (
                          <p className="text-[11px] font-mono text-muted">
                            Finalized {formatOfficialDate(race.end_time)}
                          </p>
                        )}
                      </div>

                      <div
                        className={`font-mono tabular text-lg font-semibold ${
                          isLive ? 'text-signal' : 'text-ink'
                        }`}
                      >
                        {elapsed !== null ? formatElapsedTime(elapsed, 'mm:ss_min') : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Boxy Program Directory Grid */}
          <section className="grid grid-cols-1 md:grid-cols-3 border-t border-l border-rule bg-white">
            {cards.map(({ index, to, title, bn, desc, icon: Icon, cta }) => (
              <Link
                key={to}
                to={to}
                className="group border-r border-b border-rule p-6 sm:p-7 flex flex-col justify-between bg-white hover:bg-paper transition"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="font-mono text-xs font-semibold text-muted tracking-widest">
                      {index}
                    </span>
                    <div
                      className="w-9 h-9 border border-rule flex items-center justify-center bg-mint-wash text-forest group-hover:bg-forest group-hover:text-white transition"
                      style={
                        brand.main_color_hex !== '#0E473A'
                          ? { color: brand.main_color_hex }
                          : undefined
                      }
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <p className="font-bangla text-xs font-medium text-muted mb-1">{bn}</p>
                  <h2 className="font-display text-xl font-bold text-ink mb-2.5">{title}</h2>
                  <p className="text-sm text-muted leading-relaxed mb-8">{desc}</p>
                </div>

                <div className="pt-4 border-t border-rule flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-forest group-hover:translate-x-0.5 transition">
                  <span style={{ color: brand.brand_color_hex }}>{cta}</span>
                  <ArrowUpRight
                    className="w-4 h-4"
                    style={{ color: brand.brand_color_hex }}
                  />
                </div>
              </Link>
            ))}
          </section>
        </main>

        <footer className="border-t border-rule bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="font-mono">
              {brand.header_text} · Official Timing Archive
            </span>
            <span className="font-bangla">
              দুরন্ত পথচলা ২০২৭ · 3 KM &amp; 6 KM
            </span>
          </div>
          <div className="poster-stripe" aria-hidden="true" />
        </footer>
      </div>
    </div>
  );
}
