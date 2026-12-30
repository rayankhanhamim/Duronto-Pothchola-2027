import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wifi, WifiOff, RefreshCw, Check, Clock, Download, AlertTriangle } from 'lucide-react';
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

export default function Checker() {
  const { brand } = useBrand();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [checker, setChecker] = useState(null);
  const [invalidReason, setInvalidReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [bib, setBib] = useState('');
  const [queue, setQueue] = useState([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  const syncingRef = useRef(false);

  // Cache checker metadata locally so the phone keeps working even if reopened offline
  const cacheKey = `marathon_checker_meta_${token}`;

  const validate = useCallback(async () => {
    if (!token) {
      setInvalidReason('Missing checker link token. Ask the admin for your personal checker URL.');
      setLoading(false);
      return;
    }

    // Load silent localStorage queue immediately
    setQueue(readQueue(token));

    if (!isSupabaseConfigured || !supabase) {
      setInvalidReason('Supabase is not configured yet.');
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
            `This checker link (${data.name || 'Volunteer'}) has been turned off by the admin.`
          );
        } else {
          setInvalidReason('Invalid checker link. Please check the URL sent by the admin.');
        }
        setLoading(false);
        return;
      }

      if (data.server_time) {
        const serverMs = new Date(data.server_time).getTime();
        const midpoint = (t0 + t1) / 2;
        setClockOffsetMs(serverMs - midpoint);
      }

      setChecker(data);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(data));
      } catch {
        // Ignore storage error
      }
    } catch {
      // If offline on reload, fall back to cached checker metadata silently
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          setChecker(JSON.parse(cached));
        } else {
          setInvalidReason(
            'Could not verify checker link while offline. Open this link once with internet before the race.'
          );
        }
      } catch {
        setInvalidReason('Could not verify checker link.');
      }
    } finally {
      setLoading(false);
    }
  }, [token, cacheKey]);

  const flushQueue = useCallback(async () => {
    if (!token || !isSupabaseConfigured || !supabase || syncingRef.current) return;
    const current = readQueue(token);
    const pending = current.filter((item) => !item.synced);
    if (pending.length === 0) return;

    syncingRef.current = true;
    setSyncing(true);

    // Sync oldest first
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
            runnerName: data.runner_name || null,
            runnerFound: Boolean(data.runner_found),
            elapsedSeconds: data.elapsed_seconds,
          });
          setQueue(updated);
        }
      } catch {
        // Stay silently queued — retry on next tick or when online
        break;
      }
    }

    setSyncing(false);
    syncingRef.current = false;
  }, [token]);

  useEffect(() => {
    validate();
  }, [validate]);

  // Live timer + online/offline listeners + silent auto-sync every 5 seconds
  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now());
      flushQueue();
    }, 5000);

    const fastTick = setInterval(() => setNowMs(Date.now()), 1000);

    const handleOnline = () => {
      setIsOnline(true);
      flushQueue();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      clearInterval(tick);
      clearInterval(fastTick);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [flushQueue]);

  // Physical keyboard support (for tablets/laptops)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (!checker) return;
      if (e.key >= '0' && e.key <= '9') {
        setBib((prev) => (prev.length < 6 ? `${prev}${e.key}` : prev));
      } else if (e.key === 'Backspace') {
        setBib((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && bib.trim()) {
        handleLog();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleLog = async () => {
    const cleanBib = bib.trim();
    if (!cleanBib) return;

    // Exact timestamp adjusted for server clock offset
    const correctedMs = Date.now() + clockOffsetMs;
    const timestampIso = new Date(correctedMs).toISOString();
    const localElapsed = checker?.start_time
      ? elapsedSecondsBetween(checker.start_time, correctedMs)
      : null;

    const entry = {
      eventId: generateEventId(),
      bibNumber: cleanBib,
      category: checker?.category || '3k',
      timestampIso,
      elapsedSeconds: localElapsed,
      synced: false,
      runnerName: null,
      runnerFound: null,
    };

    // 1. Save SILENTLY to phone localStorage immediately (zero permission needed)
    const nextQueue = enqueueTap(token, entry);
    setQueue(nextQueue);
    setBib('');
    setLastFeedback({
      bibNumber: cleanBib,
      elapsedSeconds: localElapsed,
      message: 'Saved locally — syncing...',
      synced: false,
    });

    // Subtle haptic tap on supported phones
    if (navigator.vibrate) {
      try {
        navigator.vibrate(25);
      } catch {
        // Ignore
      }
    }

    // 2. Immediately attempt sync to Supabase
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
          runnerName: data.runner_name || null,
          runnerFound: Boolean(data.runner_found),
          elapsedSeconds: data.elapsed_seconds ?? localElapsed,
        });
        setQueue(updated);
        setLastFeedback({
          bibNumber: cleanBib,
          runnerName: data.runner_name || null,
          runnerFound: Boolean(data.runner_found),
          elapsedSeconds: data.elapsed_seconds ?? localElapsed,
          message: data.runner_found
            ? `Synced · ${data.runner_name}`
            : 'Synced · Bib not in list (saved safely)',
          synced: true,
        });
      }
    } catch {
      // Remains silently queued in localStorage and auto-retries every 5s
      setLastFeedback({
        bibNumber: cleanBib,
        elapsedSeconds: localElapsed,
        message: 'Saved offline on phone — will auto-sync',
        synced: false,
      });
    }
  };

  const pendingCount = getPendingCount(queue);
  const raceElapsed = checker?.start_time
    ? elapsedSecondsBetween(checker.start_time, nowMs + clockOffsetMs)
    : null;
  const catColor = checker?.category === '6k' ? '#EA580C' : brand.brand_color_hex;

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <SiteHeader compact />

      <main className="flex-1 max-w-md w-full mx-auto px-4 py-5 space-y-4">
        {loading ? (
          <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center text-sm text-neutral-500">
            Loading checker terminal...
          </div>
        ) : invalidReason ? (
          <div className="bg-white border border-red-200 rounded-2xl p-6 text-center space-y-2">
            <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
            <h1 className="text-base font-bold text-neutral-900">Checker Link Unavailable</h1>
            <p className="text-sm text-neutral-600">{invalidReason}</p>
          </div>
        ) : (
          <>
            {/* Checker Badge + Live Sync Status */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-2.5 py-1 rounded-lg text-white text-xs font-bold uppercase tracking-wider shrink-0"
                  style={{ backgroundColor: catColor }}
                >
                  {checker.category.toUpperCase()}
                </span>
                <span className="text-sm font-semibold text-neutral-800 truncate">
                  {checker.name}
                </span>
              </div>

              <button
                type="button"
                onClick={flushQueue}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 transition ${
                  pendingCount > 0 || !isOnline
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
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
                  ? `Pending (${pendingCount})`
                  : isOnline
                    ? 'Synced'
                    : 'Offline'}
              </button>
            </div>

            {/* Live Elapsed Stopwatch */}
            <div className="bg-white border border-neutral-200 rounded-2xl px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500">
                {checker.race_name} Elapsed
              </span>
              <span className="font-mono font-bold text-lg text-neutral-900">
                {raceElapsed !== null ? formatElapsedTime(raceElapsed, 'mm:ss_min') : 'Not started'}
              </span>
            </div>

            {/* Big Touch Keypad (3, 4, 5+ digits) */}
            <BigKeypad
              value={bib}
              onChange={setBib}
              onSubmit={handleLog}
              accentColor={catColor}
              maxLength={6}
            />

            {/* Instant Feedback Card */}
            {lastFeedback && (
              <div
                className={`rounded-xl px-4 py-3 border text-sm flex items-center justify-between gap-2 ${
                  lastFeedback.synced
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-semibold font-mono">
                    Bib #{lastFeedback.bibNumber}{' '}
                    {lastFeedback.elapsedSeconds !== null && (
                      <span className="font-normal">
                        · {formatElapsedTime(lastFeedback.elapsedSeconds, 'mm:ss_min')}
                      </span>
                    )}
                  </p>
                  <p className="text-xs opacity-80 truncate">{lastFeedback.message}</p>
                </div>
                {lastFeedback.synced ? (
                  <Check className="w-5 h-5 shrink-0 text-emerald-600" />
                ) : (
                  <Clock className="w-5 h-5 shrink-0 text-amber-600" />
                )}
              </div>
            )}

            {/* Recent Taps List */}
            <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-neutral-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                  Recent Taps ({queue.length})
                </span>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `checker-backup-${checker.category}-${Date.now()}.json`,
                        JSON.stringify(queue, null, 2),
                        'application/json'
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-500 hover:text-neutral-900"
                  >
                    <Download className="w-3 h-3" />
                    Backup
                  </button>
                )}
              </div>
              <div className="divide-y divide-neutral-100 max-h-56 overflow-y-auto">
                {queue.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-6">
                    Tap a bib number above to record the first finisher.
                  </p>
                ) : (
                  queue.slice(0, 15).map((item) => (
                    <div
                      key={item.eventId}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-neutral-900">
                          #{item.bibNumber}
                        </span>
                        {item.runnerName && (
                          <span className="ml-2 text-neutral-600 truncate">
                            {item.runnerName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-neutral-500">
                          {item.elapsedSeconds !== null
                            ? formatElapsedTime(item.elapsedSeconds, 'mm:ss_min')
                            : '—'}
                        </span>
                        {item.synced ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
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
