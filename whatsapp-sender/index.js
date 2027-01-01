/**
 * Duronto Pothchola 2027 — Upgraded WhatsApp Auto-Sender & Live Admin Bridge
 *
 * Features over the voting app sender:
 * - Works with normal WhatsApp OR WhatsApp Business (QR Linked Device).
 * - Displays QR code BOTH in Terminal AND live inside Admin -> Messages!
 * - Connects via Supabase URL + Service Role Key (no Postgres password needed).
 * - Watches Admin -> Messages controls in real time:
 *     * "Send all unsent now" button
 *     * "Stop batch" button (pauses safely mid-batch)
 *     * "Send test message" from Admin UI
 *     * Scheduled date/time auto-send
 *     * Target category filter (All / 3K / 6K)
 * - Records sent/failed status + exact error message + timestamp in public.runners.
 * - Auto-prefixes Bangladesh country code (88) for local 11-digit 01XXXXXXXXX numbers.
 * - Safe random delay (6-10s by default) between messages to protect your account.
 * - Live heartbeat so Admin knows instantly whether the sender is online or offline.
 */

const fs = require('fs');
const path = require('path');
const qrcodeTerminal = require('qrcode-terminal');
const { createClient } = require('@supabase/supabase-js');
const { Client, LocalAuth } = require('whatsapp-web.js');

// Load local env files: whatsapp-sender/.env first, then project root ../.env
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const args = process.argv.slice(2);
const isLoginOnly = args.includes('--login-only');
const isSendNow = args.includes('--now');
const isLogout = args.includes('--logout');
const testIndex = args.indexOf('--test');
const testPhoneArg = testIndex !== -1 ? args[testIndex + 1] : null;

const AUTH_DIR = path.join(__dirname, '.wwebjs_auth');
const CACHE_DIR = path.join(__dirname, '.wwebjs_cache');

if (isLogout) {
  fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  fs.rmSync(CACHE_DIR, { recursive: true, force: true });
  console.log('Signed out and cleared saved WhatsApp session.');
  process.exit(0);
}

const SUPABASE_URL =
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const PUBLIC_SITE_URL = (
  process.env.PUBLIC_SITE_URL || 'https://duronto-pothchola-2027.vercel.app'
).replace(/\/+$/, '');
const DELAY_MIN = Math.max(2000, Number(process.env.SEND_DELAY_MIN_MS) || 6000);
const DELAY_MAX = Math.max(DELAY_MIN, Number(process.env.SEND_DELAY_MAX_MS) || 10000);

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('\nMissing Supabase credentials for whatsapp-sender.');
  console.error('Add these to whatsapp-sender/.env (or root .env — NEVER commit it):');
  console.error('  SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co');
  console.error('  SUPABASE_SERVICE_ROLE_KEY=your_service_role_secret_key\n');
  console.error('Find the service_role key in: Supabase Dashboard -> Settings -> API.\n');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let isSending = false;
let stopRequestedLocal = false;
let currentState = {
  sender_status: 'starting',
  sender_qr: null,
  sender_phone: null,
  sender_name: null,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeWhatsAppDigits(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`;
  }
  return digits;
}

function formatElapsedTime(seconds, format = 'mm:ss_min') {
  if (seconds === null || seconds === undefined || Number.isNaN(Number(seconds))) {
    return '—';
  }
  const safe = Math.max(0, Math.round(Number(seconds)));
  const totalMinutes = Math.floor(safe / 60);
  const secs = safe % 60;
  const mm = String(totalMinutes).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (format === 'words') return `${totalMinutes} min ${ss} sec`;
  if (format === 'mm:ss') return `${mm}:${ss}`;
  return `${mm}:${ss} min`;
}

function fillTemplate(template, vars) {
  const map = {
    'NAME': vars.name || '',
    'FULL NAME': vars.name || '',
    'BIB NUMBER': vars.bib || '',
    'BIB': vars.bib || '',
    'UNIC CODE': vars.code || '',
    'UNIQUE CODE': vars.code || '',
    'CODE': vars.code || '',
    'CATEGORY': vars.category || '',
    'FINISH TIME': vars.finishTime || '—',
    'CERTIFICATE LINK': vars.certLink || '',
    'RESULTS LINK': vars.resultsLink || '',
    'EVENT': vars.eventName || '',
    'WHATSAPP': vars.whatsapp || '',
  };

  return String(template || '').replace(/\[([^\]]+)\]/g, (match, key) => {
    const k = String(key).trim().toUpperCase();
    return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : match;
  });
}

function findChromeExecutable() {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
          path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
        ]
      : [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/usr/bin/google-chrome',
          '/usr/bin/google-chrome-stable',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
        ];
  return candidates.find((p) => p && fs.existsSync(p));
}

async function patchSenderState(patch) {
  currentState = { ...currentState, ...patch };
  try {
    await supabase
      .from('message_settings')
      .update({
        ...patch,
        sender_heartbeat_at: new Date().toISOString(),
      })
      .eq('id', 1);
  } catch {
    // Do not crash worker on transient network hiccups
  }
}

async function getContextData() {
  const [msgRes, siteRes, certRes, racesRes, logsRes] = await Promise.all([
    supabase.from('message_settings').select('*').eq('id', 1).maybeSingle(),
    supabase.from('site_settings').select('header_text').eq('id', 1).maybeSingle(),
    supabase.from('certificate_settings').select('time_format').eq('id', 1).maybeSingle(),
    supabase.from('races').select('id, start_time'),
    supabase.from('finish_logs').select('bib_number, category, finish_timestamp'),
  ]);

  const raceMap = {};
  (racesRes.data || []).forEach((r) => {
    raceMap[r.id] = r;
  });

  const finishByBib = {};
  (logsRes.data || []).forEach((l) => {
    const race = raceMap[l.category];
    if (!race?.start_time) return;
    const elapsed = Math.max(
      0,
      (new Date(l.finish_timestamp).getTime() - new Date(race.start_time).getTime()) / 1000
    );
    if (finishByBib[l.bib_number] === undefined || elapsed < finishByBib[l.bib_number]) {
      finishByBib[l.bib_number] = elapsed;
    }
  });

  return {
    settings: msgRes.data || {},
    eventName: siteRes.data?.header_text || 'Duronto Pothchola 2027',
    timeFormat: certRes.data?.time_format || 'mm:ss_min',
    finishByBib,
  };
}

function buildMessageForRunner(runner, ctx) {
  const template = (ctx.settings?.template_text || '').trim();
  const fallback = `Hi [NAME],\n\nEvent: [EVENT] ([CATEGORY])\nBib Number: [BIB NUMBER]\nUnique Certificate Code: [UNIC CODE]\n\nCertificate Link: [CERTIFICATE LINK]`;
  const elapsed = ctx.finishByBib[runner.bib_number];

  return fillTemplate(template || fallback, {
    name: runner.full_name,
    bib: runner.bib_number,
    code: runner.cert_code || '—',
    category: String(runner.category || '').toUpperCase(),
    finishTime:
      elapsed !== undefined ? formatElapsedTime(elapsed, ctx.timeFormat) : '—',
    certLink: `${PUBLIC_SITE_URL}/certificate`,
    resultsLink: `${PUBLIC_SITE_URL}/results`,
    eventName: ctx.eventName,
    whatsapp: runner.whatsapp_number || '',
  });
}

async function sendWhatsAppMessage(client, rawPhone, message) {
  const digits = normalizeWhatsAppDigits(rawPhone);
  if (!digits) {
    throw new Error('Missing or invalid phone number');
  }
  const numberId = await client.getNumberId(digits);
  if (!numberId) {
    throw new Error(`+${digits} is not registered on WhatsApp`);
  }
  await client.sendMessage(numberId._serialized, message);
  return digits;
}

async function sendPendingBatch(client, reason = 'manual') {
  if (isSending) return { sent: 0, failed: 0 };
  isSending = true;
  stopRequestedLocal = false;

  let sent = 0;
  let failed = 0;

  try {
    const ctx = await getContextData();
    const targetCategory = ctx.settings?.target_category || 'all';

    if (!(ctx.settings?.template_text || '').trim()) {
      const msg = 'No message template saved in Admin -> Messages yet.';
      console.log(`⚠️  ${msg}`);
      await patchSenderState({
        sender_status: 'connected',
        sender_log: msg,
        send_requested: false,
      });
      return { sent: 0, failed: 0 };
    }

    let query = supabase
      .from('runners')
      .select('id, bib_number, full_name, category, whatsapp_number, cert_code, msg_status')
      .eq('msg_status', 'not_sent')
      .order('bib_number', { ascending: true });

    if (targetCategory === '3k' || targetCategory === '6k') {
      query = query.eq('category', targetCategory);
    }

    const { data: runners, error } = await query;
    if (error) throw error;

    const queue = (runners || []).filter(
      (r) => r.whatsapp_number && String(r.whatsapp_number).trim() !== ''
    );

    if (queue.length === 0) {
      const msg = `No unsent runners in queue (${targetCategory.toUpperCase()}).`;
      console.log(`ℹ️  ${msg}`);
      await patchSenderState({
        sender_status: 'connected',
        sender_log: msg,
        send_requested: false,
        stop_requested: false,
      });
      return { sent: 0, failed: 0 };
    }

    console.log(`\n📤 Starting ${reason} batch: ${queue.length} runner(s) [${targetCategory.toUpperCase()}]\n`);
    await patchSenderState({
      sender_status: 'sending',
      sender_log: `Sending 0/${queue.length} (${targetCategory.toUpperCase()})...`,
      send_requested: false,
      stop_requested: false,
    });

    for (let i = 0; i < queue.length; i += 1) {
      // Check remote stop flag before each message
      const { data: flagRow } = await supabase
        .from('message_settings')
        .select('stop_requested')
        .eq('id', 1)
        .maybeSingle();

      if (stopRequestedLocal || flagRow?.stop_requested) {
        const stopMsg = `Paused by admin after ${sent} sent, ${failed} failed.`;
        console.log(`\n⏸  ${stopMsg}\n`);
        await patchSenderState({
          sender_status: 'connected',
          sender_log: stopMsg,
          stop_requested: false,
        });
        return { sent, failed };
      }

      const runner = queue[i];
      const text = buildMessageForRunner(runner, ctx);

      try {
        const deliveredTo = await sendWhatsAppMessage(client, runner.whatsapp_number, text);
        await supabase
          .from('runners')
          .update({
            msg_status: 'sent',
            msg_sent_at: new Date().toISOString(),
            msg_error: null,
          })
          .eq('id', runner.id);

        sent += 1;
        const logLine = `Sent ${sent + failed}/${queue.length}: #${runner.bib_number} ${runner.full_name}`;
        console.log(`✅ [${i + 1}/${queue.length}] Sent to #${runner.bib_number} ${runner.full_name} (+${deliveredTo})`);
        await patchSenderState({ sender_status: 'sending', sender_log: logLine });
      } catch (err) {
        failed += 1;
        const errMsg = String(err?.message || 'Failed to send').slice(0, 220);
        await supabase
          .from('runners')
          .update({
            msg_status: 'failed',
            msg_error: errMsg,
          })
          .eq('id', runner.id);

        const logLine = `Failed ${sent + failed}/${queue.length}: #${runner.bib_number} (${errMsg})`;
        console.error(`❌ [${i + 1}/${queue.length}] #${runner.bib_number} ${runner.full_name}: ${errMsg}`);
        await patchSenderState({ sender_status: 'sending', sender_log: logLine });
      }

      if (i < queue.length - 1) {
        const delayMs = DELAY_MIN + Math.floor(Math.random() * (DELAY_MAX - DELAY_MIN + 1));
        await sleep(delayMs);
      }
    }

    const doneMsg = `Finished batch — ${sent} sent, ${failed} failed.`;
    console.log(`\n📊 ${doneMsg}\n`);
    await patchSenderState({
      sender_status: 'connected',
      sender_log: doneMsg,
      stop_requested: false,
    });
    return { sent, failed };
  } catch (err) {
    const errMsg = String(err?.message || err).slice(0, 220);
    console.error('Batch error:', errMsg);
    await patchSenderState({
      sender_status: 'error',
      sender_log: `Batch error: ${errMsg}`,
    });
    return { sent, failed };
  } finally {
    isSending = false;
  }
}

async function sendTestMessage(client, phone) {
  const ctx = await getContextData();
  const sample = {
    bib_number: '1024',
    full_name: 'Test Runner',
    category: '3k',
    cert_code: '482913',
    whatsapp_number: phone,
  };
  const msg = buildMessageForRunner(sample, ctx);
  const deliveredTo = await sendWhatsAppMessage(client, phone, msg);
  console.log(`✅ Test message sent to +${deliveredTo}!`);
  await patchSenderState({
    sender_status: 'connected',
    sender_log: `Test message sent to +${deliveredTo}.`,
    test_phone: null,
  });
}

async function runWatcherLoop(client) {
  console.log('🟢 Listening for scheduled times and Admin -> Messages buttons...');
  console.log('   Keep this terminal open while sending (tip: run with `caffeinate -d npm run whatsapp:auto` on Mac).\n');

  let lastHeartbeat = 0;

  while (true) {
    try {
      const { data: settings } = await supabase
        .from('message_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      // Keep heartbeat fresh every ~15s so Admin shows "Connected"
      const now = Date.now();
      if (now - lastHeartbeat > 15000) {
        lastHeartbeat = now;
        await patchSenderState({ sender_status: isSending ? 'sending' : 'connected' });
      }

      if (settings) {
        // 1. Test message trigger from Admin UI
        if (settings.test_phone && String(settings.test_phone).trim()) {
          const target = String(settings.test_phone).trim();
          await supabase.from('message_settings').update({ test_phone: null }).eq('id', 1);
          try {
            await sendTestMessage(client, target);
          } catch (err) {
            await patchSenderState({
              sender_status: 'connected',
              sender_log: `Test failed: ${err.message}`,
            });
          }
        }

        // 2. Manual "Send all unsent now" button from Admin UI
        if (settings.send_requested && !isSending) {
          await sendPendingBatch(client, 'admin-requested');
          continue;
        }

        // 3. Scheduled send time reached
        if (settings.scheduled_at && !isSending) {
          const schedMs = new Date(settings.scheduled_at).getTime();
          if (!Number.isNaN(schedMs) && Date.now() >= schedMs) {
            // Clear scheduled_at first so it triggers cleanly once
            await supabase
              .from('message_settings')
              .update({ scheduled_at: null })
              .eq('id', 1);
            await sendPendingBatch(client, 'scheduled');
            continue;
          }
        }
      }
    } catch (err) {
      console.error('Watcher check error:', err.message);
    }

    await sleep(3000);
  }
}

async function main() {
  console.log('🚀 Starting Duronto Pothchola 2027 WhatsApp Sender...');
  if (testIndex !== -1 && !testPhoneArg) {
    console.error('Usage: npm run whatsapp:test -- 01712345678');
    process.exit(1);
  }

  await patchSenderState({
    sender_status: 'starting',
    sender_qr: null,
    sender_log: 'Starting local Chrome WhatsApp client...',
  });

  const puppeteerOpts = {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  };
  const chromePath = findChromeExecutable();
  if (chromePath) {
    puppeteerOpts.executablePath = chromePath;
  }

  const client = new Client({
    authStrategy: new LocalAuth({ dataPath: AUTH_DIR }),
    puppeteer: puppeteerOpts,
  });

  client.on('qr', async (qr) => {
    console.log('\n📱 Scan this QR code in WhatsApp (Settings -> Linked Devices -> Link a Device)');
    console.log('   It is also displayed live inside Admin -> Messages!\n');
    qrcodeTerminal.generate(qr, { small: true });

    await patchSenderState({
      sender_status: 'qr_ready',
      sender_qr: qr,
      sender_log: 'Waiting for QR scan in WhatsApp (Linked Devices)...',
    });
  });

  client.on('authenticated', async () => {
    console.log('🔐 Authenticated! Saving session locally...');
    await patchSenderState({
      sender_status: 'starting',
      sender_qr: null,
      sender_log: 'Authenticated — finishing connection...',
    });
  });

  client.on('auth_failure', async (msg) => {
    console.error('❌ Authentication failed:', msg);
    await patchSenderState({
      sender_status: 'error',
      sender_qr: null,
      sender_log: `Auth failed: ${msg}`,
    });
    process.exit(1);
  });

  client.on('disconnected', async (reason) => {
    console.warn('⚠️  WhatsApp disconnected:', reason);
    await patchSenderState({
      sender_status: 'offline',
      sender_qr: null,
      sender_phone: null,
      sender_name: null,
      sender_log: `Disconnected: ${reason}`,
    });
    process.exit(1);
  });

  client.on('ready', async () => {
    const info = client.info || {};
    const phone = info.wid?.user ? `+${info.wid.user}` : null;
    const name = info.pushname || null;
    console.log(`\n✅ Connected as ${name || 'WhatsApp'} ${phone ? `(${phone})` : ''}\n`);

    await patchSenderState({
      sender_status: 'connected',
      sender_qr: null,
      sender_phone: phone,
      sender_name: name,
      sender_log: `Connected${phone ? ` as ${phone}` : ''}. Ready to send.`,
    });

    if (isLoginOnly) {
      console.log('🎉 Session saved! Now run `npm run whatsapp:auto` anytime to enable automatic sending.');
      await client.destroy();
      process.exit(0);
    }

    if (testPhoneArg) {
      try {
        await sendTestMessage(client, testPhoneArg);
      } finally {
        await client.destroy();
        process.exit(0);
      }
    }

    if (isSendNow) {
      try {
        await sendPendingBatch(client, 'cli-now');
      } finally {
        await patchSenderState({
          sender_status: 'offline',
          sender_log: 'CLI batch finished and exited.',
        });
        await client.destroy();
        process.exit(0);
      }
    }

    await runWatcherLoop(client);
  });

  const shutdown = async () => {
    stopRequestedLocal = true;
    console.log('\nShutting down cleanly...');
    await patchSenderState({
      sender_status: 'offline',
      sender_qr: null,
      sender_log: 'Sender stopped.',
    });
    try {
      await client.destroy();
    } catch {
      // Ignore destroy errors on exit
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await client.initialize();
}

main().catch(async (err) => {
  console.error('Fatal error:', err);
  await patchSenderState({
    sender_status: 'error',
    sender_qr: null,
    sender_log: `Error: ${String(err?.message || err).slice(0, 200)}`,
  });
  process.exit(1);
});
