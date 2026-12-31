import { useState, useEffect, useRef } from 'react';
import { Award, Download, Lock, FileText, ArrowLeft, CheckCircle2 } from 'lucide-react';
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
  const [last4, setLast4] = useState('');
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
    const cleanLast4 = last4.replace(/\D/g, '');

    if (!cleanBib) {
      setError('Please enter your BIB number.');
      return;
    }
    if (cleanLast4.length !== 4) {
      setError('Please enter the exact last 4 digits of your registered WhatsApp number.');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured yet.');
      return;
    }

    setChecking(true);
    const { data, error: rpcError } = await supabase.rpc('verify_certificate', {
      p_bib: cleanBib,
      p_last4: cleanLast4,
    });
    setChecking(false);

    if (rpcError) {
      setError(`Verification failed: ${rpcError.message}`);
      return;
    }

    if (!data?.found) {
      setError(
        'No runner matched that BIB number and last 4 WhatsApp digits. Please double-check and try again.'
      );
      return;
    }

    if (!data.finished) {
      if (data.error === 'no_finish_time') {
        setError(
          `Hi ${data.full_name}! We found your registration, but your finish time has not been logged yet. Please check back shortly.`
        );
      } else {
        setError(
          'Your race start time has not been set by the organizer yet. Please check back soon.'
        );
      }
      return;
    }

    setResult({ ...data, _last4: cleanLast4 });
    setEditableName(data.full_name);
  };

  const handleSaveName = async () => {
    if (!result || !editableName.trim()) return;
    setSavingName(true);
    setSaveMsg('');
    const { data, error: rpcError } = await supabase.rpc('update_runner_name_by_cert', {
      p_bib: result.bib_number,
      p_last4: result._last4,
      p_new_name: editableName.trim(),
    });
    setSavingName(false);
    if (rpcError || !data?.ok) {
      setSaveMsg('Could not save name to database, but your download still uses your edit.');
    } else {
      setSaveMsg('Name spelling updated.');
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
      <div className="program-content flex flex-col min-h-screen">
        <SiteHeader />

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-14">
          {!result ? (
            <div className="max-w-lg mx-auto border border-rule bg-white">
              <div className="border-b border-rule px-6 py-3 bg-paper flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  Finisher Credential Desk
                </span>
                <span className="font-bangla text-xs text-forest">ই-সার্টিফিকেট</span>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                <div className="space-y-1.5">
                  <div
                    className="w-10 h-10 border border-rule bg-mint-wash flex items-center justify-center text-forest mb-4"
                    style={
                      brand.main_color_hex !== '#0E473A'
                        ? { color: brand.main_color_hex }
                        : undefined
                    }
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <h1
                    className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
                    style={{ color: brand.main_color_hex }}
                  >
                    Claim Your E-Certificate
                  </h1>
                  <p className="text-sm text-muted leading-relaxed">
                    Enter your BIB number and the last 4 digits of your registered WhatsApp number.
                  </p>
                </div>

                <form onSubmit={handleVerify} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted mb-1.5">
                      BIB Number (3, 4, or 5 digits)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={bib}
                      onChange={(e) => setBib(e.target.value)}
                      placeholder="1024"
                      className="w-full border border-rule px-4 py-3 text-base font-mono tabular tracking-wider text-ink outline-none focus:border-forest transition bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted mb-1.5">
                      Last 4 Digits of WhatsApp
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={last4}
                      onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="4821"
                      className="w-full border border-rule px-4 py-3 text-base font-mono tabular tracking-[0.25em] text-ink outline-none focus:border-forest transition bg-white"
                    />
                  </div>

                  {error && (
                    <div className="border border-signal/40 bg-red-50/40 px-3.5 py-2.5 text-xs text-signal leading-relaxed">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={checking}
                    className="w-full py-3.5 text-white font-semibold text-xs uppercase tracking-[0.14em] transition hover:opacity-95 disabled:opacity-50"
                    style={{ backgroundColor: brand.brand_color_hex }}
                  >
                    {checking ? 'Verifying...' : 'Verify & Open Certificate'}
                  </button>

                  <p className="text-[11px] text-muted pt-1 border-t border-rule/70">
                    Private verification ensures only the registered runner can access their certificate.
                  </p>
                </form>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setSaveMsg('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-muted hover:text-ink transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to verification
              </button>

              <div className="grid grid-cols-1 lg:grid-cols-12 border border-rule bg-white">
                {/* Live Certificate Canvas Preview */}
                <div className="lg:col-span-8 p-4 sm:p-6 bg-paper border-b lg:border-b-0 lg:border-r border-rule flex items-center">
                  <div className="w-full border border-rule bg-white overflow-hidden">
                    <canvas ref={canvasRef} className="w-full h-auto block" />
                  </div>
                </div>

                {/* Edit Name & Download Sidebar */}
                <div className="lg:col-span-4 p-5 sm:p-6 space-y-5 bg-white">
                  <div className="pb-4 border-b border-rule">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-mint-wash border border-forest/20 text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-forest mb-2">
                      <CheckCircle2 className="w-3 h-3" />
                      Verified · {String(result.category).toUpperCase()}
                    </div>
                    <h2 className="font-display text-xl font-bold text-ink">
                      Certificate Ready
                    </h2>
                  </div>

                  {/* Editable Name ONLY */}
                  <div>
                    <label className="block text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-muted mb-1.5">
                      Full Name (Editable Spelling)
                    </label>
                    <input
                      type="text"
                      value={editableName}
                      onChange={(e) => setEditableName(e.target.value)}
                      className="w-full border border-rule px-3.5 py-2.5 text-sm font-medium text-ink outline-none focus:border-forest transition"
                    />
                    {certSettings?.allow_name_save && (
                      <button
                        type="button"
                        onClick={handleSaveName}
                        disabled={savingName}
                        className="mt-2 text-xs font-medium underline underline-offset-2 text-forest hover:opacity-80"
                      >
                        {savingName ? 'Saving...' : 'Save corrected spelling to list'}
                      </button>
                    )}
                    {saveMsg && <p className="text-[11px] text-forest mt-1">{saveMsg}</p>}
                  </div>

                  {/* Locked Official Fields */}
                  <div className="border-t border-l border-rule">
                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-paper border-r border-b border-rule">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-muted">
                          BIB Number
                        </p>
                        <p className="font-mono tabular font-semibold text-sm text-ink">
                          #{result.bib_number}
                        </p>
                      </div>
                      <Lock className="w-3.5 h-3.5 text-muted" />
                    </div>

                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-mint-wash/60 border-r border-b border-rule">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-muted">
                          Official Finish Time
                        </p>
                        <p
                          className="font-mono tabular font-bold text-sm"
                          style={{ color: brand.brand_color_hex }}
                        >
                          {formatElapsedTime(result.elapsed_seconds, timeFormat)}
                        </p>
                      </div>
                      <Lock className="w-3.5 h-3.5 text-muted" />
                    </div>

                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-white border-r border-b border-rule">
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-wider text-muted">
                          Average Pace
                        </p>
                        <p className="font-mono tabular font-medium text-xs text-muted">
                          {formatPace(result.pace_sec_per_km)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Download Buttons */}
                  <div className="space-y-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleDownloadPng}
                      className="w-full py-3 text-white text-xs font-semibold uppercase tracking-[0.12em] flex items-center justify-center gap-2 transition hover:opacity-95"
                      style={{ backgroundColor: brand.brand_color_hex }}
                    >
                      <Download className="w-4 h-4" />
                      Download PNG (High-Res)
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="w-full py-2.5 border border-rule bg-white hover:bg-paper text-ink text-xs font-semibold uppercase tracking-[0.12em] flex items-center justify-center gap-2 transition"
                    >
                      <FileText className="w-4 h-4" />
                      Download PDF (Print)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
