import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  formatElapsedTime,
  formatPace,
  elapsedSecondsBetween,
  formatOfficialDate,
} from '../lib/timeUtils';

export default function Results() {
  const { brand } = useBrand();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = searchParams.get('cat') === '6k' ? '6k' : '3k';

  const [category, setCategory] = useState(initialCat);
  const [rows, setRows] = useState([]);
  const [races, setRaces] = useState({});
  const [timeFormat, setTimeFormat] = useState('mm:ss_min');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const paramCat = searchParams.get('cat');
    if (paramCat === '3k' || paramCat === '6k') {
      setCategory(paramCat);
    }
  }, [searchParams]);

  const selectCategory = (cat) => {
    setCategory(cat);
    setSearchParams({ cat }, { replace: true });
  };

  const fetchData = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    const [resultsRes, racesRes, certRes] = await Promise.all([
      supabase
        .from('public_results')
        .select('*')
        .order('rank', { ascending: true, nullsFirst: false }),
      supabase.from('races').select('*'),
      supabase.from('certificate_settings').select('time_format').eq('id', 1).maybeSingle(),
    ]);

    if (!resultsRes.error && resultsRes.data) setRows(resultsRes.data);
    if (!racesRes.error && racesRes.data) {
      const map = {};
      racesRes.data.forEach((r) => {
        map[r.id] = r;
      });
      setRaces(map);
    }
    if (!certRes.error && certRes.data?.time_format) {
      setTimeFormat(certRes.data.time_format);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    if (!isSupabaseConfigured || !supabase) return () => clearInterval(tick);

    const channel = supabase
      .channel('public_leaderboard_live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'finish_logs' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'races' }, fetchData)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'certificate_settings' }, fetchData)
      .subscribe();

    return () => {
      clearInterval(tick);
      supabase.removeChannel(channel);
    };
  }, [fetchData]);

  const activeRace = races[category];
  const isEnded = Boolean(activeRace?.end_time);
  const isLive = Boolean(activeRace?.start_time && !activeRace?.end_time);

  const raceElapsed = activeRace?.start_time
    ? elapsedSecondsBetween(
        activeRace.start_time,
        activeRace.end_time ? new Date(activeRace.end_time).getTime() : nowMs
      )
    : null;

  const categoryRows = useMemo(
    () => rows.filter((r) => r.category === category),
    [rows, category]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categoryRows;
    return categoryRows.filter(
      (r) =>
        String(r.bib_number).toLowerCase().includes(q) ||
        String(r.full_name || '').toLowerCase().includes(q)
    );
  }, [categoryRows, search]);

  const fastest = categoryRows.find((r) => r.elapsed_seconds !== null);

  return (
    <div className="min-h-screen program-grid-bg flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Heading */}
        <div className="space-y-1.5">
          <h1
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
            style={{ color: brand.main_color_hex }}
          >
            3K &amp; 6K Results
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            {isLive ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-signal">
                <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                Live
              </span>
            ) : isEnded ? (
              <span className="font-medium text-ink">
                Final results ({formatOfficialDate(activeRace.end_time)})
              </span>
            ) : (
              <span>Starts soon</span>
            )}
            <span className="tabular">{categoryRows.length} finishers</span>
            {fastest && (
              <span className="font-mono tabular">
                Fastest {formatElapsedTime(fastest.elapsed_seconds, timeFormat)}
              </span>
            )}
            {raceElapsed !== null && (
              <span className={`font-mono tabular ${isLive ? 'text-signal font-medium' : ''}`}>
                Clock {formatElapsedTime(raceElapsed, 'mm:ss_min')}
              </span>
            )}
          </div>
        </div>

        {/* Category Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex border border-rule rounded-lg p-1 bg-white self-start">
            {[
              { id: '3k', label: '3K' },
              { id: '6k', label: '6K' },
            ].map((tab) => {
              const active = category === tab.id;
              const tabRace = races[tab.id];
              const tabLive = Boolean(tabRace?.start_time && !tabRace?.end_time);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectCategory(tab.id)}
                  className={`px-6 py-1.5 rounded-md text-sm font-semibold inline-flex items-center gap-2 transition ${
                    active ? 'text-white' : 'text-muted hover:text-ink'
                  }`}
                  style={active ? { backgroundColor: brand.main_color_hex } : undefined}
                >
                  {tabLive && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full animate-soft-pulse ${
                        active ? 'bg-mint' : 'bg-signal'
                      }`}
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or bib..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-rule bg-white text-sm text-ink placeholder:text-muted/70 outline-none focus:border-ink transition"
            />
          </div>
        </div>

        {/* Clean Table (horizontal hairlines only) */}
        <div className="bg-white border border-rule rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-rule bg-paper text-xs font-semibold text-muted">
                  <th className="py-3 px-4 w-16 text-center">Rank</th>
                  <th className="py-3 px-4 w-24">Bib</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4 text-right">Time</th>
                  <th className="py-3 px-4 text-right">Pace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-muted text-sm">
                      Loading results...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-muted text-sm">
                      {search
                        ? 'No runners match your search.'
                        : isEnded
                          ? `No ${category.toUpperCase()} finishers were recorded.`
                          : `No ${category.toUpperCase()} finishers yet.`}
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => {
                    const rankNum = Number(row.rank);
                    const isTop3 = rankNum >= 1 && rankNum <= 3;

                    return (
                      <tr key={row.log_id} className="hover:bg-paper/70 transition">
                        <td
                          className={`py-3.5 px-4 text-center font-mono tabular ${
                            isTop3 ? 'font-bold text-ink' : 'text-muted'
                          }`}
                        >
                          {row.rank ?? '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular text-muted">
                          #{row.bib_number}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-ink">
                          {row.full_name}
                          {!row.is_registered && (
                            <span className="ml-2 text-xs text-signal font-normal">
                              (unregistered)
                            </span>
                          )}
                        </td>
                        <td
                          className="py-3.5 px-4 text-right font-mono tabular font-semibold"
                          style={{ color: brand.main_color_hex }}
                        >
                          {formatElapsedTime(row.elapsed_seconds, timeFormat)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular text-muted">
                          {formatPace(row.pace_sec_per_km)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quiet note to certificate page */}
        <p className="text-sm text-muted">
          Finished your run?{' '}
          <Link
            to="/certificate"
            className="font-medium underline underline-offset-4 hover:opacity-80"
            style={{ color: brand.main_color_hex }}
          >
            Download your e-certificate
          </Link>
        </p>
      </main>
    </div>
  );
}
