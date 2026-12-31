import { useState, useEffect, useCallback, useRef } from 'react';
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
  formatOfficialDate,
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
  const cacheKey = `marathon_checker_meta_${token}`;

  const validate = useCallback(async () => {
    if (!token) {
      setInvalidReason('Missing link token. Ask the organizer for your checker link.');
      setLoading(false);
      return;
    }

    setQueue(readQueue(token));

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

      setChecker(data);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(data));
      } catch {
        // Ignore storage error
      }
    } catch {
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          setChecker(JSON.parse(cached));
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
  }, [token, cacheKey]);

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
            runnerName: data.runner_name || null,
            runnerFound: Boolean(data.runner_found),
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

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !checker?.category) return undefined;
    const ch = supabase
      .channel(`checker_race_${checker.category}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'races', filter: `id=eq.${checker.category}` },
        (payload) => {
          if (payload.new) {
            setChecker((prev) => {
              const next = prev
                ? {
                    ...prev,
                    start_time: payload.new.start_time,
                    end_time: payload.new.end_time,
                  }
                : prev;
              if (next) {
                try {
                  localStorage.setItem(cacheKey, JSON.stringify(next));
                } catch {
                  // Ignore
                }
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
  }, [checker?.category, cacheKey]);

  useEffect(() => {
    const tick = setInterval(() => {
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

  const isRaceEnded = Boolean(checker?.end_time);

  const handleLog = useCallback(async () => {
    const cleanBib = bib.trim();
    if (!cleanBib || isRaceEnded) return;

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

    const nextQueue = enqueueTap(token, entry);
    setQueue(nextQueue);
    setBib('');
    setLastFeedback({
      bibNumber: cleanBib,
      elapsedSeconds: localElapsed,
      message: 'Saving...',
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
          message: data.runner_found ? data.runner_name : 'Saved (not on list)',
          synced: true,
        });
      } else if (!error && data?.error === 'race_ended') {
        setChecker((prev) => (prev ? { ...prev, end_time: data.end_time } : prev));
        setQueue(
          updateTap(token, entry.eventId, {
            synced: false,
            rejected: true,
            rejectReason: 'Race already ended',
          })
        );
        setLastFeedback({
          bibNumber: cleanBib,
          elapsedSeconds: localElapsed,
          message: 'Race ended — not saved',
          synced: false,
          rejected: true,
        });
      }
    } catch {
      setLastFeedback({
        bibNumber: cleanBib,
        elapsedSeconds: localElapsed,
        message: 'Saved offline — will sync automatically',
        synced: false,
      });
    }
  }, [bib, checker, clockOffsetMs, isRaceEnded, token]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!checker || isRaceEnded) return;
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
  }, [checker, isRaceEnded, bib, handleLog]);

  const pendingCount = getPendingCount(queue.filter((i) => !i.rejected));
  const isRaceLive = Boolean(checker?.start_time && !checker?.end_time);
  const raceElapsed = checker?.start_time
    ? elapsedSecondsBetween(
        checker.start_time,
        checker.end_time ? new Date(checker.end_time).getTime() : nowMs + clockOffsetMs
      )
    : null;

  return (
    <div className="min-h-screen bg-paper flex flex-col">
      <SiteHeader compact />

      <main className="flex-1 max-w-md w-full mx-auto px-4 py-4 space-y-3.5">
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
            {/* Checker info + calm sync pill (Amber for pending/offline, NOT red) */}
            <div className="flex items-center justify-between gap-2 bg-white border border-rule rounded-lg px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="px-2 py-0.5 rounded text-white text-xs font-bold shrink-0"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  {checker.category.toUpperCase()}
                </span>
                <span className="text-sm font-medium text-ink truncate">
                  {checker.name}
                </span>
              </div>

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

            {/* Race Clock */}
            <div className="bg-white border border-rule rounded-lg px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-muted">
                {isRaceLive && (
                  <span className="w-2 h-2 rounded-full bg-signal animate-soft-pulse" />
                )}
                <span>{isRaceEnded ? 'Final time' : `${checker.category.toUpperCase()} clock`}</span>
              </div>
              <span
                className={`font-mono tabular font-bold text-lg ${
                  isRaceLive ? 'text-signal' : 'text-ink'
                }`}
              >
                {raceElapsed !== null ? formatElapsedTime(raceElapsed, 'mm:ss_min') : 'Not started'}
              </span>
            </div>

            {/* Race Ended Notice */}
            {isRaceEnded && (
              <div className="rounded-lg border border-rule bg-white px-4 py-3 flex items-start gap-2.5 text-ink">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-muted" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold">Race ended</p>
                  <p className="text-muted mt-0.5">
                    Closed {formatOfficialDate(checker.end_time)}. New entries are turned off.
                  </p>
                </div>
              </div>
            )}

            {/* Big Touch Keypad */}
            <BigKeypad
              value={bib}
              onChange={setBib}
              onSubmit={handleLog}
              accentColor={brand.brand_color_hex}
              maxLength={6}
              disabled={isRaceEnded}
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
                    {lastFeedback.elapsedSeconds !== null && (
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
                        `checker-backup-${checker.category}-${Date.now()}.json`,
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
                    Tap a bib number above to record the first finisher.
                  </p>
                ) : (
                  queue.slice(0, 15).map((item) => (
                    <div
                      key={item.eventId}
                      className="px-4 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono tabular font-semibold text-ink">
                          #{item.bibNumber}
                        </span>
                        {item.runnerName && (
                          <span className="ml-2 text-muted truncate">{item.runnerName}</span>
                        )}
                        {item.rejected && (
                          <span className="ml-2 text-signal font-medium">Rejected</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular text-muted">
                          {item.elapsedSeconds !== null
                            ? formatElapsedTime(item.elapsedSeconds, 'mm:ss_min')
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
