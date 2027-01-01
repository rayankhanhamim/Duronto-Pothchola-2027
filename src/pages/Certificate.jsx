import { useState, useEffect, useRef } from 'react';
import { Download, FileText, ArrowLeft, Lock } from 'lucide-react';
import SiteHeader from '../components/SiteHeader';
import { useBrand } from '../context/BrandContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { formatElapsedTime, formatPace } from '../lib/timeUtils';
import {
  renderCertificateToCanvas,
  downloadCanvasAsPng,
  downloadCanvasAsPdf,
} from '../lib/certificateCanvas';

export default function Certificate() {
  const { brand } = useBrand();
  const [bib, setBib] = useState('');
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [editableName, setEditableName] = useState('');
  const [certSettings, setCertSettings] = useState(null);
  const [saveMsg, setSaveMsg] = useState('');
  const [savingName, setSavingName] = useState(false);

  const canvasRef = useRef(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    supabase
      .from('certificate_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setCertSettings(data);
      });
  }, []);

  useEffect(() => {
    if (!result || !canvasRef.current) return;
    renderCertificateToCanvas(canvasRef.current, {
      backgroundUrl: certSettings?.background_url || '',
      fieldsConfig: certSettings?.fields_config,
      timeFormat: certSettings?.time_format || 'mm:ss_min',
      data: {
        fullName: editableName || result.full_name,
        bibNumber: result.bib_number,
        elapsedSeconds: Number(result.elapsed_seconds),
      },
    });
  }, [result, editableName, certSettings]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setSaveMsg('');

    const cleanBib = bib.trim();
    const cleanCode = code.replace(/\D/g, '');

    if (!cleanBib) {
      setError('Please enter your bib number.');
      return;
    }
    if (cleanCode.length !== 6) {
      setError('Please enter your 6-digit unique code from WhatsApp.');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setError('Service is temporarily unavailable. Please try again in a minute.');
      return;
    }

    setChecking(true);
    const { data, error: rpcError } = await supabase.rpc('verify_certificate', {
      p_bib: cleanBib,
      p_code: cleanCode,
    });
    setChecking(false);

    if (rpcError) {
      setError('Could not check your details right now. Please try again.');
      return;
    }

    if (!data?.found) {
      setError('No runner matched that bib number and 6-digit code. Check your WhatsApp message and try again.');
      return;
    }

    if (!data.finished) {
      if (data.error === 'no_finish_time') {
        setError(`Hi ${data.full_name}, your finish time has not been logged yet. Please check back soon.`);
      } else {
        setError('Results are not ready yet. Please check back soon.');
      }
      return;
    }

    setResult({ ...data, _code: cleanCode });
    setEditableName(data.full_name);
  };

  const handleSaveName = async () => {
    if (!result || !editableName.trim()) return;
    setSavingName(true);
    setSaveMsg('');
    const { data, error: rpcError } = await supabase.rpc('update_runner_name_by_cert', {
      p_bib: result.bib_number,
      p_code: result._code,
      p_new_name: editableName.trim(),
    });
    setSavingName(false);
    if (rpcError || !data?.ok) {
      setSaveMsg('Could not save to the list, but your download will use your edit.');
    } else {
      setSaveMsg('Name updated.');
    }
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current || !result) return;
    downloadCanvasAsPng(canvasRef.current, `certificate-bib-${result.bib_number}`);
  };

  const handleDownloadPdf = () => {
    if (!canvasRef.current || !result) return;
    downloadCanvasAsPdf(canvasRef.current, `certificate-bib-${result.bib_number}`);
  };

  const timeFormat = certSettings?.time_format || 'mm:ss_min';

  return (
    <div className="min-h-screen program-grid-bg flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {!result ? (
          <div className="max-w-md mx-auto bg-white border border-rule rounded-xl p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5">
              <h1
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                Download your certificate
              </h1>
              <p className="text-sm text-muted leading-relaxed">
                Enter your bib number and the 6-digit unique code sent to your WhatsApp.
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">
                  Bib number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={bib}
                  onChange={(e) => setBib(e.target.value)}
                  placeholder="1024"
                  className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-base font-mono tabular tracking-wider text-ink outline-none focus:border-ink transition bg-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">
                  Unique 6-digit code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="482913"
                  className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-base font-mono tabular tracking-[0.22em] text-ink outline-none focus:border-ink transition bg-white"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-signal/35 bg-red-50/50 px-3.5 py-2.5 text-sm text-signal leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={checking}
                className="w-full py-3 rounded-lg text-white font-semibold text-sm transition hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: brand.brand_color_hex }}
              >
                {checking ? 'Checking...' : 'Find certificate'}
              </button>

              <p className="text-xs text-muted">
                Didn&apos;t receive your code? Contact the organizer on WhatsApp.
              </p>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setSaveMsg('');
              }}
              className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Live Certificate Preview */}
              <div className="lg:col-span-8 bg-white border border-rule rounded-xl p-3 sm:p-4">
                <div className="border border-rule rounded-md overflow-hidden bg-paper">
                  <canvas ref={canvasRef} className="w-full h-auto block" />
                </div>
              </div>

              {/* Edit Name & Download Sidebar */}
              <div className="lg:col-span-4 bg-white border border-rule rounded-xl p-5 space-y-5">
                <div>
                  <p className="text-xs font-medium text-muted">
                    {String(result.category).toUpperCase()} finisher
                  </p>
                  <h2 className="font-display text-xl font-bold text-ink mt-0.5">
                    Your certificate
                  </h2>
                </div>

                <div>
                  <label className="block text-sm font-medium text-ink mb-1.5">
                    Name on certificate
                  </label>
                  <input
                    type="text"
                    value={editableName}
                    onChange={(e) => setEditableName(e.target.value)}
                    className="w-full rounded-lg border border-rule px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-ink transition"
                  />
                  <p className="text-xs text-muted mt-1.5">
                    Fix any spelling typo — the preview updates live.
                  </p>
                  {certSettings?.allow_name_save && (
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={savingName}
                      className="mt-2 text-xs font-medium underline underline-offset-2 hover:opacity-80"
                      style={{ color: brand.main_color_hex }}
                    >
                      {savingName ? 'Saving...' : 'Save spelling to runner list'}
                    </button>
                  )}
                  {saveMsg && <p className="text-xs text-ink mt-1">{saveMsg}</p>}
                </div>

                <div className="divide-y divide-rule border-t border-b border-rule text-sm">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-muted">Bib</span>
                    <span className="font-mono tabular font-semibold text-ink inline-flex items-center gap-1.5">
                      #{result.bib_number}
                      <Lock className="w-3.5 h-3.5 text-muted" />
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-muted">Finish time</span>
                    <span
                      className="font-mono tabular font-semibold inline-flex items-center gap-1.5"
                      style={{ color: brand.brand_color_hex }}
                    >
                      {formatElapsedTime(result.elapsed_seconds, timeFormat)}
                      <Lock className="w-3.5 h-3.5 text-muted" />
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-muted">Average pace</span>
                    <span className="font-mono tabular text-muted">
                      {formatPace(result.pace_sec_per_km)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="w-full py-3 rounded-lg text-white text-sm font-semibold flex items-center justify-center gap-2 transition hover:opacity-95"
                    style={{ backgroundColor: brand.brand_color_hex }}
                  >
                    <Download className="w-4 h-4" />
                    Download image (PNG)
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="w-full py-2.5 rounded-lg border border-rule bg-white hover:bg-paper text-ink text-sm font-medium flex items-center justify-center gap-2 transition"
                  >
                    <FileText className="w-4 h-4" />
                    Download PDF
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
