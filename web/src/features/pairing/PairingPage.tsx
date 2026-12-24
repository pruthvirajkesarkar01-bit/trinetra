import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Check, CheckCircle2, Clock, Copy, RefreshCw, ShieldAlert, Smartphone } from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { useDeviceStore } from '../../app/DeviceStoreContext';
import { DashboardLayout } from '../../components/DashboardLayout';

export function PairingPage() {
  const { authMode } = useAuth();
  const {
    pairingRequest,
    pairingLoading,
    pairingError,
    generatePairingRequest,
    simulatePairingApproval,
    expirePairingRequest,
  } = useDeviceStore();
  const navigate = useNavigate();
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [copiedPayload, setCopiedPayload] = useState(false);

  useEffect(() => {
    if (!pairingRequest && !pairingLoading && !pairingError) {
      generatePairingRequest();
    }
  }, [pairingRequest, pairingLoading, pairingError, generatePairingRequest]);

  useEffect(() => {
    if (!pairingRequest || pairingRequest.status !== 'pending') return;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((pairingRequest.expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        expirePairingRequest();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [pairingRequest, expirePairingRequest]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <DashboardLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">Pair New Android Device</h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate a short-lived, single-use pairing request and approve it on your phone.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* QR Card */}
          <div className="md:col-span-6 rounded-2xl border border-slate-800 bg-navy-900 p-6 flex flex-col items-center justify-center text-center">
            {pairingLoading ? (
              <div className="py-12 space-y-3">
                <RefreshCw className="h-8 w-8 text-azure-400 animate-spin mx-auto" />
                <p className="text-sm text-slate-300">Generating secure pairing QR code...</p>
              </div>
            ) : pairingError ? (
              <div className="py-8 space-y-4">
                <ShieldAlert className="h-12 w-12 text-rose-400 mx-auto" />
                <h2 className="text-lg font-semibold text-white">Could Not Generate QR Code</h2>
                <p className="text-sm text-rose-300">{pairingError}</p>
                <button
                  type="button"
                  onClick={() => generatePairingRequest()}
                  className="inline-flex items-center gap-2 rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2.5 text-xs font-semibold text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry
                </button>
              </div>
            ) : pairingRequest?.status === 'approved' ? (
              <div className="py-8 space-y-4">
                <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
                <h2 className="text-lg font-semibold text-white">Device Paired Successfully</h2>
                <p className="text-sm text-slate-400">
                  <span className="text-white font-medium">{pairingRequest.approvedDeviceName}</span>{' '}
                  has been bound to your TRINETRA account.
                </p>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Go to Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => generatePairingRequest()}
                    className="rounded-xl border border-slate-700 bg-navy-800 hover:bg-navy-700 px-4 py-2 text-xs font-semibold text-slate-200"
                  >
                    Pair Another
                  </button>
                </div>
              </div>
            ) : pairingRequest?.status === 'expired' ? (
              <div className="py-8 space-y-4">
                <ShieldAlert className="h-12 w-12 text-amber-400 mx-auto" />
                <h2 className="text-lg font-semibold text-white">Pairing Code Expired</h2>
                <p className="text-sm text-slate-400">
                  For security, pairing tokens expire after 2 minutes and cannot be reused.
                </p>
                <button
                  id="regenerate-qr-btn"
                  type="button"
                  onClick={() => generatePairingRequest()}
                  className="inline-flex items-center gap-2 rounded-xl bg-azure-600 hover:bg-azure-500 px-4 py-2.5 text-xs font-semibold text-white"
                >
                  <RefreshCw className="h-4 w-4" />
                  Generate New QR Code
                </button>
              </div>
            ) : pairingRequest ? (
              <div className="space-y-5 w-full flex flex-col items-center">
                <div className="rounded-2xl bg-white p-4 shadow-lg">
                  <QRCodeSVG value={pairingRequest.qrPayload} size={208} level="M" />
                </div>

                <div className="flex items-center gap-2 rounded-full border border-slate-700/80 bg-navy-950 px-3.5 py-1.5 text-xs">
                  <Clock className="h-3.5 w-3.5 text-azure-400" />
                  <span className="text-slate-300">Expires in</span>
                  <span className="font-mono font-semibold text-white">
                    {mm}:{ss}
                  </span>
                </div>

                <p className="font-mono text-[11px] text-slate-500">
                  Token ID: {pairingRequest.pairingId}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 w-full border-t border-slate-800/80">
                  <button
                    id="refresh-qr-btn"
                    type="button"
                    onClick={() => generatePairingRequest()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-800 hover:bg-navy-700 px-3.5 py-2 text-xs font-medium text-slate-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Regenerate
                  </button>
                  <button
                    id="copy-qr-json-btn"
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pairingRequest.qrPayload);
                      setCopiedPayload(true);
                      window.setTimeout(() => setCopiedPayload(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-navy-800 hover:bg-navy-700 px-3.5 py-2 text-xs font-medium text-slate-200"
                  >
                    {copiedPayload ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedPayload ? 'Copied JSON' : 'Copy QR JSON'}
                  </button>
                  {authMode === 'local' ? (
                    <button
                      id="simulate-approve-btn"
                      type="button"
                      onClick={() => simulatePairingApproval()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-azure-600/20 border border-azure-500/40 hover:bg-azure-600/30 px-3.5 py-2 text-xs font-medium text-azure-300"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      Preview Approval
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Pairing Instructions */}
          <div className="md:col-span-6 rounded-2xl border border-slate-800 bg-navy-900 p-6 space-y-5">
            <h2 className="text-base font-semibold text-white">Secure Pairing Checklist</h2>
            <ol className="space-y-3.5 text-sm text-slate-300">
              <li className="flex gap-3">
                <span className="font-mono text-xs text-azure-400 mt-0.5">01</span>
                <span>Open the TRINETRA app on your Android phone and tap &ldquo;Pair Device&rdquo;.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-azure-400 mt-0.5">02</span>
                <span>Scan the single-use QR code displayed on this screen.</span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-azure-400 mt-0.5">03</span>
                <span>
                  Review the account email and session policy shown on the Android confirmation dialog.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-xs text-azure-400 mt-0.5">04</span>
                <span>
                  Tap &ldquo;Approve Pairing&rdquo; to bind the device with an encrypted hardware-backed
                  credential.
                </span>
              </li>
            </ol>

            <div className="rounded-xl border border-slate-800 bg-navy-950/70 p-4 text-xs text-slate-400 leading-relaxed">
              Pairing requests automatically expire after 120 seconds and are invalidated immediately
              after a single approval or rejection.
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
