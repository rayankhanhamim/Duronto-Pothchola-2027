import { useState, useMemo, useRef, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  Send,
  Square,
  Save,
  Copy,
  Check,
  Search,
  RotateCcw,
  Clock,
  RefreshCw,
  Smartphone,
  ExternalLink,
} from 'lucide-react';
import {
  MESSAGE_PLACEHOLDERS,
  fillMessageTemplate,
  normalizeWhatsappForWaMe,
  formatOfficialDate,
  formatCountdown,
  formatElapsedTime,
  toDateTimeLocalInput,
  fromDateTimeLocalInput,
  elapsedSecondsBetween,
} from '../lib/timeUtils';

const BIB_COLLECTION_PRESET = `Assalamu Alaikum [NAME],\n\nYour registration for [EVENT] ([CATEGORY]) is confirmed!\nBib Number: [BIB NUMBER]\nUnique Certificate Code: [UNIC CODE]\n\nPlease collect your bib before the race and keep this 6-digit code safe to download your certificate afterwards.`;

const CERT_READY_PRESET = `Hi [NAME], congratulations on finishing [EVENT] ([CATEGORY])!\n\nBib Number: [BIB NUMBER]\nFinish Time: [FINISH TIME]\nYour Unique Code: [UNIC CODE]\n\nDownload your certificate here:\n[CERTIFICATE LINK]`;

function LiveQrCanvas({ value }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!canvasRef.current || !value) return;
    QRCode.toCanvas(canvasRef.current, value, {
      width: 240,
      margin: 2,
      color: { dark: '#14221E', light: '#FFFFFF' },
    }).catch(() => {});
  }, [value]);

  return (
    <canvas
      ref={canvasRef}
      className="rounded-lg border border-rule bg-white mx-auto block"
    />
  );
}

export default function MessagesTab({
  runners,
  logs,
  raceMap,
  timeFormat,
  brand,
  messageSettings,
  onSaveSettings,
  onPatchSettings,
  onUpdateRunnerStatus,
  onBulkResetStatus,
  onRegenerateCode,
  onCopy,
  nowMs,
}) {
  const [template, setTemplate] = useState(messageSettings?.template_text || '');
  const [scheduleInput, setScheduleInput] = useState(
    toDateTimeLocalInput(messageSettings?.scheduled_at)
  );
  const [targetCategory, setTargetCategory] = useState(
    messageSettings?.target_category || 'all'
  );
  const [testPhone, setTestPhone] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const textareaRef = useRef(null);

  // Sync schedule & target category when cleared/updated by the local sender
  useEffect(() => {
    setScheduleInput(toDateTimeLocalInput(messageSettings?.scheduled_at));
  }, [messageSettings?.scheduled_at]);

  useEffect(() => {
    if (messageSettings?.target_category) {
      setTargetCategory(messageSettings.target_category);
    }
  }, [messageSettings?.target_category]);

  // Determine whether local WhatsApp sender heartbeat is alive (< 45s old)
  const senderHeartbeatMs = messageSettings?.sender_heartbeat_at
    ? new Date(messageSettings.sender_heartbeat_at).getTime()
    : 0;
  const heartbeatFresh = senderHeartbeatMs > 0 && nowMs - senderHeartbeatMs < 45000;
  const rawStatus = messageSettings?.sender_status || 'offline';
  const senderStatus =
    rawStatus === 'qr_ready' && heartbeatFresh
      ? 'qr_ready'
      : heartbeatFresh
        ? rawStatus
        : 'offline';

  const isConnected = senderStatus === 'connected' || senderStatus === 'sending';
  const isSending = senderStatus === 'sending';
  const isQrReady = senderStatus === 'qr_ready' && Boolean(messageSettings?.sender_qr);

  const savedScheduleIso = messageSettings?.scheduled_at || null;
  const countdown = savedScheduleIso ? formatCountdown(savedScheduleIso, nowMs) : '';
  const isDue = savedScheduleIso ? new Date(savedScheduleIso).getTime() <= nowMs : false;

  const finishByBib = useMemo(() => {
    const map = {};
    logs.forEach((l) => {
      const race = raceMap[l.category];
      if (!race?.start_time) return;
      const elapsed = elapsedSecondsBetween(
        race.start_time,
        new Date(l.finish_timestamp).getTime()
      );
      if (elapsed === null) return;
      if (map[l.bib_number] === undefined || elapsed < map[l.bib_number]) {
        map[l.bib_number] = elapsed;
      }
    });
    return map;
  }, [logs, raceMap]);

  const buildRunnerMessage = (runner) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const finishSecs = finishByBib[runner.bib_number];
    return fillMessageTemplate(template, {
      name: runner.full_name,
      bib: runner.bib_number,
      code: runner.cert_code || '—',
      category: String(runner.category || '').toUpperCase(),
      finishTime:
        finishSecs !== undefined ? formatElapsedTime(finishSecs, timeFormat) : '—',
      certLink: `${origin}/certificate`,
      resultsLink: `${origin}/results`,
      eventName: brand.header_text || 'Duronto Pothchola 2027',
      whatsapp: runner.whatsapp_number || '',
    });
  };

  const insertPlaceholder = (token) => {
    const el = textareaRef.current;
    if (!el) {
      setTemplate((prev) => `${prev}${token}`);
      return;
    }
    const start = el.selectionStart ?? template.length;
    const end = el.selectionEnd ?? template.length;
    const next = `${template.slice(0, start)}${token}${template.slice(end)}`;
    setTemplate(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    }, 0);
  };

  const handleSave = async () => {
    setSavingSettings(true);
    try {
      await onSaveSettings({
        template_text: template,
        target_category: targetCategory,
        scheduled_at: scheduleInput ? fromDateTimeLocalInput(scheduleInput) : null,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClearSchedule = async () => {
    setScheduleInput('');
    setSavingSettings(true);
    try {
      await onSaveSettings({
        template_text: template,
        target_category: targetCategory,
        scheduled_at: null,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTriggerSendAll = async () => {
    if (!template.trim()) return;
    // Save latest template & category first, then set send_requested = true
    await onSaveSettings({
      template_text: template,
      target_category: targetCategory,
      scheduled_at: scheduleInput ? fromDateTimeLocalInput(scheduleInput) : null,
      send_requested: true,
      stop_requested: false,
    });
  };

  const handleStopBatch = async () => {
    await onPatchSettings({ stop_requested: true, send_requested: false });
  };

  const handleSendTest = async (e) => {
    e.preventDefault();
    const clean = testPhone.trim();
    if (!clean || !template.trim()) return;
    await onSaveSettings({
      template_text: template,
      target_category: targetCategory,
      test_phone: clean,
    });
    setTestPhone('');
  };

  const counts = useMemo(() => {
    let sent = 0;
    let notSent = 0;
    let failed = 0;
    runners.forEach((r) => {
      const s = r.msg_status || 'not_sent';
      if (s === 'sent') sent += 1;
      else if (s === 'failed') failed += 1;
      else notSent += 1;
    });
    return { total: runners.length, sent, notSent, failed };
  }, [runners]);

  const targetUnsentCount = useMemo(
    () =>
      runners.filter((r) => {
        if ((r.msg_status || 'not_sent') !== 'not_sent') return false;
        if (targetCategory !== 'all' && r.category !== targetCategory) return false;
        return Boolean(normalizeWhatsappForWaMe(r.whatsapp_number));
      }).length,
    [runners, targetCategory]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runners.filter((r) => {
      const st = r.msg_status || 'not_sent';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (!q) return true;
      return (
        String(r.bib_number).toLowerCase().includes(q) ||
        String(r.full_name || '').toLowerCase().includes(q) ||
        String(r.whatsapp_number || '').toLowerCase().includes(q) ||
        String(r.cert_code || '').toLowerCase().includes(q)
      );
    });
  }, [runners, statusFilter, catFilter, search]);

  const previewRunner = filtered[0] || runners[0] || {
    bib_number: '1024',
    full_name: 'Sample Runner',
    category: '3k',
    cert_code: '482913',
    whatsapp_number: '01700000000',
  };

  const openWhatsAppFallback = async (runner) => {
    const phone = normalizeWhatsappForWaMe(runner.whatsapp_number);
    if (!phone) return;
    const text = buildRunnerMessage(runner);
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer'
    );
    await onUpdateRunnerStatus(runner.id, 'sent');
  };

  const handleCopyMessage = async (runner) => {
    await onCopy(buildRunnerMessage(runner), 'Message copied.');
    setCopiedId(runner.id);
    setTimeout(() => setCopiedId(''), 1800);
  };

  return (
    <div className="space-y-6">
      {/* 1. Live WhatsApp Connection & QR Panel */}
      <div className="bg-white border border-rule rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-ink" />
              <h2 className="font-display text-lg font-bold text-ink">
                WhatsApp auto-sender
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  isSending
                    ? 'bg-mint-wash text-forest border-forest/25'
                    : isConnected
                      ? 'bg-mint-wash text-forest border-forest/25'
                      : isQrReady
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-paper text-muted border-rule'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSending
                      ? 'bg-signal animate-soft-pulse'
                      : isConnected
                        ? 'bg-forest'
                        : isQrReady
                          ? 'bg-amber-500 animate-soft-pulse'
                          : 'bg-muted/60'
                  }`}
                />
                {isSending
                  ? 'Sending batch'
                  : isConnected
                    ? `Connected${messageSettings?.sender_phone ? ` · ${messageSettings.sender_phone}` : ''}`
                    : isQrReady
                      ? 'Scan QR code'
                      : senderStatus === 'starting'
                        ? 'Starting...'
                        : 'Offline'}
              </span>
            </div>

            {messageSettings?.sender_log && (
              <p className="text-xs text-muted truncate">
                {messageSettings.sender_log}
              </p>
            )}

            {senderStatus === 'offline' && (
              <div className="pt-2 space-y-1.5">
                <p className="text-xs text-muted">
                  Run this once in your Mac/PC Terminal to link WhatsApp and start automatic sending (QR shows both here and in Terminal):
                </p>
                <div className="inline-flex items-center gap-2 bg-paper border border-rule rounded-lg px-3 py-1.5 max-w-full">
                  <code className="text-xs font-mono text-ink truncate">
                    npm run whatsapp:auto
                  </code>
                  <button
                    type="button"
                    onClick={() => onCopy('npm run whatsapp:auto', 'Command copied.')}
                    className="text-muted hover:text-ink shrink-0"
                    title="Copy command"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Actions when Connected */}
          {isConnected && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isSending ? (
                <button
                  type="button"
                  onClick={handleStopBatch}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-signal text-white text-sm font-semibold transition hover:opacity-95"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Stop batch
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleTriggerSendAll}
                  disabled={!template.trim() || targetUnsentCount === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-white text-sm font-semibold transition hover:opacity-95 disabled:opacity-40"
                  style={{ backgroundColor: brand.brand_color_hex }}
                >
                  <Send className="w-4 h-4" />
                  Send {targetUnsentCount} unsent now
                </button>
              )}
            </div>
          )}
        </div>

        {/* Live QR Code inside Admin Panel */}
        {isQrReady && (
          <div className="mt-5 pt-5 border-t border-rule flex flex-col sm:flex-row items-center gap-6">
            <LiveQrCanvas value={messageSettings.sender_qr} />
            <div className="space-y-2 text-sm text-ink">
              <h3 className="font-display font-bold text-base">
                Link your WhatsApp account
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs text-muted leading-relaxed">
                <li>Open <strong>WhatsApp</strong> or <strong>WhatsApp Business</strong> on your phone.</li>
                <li>Go to <strong>Settings → Linked Devices → Link a Device</strong>.</li>
                <li>Point your phone camera at this QR code (works with the Terminal QR too).</li>
              </ol>
              <p className="text-[11px] text-muted">
                Your session saves locally on your computer so you won&apos;t need to scan again next time.
              </p>
            </div>
          </div>
        )}

        {/* Quick Test Message Bar when Connected */}
        {isConnected && !isSending && (
          <form
            onSubmit={handleSendTest}
            className="mt-4 pt-4 border-t border-rule flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="Send test message to (e.g. 01712345678)"
              className="flex-1 min-w-[220px] rounded-lg border border-rule px-3 py-2 text-xs font-mono tabular outline-none focus:border-ink"
            />
            <button
              type="submit"
              disabled={!testPhone.trim() || !template.trim()}
              className="px-3.5 py-2 rounded-lg border border-rule bg-paper hover:bg-rule/40 text-xs font-medium text-ink transition disabled:opacity-40"
            >
              Send test
            </button>
          </form>
        )}
      </div>

      {/* 2. Message Template & Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white border border-rule rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Message template</h2>
              <p className="text-xs text-muted mt-0.5">
                Write an event announcement, bib collection note, or certificate code message.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => setTemplate(BIB_COLLECTION_PRESET)}
                className="text-muted hover:text-ink underline underline-offset-2"
              >
                Bib preset
              </button>
              <button
                type="button"
                onClick={() => setTemplate(CERT_READY_PRESET)}
                className="text-muted hover:text-ink underline underline-offset-2"
              >
                Certificate preset
              </button>
              <button
                type="button"
                onClick={() => setTemplate('')}
                className="text-muted hover:text-signal"
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            rows={7}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            placeholder="Write your message here... Click any tag below to insert it automatically."
            className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-sm leading-relaxed outline-none focus:border-ink resize-y"
          />

          <div className="space-y-1.5">
            <p className="text-xs text-muted">Click a tag to insert:</p>
            <div className="flex flex-wrap gap-1.5">
              {MESSAGE_PLACEHOLDERS.map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onClick={() => insertPlaceholder(item.token)}
                  title={item.desc}
                  className="px-2.5 py-1 rounded-md border border-rule bg-paper hover:bg-mint-wash text-xs font-mono text-ink transition"
                >
                  {item.token}
                </button>
              ))}
            </div>
          </div>

          {/* Target category + Schedule send time */}
          <div className="pt-4 border-t border-rule space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink mb-1">
                  Send to
                </label>
                <select
                  value={targetCategory}
                  onChange={(e) => setTargetCategory(e.target.value)}
                  className="w-full rounded-lg border border-rule px-3 py-2 text-sm bg-white outline-none focus:border-ink"
                >
                  <option value="all">All (3K &amp; 6K)</option>
                  <option value="3k">3K only</option>
                  <option value="6k">6K only</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-ink mb-1">
                  Schedule auto-send time (optional)
                </label>
                <input
                  type="datetime-local"
                  step="60"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  className="w-full rounded-lg border border-rule px-3 py-2 text-sm font-mono tabular outline-none focus:border-ink bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {scheduleInput && (
                <button
                  type="button"
                  onClick={handleClearSchedule}
                  className="px-3 py-2 rounded-lg border border-rule bg-white hover:bg-paper text-xs font-medium text-muted"
                >
                  Clear time
                </button>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-sm font-medium transition disabled:opacity-50"
                style={{ backgroundColor: brand.main_color_hex }}
              >
                <Save className="w-4 h-4" />
                {savingSettings ? 'Saving...' : 'Save template & time'}
              </button>
            </div>
          </div>
        </div>

        {/* Live Preview + Counts */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white border border-rule rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">Preview</h3>
              <span className="text-xs text-muted font-mono tabular">
                #{previewRunner.bib_number} · {previewRunner.full_name}
              </span>
            </div>
            <div className="rounded-lg bg-mint-wash/60 border border-rule p-3.5 text-sm text-ink whitespace-pre-wrap leading-relaxed min-h-[120px]">
              {template.trim()
                ? buildRunnerMessage(previewRunner)
                : 'Your message preview will appear here.'}
            </div>
          </div>

          <div className="bg-white border border-rule rounded-xl p-5 space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-paper p-2.5">
                <p className="text-lg font-bold font-mono tabular text-ink">{counts.notSent}</p>
                <p className="text-[11px] text-muted">Not sent</p>
              </div>
              <div className="rounded-lg bg-mint-wash p-2.5">
                <p className="text-lg font-bold font-mono tabular text-forest">{counts.sent}</p>
                <p className="text-[11px] text-forest">Sent</p>
              </div>
              <div className="rounded-lg bg-red-50 p-2.5">
                <p className="text-lg font-bold font-mono tabular text-signal">{counts.failed}</p>
                <p className="text-[11px] text-signal">Failed</p>
              </div>
            </div>

            {savedScheduleIso && (
              <div
                className={`rounded-lg px-3.5 py-2.5 border text-xs flex items-center justify-between gap-2 ${
                  isDue
                    ? 'bg-mint-wash border-forest/25 text-forest'
                    : 'bg-paper border-rule text-muted'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Clock className="w-3.5 h-3.5" />
                  {formatOfficialDate(savedScheduleIso)}
                </span>
                <span className="font-mono font-semibold">{countdown}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Runner Queue Table */}
      <div className="bg-white border border-rule rounded-xl overflow-hidden">
        <div className="p-4 border-b border-rule flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex border border-rule rounded-lg p-1 bg-paper">
              {[
                { id: 'all', label: `All (${counts.total})` },
                { id: 'not_sent', label: `Not sent (${counts.notSent})` },
                { id: 'sent', label: `Sent (${counts.sent})` },
                { id: 'failed', label: `Failed (${counts.failed})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                    statusFilter === t.id
                      ? 'bg-white text-ink shadow-sm'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-lg border border-rule px-2.5 py-1.5 text-xs bg-white outline-none focus:border-ink"
            >
              <option value="all">3K &amp; 6K</option>
              <option value="3k">3K only</option>
              <option value="6k">6K only</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bib, name, code..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-rule bg-white text-sm outline-none focus:border-ink"
              />
            </div>

            <button
              type="button"
              onClick={onBulkResetStatus}
              disabled={runners.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rule bg-white hover:bg-paper text-xs font-medium text-muted hover:text-ink transition disabled:opacity-40"
              title="Reset all runners to Not sent for a new announcement"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset statuses
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 bg-paper border-b border-rule text-xs font-semibold text-muted">
              <tr>
                <th className="py-3 px-4">Bib</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Cat</th>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">WhatsApp</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Sent / Note</th>
                <th className="py-3 px-4 text-right">Manual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-muted text-sm">
                    No runners match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const status = r.msg_status || 'not_sent';
                  const hasPhone = Boolean(normalizeWhatsappForWaMe(r.whatsapp_number));
                  return (
                    <tr key={r.id} className="hover:bg-paper/60">
                      <td className="py-3 px-4 font-mono tabular font-medium text-ink">
                        #{r.bib_number}
                      </td>
                      <td className="py-3 px-4 text-ink">{r.full_name}</td>
                      <td className="py-3 px-4 uppercase text-xs font-semibold text-muted">
                        {r.category}
                      </td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1">
                          <span className="font-mono tabular font-semibold text-ink">
                            {r.cert_code || '—'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRegenerateCode(r)}
                            title="Generate new 6-digit code"
                            className="p-1 text-muted hover:text-ink"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular text-xs text-muted">
                        {r.whatsapp_number || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={status}
                          onChange={(e) => onUpdateRunnerStatus(r.id, e.target.value)}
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
                      <td className="py-3 px-4 text-[11px] max-w-[200px]">
                        {status === 'failed' && r.msg_error ? (
                          <span className="text-signal truncate block" title={r.msg_error}>
                            {r.msg_error}
                          </span>
                        ) : r.msg_sent_at ? (
                          <span className="font-mono tabular text-muted whitespace-nowrap">
                            {formatOfficialDate(r.msg_sent_at)}
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(r)}
                          disabled={!template.trim()}
                          title="Copy filled message"
                          className="p-1.5 rounded-md border border-rule bg-white hover:bg-paper text-muted hover:text-ink disabled:opacity-40 inline-flex items-center"
                        >
                          {copiedId === r.id ? (
                            <Check className="w-3.5 h-3.5 text-forest" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openWhatsAppFallback(r)}
                          disabled={!hasPhone || !template.trim()}
                          title="Open in WhatsApp manually"
                          className="p-1.5 rounded-md border border-rule bg-white hover:bg-paper text-muted hover:text-ink disabled:opacity-40 inline-flex items-center"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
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
  );
}
