import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Timer,
  Users,
  Link2,
  ListChecks,
  Award,
  Palette,
  LogOut,
  Play,
  Square,
  Save,
  Trash2,
  Copy,
  Check,
  Upload,
  Download,
  UserPlus,
  Plus,
  Search,
  Edit3,
  X,
  RotateCcw,
  Lock,
  Unlock,
} from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import HexColorInput from '../components/HexColorInput';
import CertDesigner from '../components/CertDesigner';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  formatElapsedTime,
  formatPace,
  formatAdminClock,
  formatOfficialDate,
  elapsedSecondsBetween,
  toDateTimeLocalInput,
  fromDateTimeLocalInput,
  generateToken,
  csvEscape,
  downloadTextFile,
  isValidHex,
} from '../lib/timeUtils';

const TABS = [
  { id: 'timers', label: 'Race Timers', icon: Timer },
  { id: 'runners', label: 'Runners', icon: Users },
  { id: 'checkers', label: 'Checkers', icon: Link2 },
  { id: 'logs', label: 'Finish Logs', icon: ListChecks },
  { id: 'certificate', label: 'Certificate', icon: Award },
  { id: 'branding', label: 'Branding', icon: Palette },
];

function parseCategoryRows(rawText, category) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const delim = line.includes('\t') ? '\t' : ',';
    const cols = line
      .split(delim)
      .map((c) => c.trim().replace(/^"|"$/g, ''));

    if (cols.length < 2) continue;
    if (i === 0 && /bib/i.test(cols[0])) continue;

    const bib_number = cols[0];
    const full_name = cols[1];
    const whatsapp_number = cols[2] || '';

    if (!bib_number || !full_name) continue;
    parsed.push({
      bib_number,
      full_name,
      category,
      whatsapp_number,
    });
  }
  return parsed;
}

export default function Admin() {
  const { brand, refreshBrand } = useBrand();

  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState('timers');
  const [races, setRaces] = useState([]);
  const [runners, setRunners] = useState([]);
  const [checkers, setCheckers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [certSettings, setCertSettings] = useState(null);
  const [toast, setToast] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());

  const [startInputs, setStartInputs] = useState({ '3k': '', '6k': '' });

  const [bulk3k, setBulk3k] = useState('');
  const [bulk6k, setBulk6k] = useState('');
  const [importingCat, setImportingCat] = useState('');
  const [singleRunner, setSingleRunner] = useState({
    bib_number: '',
    full_name: '',
    category: '3k',
    whatsapp_number: '',
  });
  const [runnerSearch, setRunnerSearch] = useState('');
  const [editingRunner, setEditingRunner] = useState(null);

  const [newCheckerName, setNewCheckerName] = useState('');
  const [newCheckerCat, setNewCheckerCat] = useState('3k');
  const [copiedId, setCopiedId] = useState('');

  const [logFilterCat, setLogFilterCat] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [manualLog, setManualLog] = useState({
    bib_number: '',
    category: '3k',
    elapsedMinutes: '',
    elapsedSeconds: '',
  });

  const [brandForm, setBrandForm] = useState({
    header_text: 'Duronto Pothchola 2027',
    logo_url: '',
    main_color_hex: '#0E473A',
    brand_color_hex: '#0E473A',
  });
  const [savingBrand, setSavingBrand] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return undefined;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    if (!supabase || !session) return;
    const [racesRes, runnersRes, checkersRes, logsRes, certRes, siteRes] = await Promise.all([
      supabase.from('races').select('*').order('id'),
      supabase.from('runners').select('*').order('bib_number'),
      supabase.from('checkers').select('*').order('created_at', { ascending: false }),
      supabase
        .from('finish_logs')
        .select('*')
        .order('finish_timestamp', { ascending: false }),
      supabase.from('certificate_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
    ]);

    if (racesRes.data) {
      setRaces(racesRes.data);
      const inputs = { '3k': '', '6k': '' };
      racesRes.data.forEach((r) => {
        inputs[r.id] = toDateTimeLocalInput(r.start_time);
      });
      setStartInputs(inputs);
    }
    if (runnersRes.data) setRunners(runnersRes.data);
    if (checkersRes.data) setCheckers(checkersRes.data);
    if (logsRes.data) setLogs(logsRes.data);
    if (certRes.data) setCertSettings(certRes.data);
    if (siteRes.data) {
      setBrandForm({
        header_text: siteRes.data.header_text || 'Duronto Pothchola 2027',
        logo_url: siteRes.data.logo_url || '',
        main_color_hex: siteRes.data.main_color_hex || '#0E473A',
        brand_color_hex: siteRes.data.brand_color_hex || '#0E473A',
      });
    }
  }, [session]);

  useEffect(() => {
    if (!session || !supabase) return undefined;
    loadAll();

    const tick = setInterval(() => setNowMs(Date.now()), 1000);

    const channel = supabase
      .channel('admin_live_feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'finish_logs' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'races' }, () => loadAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'runners' }, () => loadAll())
      .subscribe();

    return () => {
      clearInterval(tick);
      supabase.removeChannel(channel);
    };
  }, [session, loadAll]);

  const raceMap = useMemo(() => {
    const map = {};
    races.forEach((r) => {
      map[r.id] = r;
    });
    return map;
  }, [races]);

  const runnerByBib = useMemo(() => {
    const map = {};
    runners.forEach((r) => {
      map[r.bib_number] = r;
    });
    return map;
  }, [runners]);

  const checkerById = useMemo(() => {
    const map = {};
    checkers.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [checkers]);

  const handleSignIn = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSigningIn(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setSigningIn(false);
    if (error) setAuthError(error.message);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  // Race Timer actions (Start, End/Freeze, Reopen, Edit Past Start, Clear)
  const handleStartNow = async (raceId) => {
    const existing = raceMap[raceId];
    if (existing?.end_time) {
      const ok = window.confirm(
        `The ${raceId.toUpperCase()} race is already ended. Restarting now will clear the ended status and begin a new clock. All saved runner data and finish logs stay preserved. Continue?`
      );
      if (!ok) return;
    }
    const iso = new Date().toISOString();
    const { error } = await supabase
      .from('races')
      .update({ start_time: iso, end_time: null })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} race started now.`);
    loadAll();
  };

  const handleEndRace = async (race) => {
    const ok = window.confirm(
      `Officially END the ${race.name}?\n\n• ALL runner data, finish logs, rankings, and certificates remain saved permanently.\n• The live stopwatch and public /results leaderboard will freeze so everyone sees the exact final standings anytime.\n• Volunteer checker links will stop accepting new taps after this moment.\n\n(You can reopen the race later if needed.)`
    );
    if (!ok) return;

    const endIso = new Date().toISOString();
    const { error } = await supabase
      .from('races')
      .update({ end_time: endIso })
      .eq('id', race.id);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${race.id.toUpperCase()} race ended — official results are now locked & archived.`);
    loadAll();
  };

  const handleReopenRace = async (race) => {
    const ok = window.confirm(
      `Reopen the ${race.name}? The stopwatch will resume and volunteer checkers can log new finishes again. All existing results remain preserved.`
    );
    if (!ok) return;
    const { error } = await supabase
      .from('races')
      .update({ end_time: null })
      .eq('id', race.id);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${race.id.toUpperCase()} race reopened.`);
    loadAll();
  };

  const handleSaveStartTime = async (raceId) => {
    const iso = fromDateTimeLocalInput(startInputs[raceId]);
    if (!iso) return showToast('Please enter a valid date & time.');
    const { error } = await supabase
      .from('races')
      .update({ start_time: iso })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} start time updated — all times recalculated.`);
    loadAll();
  };

  const handleResetStartTime = async (raceId) => {
    if (
      !window.confirm(
        `Clear the start & end time for ${raceId.toUpperCase()}? (All runners and finish logs will NOT be deleted, only the race clock.)`
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from('races')
      .update({ start_time: null, end_time: null })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} race clock cleared.`);
    loadAll();
  };

  // Runners actions
  const handleBulkImport = async (category) => {
    const raw = category === '3k' ? bulk3k : bulk6k;
    const rows = parseCategoryRows(raw, category);
    if (rows.length === 0) {
      return showToast(`No valid rows found in the ${category.toUpperCase()} box.`);
    }

    setImportingCat(category);
    const { error } = await supabase
      .from('runners')
      .upsert(rows, { onConflict: 'bib_number' });
    setImportingCat('');

    if (error) return showToast(`Import failed: ${error.message}`);
    if (category === '3k') setBulk3k('');
    else setBulk6k('');
    showToast(`Imported ${rows.length} runners into ${category.toUpperCase()}.`);
    loadAll();
  };

  const handleCsvFileUpload = (category, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      if (category === '3k') setBulk3k(content);
      else setBulk6k(content);
      showToast(`Loaded ${file.name} into ${category.toUpperCase()} box — click Import to save.`);
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = (category) => {
    const sample =
      category === '3k'
        ? `bib_number,full_name,whatsapp_number\n101,Rahim Uddin,01711004821\n1024,Nusrat Jahan,01822009134\n00542,Karim Ahmed,01933007712\n`
        : `bib_number,full_name,whatsapp_number\n201,Farhana Akter,01755001122\n2048,Tariq Hasan,01688003344\n10005,Mehedi Islam,01599006655\n`;
    downloadTextFile(`sample-${category}-runners.csv`, sample);
  };

  const handleAddSingleRunner = async (e) => {
    e.preventDefault();
    const bib = singleRunner.bib_number.trim();
    const name = singleRunner.full_name.trim();
    const wa = singleRunner.whatsapp_number.trim();

    if (!bib || !name || !wa) {
      return showToast('Fill in BIB Number, Full Name, and WhatsApp Number.');
    }

    const { error } = await supabase.from('runners').upsert(
      {
        bib_number: bib,
        full_name: name,
        category: singleRunner.category,
        whatsapp_number: wa,
      },
      { onConflict: 'bib_number' }
    );

    if (error) return showToast(`Save failed: ${error.message}`);
    setSingleRunner({
      bib_number: '',
      full_name: '',
      category: singleRunner.category,
      whatsapp_number: '',
    });
    showToast(`Saved runner #${bib} (${name}).`);
    loadAll();
  };

  const handleSaveRunnerEdit = async () => {
    if (!editingRunner) return;
    const { error } = await supabase
      .from('runners')
      .update({
        bib_number: editingRunner.bib_number.trim(),
        full_name: editingRunner.full_name.trim(),
        category: editingRunner.category,
        whatsapp_number: editingRunner.whatsapp_number.trim(),
      })
      .eq('id', editingRunner.id);
    if (error) return showToast(`Update failed: ${error.message}`);
    setEditingRunner(null);
    showToast('Runner updated.');
    loadAll();
  };

  const handleDeleteRunner = async (runner) => {
    if (!window.confirm(`Delete runner #${runner.bib_number} (${runner.full_name})?`)) return;
    const { error } = await supabase.from('runners').delete().eq('id', runner.id);
    if (error) return showToast(`Delete failed: ${error.message}`);
    showToast(`Deleted runner #${runner.bib_number}.`);
    loadAll();
  };

  const handleExportResultsCsv = async () => {
    const { data: resultsData, error } = await supabase
      .from('public_results')
      .select('*')
      .order('category', { ascending: true })
      .order('rank', { ascending: true, nullsFirst: false });

    if (error) return showToast(`Export failed: ${error.message}`);
    const format = certSettings?.time_format || 'mm:ss_min';

    const header = [
      'Category',
      'Rank',
      'Bib Number',
      'Full Name',
      'Finish Time',
      'Elapsed Seconds',
      'Avg Pace',
      'WhatsApp Number',
    ].join(',');

    const body = (resultsData || []).map((r) => {
      const wa = runnerByBib[r.bib_number]?.whatsapp_number || '';
      return [
        csvEscape(r.category.toUpperCase()),
        csvEscape(r.rank ?? ''),
        csvEscape(r.bib_number),
        csvEscape(r.full_name),
        csvEscape(formatElapsedTime(r.elapsed_seconds, format)),
        csvEscape(r.elapsed_seconds !== null ? Math.round(Number(r.elapsed_seconds)) : ''),
        csvEscape(formatPace(r.pace_sec_per_km)),
        csvEscape(wa),
      ].join(',');
    });

    downloadTextFile(
      `duronto-pothchola-2027-results-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...body].join('\n')
    );
    showToast('Results CSV exported — ready for Google Sheets or Excel.');
  };

  // Checkers actions
  const handleAddChecker = async (e) => {
    e.preventDefault();
    const name = newCheckerName.trim();
    if (!name) return showToast('Enter a checker name.');
    const token = generateToken(10);
    const { error } = await supabase.from('checkers').insert({
      name,
      category: newCheckerCat,
      token,
      is_active: true,
    });
    if (error) return showToast(`Error: ${error.message}`);
    setNewCheckerName('');
    showToast(`Checker "${name}" (${newCheckerCat.toUpperCase()}) created.`);
    loadAll();
  };

  const handleToggleChecker = async (checker) => {
    const { error } = await supabase
      .from('checkers')
      .update({ is_active: !checker.is_active })
      .eq('id', checker.id);
    if (error) return showToast(`Error: ${error.message}`);
    loadAll();
  };

  const handleDeleteChecker = async (checker) => {
    if (!window.confirm(`Delete checker "${checker.name}"? Their link will stop working.`)) return;
    const { error } = await supabase.from('checkers').delete().eq('id', checker.id);
    if (error) return showToast(`Error: ${error.message}`);
    loadAll();
  };

  const getCheckerUrl = (checker) =>
    `${window.location.origin}/checker?cat=${checker.category}&token=${checker.token}`;

  const handleCopyCheckerLink = async (checker) => {
    const url = getCheckerUrl(checker);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(checker.id);
      setTimeout(() => setCopiedId(''), 2000);
      showToast('Checker link copied.');
    } catch {
      showToast(url);
    }
  };

  // Finish logs actions
  const handleDeleteLog = async (logId) => {
    if (!window.confirm('Delete this finish log entry?')) return;
    const { error } = await supabase.from('finish_logs').delete().eq('id', logId);
    if (error) return showToast(`Delete failed: ${error.message}`);
    showToast('Finish log deleted.');
    loadAll();
  };

  const handleAddManualLog = async (e) => {
    e.preventDefault();
    const bib = manualLog.bib_number.trim();
    const race = raceMap[manualLog.category];
    if (!bib) return showToast('Enter a BIB number.');
    if (!race?.start_time) {
      return showToast(`Set the ${manualLog.category.toUpperCase()} start time first.`);
    }

    const mins = Number(manualLog.elapsedMinutes || 0);
    const secs = Number(manualLog.elapsedSeconds || 0);
    const totalMs = (mins * 60 + secs) * 1000;
    const tsIso = new Date(new Date(race.start_time).getTime() + totalMs).toISOString();

    const { error } = await supabase.from('finish_logs').insert({
      bib_number: bib,
      category: manualLog.category,
      finish_timestamp: tsIso,
    });
    if (error) return showToast(`Failed: ${error.message}`);
    setManualLog({ ...manualLog, bib_number: '', elapsedMinutes: '', elapsedSeconds: '' });
    showToast(`Added manual finish for BIB #${bib}.`);
    loadAll();
  };

  const uploadAssetToStorage = async (file, folder) => {
    const ext = file.name.split('.').pop() || 'png';
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage
      .from('marathon-assets')
      .upload(path, file, { upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('marathon-assets').getPublicUrl(path);
    return data.publicUrl;
  };

  const handleSaveCertSettings = async (payload) => {
    const { error } = await supabase
      .from('certificate_settings')
      .upsert({ id: 1, ...payload });
    if (error) throw error;
    showToast('Certificate design saved.');
    loadAll();
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadAssetToStorage(file, 'branding');
      setBrandForm((prev) => ({ ...prev, logo_url: url }));
      showToast('Logo uploaded — click "Save Branding" to publish.');
    } catch (err) {
      showToast(`Logo upload failed: ${err.message}`);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveBranding = async (e) => {
    e.preventDefault();
    if (!isValidHex(brandForm.main_color_hex) || !isValidHex(brandForm.brand_color_hex)) {
      return showToast('Please enter valid 6-digit hex color codes (e.g., #0E473A).');
    }
    setSavingBrand(true);
    const { error } = await supabase.from('site_settings').upsert({
      id: 1,
      header_text: brandForm.header_text.trim() || 'Duronto Pothchola 2027',
      logo_url: brandForm.logo_url || null,
      main_color_hex: brandForm.main_color_hex.toUpperCase(),
      brand_color_hex: brandForm.brand_color_hex.toUpperCase(),
    });
    setSavingBrand(false);
    if (error) return showToast(`Save failed: ${error.message}`);
    await refreshBrand();
    showToast('Branding updated across all pages.');
  };

  const logCounts = useMemo(() => {
    const counts = {};
    logs.forEach((l) => {
      const k = `${l.category}:${l.bib_number}`;
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }, [logs]);

  const filteredRunners = useMemo(() => {
    const q = runnerSearch.trim().toLowerCase();
    if (!q) return runners;
    return runners.filter(
      (r) =>
        r.bib_number.toLowerCase().includes(q) ||
        r.full_name.toLowerCase().includes(q) ||
        r.whatsapp_number.toLowerCase().includes(q)
    );
  }, [runners, runnerSearch]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (logFilterCat !== 'all' && l.category !== logFilterCat) return false;
      if (!q) return true;
      const rName = runnerByBib[l.bib_number]?.full_name || '';
      return l.bib_number.toLowerCase().includes(q) || rName.toLowerCase().includes(q);
    });
  }, [logs, logFilterCat, logSearch, runnerByBib]);

  if (authLoading) {
    return (
      <div className="min-h-screen program-grid-bg flex items-center justify-center text-xs font-mono uppercase tracking-wider text-muted">
        Loading race control...
      </div>
    );
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen program-grid-bg flex flex-col">
        <div className="program-content flex flex-col min-h-screen">
          <SiteHeader />
          <main className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
            <h1 className="font-display text-xl font-bold text-ink">Connect Supabase First</h1>
            <p className="text-sm text-muted">
              Add <code className="font-mono text-xs bg-paper border border-rule px-1.5 py-0.5">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono text-xs bg-paper border border-rule px-1.5 py-0.5">VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code className="font-mono text-xs">.env</code>.
            </p>
          </main>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen program-grid-bg flex flex-col">
        <div className="program-content flex flex-col min-h-screen">
          <SiteHeader />
          <main className="flex-1 flex items-center justify-center px-4 py-12">
            <form
              onSubmit={handleSignIn}
              className="w-full max-w-sm bg-white border border-rule"
            >
              <div className="border-b border-rule px-6 py-3 bg-paper flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  Authorized Access
                </span>
                <span className="font-bangla text-xs text-forest">অ্যাডমিন</span>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <h1 className="font-display text-2xl font-bold text-ink">Race Control Login</h1>
                  <p className="text-xs text-muted mt-1">
                    Sign in with your Supabase Auth admin email and password.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                  />
                </div>

                {authError && (
                  <p className="text-xs text-signal bg-red-50/40 border border-signal/40 px-3 py-2">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full py-3 text-white text-xs font-semibold uppercase tracking-[0.14em] transition disabled:opacity-50"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  {signingIn ? 'Signing in...' : 'Sign In'}
                </button>
              </div>
            </form>
          </main>
        </div>
      </div>
    );
  }

  const timeFormat = certSettings?.time_format || 'mm:ss_min';

  return (
    <div className="min-h-screen program-grid-bg flex flex-col">
      <div className="program-content flex flex-col min-h-screen">
        <SiteHeader />

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-ink text-white border border-forest text-xs font-medium px-4 py-3">
            {toast}
          </div>
        )}

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
          {/* Admin Header */}
          <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-rule">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted mb-1">
                Control Desk · {session.user?.email}
              </p>
              <h1
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                Race Control Panel
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportResultsCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rule bg-white hover:bg-mint-wash text-xs font-semibold uppercase tracking-wider text-ink transition"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rule bg-white hover:bg-paper text-xs font-semibold uppercase tracking-wider text-muted hover:text-ink transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {/* Boxy Hairline Navigation Tabs */}
          <div className="flex overflow-x-auto border-t border-l border-rule bg-white">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold uppercase tracking-wider whitespace-nowrap border-r border-b border-rule transition ${
                    active
                      ? 'text-white'
                      : 'text-muted hover:bg-paper hover:text-ink bg-white'
                  }`}
                  style={active ? { backgroundColor: brand.main_color_hex } : undefined}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* ================================================================ */}
          {/* TAB 1: RACE TIMERS (with End Race & Reopen Race)                 */}
          {/* ================================================================ */}
          {activeTab === 'timers' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-rule bg-white">
                {races.map((race) => {
                  const isEnded = Boolean(race.end_time);
                  const isLive = Boolean(race.start_time && !race.end_time);
                  const elapsed = race.start_time
                    ? elapsedSecondsBetween(
                        race.start_time,
                        race.end_time ? new Date(race.end_time).getTime() : nowMs
                      )
                    : null;
                  const runnerCount = runners.filter((r) => r.category === race.id).length;
                  const finisherCount = new Set(
                    logs.filter((l) => l.category === race.id).map((l) => l.bib_number)
                  ).size;

                  return (
                    <div
                      key={race.id}
                      className="border-r border-b border-rule p-6 space-y-5 bg-white"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="px-2 py-0.5 text-[10px] font-mono font-bold text-white uppercase tracking-wider"
                              style={{ backgroundColor: brand.main_color_hex }}
                            >
                              {race.id}
                            </span>
                            {isLive ? (
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-signal">
                                <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                                LIVE
                              </span>
                            ) : isEnded ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-mint-wash border border-forest/25 text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-forest">
                                <Lock className="w-2.5 h-2.5" />
                                ENDED · SAVED
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-muted">
                                STANDBY
                              </span>
                            )}
                          </div>

                          <h2 className="font-display text-2xl font-bold text-ink">
                            {race.name}
                          </h2>
                          <p className="text-xs font-mono text-muted tabular">
                            {runnerCount} registered · {finisherCount} finishers logged
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-muted">
                            {isEnded ? 'Final Clock' : 'Elapsed'}
                          </p>
                          <p
                            className={`text-2xl font-bold font-mono tabular ${
                              isLive ? 'text-signal' : 'text-ink'
                            }`}
                          >
                            {elapsed !== null
                              ? formatElapsedTime(elapsed, 'mm:ss_min')
                              : '—'}
                          </p>
                        </div>
                      </div>

                      {isEnded && (
                        <div className="border border-forest/25 bg-mint-wash px-3.5 py-2.5 text-xs text-forest leading-relaxed">
                          <strong>Officially Ended</strong> on{' '}
                          <span className="font-mono">{formatOfficialDate(race.end_time)}</span>.
                          All runners, finish logs, rankings, and certificates are preserved forever and frozen on{' '}
                          <code className="font-mono">/results</code>.
                        </div>
                      )}

                      {/* Start / End / Reopen Controls */}
                      <div className="flex flex-wrap gap-2">
                        {!race.start_time && (
                          <button
                            type="button"
                            onClick={() => handleStartNow(race.id)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 text-white text-xs font-semibold uppercase tracking-wider transition hover:opacity-95"
                            style={{ backgroundColor: brand.main_color_hex }}
                          >
                            <Play className="w-3.5 h-3.5" />
                            Start Race Now
                          </button>
                        )}

                        {isLive && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEndRace(race)}
                              className="inline-flex items-center gap-2 px-4 py-2.5 bg-signal text-white text-xs font-semibold uppercase tracking-wider transition hover:opacity-95"
                            >
                              <Square className="w-3.5 h-3.5 fill-current" />
                              End Race &amp; Lock Results
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartNow(race.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-rule bg-white hover:bg-paper text-xs font-semibold uppercase tracking-wider text-ink transition"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Restart
                            </button>
                          </>
                        )}

                        {isEnded && (
                          <button
                            type="button"
                            onClick={() => handleReopenRace(race)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 border border-forest bg-white hover:bg-mint-wash text-forest text-xs font-semibold uppercase tracking-wider transition"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            Reopen Race
                          </button>
                        )}

                        {race.start_time && (
                          <button
                            type="button"
                            onClick={() => handleResetStartTime(race.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-rule bg-white hover:bg-paper text-xs font-mono uppercase text-muted hover:text-ink transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Clear Clock
                          </button>
                        )}
                      </div>

                      {/* Manual / Past Start Time Editor */}
                      <div className="pt-4 border-t border-rule space-y-2">
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-muted">
                          Edit Start Time (backdate if started earlier)
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="datetime-local"
                            step="1"
                            value={startInputs[race.id] || ''}
                            onChange={(e) =>
                              setStartInputs((prev) => ({ ...prev, [race.id]: e.target.value }))
                            }
                            className="flex-1 border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveStartTime(race.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-white text-xs font-semibold uppercase tracking-wider transition shrink-0"
                            style={{ backgroundColor: brand.main_color_hex }}
                          >
                            <Save className="w-3.5 h-3.5" />
                            Save
                          </button>
                        </div>
                        <p className="text-[11px] text-muted">
                          Updating start time automatically recalculates every {race.id.toUpperCase()}{' '}
                          runner&apos;s elapsed finish time (minutes), rank, pace, and certificate.
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border border-rule bg-paper px-4 py-3 text-xs text-muted">
                <strong className="text-ink">Permanent Archive:</strong> Ending a race never deletes any runner data or finish logs. Offline volunteer taps captured <em>before</em> the end timestamp still sync safely, while accidental taps <em>after</em> ending are automatically blocked.
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 2: RUNNERS (2 separate category boxes + single runner form)  */}
          {/* ================================================================ */}
          {activeTab === 'runners' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 border-t border-l border-rule bg-white">
                {['3k', '6k'].map((cat) => {
                  const value = cat === '3k' ? bulk3k : bulk6k;
                  const setValue = cat === '3k' ? setBulk3k : setBulk6k;
                  const previewCount = parseCategoryRows(value, cat).length;

                  return (
                    <div key={cat} className="border-r border-b border-rule p-5 space-y-3 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="px-2 py-0.5 text-[10px] font-mono font-bold text-white uppercase tracking-wider"
                            style={{ backgroundColor: brand.main_color_hex }}
                          >
                            {cat}
                          </span>
                          <h3 className="font-display font-bold text-sm text-ink">
                            {cat.toUpperCase()} Bulk Runner Box
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadSampleCsv(cat)}
                          className="text-[11px] font-mono uppercase text-muted hover:text-ink underline underline-offset-2"
                        >
                          Sample CSV
                        </button>
                      </div>

                      <p className="text-xs text-muted">
                        Paste or upload CSV:{' '}
                        <code className="font-mono text-[11px] text-ink">
                          bib_number, full_name, whatsapp_number
                        </code>{' '}
                        (3–5 digit BIBs). Auto-assigned to <strong>{cat.toUpperCase()}</strong>.
                      </p>

                      <textarea
                        rows={5}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder={
                          cat === '3k'
                            ? '101, Rahim Uddin, 01711004821\n1024, Nusrat Jahan, 01822009134'
                            : '201, Farhana Akter, 01755001122\n10005, Mehedi Islam, 01599006655'
                        }
                        className="w-full border border-rule px-3 py-2.5 text-xs font-mono outline-none focus:border-forest resize-y bg-paper/40"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-rule bg-paper hover:bg-mint-wash text-xs font-semibold uppercase tracking-wider cursor-pointer transition">
                          <Upload className="w-3.5 h-3.5" />
                          Upload CSV
                          <input
                            type="file"
                            accept=".csv,text/csv,text/plain"
                            className="hidden"
                            onChange={(e) => {
                              handleCsvFileUpload(cat, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => handleBulkImport(cat)}
                          disabled={previewCount === 0 || importingCat === cat}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-white text-xs font-semibold uppercase tracking-wider transition disabled:opacity-40"
                          style={{ backgroundColor: brand.main_color_hex }}
                        >
                          {importingCat === cat
                            ? 'Importing...'
                            : `Import ${previewCount} to ${cat.toUpperCase()}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Separate Single Runner Input Form */}
              <form
                onSubmit={handleAddSingleRunner}
                className="bg-white border border-rule p-5 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-forest" />
                  <h3 className="font-display font-bold text-sm text-ink">
                    Add Single Runner
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    type="text"
                    value={singleRunner.bib_number}
                    onChange={(e) =>
                      setSingleRunner((prev) => ({ ...prev, bib_number: e.target.value }))
                    }
                    placeholder="BIB # (1024)"
                    className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                  />
                  <input
                    type="text"
                    value={singleRunner.full_name}
                    onChange={(e) =>
                      setSingleRunner((prev) => ({ ...prev, full_name: e.target.value }))
                    }
                    placeholder="Full Name"
                    className="border border-rule px-3 py-2 text-sm outline-none focus:border-forest"
                  />
                  <select
                    value={singleRunner.category}
                    onChange={(e) =>
                      setSingleRunner((prev) => ({ ...prev, category: e.target.value }))
                    }
                    className="border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-forest"
                  >
                    <option value="3k">3 KM Run</option>
                    <option value="6k">6 KM Run</option>
                  </select>
                  <input
                    type="text"
                    value={singleRunner.whatsapp_number}
                    onChange={(e) =>
                      setSingleRunner((prev) => ({ ...prev, whatsapp_number: e.target.value }))
                    }
                    placeholder="WhatsApp Number"
                    className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-white text-xs font-semibold uppercase tracking-wider transition hover:opacity-95"
                    style={{ backgroundColor: brand.main_color_hex }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Runner
                  </button>
                </div>
              </form>

              {/* Runners Table */}
              <div className="bg-white border border-rule overflow-hidden">
                <div className="p-4 border-b border-rule bg-paper flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink">
                    Registered Runners ({runners.length})
                  </h3>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={runnerSearch}
                      onChange={(e) => setRunnerSearch(e.target.value)}
                      placeholder="Search BIB, name, WhatsApp..."
                      className="w-full pl-9 pr-3 py-2 border border-rule bg-white text-sm outline-none focus:border-forest"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="sticky top-0 bg-paper border-b border-rule text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="py-3 px-4 border-r border-rule/50">BIB</th>
                        <th className="py-3 px-4 border-r border-rule/50">Full Name</th>
                        <th className="py-3 px-4 border-r border-rule/50">Cat</th>
                        <th className="py-3 px-4 border-r border-rule/50">WhatsApp</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {filteredRunners.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-muted text-xs">
                            No runners added yet. Use the 3K / 6K boxes or Single Runner form above.
                          </td>
                        </tr>
                      ) : (
                        filteredRunners.map((r, idx) => (
                          <tr
                            key={r.id}
                            className={`${idx % 2 === 1 ? 'bg-paper/60' : 'bg-white'} hover:bg-mint-wash/40`}
                          >
                            <td className="py-2.5 px-4 font-mono tabular font-semibold text-ink border-r border-rule/40">
                              #{r.bib_number}
                            </td>
                            <td className="py-2.5 px-4 text-ink border-r border-rule/40">
                              {r.full_name}
                            </td>
                            <td className="py-2.5 px-4 border-r border-rule/40">
                              <span className="px-2 py-0.5 bg-mint-wash border border-forest/20 text-[10px] font-mono font-bold uppercase text-forest">
                                {r.category}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-mono tabular text-xs text-muted border-r border-rule/40">
                              {r.whatsapp_number}{' '}
                              <span className="text-muted/70">(last4: {r.whatsapp_last4})</span>
                            </td>
                            <td className="py-2.5 px-4 text-right space-x-1">
                              <button
                                type="button"
                                onClick={() => setEditingRunner({ ...r })}
                                className="p-1.5 hover:bg-paper text-muted hover:text-ink"
                                title="Edit"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRunner(r)}
                                className="p-1.5 hover:bg-red-50 text-muted hover:text-signal"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {editingRunner && (
                <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
                  <div className="bg-white border border-rule max-w-md w-full p-5 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-rule">
                      <h3 className="font-display font-bold text-base">Edit Runner</h3>
                      <button
                        type="button"
                        onClick={() => setEditingRunner(null)}
                        className="p-1 hover:bg-paper"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={editingRunner.bib_number}
                        onChange={(e) =>
                          setEditingRunner((p) => ({ ...p, bib_number: e.target.value }))
                        }
                        placeholder="BIB Number"
                        className="w-full border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                      />
                      <input
                        type="text"
                        value={editingRunner.full_name}
                        onChange={(e) =>
                          setEditingRunner((p) => ({ ...p, full_name: e.target.value }))
                        }
                        placeholder="Full Name"
                        className="w-full border border-rule px-3 py-2 text-sm outline-none focus:border-forest"
                      />
                      <select
                        value={editingRunner.category}
                        onChange={(e) =>
                          setEditingRunner((p) => ({ ...p, category: e.target.value }))
                        }
                        className="w-full border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-forest"
                      >
                        <option value="3k">3 KM Run</option>
                        <option value="6k">6 KM Run</option>
                      </select>
                      <input
                        type="text"
                        value={editingRunner.whatsapp_number}
                        onChange={(e) =>
                          setEditingRunner((p) => ({ ...p, whatsapp_number: e.target.value }))
                        }
                        placeholder="WhatsApp Number"
                        className="w-full border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingRunner(null)}
                        className="px-4 py-2 border border-rule bg-white hover:bg-paper text-xs font-semibold uppercase tracking-wider"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveRunnerEdit}
                        className="px-4 py-2 text-white text-xs font-semibold uppercase tracking-wider"
                        style={{ backgroundColor: brand.brand_color_hex }}
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 3: VOLUNTEER CHECKERS                                        */}
          {/* ================================================================ */}
          {activeTab === 'checkers' && (
            <div className="space-y-5">
              <form
                onSubmit={handleAddChecker}
                className="bg-white border border-rule p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
              >
                <div className="flex-1">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                    Volunteer Name / Station
                  </label>
                  <input
                    type="text"
                    value={newCheckerName}
                    onChange={(e) => setNewCheckerName(e.target.value)}
                    placeholder="Tanvir (3K Finish Gate A)"
                    className="w-full border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                  />
                </div>
                <div className="sm:w-44">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1">
                    Category Link
                  </label>
                  <select
                    value={newCheckerCat}
                    onChange={(e) => setNewCheckerCat(e.target.value)}
                    className="w-full border border-rule px-3 py-2.5 text-sm bg-white outline-none focus:border-forest"
                  >
                    <option value="3k">3 KM Link</option>
                    <option value="6k">6 KM Link</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-white text-xs font-semibold uppercase tracking-wider transition hover:opacity-95 shrink-0"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Link
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 border-t border-l border-rule bg-white">
                {checkers.length === 0 ? (
                  <div className="md:col-span-2 border-r border-b border-rule p-10 text-center text-sm text-muted">
                    No checkers created yet. Create separate links for your 3K and 6K volunteers above.
                  </div>
                ) : (
                  checkers.map((c) => {
                    const url = getCheckerUrl(c);
                    return (
                      <div
                        key={c.id}
                        className={`border-r border-b border-rule p-5 space-y-3 bg-white ${
                          c.is_active ? '' : 'opacity-60'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span
                                className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-white"
                                style={{ backgroundColor: brand.main_color_hex }}
                              >
                                {c.category}
                              </span>
                              <span
                                className={`text-[10px] font-mono uppercase font-semibold ${
                                  c.is_active ? 'text-forest' : 'text-muted'
                                }`}
                              >
                                {c.is_active ? 'Active' : 'Disabled'}
                              </span>
                            </div>
                            <h3 className="font-display font-bold text-ink">{c.name}</h3>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleChecker(c)}
                              className="px-2.5 py-1 border border-rule bg-paper hover:bg-mint-wash text-[11px] font-mono uppercase"
                            >
                              {c.is_active ? 'Turn Off' : 'Turn On'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteChecker(c)}
                              className="p-1.5 hover:bg-red-50 text-muted hover:text-signal"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 bg-paper border border-rule px-3 py-2">
                          <span className="text-[11px] font-mono text-muted truncate flex-1">
                            {url}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCheckerLink(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-rule text-[11px] font-mono uppercase hover:bg-mint-wash shrink-0"
                          >
                            {copiedId === c.id ? (
                              <>
                                <Check className="w-3 h-3 text-forest" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>

                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `${brand.header_text} — Your ${c.category.toUpperCase()} Checker Link (${c.name}):\n${url}\n\nOpen this once with internet before the race starts.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs font-medium underline underline-offset-2 text-forest hover:opacity-80"
                        >
                          Share via WhatsApp →
                        </a>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 4: LIVE FINISH LOGS                                          */}
          {/* ================================================================ */}
          {activeTab === 'logs' && (
            <div className="space-y-5">
              <form
                onSubmit={handleAddManualLog}
                className="bg-white border border-rule p-5 space-y-3"
              >
                <h3 className="font-display font-bold text-sm text-ink">
                  Add Manual Finish Time (Elapsed Minutes)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <input
                    type="text"
                    value={manualLog.bib_number}
                    onChange={(e) =>
                      setManualLog((p) => ({ ...p, bib_number: e.target.value }))
                    }
                    placeholder="BIB #"
                    className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                  />
                  <select
                    value={manualLog.category}
                    onChange={(e) =>
                      setManualLog((p) => ({ ...p, category: e.target.value }))
                    }
                    className="border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-forest"
                  >
                    <option value="3k">3 KM</option>
                    <option value="6k">6 KM</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={manualLog.elapsedMinutes}
                    onChange={(e) =>
                      setManualLog((p) => ({ ...p, elapsedMinutes: e.target.value }))
                    }
                    placeholder="Minutes (24)"
                    className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                  />
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={manualLog.elapsedSeconds}
                    onChange={(e) =>
                      setManualLog((p) => ({ ...p, elapsedSeconds: e.target.value }))
                    }
                    placeholder="Seconds (15)"
                    className="border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-forest"
                  />
                  <button
                    type="submit"
                    className="col-span-2 sm:col-span-1 text-white text-xs font-semibold uppercase tracking-wider py-2 px-4 transition hover:opacity-95"
                    style={{ backgroundColor: brand.main_color_hex }}
                  >
                    Add Log
                  </button>
                </div>
              </form>

              <div className="bg-white border border-rule overflow-hidden">
                <div className="p-4 border-b border-rule bg-paper flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-0 border border-rule divide-x divide-rule bg-white">
                    {['all', '3k', '6k'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setLogFilterCat(cat)}
                        className={`px-3.5 py-1.5 text-[11px] font-mono font-semibold uppercase transition ${
                          logFilterCat === cat
                            ? 'bg-forest text-white'
                            : 'text-muted hover:bg-paper hover:text-ink'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <span className="text-[11px] font-mono text-muted uppercase whitespace-nowrap">
                      {filteredLogs.length} entries
                    </span>
                    <div className="relative flex-1 sm:w-60">
                      <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Filter by BIB or name..."
                        className="w-full pl-9 pr-3 py-2 border border-rule bg-white text-sm outline-none focus:border-forest"
                      />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead className="sticky top-0 bg-paper border-b border-rule text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted">
                      <tr>
                        <th className="py-3 px-4 border-r border-rule/50">BIB</th>
                        <th className="py-3 px-4 border-r border-rule/50">Runner Name</th>
                        <th className="py-3 px-4 border-r border-rule/50">Cat</th>
                        <th className="py-3 px-4 border-r border-rule/50">Finish Time</th>
                        <th className="py-3 px-4 border-r border-rule/50">Checker</th>
                        <th className="py-3 px-4 border-r border-rule/50">Clock (audit)</th>
                        <th className="py-3 px-4 text-right">Del</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule">
                      {filteredLogs.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-xs text-muted">
                            No finish logs yet. Entries appear here live as checkers tap LOG.
                          </td>
                        </tr>
                      ) : (
                        filteredLogs.map((l, idx) => {
                          const runner = runnerByBib[l.bib_number];
                          const race = raceMap[l.category];
                          const elapsed = race?.start_time
                            ? elapsedSecondsBetween(
                                race.start_time,
                                new Date(l.finish_timestamp).getTime()
                              )
                            : null;
                          const isDup = (logCounts[`${l.category}:${l.bib_number}`] || 0) > 1;

                          return (
                            <tr
                              key={l.id}
                              className={`${idx % 2 === 1 ? 'bg-paper/60' : 'bg-white'} hover:bg-mint-wash/40`}
                            >
                              <td className="py-2.5 px-4 font-mono tabular font-semibold text-ink border-r border-rule/40">
                                #{l.bib_number}
                                {isDup && (
                                  <span className="ml-1.5 text-[10px] font-mono uppercase px-1.5 py-0.5 bg-red-50 border border-signal/35 text-signal font-semibold">
                                    Dup
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 border-r border-rule/40">
                                {runner ? (
                                  runner.full_name
                                ) : (
                                  <span className="text-[11px] font-mono uppercase text-signal bg-red-50 border border-signal/30 px-1.5 py-0.5">
                                    Unmatched
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 uppercase text-xs font-mono font-bold text-muted border-r border-rule/40">
                                {l.category}
                              </td>
                              <td
                                className="py-2.5 px-4 font-mono tabular font-semibold border-r border-rule/40"
                                style={{ color: brand.brand_color_hex }}
                              >
                                {elapsed !== null
                                  ? formatElapsedTime(elapsed, timeFormat)
                                  : 'No start time'}
                              </td>
                              <td className="py-2.5 px-4 text-xs text-muted border-r border-rule/40">
                                {l.checker_id ? checkerById[l.checker_id]?.name || 'Checker' : 'Admin'}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular text-xs text-muted border-r border-rule/40">
                                {formatAdminClock(l.finish_timestamp)}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLog(l.id)}
                                  className="p-1.5 hover:bg-red-50 text-muted hover:text-signal"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 5: CERTIFICATE DESIGNER                                      */}
          {/* ================================================================ */}
          {activeTab === 'certificate' && (
            <CertDesigner
              settings={certSettings}
              onUploadBackground={(file) => uploadAssetToStorage(file, 'certificates')}
              onSave={handleSaveCertSettings}
              brandColor={brand.brand_color_hex}
            />
          )}

          {/* ================================================================ */}
          {/* TAB 6: GLOBAL BRANDING & THEME                                   */}
          {/* ================================================================ */}
          {activeTab === 'branding' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 border border-rule bg-white">
              <form
                onSubmit={handleSaveBranding}
                className="lg:col-span-7 p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-rule"
              >
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">
                    Global Branding &amp; Theme
                  </h2>
                  <p className="text-xs text-muted mt-1">
                    Overrides apply live across <strong className="text-ink">all pages</strong>. Defaults match the Duronto Pothchola 2027 editorial forest palette (<code className="font-mono">#0E473A</code>).
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1.5">
                    Main Header Text
                  </label>
                  <input
                    type="text"
                    value={brandForm.header_text}
                    onChange={(e) =>
                      setBrandForm((p) => ({ ...p, header_text: e.target.value }))
                    }
                    placeholder="Duronto Pothchola 2027"
                    className="w-full border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-forest"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-muted">
                    Site Logo (PNG / JPG / SVG)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    {brandForm.logo_url ? (
                      <img
                        src={brandForm.logo_url}
                        alt="Logo preview"
                        className="h-12 w-12 object-contain border border-rule bg-paper"
                      />
                    ) : (
                      <div className="h-12 w-12 border border-dashed border-rule bg-paper flex items-center justify-center text-[10px] font-mono text-muted">
                        NONE
                      </div>
                    )}

                    <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-rule bg-paper hover:bg-mint-wash text-xs font-semibold uppercase tracking-wider cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp"
                        className="hidden"
                        onChange={handleLogoUpload}
                        disabled={uploadingLogo}
                      />
                    </label>

                    {brandForm.logo_url && (
                      <button
                        type="button"
                        onClick={() => setBrandForm((p) => ({ ...p, logo_url: '' }))}
                        className="text-xs text-signal hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <HexColorInput
                    label="Main Color (Hex)"
                    value={brandForm.main_color_hex}
                    onChange={(hex) =>
                      setBrandForm((p) => ({ ...p, main_color_hex: hex }))
                    }
                    helpText="Headings, nav active state & buttons."
                  />

                  <HexColorInput
                    label="Brand / Accent Color (Hex)"
                    value={brandForm.brand_color_hex}
                    onChange={(hex) =>
                      setBrandForm((p) => ({ ...p, brand_color_hex: hex }))
                    }
                    helpText="Highlights, finish times & primary CTAs."
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingBrand}
                  className="w-full py-3 text-white text-xs font-semibold uppercase tracking-[0.14em] transition hover:opacity-95 disabled:opacity-50"
                  style={{ backgroundColor: brandForm.brand_color_hex }}
                >
                  {savingBrand ? 'Saving...' : 'Save Branding for All Pages'}
                </button>
              </form>

              {/* Editorial Mini Preview */}
              <div className="lg:col-span-5 p-6 space-y-4 bg-paper">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted">
                  Live Program Preview
                </p>

                <div className="border border-rule bg-white">
                  <div className="poster-stripe" />
                  <div className="h-14 border-b border-rule px-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {brandForm.logo_url ? (
                        <img
                          src={brandForm.logo_url}
                          alt="Preview logo"
                          className="h-8 w-8 object-contain border border-rule"
                        />
                      ) : (
                        <div
                          className="h-8 w-8 flex items-center justify-center text-white text-xs font-display font-bold"
                          style={{ backgroundColor: brandForm.main_color_hex }}
                        >
                          {(brandForm.header_text || 'D').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <span
                        className="font-display font-bold text-sm truncate"
                        style={{ color: brandForm.main_color_hex }}
                      >
                        {brandForm.header_text || 'Duronto Pothchola 2027'}
                      </span>
                    </div>
                    <span
                      className="px-2.5 py-1 text-[10px] font-mono uppercase text-white"
                      style={{ backgroundColor: brandForm.main_color_hex }}
                    >
                      Results
                    </span>
                  </div>

                  <div className="p-6 space-y-3">
                    <p className="font-bangla text-xs text-muted">দুরন্ত পথচলা ২০২৭</p>
                    <h3
                      className="font-display text-2xl font-bold leading-tight"
                      style={{ color: brandForm.main_color_hex }}
                    >
                      {brandForm.header_text || 'Duronto Pothchola 2027'}
                    </h3>
                    <p className="text-xs font-mono tabular text-muted">
                      BIB #1024 ·{' '}
                      <span
                        className="font-semibold"
                        style={{ color: brandForm.brand_color_hex }}
                      >
                        24:15 min
                      </span>
                    </p>
                    <span
                      className="inline-block px-4 py-2 text-white text-[11px] font-semibold uppercase tracking-wider"
                      style={{ backgroundColor: brandForm.brand_color_hex }}
                    >
                      Download Certificate
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono text-muted">
                  <span>Main: {brandForm.main_color_hex}</span>
                  <span>Brand: {brandForm.brand_color_hex}</span>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
