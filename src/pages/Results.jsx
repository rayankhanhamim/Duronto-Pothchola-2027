import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Award, Lock } from 'lucide-react';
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
  const [category, setCategory] = useState('3k');
  const [rows, setRows] = useState([]);
  const [races, setRaces] = useState({});
  const [timeFormat, setTimeFormat] = useState('mm:ss_min');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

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

    if (!resultsRes.error && resultsRes.data) {
      setRows(resultsRes.data);
    }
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

    if (!isSupabaseConfigured || !supabase) {
      return () => clearInterval(tick);
    }

    const channel = supabase
      .channel('public_leaderboard_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'finish_logs' },
        () => fetchData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'races' },
        () => fetchData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'certificate_settings' },
        () => fetchData()
      )
      .subscribe((status) => {
        setLiveConnected(status === 'SUBSCRIBED');
      });

    return () => {
      clearInterval(tick);
      supabase.removeChannel(channel);
    };
  }, [fetchData]);

  const activeRace = races[category];
  const isEnded = Boolean(activeRace?.end_time);
  const isLive = Boolean(activeRace?.start_time && !activeRace?.end_time);

  // Freeze elapsed stopwatch at end_time once race ends
  const raceElapsed = activeRace?.start_time
    ? elapsedSecondsBetween(
        activeRace.start_time,
        activeRace.end_time ? new Date(activeRace.end_time).getTime() : nowMs
      )
    : null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (r.category !== category) return false;
      if (!q) return true;
      return (
        String(r.bib_number).toLowerCase().includes(q) ||
        String(r.full_name || '').toLowerCase().includes(q)
      );
    });
  }, [rows, category, search]);

  const categoryRows = useMemo(
    () => rows.filter((r) => r.category === category),
    [rows, category]
  );

  const fastest = categoryRows.find((r) => r.elapsed_seconds !== null);

  return (
    <div className="min-h-screen program-grid-bg flex flex-col">
      <div className="program-content flex flex-col min-h-screen">
        <SiteHeader />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
          {/* Editorial Heading Block */}
          <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-rule">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.14em]">
                {isEnded ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-mint-wash border border-forest/20 text-forest font-semibold">
                    <Lock className="w-3 h-3" />
                    Official Final Results
                  </span>
                ) : isLive ? (
                  <span className="inline-flex items-center gap-1.5 text-signal font-semibold">
                    <span className="w-2 h-2 rounded-full bg-signal animate-soft-pulse" />
                    {liveConnected ? 'Live Timing · Updating Automatically' : 'Live Race · Connecting...'}
                  </span>
                ) : (
                  <span className="text-muted">
                    {liveConnected ? 'Standings Sheet · Standby' : 'Connecting to feed...'}
                  </span>
                )}
              </div>

              <h1
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                {isEnded ? 'Official Results Archive' : 'Race Results Sheet'}
              </h1>
              <p className="font-bangla text-xs sm:text-sm text-muted">
                {isEnded
                  ? `দৌড় সমাপ্ত · ফলাফল সংরক্ষিত (${formatOfficialDate(activeRace.end_time)})`
                  : '৩ কিমি ও ৬ কিমি দৌড়ের ফলাফল তালিকা'}
              </p>
            </div>

            <Link
              to="/certificate"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-white text-xs sm:text-sm font-semibold uppercase tracking-wider transition hover:opacity-95"
              style={{ backgroundColor: brand.brand_color_hex }}
            >
              <Award className="w-4 h-4" />
              Get Certificate
            </Link>
          </div>

          {/* Official Frozen Archive Notice */}
          {isEnded && (
            <div className="border border-forest/25 bg-mint-wash px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-forest">
              <span className="font-medium">
                The <strong>{category.toUpperCase()}</strong> race has officially ended. These results are permanently locked and archived for viewing anytime.
              </span>
              <span className="font-mono tabular text-[11px] uppercase tracking-wider">
                Locked: {formatOfficialDate(activeRace.end_time)}
              </span>
            </div>
          )}

          {/* Category Tabs + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex border border-rule divide-x divide-rule bg-white self-start">
              {[
                { id: '3k', label: '3 KM Division' },
                { id: '6k', label: '6 KM Division' },
              ].map((tab) => {
                const active = category === tab.id;
                const tabRace = races[tab.id];
                const tabLive = Boolean(tabRace?.start_time && !tabRace?.end_time);
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`px-5 py-2.5 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 transition ${
                      active ? 'text-white' : 'text-muted hover:bg-paper hover:text-ink'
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

            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search runner name or BIB..."
                className="w-full pl-9 pr-3 py-2.5 border border-rule bg-white text-sm text-ink placeholder:text-muted/70 outline-none focus:border-forest transition"
              />
            </div>
          </div>

          {/* Boxy Hairline Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-l border-rule bg-white">
            <div className="border-r border-b border-rule p-5">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-muted mb-1">
                {isEnded ? 'Total Race Duration' : 'Elapsed Clock'}
              </p>
              <p
                className={`font-mono tabular text-2xl font-semibold ${
                  isLive ? 'text-signal' : 'text-ink'
                }`}
              >
                {raceElapsed !== null ? formatElapsedTime(raceElapsed, 'mm:ss_min') : '—'}
              </p>
              {isEnded && (
                <p className="text-[11px] text-muted mt-1">Frozen at official finish</p>
              )}
            </div>

            <div className="border-r border-b border-rule p-5">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-muted mb-1">
                Official Finishers
              </p>
              <p className="font-mono tabular text-2xl font-semibold text-ink">
                {categoryRows.length}
              </p>
              <p className="text-[11px] text-muted mt-1">
                {category.toUpperCase()} division logged
              </p>
            </div>

            <div className="border-r border-b border-rule p-5 bg-mint-wash/50">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-muted mb-1">
                Fastest Time
              </p>
              <p
                className="font-mono tabular text-2xl font-semibold"
                style={{ color: brand.main_color_hex }}
              >
                {fastest ? formatElapsedTime(fastest.elapsed_seconds, timeFormat) : '—'}
              </p>
              {fastest && (
                <p className="text-[11px] text-muted mt-1 truncate">
                  #{fastest.bib_number} · {fastest.full_name}
                </p>
              )}
            </div>
          </div>

          {/* Editorial Leaderboard Table */}
          <div className="bg-white border border-rule overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-rule bg-paper text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted">
                    <th className="py-3.5 px-4 w-20 text-center border-r border-rule/60">Pos</th>
                    <th className="py-3.5 px-4 w-28 border-r border-rule/60">BIB</th>
                    <th className="py-3.5 px-4 border-r border-rule/60">Runner Name</th>
                    <th className="py-3.5 px-4 text-right border-r border-rule/60">Finish Time</th>
                    <th className="py-3.5 px-4 text-right">Avg Pace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-14 text-center text-muted font-mono text-xs uppercase tracking-wider">
                        Loading official sheet...
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-14 text-center text-muted text-sm">
                        {search
                          ? 'No runners match your search.'
                          : isEnded
                            ? `No ${category.toUpperCase()} finishers were recorded.`
                            : `No ${category.toUpperCase()} finishers logged yet. Entries appear automatically as runners cross the finish line.`}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((row, idx) => {
                      const rankNum = Number(row.rank);
                      const isPodium = rankNum >= 1 && rankNum <= 3;

                      return (
                        <tr
                          key={row.log_id}
                          className={`${
                            idx % 2 === 1 ? 'bg-paper/60' : 'bg-white'
                          } hover:bg-mint-wash/40 transition`}
                        >
                          <td className="py-3.5 px-4 text-center border-r border-rule/50">
                            {row.rank ? (
                              <span
                                className={`inline-flex items-center justify-center w-8 h-7 font-mono tabular text-xs font-bold ${
                                  isPodium
                                    ? 'bg-mint-wash border border-forest/30 text-forest'
                                    : 'text-muted'
                                }`}
                              >
                                {String(row.rank).padStart(2, '0')}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono tabular font-semibold text-ink border-r border-rule/50">
                            #{row.bib_number}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-ink border-r border-rule/50">
                            {row.full_name}
                            {!row.is_registered && (
                              <span className="ml-2 text-[10px] font-mono uppercase px-1.5 py-0.5 bg-red-50 border border-signal/30 text-signal font-semibold">
                                Unregistered
                              </span>
                            )}
                          </td>
                          <td
                            className="py-3.5 px-4 text-right font-mono tabular font-semibold border-r border-rule/50"
                            style={{ color: brand.brand_color_hex }}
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
        </main>
      </div>
    </div>
  );
}
