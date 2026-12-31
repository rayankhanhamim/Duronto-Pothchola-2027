import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  elapsedSecondsBetween,
  formatElapsedTime,
  formatPace,
  formatOfficialDate,
} from '../lib/timeUtils';

export default function Home() {
  const { brand } = useBrand();
  const [races, setRaces] = useState([]);
  const [results, setResults] = useState([]);
  const [timeFormat, setTimeFormat] = useState('mm:ss');
  const [nowMs, setNowMs] = useState(Date.now());

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const [racesRes, resultsRes, certRes] = await Promise.all([
      supabase.from('races').select('*').order('id'),
      supabase
        .from('public_results')
        .select('*')
        .order('rank', { ascending: true, nullsFirst: false }),
      supabase.from('certificate_settings').select('time_format').eq('id', 1).maybeSingle(),
    ]);
    if (racesRes.data) setRaces(racesRes.data);
    if (resultsRes.data) setResults(resultsRes.data);
    if (certRes.data?.time_format) setTimeFormat(certRes.data.time_format);
  }, []);

  useEffect(() => {
    loadData();
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    if (!isSupabaseConfigured || !supabase) return () => clearInterval(tick);

    const ch = supabase
      .channel('home_live_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'races' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'finish_logs' }, loadData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'certificate_settings' }, loadData)
      .subscribe();

    return () => {
      clearInterval(tick);
      supabase.removeChannel(ch);
    };
  }, [loadData]);

  const byCategory = useMemo(() => {
    const map = { '3k': [], '6k': [] };
    results.forEach((row) => {
      if (row.category === '3k' || row.category === '6k') {
        map[row.category].push(row);
      }
    });
    return map;
  }, [results]);

  const raceList = races.length > 0
    ? races
    : [
        { id: '3k', name: '3 KM Run', distance_km: 3, start_time: null, end_time: null },
        { id: '6k', name: '6 KM Run', distance_km: 6, start_time: null, end_time: null },
      ];

  const aboutParagraphs = String(brand.about_text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen flex flex-col program-grid-bg">
      <SiteHeader />

      <main className="flex-1">
        {/* 1. Full-width Poster Banner + Bottom Timer Strip */}
        <section className="w-full bg-white border-b border-rule">
          {brand.poster_url ? (
            <div className="w-full bg-paper overflow-hidden">
              <img
                src={brand.poster_url}
                alt={brand.header_text || 'Event poster'}
                className="w-full h-auto block object-cover"
              />
            </div>
          ) : (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
              <h1
                className="font-display text-4xl sm:text-6xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                {brand.header_text}
              </h1>
              <p className="text-muted text-base mt-3">
                3 KM &amp; 6 KM Road Run
              </p>
            </div>
          )}

          {/* Bottom Race Timer Bar */}
          <div className="border-t border-rule bg-white">
            <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rule">
              {raceList.map((race) => {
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
                    className="px-4 sm:px-6 py-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="text-sm font-semibold shrink-0"
                        style={{ color: brand.main_color_hex }}
                      >
                        {race.id.toUpperCase()} Run
                      </span>
                      {isLive ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-signal">
                          <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                          Live
                        </span>
                      ) : isEnded ? (
                        <span className="text-xs font-medium text-muted">
                          Final · {formatOfficialDate(race.end_time)}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Starts soon</span>
                      )}
                    </div>

                    <div
                      className={`font-mono tabular text-base sm:text-lg font-semibold shrink-0 ${
                        isLive ? 'text-signal' : 'text-ink'
                      }`}
                    >
                      {elapsed !== null ? formatElapsedTime(elapsed, 'mm:ss_min') : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Live Results Section (Side-by-side top 5 boxes matching reference layout) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="text-center mb-10">
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
              style={{ color: brand.main_color_hex }}
            >
              Results
            </h2>
            <div
              className="w-24 h-1 mx-auto mt-3"
              style={{ backgroundColor: brand.main_color_hex }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {raceList.map((race) => {
              const allRows = byCategory[race.id] || [];
              const topFive = allRows.slice(0, 5);
              const total = allRows.length;
              const isLive = Boolean(race.start_time && !race.end_time);
              const isEnded = Boolean(race.end_time);

              return (
                <div
                  key={race.id}
                  className="bg-white rounded-xl overflow-hidden flex flex-col"
                  style={{ border: `2px solid ${brand.main_color_hex}` }}
                >
                  {/* Solid dark header bar */}
                  <div
                    className="px-5 py-3.5 flex items-center justify-between gap-2 text-white"
                    style={{ backgroundColor: brand.main_color_hex }}
                  >
                    <h3 className="font-display text-lg font-bold tracking-tight">
                      {race.id.toUpperCase()} Run
                    </h3>
                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/95">
                        <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                        Live
                      </span>
                    ) : isEnded ? (
                      <span className="text-xs text-white/85">Final</span>
                    ) : null}
                  </div>

                  {/* Course subheader */}
                  <div className="px-5 py-3 border-b border-rule flex items-center justify-between">
                    <span className="text-sm font-semibold text-ink">
                      {race.distance_km} km course
                    </span>
                    <span className="text-xs text-muted">Top 5</span>
                  </div>

                  {/* Column labels */}
                  <div className="px-5 py-2 border-b border-rule/80 bg-paper/60 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <span>Entries</span>
                    <span>Finish Time</span>
                  </div>

                  {/* Top 5 rows */}
                  <div className="divide-y divide-rule flex-1">
                    {topFive.length === 0 ? (
                      <div className="px-5 py-12 text-center text-sm text-muted">
                        No finishers recorded yet.
                      </div>
                    ) : (
                      topFive.map((row, idx) => (
                        <Link
                          key={row.log_id}
                          to={`/results?cat=${race.id}`}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-paper transition"
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <span className="w-5 font-mono tabular text-sm font-semibold text-ink shrink-0">
                              {row.rank ?? idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-ink truncate">
                                {row.full_name}
                              </p>
                              <p className="text-xs font-mono tabular text-muted">
                                #{row.bib_number}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right">
                              <p className="text-sm font-mono tabular font-bold text-ink">
                                {row.elapsed_seconds !== null
                                  ? formatElapsedTime(row.elapsed_seconds, timeFormat === 'words' ? 'mm:ss' : timeFormat)
                                  : '—'}
                              </p>
                              <p className="text-xs font-mono tabular text-muted">
                                {formatPace(row.pace_sec_per_km)}
                              </p>
                            </div>
                            <ArrowUpRight
                              className="w-4 h-4 shrink-0"
                              style={{ color: brand.brand_color_hex }}
                            />
                          </div>
                        </Link>
                      ))
                    )}
                  </div>

                  {/* Card footer */}
                  <div className="px-5 py-3.5 border-t border-rule flex items-center justify-between gap-3 bg-white">
                    <span className="text-xs sm:text-sm text-muted tabular">
                      {total.toLocaleString()} {total === 1 ? 'Finisher' : 'Finishers'}
                    </span>
                    <Link
                      to={`/results?cat=${race.id}`}
                      className="px-4 py-2 rounded-full text-white text-xs font-semibold tracking-wide transition hover:opacity-90"
                      style={{ backgroundColor: brand.main_color_hex }}
                    >
                      View Results
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 3. Get Your E-Certificate Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-14 sm:pb-16">
          <div className="bg-white border border-rule rounded-xl p-7 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                Get your e-certificate
              </h2>
              <p className="text-sm sm:text-base text-muted leading-relaxed">
                Finished your run? Enter your bib number and the last 4 digits of your WhatsApp number to download your certificate as a PNG or PDF.
              </p>
            </div>
            <Link
              to="/certificate"
              className="inline-flex items-center justify-center px-6 py-3 rounded-full text-white text-sm font-semibold transition hover:opacity-90 shrink-0"
              style={{ backgroundColor: brand.brand_color_hex }}
            >
              Get certificate
            </Link>
          </div>
        </section>

        {/* 4. About Section (editable from Admin -> Branding) */}
        {aboutParagraphs.length > 0 && (
          <section className="border-t border-rule bg-white">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-16 space-y-4">
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                About
              </h2>
              <div className="space-y-3 text-base text-ink/90 leading-relaxed whitespace-pre-line">
                {aboutParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-rule bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
          <span>{brand.header_text}</span>
          <span>3 KM &amp; 6 KM</span>
        </div>
      </footer>
    </div>
  );
}
