import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LogOut,
  Play,
  Square,
  Save,
  Trash2,
  Copy,
  Check,
  Upload,
  Download,
  Plus,
  Search,
  Edit3,
  X,
  RotateCcw,
  RefreshCw,
  Lock,
  Unlock,
} from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import HexColorInput from '../components/HexColorInput';
import CertDesigner from '../components/CertDesigner';
import MessagesTab from '../components/MessagesTab';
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
  generateSixDigitCode,
  csvEscape,
  downloadTextFile,
  isValidHex,
} from '../lib/timeUtils';

const TABS = [
  { id: 'timers', label: 'Timers' },
  { id: 'runners', label: 'Runners' },
  { id: 'messages', label: 'Messages' },
  { id: 'checkers', label: 'Checkers' },
  { id: 'logs', label: 'Finish logs' },
  { id: 'certificate', label: 'Certificate' },
  { id: 'branding', label: 'Branding' },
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
    const cols = line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));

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
  const [messageSettings, setMessageSettings] = useState({
    template_text: '',
    scheduled_at: null,
    target_category: 'all',
    send_requested: false,
    stop_requested: false,
    test_phone: null,
    sender_status: 'offline',
    sender_qr: null,
    sender_phone: null,
    sender_name: null,
    sender_log: null,
    sender_heartbeat_at: null,
  });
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
    logo_height_px: 52,
    poster_url: '',
    about_text: '',
    main_color_hex: '#0E473A',
    brand_color_hex: '#0E473A',
  });
  const [savingBrand, setSavingBrand] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);

  // Start new marathon (full event reset) modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetOptions, setResetOptions] = useState({
    clearRunners: true,
    clearCheckers: true,
    clearPosterAndAbout: false,
  });
  const [resettingEvent, setResettingEvent] = useState(false);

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
    const [racesRes, runnersRes, checkersRes, logsRes, certRes, siteRes, msgRes] = await Promise.all([
      supabase.from('races').select('*').order('id'),
      supabase.from('runners').select('*').order('bib_number'),
      supabase.from('checkers').select('*').order('created_at', { ascending: false }),
      supabase.from('finish_logs').select('*').order('finish_timestamp', { ascending: false }),
      supabase.from('certificate_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('site_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('message_settings').select('*').eq('id', 1).maybeSingle(),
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
    if (!msgRes.error && msgRes.data) {
      setMessageSettings(msgRes.data);
    }
    if (siteRes.data) {
      setBrandForm({
        header_text: siteRes.data.header_text || 'Duronto Pothchola 2027',
        logo_url: siteRes.data.logo_url || '',
        logo_height_px: Math.min(160, Math.max(28, Number(siteRes.data.logo_height_px) || 52)),
        poster_url: siteRes.data.poster_url || '',
        about_text: siteRes.data.about_text || '',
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_settings' }, (payload) => {
        if (payload.new) setMessageSettings(payload.new);
      })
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

  // Race Timer actions
  const handleStartNow = async (raceId) => {
    const existing = raceMap[raceId];
    if (existing?.end_time) {
      const ok = window.confirm(
        `Restart the ${raceId.toUpperCase()} clock? Existing runners and finish logs stay saved.`
      );
      if (!ok) return;
    }
    const iso = new Date().toISOString();
    const { error } = await supabase
      .from('races')
      .update({ start_time: iso, end_time: null })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} started.`);
    loadAll();
  };

  const handleEndRace = async (race) => {
    const ok = window.confirm(
      `End the ${race.name}? Results will freeze for everyone and checkers will stop logging new taps.`
    );
    if (!ok) return;

    const { error } = await supabase
      .from('races')
      .update({ end_time: new Date().toISOString() })
      .eq('id', race.id);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${race.id.toUpperCase()} ended. Results locked.`);
    loadAll();
  };

  const handleReopenRace = async (race) => {
    const ok = window.confirm(`Reopen the ${race.name}? Checkers will be able to log finishes again.`);
    if (!ok) return;
    const { error } = await supabase
      .from('races')
      .update({ end_time: null })
      .eq('id', race.id);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${race.id.toUpperCase()} reopened.`);
    loadAll();
  };

  const handleSaveStartTime = async (raceId) => {
    const iso = fromDateTimeLocalInput(startInputs[raceId]);
    if (!iso) return showToast('Enter a valid date and time.');
    const { error } = await supabase
      .from('races')
      .update({ start_time: iso })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} start time updated.`);
    loadAll();
  };

  const handleResetStartTime = async (raceId) => {
    if (!window.confirm(`Clear the ${raceId.toUpperCase()} clock? Runners and logs stay saved.`)) {
      return;
    }
    const { error } = await supabase
      .from('races')
      .update({ start_time: null, end_time: null })
      .eq('id', raceId);
    if (error) return showToast(`Error: ${error.message}`);
    showToast(`${raceId.toUpperCase()} clock cleared.`);
    loadAll();
  };

  // Runners actions
  const handleBulkImport = async (category) => {
    const raw = category === '3k' ? bulk3k : bulk6k;
    const rows = parseCategoryRows(raw, category);
    if (rows.length === 0) {
      return showToast(`No valid rows found for ${category.toUpperCase()}.`);
    }

    // Preserve existing unique codes on upsert; generate unique 6-digit codes for new runners
    const existingCodes = new Set(runners.map((r) => r.cert_code).filter(Boolean));
    const enriched = rows.map((row) => {
      const existing = runnerByBib[row.bib_number];
      if (existing?.cert_code) {
        return { ...row, cert_code: existing.cert_code };
      }
      const nextCode = generateSixDigitCode(existingCodes);
      existingCodes.add(nextCode);
      return { ...row, cert_code: nextCode };
    });

    setImportingCat(category);
    const { error } = await supabase
      .from('runners')
      .upsert(enriched, { onConflict: 'bib_number' });
    setImportingCat('');

    if (error) {
      if (/cert_code|msg_status/.test(error.message || '')) {
        return showToast('Run the unique code SQL snippet in Supabase SQL Editor first.');
      }
      return showToast(`Import failed: ${error.message}`);
    }
    if (category === '3k') setBulk3k('');
    else setBulk6k('');
    showToast(`Imported ${enriched.length} runners to ${category.toUpperCase()}.`);
    loadAll();
  };

  const handleCsvFileUpload = (category, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      if (category === '3k') setBulk3k(content);
      else setBulk6k(content);
      showToast(`Loaded ${file.name}. Click Import to save.`);
    };
    reader.readAsText(file);
  };

  const handleDownloadSampleCsv = (category) => {
    const sample =
      category === '3k'
        ? `bib_number,full_name,whatsapp_number\n101,Sample Runner One,01700000001\n1024,Sample Runner Two,01800000002\n00542,Sample Runner Three,01900000003\n`
        : `bib_number,full_name,whatsapp_number\n201,Sample Runner Four,01700000004\n2048,Sample Runner Five,01600000005\n10005,Sample Runner Six,01500000006\n`;
    downloadTextFile(`sample-${category}-runners.csv`, sample);
  };

  const handleAddSingleRunner = async (e) => {
    e.preventDefault();
    const bib = singleRunner.bib_number.trim();
    const name = singleRunner.full_name.trim();
    const wa = singleRunner.whatsapp_number.trim();

    if (!bib || !name || !wa) {
      return showToast('Fill in bib number, full name, and WhatsApp number.');
    }

    const existingCodes = new Set(runners.map((r) => r.cert_code).filter(Boolean));
    const existingRunner = runnerByBib[bib];
    const certCode = existingRunner?.cert_code || generateSixDigitCode(existingCodes);

    const { error } = await supabase.from('runners').upsert(
      {
        bib_number: bib,
        full_name: name,
        category: singleRunner.category,
        whatsapp_number: wa,
        cert_code: certCode,
      },
      { onConflict: 'bib_number' }
    );

    if (error) {
      if (/cert_code|msg_status/.test(error.message || '')) {
        return showToast('Run the unique code SQL snippet in Supabase SQL Editor first.');
      }
      return showToast(`Save failed: ${error.message}`);
    }
    setSingleRunner({
      bib_number: '',
      full_name: '',
      category: singleRunner.category,
      whatsapp_number: '',
    });
    showToast(`Saved #${bib} (${name}) · code ${certCode}.`);
    loadAll();
  };

  const handleSaveRunnerEdit = async () => {
    if (!editingRunner) return;
    const payload = {
      bib_number: editingRunner.bib_number.trim(),
      full_name: editingRunner.full_name.trim(),
      category: editingRunner.category,
      whatsapp_number: editingRunner.whatsapp_number.trim(),
    };
    if (editingRunner.cert_code && editingRunner.cert_code.trim()) {
      payload.cert_code = editingRunner.cert_code.replace(/\D/g, '').slice(0, 6);
    }
    if (editingRunner.msg_status) {
      payload.msg_status = editingRunner.msg_status;
      payload.msg_sent_at =
        editingRunner.msg_status === 'sent'
          ? editingRunner.msg_sent_at || new Date().toISOString()
          : null;
    }
    const { error } = await supabase
      .from('runners')
      .update(payload)
      .eq('id', editingRunner.id);
    if (error) return showToast(`Update failed: ${error.message}`);
    setEditingRunner(null);
    showToast('Runner updated.');
    loadAll();
  };

  const handleRegenerateCode = async (runner) => {
    const existingCodes = new Set(runners.map((r) => r.cert_code).filter(Boolean));
    const newCode = generateSixDigitCode(existingCodes);
    const { error } = await supabase
      .from('runners')
      .update({ cert_code: newCode })
      .eq('id', runner.id);
    if (error) return showToast(`Could not update code: ${error.message}`);
    showToast(`New code for #${runner.bib_number}: ${newCode}`);
    loadAll();
  };

  const handleUpdateRunnerMsgStatus = async (runnerId, status) => {
    const patch = {
      msg_status: status,
      msg_sent_at: status === 'sent' ? new Date().toISOString() : null,
    };
    const { error } = await supabase
      .from('runners')
      .update(patch)
      .eq('id', runnerId);
    if (error) {
      if (/msg_status/.test(error.message || '')) {
        return showToast('Run the unique code SQL snippet in Supabase SQL Editor first.');
      }
      return showToast(`Status update failed: ${error.message}`);
    }
    setRunners((prev) =>
      prev.map((r) => (r.id === runnerId ? { ...r, ...patch } : r))
    );
  };

  const handleBulkResetMsgStatus = async () => {
    if (
      !window.confirm(
        'Reset ALL runners message status back to "Not sent"? (Your unique 6-digit codes stay the same.)'
      )
    ) {
      return;
    }
    const { error } = await supabase
      .from('runners')
      .update({ msg_status: 'not_sent', msg_sent_at: null })
      .not('id', 'is', null);
    if (error) return showToast(`Reset failed: ${error.message}`);
    showToast('All message statuses reset to Not sent.');
    loadAll();
  };

  const handleSaveMessageSettings = async (payload) => {
    const { data, error } = await supabase
      .from('message_settings')
      .upsert({ id: 1, ...payload })
      .select()
      .maybeSingle();
    if (error) {
      if (/message_settings|target_category|send_requested|sender_/.test(error.message || '')) {
        showToast('Run the WhatsApp sender SQL snippet in Supabase SQL Editor first.');
        return;
      }
      showToast(`Save failed: ${error.message}`);
      return;
    }
    if (data) setMessageSettings(data);
    else setMessageSettings((prev) => ({ ...prev, ...payload }));
    if (payload.send_requested) showToast('Batch queued — sender starting...');
    else if (payload.test_phone) showToast('Test message queued...');
    else showToast('Message settings saved.');
  };

  const handlePatchMessageSettings = async (patch) => {
    const { data, error } = await supabase
      .from('message_settings')
      .update(patch)
      .eq('id', 1)
      .select()
      .maybeSingle();
    if (error) return showToast(`Error: ${error.message}`);
    if (data) setMessageSettings(data);
    if (patch.stop_requested) showToast('Stop signal sent — pausing after current message.');
  };

  const handleCopyText = async (text, msg = 'Copied.') => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch {
      showToast('Could not copy automatically.');
    }
  };

  const handleDeleteRunner = async (runner) => {
    if (!window.confirm(`Delete #${runner.bib_number} (${runner.full_name})?`)) return;
    const { error } = await supabase.from('runners').delete().eq('id', runner.id);
    if (error) return showToast(`Delete failed: ${error.message}`);
    showToast(`Deleted #${runner.bib_number}.`);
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
      'Unique Code',
      'Message Status',
    ].join(',');

    const body = (resultsData || []).map((r) => {
      const rn = runnerByBib[r.bib_number];
      return [
        csvEscape(r.category.toUpperCase()),
        csvEscape(r.rank ?? ''),
        csvEscape(r.bib_number),
        csvEscape(r.full_name),
        csvEscape(formatElapsedTime(r.elapsed_seconds, format)),
        csvEscape(r.elapsed_seconds !== null ? Math.round(Number(r.elapsed_seconds)) : ''),
        csvEscape(formatPace(r.pace_sec_per_km)),
        csvEscape(rn?.whatsapp_number || ''),
        csvEscape(rn?.cert_code || ''),
        csvEscape(rn?.msg_status || 'not_sent'),
      ].join(',');
    });

    downloadTextFile(
      `duronto-pothchola-2027-results-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...body].join('\n')
    );
    showToast('CSV exported.');
  };

  // Checkers actions (universal — category is auto-matched from each runner's BIB)
  const handleAddChecker = async (e) => {
    e.preventDefault();
    const name = newCheckerName.trim();
    if (!name) return showToast('Enter a volunteer name.');
    const token = generateToken(10);
    const { error } = await supabase.from('checkers').insert({
      name,
      category: 'all',
      token,
      is_active: true,
    });
    if (error) {
      if (/checkers_category_check/.test(error.message || '')) {
        return showToast(
          'Run the updated checkers SQL snippet in Supabase SQL Editor first.'
        );
      }
      return showToast(`Error: ${error.message}`);
    }
    setNewCheckerName('');
    showToast(`Added ${name}.`);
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
    if (!window.confirm(`Delete "${checker.name}"? Their link will stop working.`)) return;
    const { error } = await supabase.from('checkers').delete().eq('id', checker.id);
    if (error) return showToast(`Error: ${error.message}`);
    loadAll();
  };

  const getCheckerUrl = (checker) =>
    `${window.location.origin}/checker?token=${checker.token}`;

  const handleCopyCheckerLink = async (checker) => {
    const url = getCheckerUrl(checker);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(checker.id);
      setTimeout(() => setCopiedId(''), 2000);
      showToast('Link copied.');
    } catch {
      showToast(url);
    }
  };

  // Finish logs actions
  const handleDeleteLog = async (log) => {
    if (!window.confirm(`Delete finish log for bib #${log.bib_number} (${log.category.toUpperCase()})?`)) {
      return;
    }
    const { error } = await supabase.from('finish_logs').delete().eq('id', log.id);
    if (error) return showToast(`Delete failed: ${error.message}`);
    showToast('Log deleted.');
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
    showToast(`Added finish for #${bib}.`);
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
    showToast('Certificate layout saved.');
    loadAll();
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadAssetToStorage(file, 'branding');
      setBrandForm((prev) => ({ ...prev, logo_url: url }));
      showToast('Logo uploaded. Click Save branding.');
    } catch (err) {
      showToast(`Logo upload failed: ${err.message}`);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handlePosterUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    try {
      const url = await uploadAssetToStorage(file, 'branding');
      setBrandForm((prev) => ({ ...prev, poster_url: url }));
      showToast('Poster uploaded. Click Save branding.');
    } catch (err) {
      showToast(`Poster upload failed: ${err.message}`);
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleResetWholeMarathon = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setResettingEvent(true);
    try {
      // 1. Always erase all finish logs
      const { error: logsErr } = await supabase
        .from('finish_logs')
        .delete()
        .not('id', 'is', null);
      if (logsErr) throw logsErr;

      // 2. Always reset both 3K and 6K race start & end clocks
      const { error: racesErr } = await supabase
        .from('races')
        .update({ start_time: null, end_time: null })
        .in('id', ['3k', '6k']);
      if (racesErr) throw racesErr;

      // 3. Optionally erase all runners
      if (resetOptions.clearRunners) {
        const { error: runnersErr } = await supabase
          .from('runners')
          .delete()
          .not('id', 'is', null);
        if (runnersErr) throw runnersErr;
      }

      // 4. Optionally erase all volunteer checker links
      if (resetOptions.clearCheckers) {
        const { error: checkersErr } = await supabase
          .from('checkers')
          .delete()
          .not('id', 'is', null);
        if (checkersErr) throw checkersErr;
      }

      // 5. Optionally clear poster & About text
      if (resetOptions.clearPosterAndAbout) {
        const { error: siteErr } = await supabase
          .from('site_settings')
          .update({ poster_url: null, about_text: null })
          .eq('id', 1);
        if (siteErr && !/poster_url|about_text/.test(siteErr.message || '')) {
          throw siteErr;
        }
        await refreshBrand();
      }

      setShowResetModal(false);
      setResetConfirmText('');
      setStartInputs({ '3k': '', '6k': '' });
      await loadAll();
      showToast('Marathon cleared — ready to start fresh!');
    } catch (err) {
      showToast(`Reset failed: ${err.message}`);
    } finally {
      setResettingEvent(false);
    }
  };

  const handleSaveBranding = async (e) => {
    e.preventDefault();
    if (!isValidHex(brandForm.main_color_hex) || !isValidHex(brandForm.brand_color_hex)) {
      return showToast('Enter valid 6-digit hex codes.');
    }
    setSavingBrand(true);
    const payload = {
      id: 1,
      header_text: brandForm.header_text.trim() || 'Duronto Pothchola 2027',
      logo_url: brandForm.logo_url || null,
      logo_height_px: Math.min(160, Math.max(28, Math.round(Number(brandForm.logo_height_px) || 52))),
      poster_url: brandForm.poster_url || null,
      about_text: brandForm.about_text || null,
      main_color_hex: brandForm.main_color_hex.toUpperCase(),
      brand_color_hex: brandForm.brand_color_hex.toUpperCase(),
    };
    const { error } = await supabase.from('site_settings').upsert(payload);
    setSavingBrand(false);
    if (error) {
      if (/logo_height_px|poster_url|about_text/.test(error.message || '')) {
        return showToast(
          'Missing new site_settings columns. Run the ALTER TABLE snippet in Supabase SQL Editor.'
        );
      }
      return showToast(`Save failed: ${error.message}`);
    }
    await refreshBrand();
    showToast('Branding saved.');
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
      <div className="min-h-screen bg-paper flex items-center justify-center text-sm text-muted">
        Loading...
      </div>
    );
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <SiteHeader compact />
        <main className="max-w-md mx-auto px-4 py-16 text-center space-y-2">
          <h1 className="font-display text-xl font-bold text-ink">Database not connected</h1>
          <p className="text-sm text-muted">
            Add your Supabase URL and publishable key to <code className="font-mono">.env</code>.
          </p>
        </main>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-paper flex flex-col">
        <SiteHeader compact />
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <form
            onSubmit={handleSignIn}
            className="w-full max-w-sm bg-white border border-rule rounded-xl p-6 sm:p-7 space-y-4"
          >
            <div>
              <h1 className="font-display text-2xl font-bold text-ink">Admin sign in</h1>
              <p className="text-sm text-muted mt-1">
                Sign in with your Supabase Auth email and password.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-ink"
              />
            </div>

            {authError && (
              <p className="text-sm text-signal bg-red-50/50 border border-signal/35 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="w-full py-2.5 rounded-lg text-white text-sm font-semibold transition disabled:opacity-50"
              style={{ backgroundColor: brand.main_color_hex }}
            >
              {signingIn ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </main>
      </div>
    );
  }

  const timeFormat = certSettings?.time_format || 'mm:ss_min';

  return (
    <div className="min-h-screen bg-paper flex flex-col">
      <SiteHeader compact />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-ink text-white text-sm font-medium px-4 py-2.5 rounded-lg shadow-md max-w-sm">
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">Admin</h1>
            <p className="text-xs text-muted mt-0.5">{session.user?.email}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportResultsCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rule bg-white hover:bg-paper text-sm font-medium text-ink transition"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rule bg-white hover:bg-paper text-sm font-medium text-muted hover:text-ink transition"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>

        {/* Clean underline tabs (no icon clutter) */}
        <div className="flex overflow-x-auto gap-6 border-b border-rule">
          {TABS.map(({ id, label }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`pb-3 text-sm font-medium whitespace-nowrap border-b-2 transition ${
                  active
                    ? 'text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
                style={
                  active
                    ? { borderColor: brand.main_color_hex, color: brand.main_color_hex }
                    : undefined
                }
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* ================================================================ */}
        {/* TAB 1: TIMERS                                                    */}
        {/* ================================================================ */}
        {activeTab === 'timers' && (
          <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                  className="bg-white border border-rule rounded-xl p-6 space-y-5"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h2 className="font-display text-xl font-bold text-ink">
                          {race.id.toUpperCase()} Run
                        </h2>
                        {isLive ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-signal">
                            <span className="w-1.5 h-1.5 rounded-full bg-signal animate-soft-pulse" />
                            Live
                          </span>
                        ) : isEnded ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-forest bg-mint-wash px-2 py-0.5 rounded-full">
                            <Lock className="w-3 h-3" />
                            Ended
                          </span>
                        ) : (
                          <span className="text-xs text-muted">Not started</span>
                        )}
                      </div>
                      <p className="text-xs text-muted tabular">
                        {runnerCount} registered, {finisherCount} finished
                      </p>
                    </div>

                    <p
                      className={`text-2xl font-bold font-mono tabular ${
                        isLive ? 'text-signal' : 'text-ink'
                      }`}
                    >
                      {elapsed !== null ? formatElapsedTime(elapsed, 'mm:ss_min') : '—'}
                    </p>
                  </div>

                  {isEnded && (
                    <p className="text-xs text-muted">
                      Ended {formatOfficialDate(race.end_time)}. All runners and results stay saved.
                    </p>
                  )}

                  {/* Primary action */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {!race.start_time && (
                      <button
                        type="button"
                        onClick={() => handleStartNow(race.id)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold transition hover:opacity-95"
                        style={{ backgroundColor: brand.main_color_hex }}
                      >
                        <Play className="w-4 h-4" />
                        Start race
                      </button>
                    )}

                    {isLive && (
                      <button
                        type="button"
                        onClick={() => handleEndRace(race)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-signal text-white text-sm font-semibold transition hover:opacity-95"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        End race
                      </button>
                    )}

                    {isEnded && (
                      <button
                        type="button"
                        onClick={() => handleReopenRace(race)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-rule bg-white hover:bg-paper text-ink text-sm font-medium transition"
                      >
                        <Unlock className="w-4 h-4" />
                        Reopen race
                      </button>
                    )}
                  </div>

                  {/* Edit start time */}
                  <div className="pt-4 border-t border-rule space-y-2">
                    <label className="block text-xs font-medium text-muted">
                      Start time (edit if race started earlier)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="datetime-local"
                        step="1"
                        value={startInputs[race.id] || ''}
                        onChange={(e) =>
                          setStartInputs((prev) => ({ ...prev, [race.id]: e.target.value }))
                        }
                        className="flex-1 rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveStartTime(race.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-sm font-medium shrink-0"
                        style={{ backgroundColor: brand.main_color_hex }}
                      >
                        <Save className="w-4 h-4" />
                        Save
                      </button>
                    </div>
                  </div>

                  {/* Separated destructive actions */}
                  {race.start_time && (
                    <div className="pt-3 border-t border-rule/70 flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={() => handleStartNow(race.id)}
                        className="text-muted hover:text-ink underline underline-offset-2"
                      >
                        Restart clock
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetStartTime(race.id)}
                        className="inline-flex items-center gap-1 text-muted hover:text-signal"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Clear clock
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Start New Marathon / Erase All Data Card */}
          <div className="bg-white border border-signal/30 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-ink">
                Start a new marathon
              </h3>
              <p className="text-sm text-muted">
                Erase finish logs, reset 3K &amp; 6K clocks, and optionally clear{' '}
                <span className="tabular">{runners.length}</span> runners and{' '}
                <span className="tabular">{checkers.length}</span> checker links to start completely empty.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setResetConfirmText('');
                setShowResetModal(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-signal/40 bg-red-50 hover:bg-signal text-signal hover:text-white text-sm font-semibold transition shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Erase &amp; start new
            </button>
          </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: RUNNERS                                                   */}
        {/* ================================================================ */}
        {activeTab === 'runners' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {['3k', '6k'].map((cat) => {
                const value = cat === '3k' ? bulk3k : bulk6k;
                const setValue = cat === '3k' ? setBulk3k : setBulk6k;
                const previewCount = parseCategoryRows(value, cat).length;

                return (
                  <div
                    key={cat}
                    className="bg-white border border-rule rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-ink">
                        {cat.toUpperCase()} runners
                      </h3>
                      <button
                        type="button"
                        onClick={() => handleDownloadSampleCsv(cat)}
                        className="text-xs text-muted hover:text-ink underline underline-offset-2"
                      >
                        Sample CSV
                      </button>
                    </div>

                    <p className="text-xs text-muted">
                      Paste rows or upload a CSV (<code className="font-mono">bib_number, full_name, whatsapp_number</code>).
                    </p>

                    <textarea
                      rows={5}
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      placeholder={
                        cat === '3k'
                          ? '101, Runner Name, 01700000001\n1024, Second Runner, 01800000002'
                          : '201, Runner Name, 01700000003\n10005, Second Runner, 01900000004'
                      }
                      className="w-full rounded-lg border border-rule px-3 py-2.5 text-xs font-mono outline-none focus:border-ink resize-y bg-paper/50"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rule bg-white hover:bg-paper text-xs font-medium cursor-pointer transition">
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
                        className="px-4 py-2 rounded-lg text-white text-xs font-semibold transition disabled:opacity-40"
                        style={{ backgroundColor: brand.main_color_hex }}
                      >
                        {importingCat === cat
                          ? 'Importing...'
                          : previewCount > 0
                            ? `Import ${previewCount} to ${cat.toUpperCase()}`
                            : `Import to ${cat.toUpperCase()}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Single runner form */}
            <form
              onSubmit={handleAddSingleRunner}
              className="bg-white border border-rule rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display font-bold text-sm text-ink">Add one runner</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  value={singleRunner.bib_number}
                  onChange={(e) =>
                    setSingleRunner((prev) => ({ ...prev, bib_number: e.target.value }))
                  }
                  placeholder="Bib number"
                  className="rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                />
                <input
                  type="text"
                  value={singleRunner.full_name}
                  onChange={(e) =>
                    setSingleRunner((prev) => ({ ...prev, full_name: e.target.value }))
                  }
                  placeholder="Full name"
                  className="rounded-lg border border-rule px-3 py-2 text-sm outline-none focus:border-ink"
                />
                <select
                  value={singleRunner.category}
                  onChange={(e) =>
                    setSingleRunner((prev) => ({ ...prev, category: e.target.value }))
                  }
                  className="rounded-lg border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
                >
                  <option value="3k">3K</option>
                  <option value="6k">6K</option>
                </select>
                <input
                  type="text"
                  value={singleRunner.whatsapp_number}
                  onChange={(e) =>
                    setSingleRunner((prev) => ({ ...prev, whatsapp_number: e.target.value }))
                  }
                  placeholder="WhatsApp number"
                  className="rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-white text-sm font-medium transition hover:opacity-95"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
            </form>

            {/* Runners table */}
            <div className="bg-white border border-rule rounded-xl overflow-hidden">
              <div className="p-4 border-b border-rule flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-ink">
                  Registered ({runners.length})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={runnerSearch}
                    onChange={(e) => setRunnerSearch(e.target.value)}
                    placeholder="Search bib, name, WhatsApp..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-rule bg-white text-sm outline-none focus:border-ink"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-paper border-b border-rule text-xs font-semibold text-muted">
                    <tr>
                      <th className="py-3 px-4">Bib</th>
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Unique code</th>
                      <th className="py-3 px-4">WhatsApp</th>
                      <th className="py-3 px-4">Message</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {filteredRunners.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-muted text-sm">
                          No runners added yet.
                        </td>
                      </tr>
                    ) : (
                      filteredRunners.map((r) => {
                        const status = r.msg_status || 'not_sent';
                        return (
                          <tr key={r.id} className="hover:bg-paper/60">
                            <td className="py-3 px-4 font-mono tabular font-medium text-ink">
                              #{r.bib_number}
                            </td>
                            <td className="py-3 px-4 text-ink">{r.full_name}</td>
                            <td className="py-3 px-4 text-xs font-semibold uppercase text-muted">
                              {r.category}
                            </td>
                            <td className="py-3 px-4">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono tabular font-semibold text-ink">
                                  {r.cert_code || '—'}
                                </span>
                                {r.cert_code && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopyText(r.cert_code, `Copied code ${r.cert_code}`)
                                    }
                                    className="p-1 text-muted hover:text-ink"
                                    title="Copy code"
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRegenerateCode(r)}
                                  className="p-1 text-muted hover:text-ink"
                                  title="Generate new 6-digit code"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono tabular text-xs text-muted">
                              {r.whatsapp_number}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={status}
                                onChange={(e) => handleUpdateRunnerMsgStatus(r.id, e.target.value)}
                                className={`rounded-md border px-2 py-1 text-xs font-medium outline-none cursor-pointer ${
                                  status === 'sent'
                                    ? 'bg-mint-wash border-forest/25 text-forest'
                                    : status === 'failed'
                                      ? 'bg-red-50 border-signal/35 text-signal'
                                      : 'bg-white border-rule text-muted'
                                }`}
                              >
                                <option value="not_sent">Not sent</option>
                                <option value="sent">Sent</option>
                                <option value="failed">Failed</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right space-x-1">
                              <button
                                type="button"
                                onClick={() => setEditingRunner({ ...r })}
                                className="p-1.5 rounded hover:bg-paper text-muted hover:text-ink"
                                title="Edit"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteRunner(r)}
                                className="p-1.5 rounded hover:bg-red-50 text-muted hover:text-signal"
                                title="Delete"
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

            {editingRunner && (
              <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
                <div className="bg-white border border-rule rounded-xl max-w-md w-full p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-rule">
                    <h3 className="font-display font-bold text-base">Edit runner</h3>
                    <button
                      type="button"
                      onClick={() => setEditingRunner(null)}
                      className="p-1 rounded hover:bg-paper"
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
                      placeholder="Bib number"
                      className="w-full rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                    />
                    <input
                      type="text"
                      value={editingRunner.full_name}
                      onChange={(e) =>
                        setEditingRunner((p) => ({ ...p, full_name: e.target.value }))
                      }
                      placeholder="Full name"
                      className="w-full rounded-lg border border-rule px-3 py-2 text-sm outline-none focus:border-ink"
                    />
                    <select
                      value={editingRunner.category}
                      onChange={(e) =>
                        setEditingRunner((p) => ({ ...p, category: e.target.value }))
                      }
                      className="w-full rounded-lg border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
                    >
                      <option value="3k">3K</option>
                      <option value="6k">6K</option>
                    </select>
                    <input
                      type="text"
                      value={editingRunner.whatsapp_number}
                      onChange={(e) =>
                        setEditingRunner((p) => ({ ...p, whatsapp_number: e.target.value }))
                      }
                      placeholder="WhatsApp number"
                      className="w-full rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={6}
                        value={editingRunner.cert_code || ''}
                        onChange={(e) =>
                          setEditingRunner((p) => ({
                            ...p,
                            cert_code: e.target.value.replace(/\D/g, '').slice(0, 6),
                          }))
                        }
                        placeholder="6-digit code"
                        className="w-full rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                      />
                      <select
                        value={editingRunner.msg_status || 'not_sent'}
                        onChange={(e) =>
                          setEditingRunner((p) => ({ ...p, msg_status: e.target.value }))
                        }
                        className="w-full rounded-lg border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
                      >
                        <option value="not_sent">Not sent</option>
                        <option value="sent">Sent</option>
                        <option value="failed">Failed</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingRunner(null)}
                      className="px-4 py-2 rounded-lg border border-rule bg-white hover:bg-paper text-sm font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRunnerEdit}
                      className="px-4 py-2 rounded-lg text-white text-sm font-medium"
                      style={{ backgroundColor: brand.main_color_hex }}
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2B: WHATSAPP MESSAGES                                        */}
        {/* ================================================================ */}
        {activeTab === 'messages' && (
          <MessagesTab
            runners={runners}
            logs={logs}
            raceMap={raceMap}
            timeFormat={timeFormat}
            brand={brand}
            messageSettings={messageSettings}
            onSaveSettings={handleSaveMessageSettings}
            onPatchSettings={handlePatchMessageSettings}
            onUpdateRunnerStatus={handleUpdateRunnerMsgStatus}
            onBulkResetStatus={handleBulkResetMsgStatus}
            onRegenerateCode={handleRegenerateCode}
            onCopy={handleCopyText}
            nowMs={nowMs}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 3: CHECKERS                                                  */}
        {/* ================================================================ */}
        {activeTab === 'checkers' && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddChecker}
              className="bg-white border border-rule rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label className="block text-xs font-medium text-muted mb-1">
                  Volunteer name
                </label>
                <input
                  type="text"
                  value={newCheckerName}
                  onChange={(e) => setNewCheckerName(e.target.value)}
                  placeholder="Tanvir (Finish Line 1)"
                  className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-sm outline-none focus:border-ink"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg text-white text-sm font-semibold transition hover:opacity-95 shrink-0"
                style={{ backgroundColor: brand.main_color_hex }}
              >
                <Plus className="w-4 h-4" />
                Create link
              </button>
            </form>

            <p className="text-xs text-muted">
              Every checker link works for <strong>both 3K and 6K runners</strong>. Each bib is automatically filed under the runner&apos;s registered category, and Save stays disabled if a bib number doesn&apos;t exist.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {checkers.length === 0 ? (
                <div className="md:col-span-2 bg-white border border-rule rounded-xl p-10 text-center text-sm text-muted">
                  No checker links yet.
                </div>
              ) : (
                checkers.map((c) => {
                  const url = getCheckerUrl(c);
                  return (
                    <div
                      key={c.id}
                      className={`bg-white border border-rule rounded-xl p-5 space-y-3 ${
                        c.is_active ? '' : 'opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 mb-0.5">
                            <span
                              className="px-2 py-0.5 rounded text-[11px] font-semibold text-white"
                              style={{ backgroundColor: brand.main_color_hex }}
                            >
                              All runners
                            </span>
                            <span className="text-xs text-muted">
                              {c.is_active ? 'Active' : 'Disabled'}
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-ink">{c.name}</h3>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleChecker(c)}
                            className="px-2.5 py-1 rounded-md border border-rule bg-white hover:bg-paper text-xs font-medium"
                          >
                            {c.is_active ? 'Turn off' : 'Turn on'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChecker(c)}
                            className="p-1.5 rounded hover:bg-red-50 text-muted hover:text-signal"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 bg-paper border border-rule rounded-lg px-3 py-2">
                        <span className="text-xs font-mono text-muted truncate flex-1">
                          {url}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCheckerLink(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-rule text-xs font-medium hover:bg-paper shrink-0"
                        >
                          {copiedId === c.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-forest" />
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
                          `${brand.header_text} — Your checker link (${c.name}):\n${url}\n\nOpen this once with internet before the race starts.`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center px-3 py-1.5 rounded-md border border-rule bg-white hover:bg-paper text-xs font-medium text-ink transition"
                      >
                        Send on WhatsApp
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: FINISH LOGS                                               */}
        {/* ================================================================ */}
        {activeTab === 'logs' && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddManualLog}
              className="bg-white border border-rule rounded-xl p-5 space-y-3"
            >
              <h3 className="font-display font-bold text-sm text-ink">
                Add manual finish time
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <input
                  type="text"
                  value={manualLog.bib_number}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, bib_number: e.target.value }))
                  }
                  placeholder="Bib number"
                  className="rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                />
                <select
                  value={manualLog.category}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, category: e.target.value }))
                  }
                  className="rounded-lg border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
                >
                  <option value="3k">3K</option>
                  <option value="6k">6K</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={manualLog.elapsedMinutes}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, elapsedMinutes: e.target.value }))
                  }
                  placeholder="Minutes"
                  className="rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                />
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={manualLog.elapsedSeconds}
                  onChange={(e) =>
                    setManualLog((p) => ({ ...p, elapsedSeconds: e.target.value }))
                  }
                  placeholder="Seconds"
                  className="rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink"
                />
                <button
                  type="submit"
                  className="col-span-2 sm:col-span-1 rounded-lg text-white text-sm font-medium py-2 px-4 transition hover:opacity-95"
                  style={{ backgroundColor: brand.main_color_hex }}
                >
                  Add
                </button>
              </div>
            </form>

            <div className="bg-white border border-rule rounded-xl overflow-hidden">
              <div className="p-4 border-b border-rule flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex border border-rule rounded-lg p-1 bg-paper">
                  {['all', '3k', '6k'].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setLogFilterCat(cat)}
                      className={`px-3 py-1 rounded-md text-xs font-semibold uppercase transition ${
                        logFilterCat === cat
                          ? 'bg-white text-ink shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <span className="text-xs text-muted whitespace-nowrap">
                    {filteredLogs.length} entries
                  </span>
                  <div className="relative flex-1 sm:w-60">
                    <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter by bib or name..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-rule bg-white text-sm outline-none focus:border-ink"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="sticky top-0 bg-paper border-b border-rule text-xs font-semibold text-muted">
                    <tr>
                      <th className="py-3 px-4">Bib</th>
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Time</th>
                      <th className="py-3 px-4">Checker</th>
                      <th className="py-3 px-4">Recorded</th>
                      <th className="py-3 px-4 text-right" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rule">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-sm text-muted">
                          No finish logs yet.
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
                          <tr key={l.id} className="hover:bg-paper/60">
                            <td className="py-3 px-4 font-mono tabular font-medium text-ink">
                              #{l.bib_number}
                              {isDup && (
                                <span className="ml-1.5 text-[11px] font-sans text-signal font-medium">
                                  duplicate
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {runner ? (
                                runner.full_name
                              ) : (
                                <span className="text-xs text-signal">Not on list</span>
                              )}
                            </td>
                            <td className="py-3 px-4 uppercase text-xs font-semibold text-muted">
                              {l.category}
                            </td>
                            <td
                              className="py-3 px-4 font-mono tabular font-semibold"
                              style={{ color: brand.main_color_hex }}
                            >
                              {elapsed !== null
                                ? formatElapsedTime(elapsed, timeFormat)
                                : 'No start time'}
                            </td>
                            <td className="py-3 px-4 text-xs text-muted">
                              {l.checker_id ? checkerById[l.checker_id]?.name || 'Checker' : 'Admin'}
                            </td>
                            <td className="py-3 px-4 font-mono tabular text-xs text-muted">
                              {formatAdminClock(l.finish_timestamp)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteLog(l)}
                                className="p-1.5 rounded hover:bg-red-50 text-muted hover:text-signal"
                                title="Delete log"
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
        {/* TAB 5: CERTIFICATE                                               */}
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
        {/* TAB 6: BRANDING (Wide logo, full-width poster, About, colors)    */}
        {/* ================================================================ */}
        {activeTab === 'branding' && (
          <form onSubmit={handleSaveBranding} className="max-w-3xl space-y-6">
            {/* Wide Logo Upload */}
            <div className="bg-white border border-rule rounded-xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Header logo</h2>
                <p className="text-xs text-muted mt-0.5">
                  Upload a wide horizontal PNG, JPG, or SVG logo. Shown in the top bar on every page instead of text.
                </p>
              </div>

              <label className="block w-full min-h-[160px] rounded-lg border-2 border-dashed border-rule bg-paper hover:bg-rule/25 transition cursor-pointer flex flex-col items-center justify-center p-6 text-center">
                {brandForm.logo_url ? (
                  <img
                    src={brandForm.logo_url}
                    alt="Logo preview"
                    className="max-w-full w-auto object-contain transition-[height] duration-150"
                    style={{ height: `${Math.min(160, Math.max(28, Number(brandForm.logo_height_px) || 52))}px` }}
                  />
                ) : (
                  <div className="space-y-1.5">
                    <Upload className="w-6 h-6 text-muted mx-auto" />
                    <p className="text-sm font-medium text-ink">
                      {uploadingLogo ? 'Uploading logo...' : 'Click to upload wide logo'}
                    </p>
                    <p className="text-xs text-muted">Recommended transparent PNG, horizontal layout</p>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  className="hidden"
                  onChange={handleLogoUpload}
                  disabled={uploadingLogo}
                />
              </label>

              {brandForm.logo_url && (
                <div className="flex items-center gap-4 text-xs">
                  <label className="font-medium text-ink underline underline-offset-2 cursor-pointer">
                    {uploadingLogo ? 'Uploading...' : 'Replace logo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      className="hidden"
                      onChange={handleLogoUpload}
                      disabled={uploadingLogo}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setBrandForm((p) => ({ ...p, logo_url: '' }))}
                    className="text-signal hover:underline"
                  >
                    Remove logo
                  </button>
                </div>
              )}

              {/* Responsive Logo Size Bar */}
              <div className="pt-4 border-t border-rule space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-ink">
                    Header logo size
                  </label>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono tabular text-muted">
                      {brandForm.logo_height_px}px
                    </span>
                    <button
                      type="button"
                      onClick={() => setBrandForm((p) => ({ ...p, logo_height_px: 52 }))}
                      className="text-xs text-muted hover:text-ink underline underline-offset-2"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted shrink-0">Small</span>
                  <input
                    type="range"
                    min={28}
                    max={160}
                    step={2}
                    value={brandForm.logo_height_px}
                    onChange={(e) =>
                      setBrandForm((p) => ({
                        ...p,
                        logo_height_px: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-forest cursor-pointer"
                  />
                  <span className="text-xs text-muted shrink-0">Big</span>
                </div>

                <div className="rounded-lg border border-rule bg-paper/60 px-4 py-3 flex items-center justify-between gap-4 overflow-hidden">
                  {brandForm.logo_url ? (
                    <img
                      src={brandForm.logo_url}
                      alt="Live header preview"
                      className="w-auto max-w-[65%] object-contain object-left transition-[height] duration-100"
                      style={{ height: `${brandForm.logo_height_px}px` }}
                    />
                  ) : (
                    <span
                      className="font-display font-bold truncate"
                      style={{
                        color: brandForm.main_color_hex,
                        fontSize: `${Math.min(34, Math.round(brandForm.logo_height_px * 0.38))}px`,
                      }}
                    >
                      {brandForm.header_text || 'Duronto Pothchola 2027'}
                    </span>
                  )}
                  <div className="flex items-center gap-4 text-xs text-muted shrink-0">
                    <span>Results</span>
                    <span>Certificate</span>
                  </div>
                </div>
                <p className="text-[11px] text-muted">
                  The top header grows and shrinks with this size automatically and scales down smoothly on narrow phones.
                </p>
              </div>
            </div>

            {/* Full-Width Home Page Poster */}
            <div className="bg-white border border-rule rounded-xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Home page poster</h2>
                <p className="text-xs text-muted mt-0.5">
                  Shown full-width at the top of the home page above the live race timers.
                </p>
              </div>

              <label className="block w-full min-h-[180px] rounded-lg border-2 border-dashed border-rule bg-paper hover:bg-rule/25 transition cursor-pointer flex flex-col items-center justify-center p-4 overflow-hidden text-center">
                {brandForm.poster_url ? (
                  <img
                    src={brandForm.poster_url}
                    alt="Poster preview"
                    className="w-full max-h-72 object-contain rounded"
                  />
                ) : (
                  <div className="space-y-1.5 py-6">
                    <Upload className="w-6 h-6 text-muted mx-auto" />
                    <p className="text-sm font-medium text-ink">
                      {uploadingPoster ? 'Uploading poster...' : 'Click to upload event poster'}
                    </p>
                    <p className="text-xs text-muted">Wide landscape PNG or JPG (e.g. 1920×720 or 16:9)</p>
                  </div>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handlePosterUpload}
                  disabled={uploadingPoster}
                />
              </label>

              {brandForm.poster_url && (
                <div className="flex items-center gap-4 text-xs">
                  <label className="font-medium text-ink underline underline-offset-2 cursor-pointer">
                    {uploadingPoster ? 'Uploading...' : 'Replace poster'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handlePosterUpload}
                      disabled={uploadingPoster}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setBrandForm((p) => ({ ...p, poster_url: '' }))}
                    className="text-signal hover:underline"
                  >
                    Remove poster
                  </button>
                </div>
              )}
            </div>

            {/* About Section Editor */}
            <div className="bg-white border border-rule rounded-xl p-6 space-y-3">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">About section</h2>
                <p className="text-xs text-muted mt-0.5">
                  Displayed at the bottom of the home page. Leave blank to hide it.
                </p>
              </div>
              <textarea
                rows={6}
                value={brandForm.about_text}
                onChange={(e) => setBrandForm((p) => ({ ...p, about_text: e.target.value }))}
                placeholder="Write about Duronto Pothchola 2027, the route, date, venue, organizers, and contact details..."
                className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-ink resize-y"
              />
            </div>

            {/* Brand Colors */}
            <div className="bg-white border border-rule rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-ink">Colors</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <HexColorInput
                  label="Main color (hex)"
                  value={brandForm.main_color_hex}
                  onChange={(hex) =>
                    setBrandForm((p) => ({ ...p, main_color_hex: hex }))
                  }
                  helpText="Headings, result card headers & active states."
                />
                <HexColorInput
                  label="Brand color (hex)"
                  value={brandForm.brand_color_hex}
                  onChange={(hex) =>
                    setBrandForm((p) => ({ ...p, brand_color_hex: hex }))
                  }
                  helpText="Primary action buttons & accents."
                />
              </div>

              <div className="pt-2 border-t border-rule/70">
                <label className="block text-xs text-muted mb-1">
                  Browser tab title (also used as logo alt text)
                </label>
                <input
                  type="text"
                  value={brandForm.header_text}
                  onChange={(e) =>
                    setBrandForm((p) => ({ ...p, header_text: e.target.value }))
                  }
                  className="w-full max-w-sm rounded-lg border border-rule px-3 py-2 text-sm outline-none focus:border-ink"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingBrand}
              className="px-6 py-3 rounded-lg text-white text-sm font-semibold transition hover:opacity-95 disabled:opacity-50"
              style={{ backgroundColor: brandForm.brand_color_hex }}
            >
              {savingBrand ? 'Saving...' : 'Save branding'}
            </button>
          </form>
        )}

        {/* Start New Marathon Confirmation Modal */}
        {showResetModal && (
          <div className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4">
            <div className="bg-white border border-rule rounded-xl max-w-md w-full p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-ink">
                    Start a new marathon
                  </h3>
                  <p className="text-xs text-muted mt-1">
                    This permanently erases the selected data from Supabase. Export a CSV backup first if you want to keep a record.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="p-1 rounded hover:bg-paper"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportResultsCsv}
                className="w-full py-2.5 rounded-lg border border-rule bg-paper hover:bg-rule/30 text-sm font-medium text-ink flex items-center justify-center gap-2 transition"
              >
                <Download className="w-4 h-4" />
                Export CSV backup first
              </button>

              <div className="space-y-2.5 text-sm border-t border-b border-rule py-4">
                <label className="flex items-start gap-2.5 text-ink">
                  <input type="checkbox" checked readOnly disabled className="mt-1" />
                  <span>
                    Clear all finish logs (<span className="font-mono tabular">{logs.length}</span>) &amp; reset 3K/6K clocks
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetOptions.clearRunners}
                    onChange={(e) =>
                      setResetOptions((p) => ({ ...p, clearRunners: e.target.checked }))
                    }
                    className="mt-1"
                  />
                  <span>
                    Clear all runners (<span className="font-mono tabular">{runners.length}</span>)
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetOptions.clearCheckers}
                    onChange={(e) =>
                      setResetOptions((p) => ({ ...p, clearCheckers: e.target.checked }))
                    }
                    className="mt-1"
                  />
                  <span>
                    Clear all volunteer checker links (<span className="font-mono tabular">{checkers.length}</span>)
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resetOptions.clearPosterAndAbout}
                    onChange={(e) =>
                      setResetOptions((p) => ({
                        ...p,
                        clearPosterAndAbout: e.target.checked,
                      }))
                    }
                    className="mt-1"
                  />
                  <span>Also clear home poster &amp; About text (keeps logo &amp; certificate template)</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-muted">
                  Type <strong className="font-mono text-ink">RESET</strong> to confirm
                </label>
                <input
                  type="text"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET"
                  className="w-full rounded-lg border border-rule px-3.5 py-2 text-sm font-mono uppercase tracking-wider outline-none focus:border-signal"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="px-4 py-2 rounded-lg border border-rule bg-white hover:bg-paper text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleResetWholeMarathon}
                  disabled={
                    resettingEvent || resetConfirmText.trim().toUpperCase() !== 'RESET'
                  }
                  className="px-4 py-2 rounded-lg bg-signal text-white text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {resettingEvent ? 'Erasing...' : 'Erase & start fresh'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
