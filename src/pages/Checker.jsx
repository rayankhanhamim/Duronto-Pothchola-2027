import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wifi, WifiOff, RefreshCw, Check, Clock, Download, AlertTriangle, Lock } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import BigKeypad from '../components/BigKeypad';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  formatElapsedTime,
  elapsedSecondsBetween,
  generateEventId,
  downloadTextFile,
} from '../lib/timeUtils';
import {
  readQueue,
  enqueueTap,
  updateTap,
  getPendingCount,
} from '../lib/offlineQueue';

function buildRosterMap(list) {
  const map = {};
  (list || []).forEach((r) => {
    if (r?.bib_number) {
      map[String(r.bib_number).trim()] = {
        bib_number: String(r.bib_number).trim(),
        full_name: r.full_name || '',
        category: r.category || '3k',
      };
    }
  });
  return map;
}

export default function Checker() {
  const { brand } = useBrand();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [checker, setChecker] = useState(null);
  const [races, setRaces] = useState({});
  const [rosterMap, setRosterMap] = useState({});
  const [rosterLoaded, setRosterLoaded] = useState(false);
  const [invalidReason, setInvalidReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [bib, setBib] = useState('');
  const [queue, setQueue] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [refreshingRoster, setRefreshingRoster] = useState(false);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  const syncingRef = useRef(false);
  const cacheKey = `marathon_checker_meta_${token}`;
  const rosterCacheKey = `marathon_roster_${token}`;

  const loadRoster = useCallback(async () => {
    if (!token || !isSupabaseConfigured || !supabase) return;
    setRefreshingRoster(true);
    try {
      const { data, error } = await supabase.rpc('get_checker_roster', { p_token: token });
      if (!error && data?.ok && Array.isArray(data.runners)) {
        const nextMap = buildRosterMap(data.runners);
        setRosterMap(nextMap);
        setRosterLoaded(true);
        try {
          localStorage.setItem(rosterCacheKey, JSON.stringify(data.runners));
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch {
      // Keep cached roster silently when offline
    } finally {
      setRefreshingRoster(false);
    }
  }, [token, rosterCacheKey]);

  const validate = useCallback(async () => {
    if (!token) {
      setInvalidReason('Missing link token. Ask the organizer for your checker link.');
      setLoading(false);
      return;
    }

    setQueue(readQueue(token));

    // Load cached roster immediately so offline validation works instantly
    try {
      const cachedRoster = localStorage.getItem(rosterCacheKey);
      if (cachedRoster) {
        setRosterMap(buildRosterMap(JSON.parse(cachedRoster)));
        setRosterLoaded(true);
      }
    } catch {
      // Ignore cache read error
    }

    if (!isSupabaseConfigured || !supabase) {
      setInvalidReason('Service unavailable right now. Please try again shortly.');
      setLoading(false);
      return;
    }

    try {
      const t0 = Date.now();
      const { data, error } = await supabase.rpc('validate_checker', { p_token: token });
      const t1 = Date.now();

      if (error) throw error;

      if (!data?.valid) {
        if (data?.reason === 'inactive') {
          setInvalidReason(
            `This link (${data.name || 'Volunteer'}) has been turned off by the organizer.`
          );
        } else {
          setInvalidReason('Invalid link. Please check the URL sent by the organizer.');
        }
        setLoading(false);
        return;
      }

      if (data.server_time) {
        const serverMs = new Date(data.server_time).getTime();
        const midpoint = (t0 + t1) / 2;
        setClockOffsetMs(serverMs - midpoint);
      }

      // Normalize both new (data.races array) and legacy (single race fields) responses
      const raceMap = {};
      if (Array.isArray(data.races) && data.races.length > 0) {
        data.races.forEach((r) => {
          raceMap[r.id] = r;
        });
      } else if (data.category && data.category !== 'all') {
        raceMap[data.category] = {
          id: data.category,
          name: data.race_name || `${data.category.toUpperCase()} Run`,
          distance_km: data.distance_km,
          start_time: data.start_time,
          end_time: data.end_time,
        };
      }

      setChecker({ id: data.id, name: data.name });
      setRaces(raceMap);

      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({ id: data.id, name: data.name, races: raceMap })
        );
      } catch {
        // Ignore
      }

      await loadRoster();
    } catch {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          setChecker({ id: parsed.id, name: parsed.name });
          setRaces(parsed.races || {});
        } else {
          setInvalidReason(
            'Could not load while offline. Open this link once with internet before the race.'
          );
        }
      } catch {
        setInvalidReason('Could not verify checker link.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, cacheKey, rosterCacheKey, loadRoster]);

  const flushQueue = useCallback(async () => {
    if (!token || !isSupabaseConfigured || !supabase || syncingRef.current) return;
    const current = readQueue(token);
    const pending = current.filter((item) => !item.synced && !item.rejected);
    if (pending.length === 0) return;

    syncingRef.current = true;
    setSyncing(true);

    const ordered = [...pending].reverse();
    for (const item of ordered) {
      try {
        const { data, error } = await supabase.rpc('log_finish', {
          p_token: token,
          p_bib: item.bibNumber,
          p_timestamp: item.timestampIso,
          p_event_id: item.eventId,
        });
        if (!error && data?.ok) {
          const updated = updateTap(token, item.eventId, {
            synced: true,
            category: data.category || item.category,
            runnerName: data.runner_name || item.runnerName || null,
            runnerFound: true,
            elapsedSeconds: data.elapsed_seconds,
          });
          setQueue(updated);
        } else if (!error && data?.error === 'race_ended') {
          const updated = updateTap(token, item.eventId, {
            synced: false,
            rejected: true,
            rejectReason: 'Race already ended',
          });
          setQueue(updated);
        } else if (!error && data?.error === 'invalid_bib') {
          const updated = updateTap(token, item.eventId, {
            synced: false,
            rejected: true,
            rejectReason: 'Bib not found',
          });
          setQueue(updated);
        }
      } catch {
        break;
      }
    }

    setSyncing(false);
    syncingRef.current = false;
  }, [token]);

  useEffect(() => {
    validate();
  }, [validate]);

  // Listen to Realtime changes for ALL races (3K & 6K)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !checker) return undefined;
    const ch = supabase
      .channel('checker_all_races')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'races' },
        (payload) => {
          if (payload.new?.id) {
            setRaces((prev) => {
              const next = { ...prev, [payload.new.id]: payload.new };
              try {
                localStorage.setItem(
                  cacheKey,
                  JSON.stringify({ id: checker.id, name: checker.name, races: next })
                );
              } catch {
                // Ignore
              }
              return next;
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [checker, cacheKey]);

  // Auto-sync queue & periodic roster refresh
  useEffect(() => {
    const syncTick = setInterval(() => {
      flushQueue();
    }, 5000);

    const rosterTick = setInterval(() => {
      if (navigator.onLine) loadRoster();
    }, 60000);

    const fastTick = setInterval(() => setNowMs(Date.now()), 1000);

    const handleOnline = () => {
      setIsOnline(true);
      loadRoster();
      flushQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(syncTick);
      clearInterval(rosterTick);
      clearInterval(fastTick);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushQueue, loadRoster]);

  const raceList = useMemo(() => {
    const items = Object.values(races);
    items.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return items;
  }, [races]);

  const allRacesEnded =
    raceList.length > 0 && raceList.every((r) => Boolean(r.end_time));

  // Live BIB validation before Save activates
  const validation = useMemo(() => {
    const cleanBib = bib.trim();
    if (!cleanBib) {
      return { canSave: false, tone: 'neutral', text: '', runner: null };
    }
    if (!rosterLoaded) {
      return {
        canSave: false,
        tone: 'neutral',
        text: 'Loading runner list...',
        runner: null,
      };
    }

    const runner = rosterMap[cleanBib];
    if (!runner) {
      return {
        canSave: false,
        tone: 'invalid',
        text: `Bib #${cleanBib} not found — check the number`,
        runner: null,
      };
    }

    const catRace = races[runner.category];
    if (catRace?.end_time) {
      return {
        canSave: false,
        tone: 'ended',
        text: `${runner.full_name} (${runner.category.toUpperCase()}) — race ended`,
        runner,
      };
    }

    return {
      canSave: true,
      tone: 'valid',
      text: `${runner.full_name} · ${runner.category.toUpperCase()}`,
      runner,
    };
  }, [bib, rosterLoaded, rosterMap, races]);

  const handleLog = useCallback(async () => {
    const cleanBib = bib.trim();
    if (!cleanBib || !validation.canSave || !validation.runner) {
      // Keep wrong bib on screen so the volunteer can see and fix it
      return;
    }

    const runner = validation.runner;
    const catRace = races[runner.category];
    const correctedMs = Date.now() + clockOffsetMs;
    const timestampIso = new Date(correctedMs).toISOString();
    const localElapsed = catRace?.start_time
      ? elapsedSecondsBetween(catRace.start_time, correctedMs)
      : null;

    const entry = {
      eventId: generateEventId(),
      bibNumber: runner.bib_number,
      category: runner.category,
      timestampIso,
      elapsedSeconds: localElapsed,
      synced: false,
      runnerName: runner.full_name,
      runnerFound: true,
    };

    // Save silently into phone localStorage first (no permission needed)
    const nextQueue = enqueueTap(token, entry);
    setQueue(nextQueue);
    setBib('');
    setLastFeedback({
      bibNumber: runner.bib_number,
      category: runner.category,
      runnerName: runner.full_name,
      elapsedSeconds: localElapsed,
      message: `${runner.full_name} (${runner.category.toUpperCase()}) — saving...`,
      synced: false,
    });

    if (navigator.vibrate) {
      try {
        navigator.vibrate(20);
      } catch {
        // Ignore
      }
    }

    try {
      const { data, error } = await supabase.rpc('log_finish', {
        p_token: token,
        p_bib: entry.bibNumber,
        p_timestamp: entry.timestampIso,
        p_event_id: entry.eventId,
      });

      if (!error && data?.ok) {
        const updated = updateTap(token, entry.eventId, {
          synced: true,
          category: data.category || runner.category,
          runnerName: data.runner_name || runner.full_name,
          runnerFound: true,
          elapsedSeconds: data.elapsed_seconds ?? localElapsed,
        });
        setQueue(updated);
        setLastFeedback({
          bibNumber: runner.bib_number,
          category: data.category || runner.category,
          runnerName: data.runner_name || runner.full_name,
          elapsedSeconds: data.elapsed_seconds ?? localElapsed,
          message: `${data.runner_name || runner.full_name} · ${String(data.category || runner.category).toUpperCase()}`,
          synced: true,
        });
      } else if (!error && data?.error === 'invalid_bib') {
        // Keep wrong number visible & remove from pending queue so it never uploads
        const cleaned = readQueue(token).filter((i) => i.eventId !== entry.eventId);
        localStorage.setItem(`marathon_queue_${token}`, JSON.stringify(cleaned));
        setQueue(cleaned);
        setBib(cleanBib);
        setLastFeedback({
          bibNumber: cleanBib,
          message: `Bib #${cleanBib} not found in runner list`,
          synced: false,
          rejected: true,
        });
        loadRoster();
      } else if (!error && data?.error === 'race_ended') {
        setQueue(
          updateTap(token, entry.eventId, {
            synced: false,
            rejected: true,
            rejectReason: 'Race already ended',
          })
        );
        setLastFeedback({
          bibNumber: cleanBib,
          message: `${runner.category.toUpperCase()} race ended — not saved`,
          synced: false,
          rejected: true,
        });
      }
    } catch {
      setLastFeedback({
        bibNumber: runner.bib_number,
        category: runner.category,
        elapsedSeconds: localElapsed,
        message: `${runner.full_name} · saved offline`,
        synced: false,
      });
    }
  }, [bib, validation, races, clockOffsetMs, token, loadRoster]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!checker || allRacesEnded) return;
      if (e.key >= '0' && e.key <= '9') {
        setBib((prev) => (prev.length < 6 ? `${prev}${e.key}` : prev));
      } else if (e.key === 'Backspace') {
        setBib((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && validation.canSave) {
        handleLog();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checker, allRacesEnded, validation.canSave, handleLog]);

  const pendingCount = getPendingCount(queue.filter((i) => !i.rejected));
  const rosterCount = Object.keys(rosterMap).length;

  return (
    <div className="min-h-screen bg-paper flex flex-col">
      <SiteHeader compact />

      <main className="flex-1 max-w-md w-full mx-auto px-4 py-4 space-y-3">
        {loading ? (
          <div className="bg-white border border-rule rounded-lg p-8 text-center text-sm text-muted">
            Loading...
          </div>
        ) : invalidReason ? (
          <div className="bg-white border border-signal/35 rounded-lg p-6 text-center space-y-2">
            <AlertTriangle className="w-7 h-7 text-signal mx-auto" />
            <h1 className="font-display text-lg font-bold text-ink">Link unavailable</h1>
            <p className="text-sm text-muted">{invalidReason}</p>
          </div>
        ) : (
          <>
            {/* Volunteer name + sync status + roster refresh */}
            <div className="flex items-center justify-between gap-2 bg-white border border-rule rounded-lg px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{checker.name}</p>
                <p className="text-[11px] text-muted tabular">
                  {rosterCount} runners loaded
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={loadRoster}
                  title="Refresh runner list"
                  className="p-1.5 rounded-full border border-rule text-muted hover:text-ink transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingRoster ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={flushQueue}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 transition ${
                    pendingCount > 0 || !isOnline
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-mint-wash text-forest border-forest/20'
                  }`}
                >
                  {syncing ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : isOnline ? (
                    <Wifi className="w-3 h-3" />
                  ) : (
                    <WifiOff className="w-3 h-3" />
                  )}
                  {pendingCount > 0
                    ? `Waiting (${pendingCount})`
                    : isOnline
                      ? 'Synced'
                      : 'Offline'}
                </button>
              </div>
            </div>

            {/* Both 3K & 6K clocks side by side */}
            {raceList.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {raceList.map((race) => {
                  const isEnded = Boolean(race.end_time);
                  const isLive = Boolean(race.start_time && !race.end_time);
                  const elapsed = race.start_time
                    ? elapsedSecondsBetween(
                        race.start_time,
                        race.end_time ? new Date(race.end_time).getTime() : nowMs + clockOffsetMs
                      )
                    : null;

                  return (
                    <div
                      key={race.id}
                      className="bg-white border border-rule rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                        {isLive && (
                          <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                        )}
                        {isEnded && <Lock className="w-3 h-3 text-muted" />}
                        <span>{race.id.toUpperCase()}</span>
                      </div>
                      <span
                        className={`font-mono tabular text-xs font-bold ${
                          isLive ? 'text-signal' : 'text-muted'
                        }`}
                      >
                        {elapsed !== null ? formatElapsedTime(elapsed, 'mm:ss') : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* All races ended notice */}
            {allRacesEnded && (
              <div className="rounded-lg border border-rule bg-white px-4 py-3 flex items-start gap-2.5 text-ink">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-muted" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">Both races have ended</p>
                  <p className="text-muted mt-0.5">Results are locked and new entries are disabled.</p>
                </div>
              </div>
            )}

            {/* Big Touch Keypad with live validation */}
            <BigKeypad
              value={bib}
              onChange={setBib}
              onSubmit={handleLog}
              accentColor={brand.brand_color_hex}
              maxLength={6}
              disabled={allRacesEnded}
              canSave={validation.canSave}
              statusTone={validation.tone}
              statusText={validation.text}
            />

            {/* Feedback */}
            {lastFeedback && (
              <div
                className={`rounded-lg px-4 py-2.5 border text-sm flex items-center justify-between gap-2 ${
                  lastFeedback.rejected
                    ? 'bg-red-50 border-signal/35 text-signal'
                    : lastFeedback.synced
                      ? 'bg-mint-wash border-forest/20 text-forest'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-semibold font-mono tabular">
                    #{lastFeedback.bibNumber}{' '}
                    {lastFeedback.elapsedSeconds !== null && lastFeedback.elapsedSeconds !== undefined && (
                      <span className="font-normal">
                        · {formatElapsedTime(lastFeedback.elapsedSeconds, 'mm:ss_min')}
                      </span>
                    )}
                  </p>
                  <p className="text-xs opacity-90 truncate">{lastFeedback.message}</p>
                </div>
                {lastFeedback.rejected ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : lastFeedback.synced ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0" />
                )}
              </div>
            )}

            {/* Recent entries */}
            <div className="bg-white border border-rule rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-rule flex items-center justify-between">
                <span className="text-xs font-semibold text-muted">
                  Recent ({queue.length})
                </span>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `checker-backup-${Date.now()}.json`,
                        JSON.stringify(queue, null, 2),
                        'application/json'
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export backup
                  </button>
                )}
              </div>
              <div className="divide-y divide-rule max-h-56 overflow-y-auto">
                {queue.length === 0 ? (
                  <p className="text-xs text-muted text-center py-6">
                    Enter a valid bib number above and tap Save.
                  </p>
                ) : (
                  queue.slice(0, 15).map((item) => (
                    <div
                      key={item.eventId}
                      className="px-4 py-2.5 flex items-center justify-between text-xs gap-2"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono tabular font-semibold text-ink shrink-0">
                          #{item.bibNumber}
                        </span>
                        {item.category && (
                          <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-paper text-muted shrink-0">
                            {item.category}
                          </span>
                        )}
                        {item.runnerName && (
                          <span className="text-muted truncate">{item.runnerName}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular text-muted">
                          {item.elapsedSeconds !== null && item.elapsedSeconds !== undefined
                            ? formatElapsedTime(item.elapsedSeconds, 'mm:ss')
                            : '—'}
                        </span>
                        {item.rejected ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-signal" />
                        ) : item.synced ? (
                          <Check className="w-3.5 h-3.5 text-forest" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
