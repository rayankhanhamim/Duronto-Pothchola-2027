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
      setError('Please enter your Bib Number.');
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
        'No runner matched that Bib Number and last 4 WhatsApp digits. Please double-check and try again.'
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
      setSaveMsg('Could not save name to database, but your download will still use your edit.');
    } else {
      setSaveMsg('Name spelling updated!');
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
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <SiteHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
        {!result ? (
          <div className="max-w-md mx-auto">
            <div className="text-center mb-8">
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center text-white mb-4 shadow-sm"
                style={{ backgroundColor: brand.brand_color_hex }}
              >
                <Award className="w-6 h-6" />
              </div>
              <h1
                className="text-2xl font-bold tracking-tight"
                style={{ color: brand.main_color_hex }}
              >
                Download Your E-Certificate
              </h1>
              <p className="text-sm text-neutral-500 mt-1.5">
                Enter your Bib Number and the last 4 digits of your registered WhatsApp number.
              </p>
            </div>

            <form
              onSubmit={handleVerify}
              className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4 shadow-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                  Bib Number (3, 4, or 5 digits)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={bib}
                  onChange={(e) => setBib(e.target.value)}
                  placeholder="e.g., 1024"
                  className="w-full rounded-xl border border-neutral-200 px-4 py-3 text-base font-mono tracking-wider outline-none focus:border-neutral-900 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                  Last 4 Digits of WhatsApp Number
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={last4}
                  onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="e.g., 4821"
                  className="w-full rounded-xl border border-neutral-200 px-4 py-3 text-base font-mono tracking-[0.25em] outline-none focus:border-neutral-900 transition"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 leading-relaxed">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={checking}
                className="w-full py-3 rounded-xl text-white font-semibold text-sm shadow-sm transition hover:opacity-95 disabled:opacity-50"
                style={{ backgroundColor: brand.brand_color_hex }}
              >
                {checking ? 'Verifying...' : 'Get My Certificate'}
              </button>

              <p className="text-[11px] text-center text-neutral-400 pt-1">
                Private verification ensures nobody else can download your certificate.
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
              className="inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to verification
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Live Certificate Preview */}
              <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-2xl p-4 shadow-sm">
                <div className="rounded-xl overflow-hidden border border-neutral-100 bg-neutral-50">
                  <canvas ref={canvasRef} className="w-full h-auto block" />
                </div>
              </div>

              {/* Edit Name & Download Panel */}
              <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-5 h-fit shadow-sm">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 mb-1">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified Finisher · {String(result.category).toUpperCase()}
                  </div>
                  <h2 className="text-lg font-bold text-neutral-900">
                    Your Certificate is Ready
                  </h2>
                </div>

                {/* Editable Name ONLY */}
                <div>
                  <label className="block text-xs font-semibold text-neutral-600 mb-1.5">
                    Full Name (you may fix spelling)
                  </label>
                  <input
                    type="text"
                    value={editableName}
                    onChange={(e) => setEditableName(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-neutral-900 transition"
                  />
                  {certSettings?.allow_name_save && (
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={savingName}
                      className="mt-2 text-xs font-medium underline underline-offset-2 text-neutral-600 hover:text-neutral-900"
                    >
                      {savingName ? 'Saving...' : 'Save corrected spelling to list'}
                    </button>
                  )}
                  {saveMsg && <p className="text-[11px] text-emerald-600 mt-1">{saveMsg}</p>}
                </div>

                {/* Locked Fields */}
                <div className="space-y-2.5 pt-3 border-t border-neutral-100">
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
                    <div>
                      <p className="text-[11px] text-neutral-500">Bib Number</p>
                      <p className="font-mono font-semibold text-sm text-neutral-900">
                        #{result.bib_number}
                      </p>
                    </div>
                    <Lock className="w-4 h-4 text-neutral-400" />
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200">
                    <div>
                      <p className="text-[11px] text-neutral-500">Finish Time</p>
                      <p
                        className="font-mono font-bold text-sm"
                        style={{ color: brand.brand_color_hex }}
                      >
                        {formatElapsedTime(result.elapsed_seconds, timeFormat)}
                      </p>
                    </div>
                    <Lock className="w-4 h-4 text-neutral-400" />
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-neutral-50 border border-neutral-200/70">
                    <div>
                      <p className="text-[11px] text-neutral-500">Average Pace</p>
                      <p className="font-mono font-medium text-xs text-neutral-700">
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
                    className="w-full py-3 rounded-xl text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition hover:opacity-95"
                    style={{ backgroundColor: brand.brand_color_hex }}
                  >
                    <Download className="w-4 h-4" />
                    Download PNG (High-Res)
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="w-full py-2.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 text-sm font-medium flex items-center justify-center gap-2 transition"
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
  );
}
