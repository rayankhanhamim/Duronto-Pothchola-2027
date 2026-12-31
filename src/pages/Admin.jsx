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

/**
 * Parses CSV or pasted rows in format: bib_number, full_name, whatsapp_number
 * (supports comma or tab separators, auto-skips header row if detected).
 */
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

    // Skip header row if first cell says "bib"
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

  // Timer edits
  const [startInputs, setStartInputs] = useState({ '3k': '', '6k': '' });

  // Runners tab state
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

  // Checkers tab state
  const [newCheckerName, setNewCheckerName] = useState('');
  const [newCheckerCat, setNewCheckerCat] = useState('3k');
  const [copiedId, setCopiedId] = useState('');

  // Finish logs tab state
  const [logFilterCat, setLogFilterCat] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [manualLog, setManualLog] = useState({
    bib_number: '',
    category: '3k',
    elapsedMinutes: '',
    elapsedSeconds: '',
  });

  // Branding tab state
  const [brandForm, setBrandForm] = useState({
    header_text: '',
    logo_url: '',
    main_color_hex: '#111827',
    brand_color_hex: '#2563EB',
  });
  const [savingBrand, setSavingBrand] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Auth lifecycle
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
        main_color_hex: siteRes.data.main_color_hex || '#111827',
        brand_color_hex: siteRes.data.brand_color_hex || '#2563EB',
      });
    }
  }, [session]);

  useEffect(() => {
    if (!session || !supabase) return undefined;
    loadAll();

    const tick = setInterval(() => setNowMs(Date.now()), 1000);

    const channel = supabase
      .channel('admin_live_feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'finish_logs' },
        () => loadAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'races' },
        () => loadAll()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'runners' },
        () => loadAll()
      )
      .subscribe();

    return () => {
      clearInterval(tick);
      supabase.removeChannel(channel);
    };
  }, [session, loadAll]);

  // Derived lookups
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

  // Auth actions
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

  // Race timer actions
  const handleStartNow = async (raceId) => {
    const iso = new Date().toISOString();
    const { error } = await supabase
      .from('races')
      .update({ start_time: iso })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} race started now!`);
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
    showToast(`${raceId.toUpperCase()} start time updated — all times recalculated!`);
    loadAll();
  };

  const handleResetStartTime = async (raceId) => {
    if (!window.confirm(`Clear the start time for ${raceId.toUpperCase()}?`)) return;
    const { error } = await supabase
      .from('races')
      .update({ start_time: null })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} start time cleared.`);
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
    showToast(`Imported ${rows.length} runners into ${category.toUpperCase()}!`);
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
      return showToast('Fill in Bib Number, Full Name, and WhatsApp Number.');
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
    showToast('Runner updated!');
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
      `marathon-results-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...body].join('\n')
    );
    showToast('Results CSV exported — ready for Google Sheets or Excel!');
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
    showToast(`Checker "${name}" (${newCheckerCat.toUpperCase()}) created!`);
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
      showToast('Checker link copied!');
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
    if (!bib) return showToast('Enter a bib number.');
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
    showToast(`Added manual finish for Bib #${bib}.`);
    loadAll();
  };

  // Storage upload helper (Certificate background & Logo)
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
    showToast('Certificate design saved!');
    loadAll();
  };

  // Branding actions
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
      return showToast('Please enter valid 6-digit hex color codes (e.g., #111827).');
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
    showToast('Branding updated across all pages!');
  };

  // Duplicate bib detection strictly for visual badge in Admin Logs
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
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center text-sm text-neutral-500">
        Loading...
      </div>
    );
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-neutral-50 flex flex-col">
        <SiteHeader />
        <main className="max-w-lg mx-auto px-4 py-16 text-center space-y-3">
          <h1 className="text-xl font-bold text-neutral-900">Connect Supabase First</h1>
          <p className="text-sm text-neutral-600">
            Add <code className="font-mono text-xs bg-neutral-200 px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code> and{' '}
            <code className="font-mono text-xs bg-neutral-200 px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code> in{' '}
            <code className="font-mono text-xs bg-neutral-200 px-1.5 py-0.5 rounded">.env</code> following{' '}
            <code className="font-mono text-xs">README.md</code>.
          </p>
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-neutral-50 flex flex-col">
        <SiteHeader />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <form
            onSubmit={handleSignIn}
            className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl p-6 space-y-4 shadow-sm"
          >
            <div>
              <h1 className="text-xl font-bold text-neutral-900">Admin Sign In</h1>
              <p className="text-xs text-neutral-500 mt-1">
                Sign in with the email &amp; password you created in Supabase Auth.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-900"
              />
            </div>

            {authError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="w-full py-2.5 rounded-xl text-white text-sm font-semibold transition disabled:opacity-50"
              style={{ backgroundColor: brand.main_color_hex }}
            >
              {signingIn ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  const timeFormat = certSettings?.time_format || 'mm:ss_min';

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <SiteHeader />

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-neutral-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Admin Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight" style={{ color: brand.main_color_hex }}>
              Admin Dashboard
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5">Signed in as {session.user?.email}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportResultsCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs sm:text-sm font-medium transition"
            >
              <Download className="w-4 h-4" />
              Export CSV (Sheets)
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs sm:text-sm font-medium text-neutral-600 transition"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-neutral-200">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-medium whitespace-nowrap transition border-b-2 ${
                  active
                    ? 'border-current bg-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900 hover:bg-white/60'
                }`}
                style={active ? { color: brand.brand_color_hex } : undefined}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </div>

        {/* ================================================================ */}
        {/* TAB 1: RACE TIMERS                                               */}
        {/* ================================================================ */}
        {activeTab === 'timers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {races.map((race) => {
              const elapsed = race.start_time
                ? elapsedSecondsBetween(race.start_time, nowMs)
                : null;
              const runnerCount = runners.filter((r) => r.category === race.id).length;
              const finisherCount = new Set(
                logs.filter((l) => l.category === race.id).map((l) => l.bib_number)
              ).size;

              return (
                <div
                  key={race.id}
                  className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-5"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-md text-xs font-bold text-white mb-2 uppercase"
                        style={{
                          backgroundColor:
                            race.id === '6k' ? '#EA580C' : brand.brand_color_hex,
                        }}
                      >
                        {race.id}
                      </span>
                      <h2 className="text-xl font-bold text-neutral-900">{race.name}</h2>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {runnerCount} registered · {finisherCount} finishers logged
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                        Elapsed
                      </p>
                      <p className="text-2xl font-bold font-mono text-neutral-900">
                        {elapsed !== null
                          ? formatElapsedTime(elapsed, 'mm:ss_min')
                          : 'Not Started'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartNow(race.id)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-sm font-semibold shadow-sm transition hover:opacity-95"
                      style={{ backgroundColor: brand.brand_color_hex }}
                    >
                      <Play className="w-4 h-4" />
                      {race.start_time ? 'Restart Now' : 'Start Race Now'}
                    </button>

                    {race.start_time && (
                      <button
                        type="button"
                        onClick={() => handleResetStartTime(race.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-neutral-200 hover:bg-neutral-50 text-sm text-neutral-600 transition"
                      >
                        <RotateCcw className="w-4 h-4" />
                        Clear
                      </button>
                    )}
                  </div>

                  {/* Manual / Past Start Time Editor */}
                  <div className="pt-4 border-t border-neutral-100 space-y-2">
                    <label className="block text-xs font-semibold text-neutral-600">
                      Edit Start Time (set past time if race started earlier)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="datetime-local"
                        step="1"
                        value={startInputs[race.id] || ''}
                        onChange={(e) =>
                          setStartInputs((prev) => ({ ...prev, [race.id]: e.target.value }))
                        }
                        className="flex-1 rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono outline-none focus:border-neutral-900"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveStartTime(race.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 text-white text-sm font-medium hover:bg-neutral-800 transition shrink-0"
                      >
                        <Save className="w-4 h-4" />
                        Save
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-400">
                      Updating start time automatically recalculates every {race.id.toUpperCase()}{' '}
                      runner&apos;s finish time (in minutes), rank, pace, and certificate.
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: RUNNERS (2 separate category boxes + single runner form)  */}
        {/* ================================================================ */}
        {activeTab === 'runners' && (
          <div className="space-y-6">
            {/* Two Separate Category Import Boxes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {['3k', '6k'].map((cat) => {
                const value = cat === '3k' ? bulk3k : bulk6k;
                const setValue = cat === '3k' ? setBulk3k : setBulk6k;
                const previewCount = parseCategoryRows(value, cat).length;
                const badgeColor = cat === '6k' ? '#EA580C' : brand.brand_color_hex;

                return (
                  <div
                    key={cat}
                    className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-md text-xs font-bold text-white uppercase"
                          style={{ backgroundColor: badgeColor }}
                        >
                          {cat}
                        </span>
                        <h3 className="font-semibold text-sm text-neutral-900">
                          {cat.toUpperCase()} Bulk Runner Box
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadSampleCsv(cat)}
                        className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 underline underline-offset-2"
                      >
                        Sample CSV
                      </button>
                    </div>

                    <p className="text-xs text-neutral-500">
                      Paste rows or upload CSV: <code className="font-mono">bib_number, full_name, whatsapp_number</code>{' '}
                      (3, 4, or 5-digit bibs). Automatically assigned to <strong>{cat.toUpperCase()}</strong>.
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
                      className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-xs font-mono outline-none focus:border-neutral-900 resize-y"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium cursor-pointer transition">
                        <Upload className="w-3.5 h-3.5" />
                        Upload CSV File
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
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold transition disabled:opacity-40"
                        style={{ backgroundColor: badgeColor }}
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
              className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-neutral-700" />
                <h3 className="font-semibold text-sm text-neutral-900">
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
                  placeholder="Bib # (e.g., 1024)"
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono outline-none focus:border-neutral-900"
                />
                <input
                  type="text"
                  value={singleRunner.full_name}
                  onChange={(e) =>
                    setSingleRunner((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  placeholder="Full Name"
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-900 lg:col-span-1"
                />
                <select
                  value={singleRunner.category}
                  onChange={(e) =>
                    setSingleRunner((prev) => ({ ...prev, category: e.target.value }))
                  }
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm bg-white outline-none focus:border-neutral-900"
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
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono outline-none focus:border-neutral-900"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-white text-sm font-semibold transition hover:opacity-95"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  <Plus className="w-4 h-4" />
                  Add Runner
                </button>
              </div>
            </form>

            {/* Runners Table */}
            <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold text-sm text-neutral-900">
                  Registered Runners ({runners.length})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={runnerSearch}
                    onChange={(e) => setRunnerSearch(e.target.value)}
                    placeholder="Search bib, name, WhatsApp..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-neutral-900"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="py-3 px-4">Bib</th>
                      <th className="py-3 px-4">Full Name</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">WhatsApp</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredRunners.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-neutral-400 text-xs">
                          No runners added yet. Use the 3K / 6K boxes or Single Runner form above.
                        </td>
                      </tr>
                    ) : (
                      filteredRunners.map((r) => (
                        <tr key={r.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-4 font-mono font-semibold text-neutral-800">
                            #{r.bib_number}
                          </td>
                          <td className="py-2.5 px-4 text-neutral-900">{r.full_name}</td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase text-white`}
                              style={{
                                backgroundColor:
                                  r.category === '6k' ? '#EA580C' : brand.brand_color_hex,
                              }}
                            >
                              {r.category}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-xs text-neutral-600">
                            {r.whatsapp_number}{' '}
                            <span className="text-neutral-400">(last4: {r.whatsapp_last4})</span>
                          </td>
                          <td className="py-2.5 px-4 text-right space-x-1">
                            <button
                              type="button"
                              onClick={() => setEditingRunner({ ...r })}
                              className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900"
                              title="Edit"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRunner(r)}
                              className="p-1.5 rounded-lg hover:bg-red-50 text-neutral-400 hover:text-red-600"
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

            {/* Edit Runner Modal */}
            {editingRunner && (
              <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-base">Edit Runner</h3>
                    <button
                      type="button"
                      onClick={() => setEditingRunner(null)}
                      className="p-1 rounded-lg hover:bg-neutral-100"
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
                      placeholder="Bib Number"
                      className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono"
                    />
                    <input
                      type="text"
                      value={editingRunner.full_name}
                      onChange={(e) =>
                        setEditingRunner((p) => ({ ...p, full_name: e.target.value }))
                      }
                      placeholder="Full Name"
                      className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm"
                    />
                    <select
                      value={editingRunner.category}
                      onChange={(e) =>
                        setEditingRunner((p) => ({ ...p, category: e.target.value }))
                      }
                      className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm bg-white"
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
                      className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingRunner(null)}
                      className="px-4 py-2 rounded-xl border border-neutral-200 text-sm font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRunnerEdit}
                      className="px-4 py-2 rounded-xl text-white text-sm font-semibold"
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
              className="bg-white border border-neutral-200 rounded-2xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Volunteer Name / Label
                </label>
                <input
                  type="text"
                  value={newCheckerName}
                  onChange={(e) => setNewCheckerName(e.target.value)}
                  placeholder="e.g., Tanvir (3K Finish Gate A)"
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-900"
                />
              </div>
              <div className="sm:w-44">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Category Link
                </label>
                <select
                  value={newCheckerCat}
                  onChange={(e) => setNewCheckerCat(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm bg-white outline-none focus:border-neutral-900"
                >
                  <option value="3k">3 KM Link</option>
                  <option value="6k">6 KM Link</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-sm font-semibold transition hover:opacity-95 shrink-0"
                style={{ backgroundColor: brand.brand_color_hex }}
              >
                <Plus className="w-4 h-4" />
                Create Checker Link
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {checkers.length === 0 ? (
                <div className="md:col-span-2 bg-white border border-neutral-200 rounded-2xl p-10 text-center text-sm text-neutral-400">
                  No checkers created yet. Create separate links for your 3K and 6K volunteers above.
                </div>
              ) : (
                checkers.map((c) => {
                  const url = getCheckerUrl(c);
                  const catColor = c.category === '6k' ? '#EA580C' : brand.brand_color_hex;
                  return (
                    <div
                      key={c.id}
                      className={`bg-white border rounded-2xl p-5 space-y-3 transition ${
                        c.is_active ? 'border-neutral-200' : 'border-neutral-200 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold uppercase text-white"
                              style={{ backgroundColor: catColor }}
                            >
                              {c.category}
                            </span>
                            <span
                              className={`text-[11px] font-medium ${
                                c.is_active ? 'text-emerald-600' : 'text-neutral-400'
                              }`}
                            >
                              {c.is_active ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <h3 className="font-semibold text-neutral-900">{c.name}</h3>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleChecker(c)}
                            className="px-2.5 py-1 rounded-lg border border-neutral-200 text-xs font-medium hover:bg-neutral-50"
                          >
                            {c.is_active ? 'Turn Off' : 'Turn On'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChecker(c)}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-neutral-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 bg-neutral-50 border border-neutral-200 rounded-xl px-3 py-2">
                        <span className="text-[11px] font-mono text-neutral-600 truncate flex-1">
                          {url}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCheckerLink(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-xs font-medium hover:bg-neutral-100 shrink-0"
                        >
                          {copiedId === c.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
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
                        className="inline-block text-xs font-medium underline underline-offset-2 text-neutral-600 hover:text-neutral-900"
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
            {/* Manual Finish Log Entry */}
            <form
              onSubmit={handleAddManualLog}
              className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-3"
            >
              <h3 className="font-semibold text-sm text-neutral-900">
                Add Manual Finish Time (Elapsed Minutes)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <input
                  type="text"
                  value={manualLog.bib_number}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, bib_number: e.target.value }))
                  }
                  placeholder="Bib #"
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono outline-none focus:border-neutral-900"
                />
                <select
                  value={manualLog.category}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, category: e.target.value }))
                  }
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm bg-white"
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
                  placeholder="Minutes (e.g. 24)"
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={manualLog.elapsedSeconds}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, elapsedSeconds: e.target.value }))
                  }
                  placeholder="Seconds (e.g. 15)"
                  className="rounded-xl border border-neutral-200 px-3 py-2 text-sm font-mono"
                />
                <button
                  type="submit"
                  className="col-span-2 sm:col-span-1 rounded-xl text-white text-sm font-semibold py-2 px-4 transition hover:opacity-95"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  Add Log
                </button>
              </div>
            </form>

            {/* Raw Logs Table */}
            <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {['all', '3k', '6k'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setLogFilterCat(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition ${
                        logFilterCat === cat
                          ? 'bg-neutral-900 text-white'
                          : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                  <span className="text-xs text-neutral-400 ml-2">
                    {filteredLogs.length} entries
                  </span>
                </div>

                <div className="relative w-full sm:w-60">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Filter by bib or name..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-neutral-200 text-sm outline-none focus:border-neutral-900"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="py-3 px-4">Bib</th>
                      <th className="py-3 px-4">Runner Name</th>
                      <th className="py-3 px-4">Cat</th>
                      <th className="py-3 px-4">Finish Time (min)</th>
                      <th className="py-3 px-4">Checker</th>
                      <th className="py-3 px-4">Clock (audit)</th>
                      <th className="py-3 px-4 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-xs text-neutral-400">
                          No finish logs yet. Entries appear here live as checkers tap Enter.
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((l) => {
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
                          <tr key={l.id} className="hover:bg-neutral-50/70">
                            <td className="py-2.5 px-4 font-mono font-semibold text-neutral-900">
                              #{l.bib_number}
                              {isDup && (
                                <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-sans">
                                  Dup
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              {runner ? (
                                runner.full_name
                              ) : (
                                <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                                  Unmatched Bib
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 uppercase text-xs font-bold text-neutral-600">
                              {l.category}
                            </td>
                            <td
                              className="py-2.5 px-4 font-mono font-semibold"
                              style={{ color: brand.brand_color_hex }}
                            >
                              {elapsed !== null
                                ? formatElapsedTime(elapsed, timeFormat)
                                : 'No start time'}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-neutral-600">
                              {l.checker_id ? checkerById[l.checker_id]?.name || 'Checker' : 'Admin'}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-xs text-neutral-400">
                              {formatAdminClock(l.finish_timestamp)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteLog(l.id)}
                                className="p-1.5 rounded-lg hover:bg-red-50 text-neutral-400 hover:text-red-600"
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
        {/* TAB 5: CERTIFICATE DESIGNER (Canva + Drag-and-Drop + Hex Colors) */}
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
        {/* TAB 6: GLOBAL BRANDING & THEME (Hex Colors, Logo, Header Text)   */}
        {/* ================================================================ */}
        {activeTab === 'branding' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveBranding}
              className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-5"
            >
              <div>
                <h2 className="text-lg font-bold text-neutral-900">
                  Global Branding &amp; Theme
                </h2>
                <p className="text-xs text-neutral-500 mt-1">
                  Changes apply immediately across <strong>all pages</strong> (Home, Live Results,
                  Certificate Portal, Checker, and Admin).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">
                  Main Header Text
                </label>
                <input
                  type="text"
                  value={brandForm.header_text}
                  onChange={(e) =>
                    setBrandForm((p) => ({ ...p, header_text: e.target.value }))
                  }
                  placeholder="Duronto Pothchola 2027"
                  className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm outline-none focus:border-neutral-900"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-neutral-600">
                  Site Logo (PNG / JPG / SVG)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {brandForm.logo_url ? (
                    <img
                      src={brandForm.logo_url}
                      alt="Logo preview"
                      className="h-12 w-12 rounded-xl object-contain border border-neutral-200 bg-neutral-50"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 flex items-center justify-center text-[10px] text-neutral-400">
                      No Logo
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-medium cursor-pointer transition">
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
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <HexColorInput
                  label="Main Color (Hex Code)"
                  value={brandForm.main_color_hex}
                  onChange={(hex) =>
                    setBrandForm((p) => ({ ...p, main_color_hex: hex }))
                  }
                  helpText="Used for headings, dark buttons & active nav."
                />

                <HexColorInput
                  label="Brand / Accent Color (Hex Code)"
                  value={brandForm.brand_color_hex}
                  onChange={(hex) =>
                    setBrandForm((p) => ({ ...p, brand_color_hex: hex }))
                  }
                  helpText="Used for highlights, times & primary CTAs."
                />
              </div>

              <button
                type="submit"
                disabled={savingBrand}
                className="w-full py-3 rounded-xl text-white text-sm font-semibold shadow-sm transition hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: brandForm.brand_color_hex }}
              >
                {savingBrand ? 'Saving...' : 'Save Branding for All Pages'}
              </button>
            </form>

            {/* Live Mini Preview */}
            <div className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-4 h-fit">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Live Header &amp; Theme Preview
              </p>

              <div className="rounded-xl border border-neutral-200 overflow-hidden bg-neutral-50">
                <div className="h-14 bg-white border-b border-neutral-200 px-4 flex items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {brandForm.logo_url ? (
                      <img
                        src={brandForm.logo_url}
                        alt="Preview logo"
                        className="h-8 w-8 rounded-lg object-contain border border-neutral-200"
                      />
                    ) : (
                      <div
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-white text-xs font-bold"
                        style={{ backgroundColor: brandForm.brand_color_hex }}
                      >
                        {(brandForm.header_text || 'M').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <span
                      className="font-semibold text-sm truncate"
                      style={{ color: brandForm.main_color_hex }}
                    >
                      {brandForm.header_text || 'Duronto Pothchola 2027'}
                    </span>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium text-white"
                    style={{ backgroundColor: brandForm.main_color_hex }}
                  >
                    Results
                  </span>
                </div>

                <div className="p-6 text-center space-y-3">
                  <h3
                    className="text-xl font-bold"
                    style={{ color: brandForm.main_color_hex }}
                  >
                    {brandForm.header_text || 'Duronto Pothchola 2027'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Sample Runner · Bib #1024 ·{' '}
                    <span
                      className="font-mono font-semibold"
                      style={{ color: brandForm.brand_color_hex }}
                    >
                      24:15 min
                    </span>
                  </p>
                  <span
                    className="inline-block px-4 py-2 rounded-lg text-white text-xs font-semibold"
                    style={{ backgroundColor: brandForm.brand_color_hex }}
                  >
                    Download Certificate
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-mono text-neutral-500 pt-1">
                <span>Main: {brandForm.main_color_hex}</span>
                <span>Brand: {brandForm.brand_color_hex}</span>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
