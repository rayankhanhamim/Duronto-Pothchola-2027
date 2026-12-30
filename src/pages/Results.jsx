import { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, Award, Timer, Trophy, Users, Radio } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { formatElapsedTime, formatPace, elapsedSecondsBetween } from '../lib/timeUtils';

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
  const raceElapsed = activeRace?.start_time
    ? elapsedSecondsBetween(activeRace.start_time, nowMs)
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
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 mb-1.5">
              <Radio
                className={`w-3.5 h-3.5 ${
                  liveConnected ? 'text-emerald-500 animate-soft-pulse' : 'text-neutral-400'
                }`}
              />
              {liveConnected ? 'Live updating automatically' : 'Connecting to live feed...'}
            </div>
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight"
              style={{ color: brand.main_color_hex }}
            >
              Live Race Leaderboard
            </h1>
          </div>

          <Link
            to="/certificate"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-medium shadow-sm transition hover:opacity-95"
            style={{ backgroundColor: brand.brand_color_hex }}
          >
            <Award className="w-4 h-4" />
            Get My Certificate
          </Link>
        </div>

        {/* Category Tabs + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-white border border-neutral-200 self-start">
            {[
              { id: '3k', label: '3 KM Results' },
              { id: '6k', label: '6 KM Results' },
            ].map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                    active ? 'text-white shadow-sm' : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                  style={active ? { backgroundColor: brand.main_color_hex } : undefined}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or bib number..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-neutral-200 bg-white text-sm outline-none focus:border-neutral-400 transition"
            />
          </div>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-700">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Race Elapsed Time</p>
              <p className="text-lg font-bold font-mono text-neutral-900">
                {raceElapsed !== null ? formatElapsedTime(raceElapsed, 'mm:ss_min') : 'Not started'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-neutral-100 flex items-center justify-center text-neutral-700">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Finishers Logged</p>
              <p className="text-lg font-bold font-mono text-neutral-900">
                {categoryRows.length}
              </p>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-center gap-3.5">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white"
              style={{ backgroundColor: brand.brand_color_hex }}
            >
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-neutral-500 font-medium">Fastest Finish</p>
              <p className="text-lg font-bold font-mono text-neutral-900">
                {fastest ? formatElapsedTime(fastest.elapsed_seconds, timeFormat) : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Results Table */}
        <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  <th className="py-3.5 px-4 w-20 text-center">Rank</th>
                  <th className="py-3.5 px-4 w-28">Bib</th>
                  <th className="py-3.5 px-4">Runner Name</th>
                  <th className="py-3.5 px-4 text-right">Finish Time</th>
                  <th className="py-3.5 px-4 text-right">Avg Pace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-neutral-400">
                      Loading live results...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-neutral-400">
                      {search
                        ? 'No runners match your search.'
                        : `No ${category.toUpperCase()} finishers logged yet. Results will appear live as runners finish.`}
                    </td>
                  </tr>
                ) : (
                  filtered.map((row) => (
                    <tr
                      key={row.log_id}
                      className="hover:bg-neutral-50/80 transition"
                    >
                      <td className="py-3.5 px-4 text-center">
                        {row.rank ? (
                          <span
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-full font-bold text-xs ${
                              Number(row.rank) === 1
                                ? 'bg-amber-100 text-amber-800'
                                : Number(row.rank) === 2
                                  ? 'bg-neutral-200 text-neutral-800'
                                  : Number(row.rank) === 3
                                    ? 'bg-orange-100 text-orange-800'
                                    : 'text-neutral-600'
                            }`}
                          >
                            {row.rank}
                          </span>
                        ) : (
                          <span className="text-neutral-300">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-neutral-700">
                        #{row.bib_number}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-neutral-900">
                        {row.full_name}
                        {!row.is_registered && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium">
                            Unregistered
                          </span>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right font-mono font-semibold"
                        style={{ color: brand.brand_color_hex }}
                      >
                        {formatElapsedTime(row.elapsed_seconds, timeFormat)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-neutral-500">
                        {formatPace(row.pace_sec_per_km)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
