import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Lock,
  MonitorSmartphone,
  QrCode,
  Radio,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { TrinetraLogo } from '../../components/TrinetraLogo';

const FEATURES = [
  {
    icon: MonitorSmartphone,
    title: 'Low-Latency Screen Streaming',
    description:
      'Hardware-accelerated WebRTC video over DTLS-SRTP adapts dynamically across Wi-Fi and cellular networks.',
  },
  {
    icon: QrCode,
    title: 'Single-Use QR Pairing',
    description:
      'Expiring cryptographic pairing tokens bind each Android device to your verified account only after explicit phone-side approval.',
  },
  {
    icon: Wifi,
    title: 'Cross-Network STUN & TURN',
    description:
      'Works seamlessly when laptop and phone sit on separate networks or carrier CGNAT, using ephemeral TURN relay credentials.',
  },
  {
    icon: Smartphone,
    title: 'Consent-Gated Remote Control',
    description:
      'Touch, scroll, keyboard, and navigation commands run strictly via Android AccessibilityService with an on-screen Emergency Stop.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Authenticate & Generate QR',
    detail:
      'Sign in to your TRINETRA workspace and generate a time-limited, single-use pairing QR code.',
  },
  {
    step: '02',
    title: 'Approve on Android',
    detail:
      'Scan the QR in the TRINETRA Android app, verify your account details, and approve system screen-sharing consent.',
  },
  {
    step: '03',
    title: 'Support in Real Time',
    detail:
      'Inspect live battery/network telemetry, view the screen cleanly, and perform supported remote interactions.',
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-navy-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800/80 bg-navy-900/75 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" aria-label="TRINETRA Home">
            <TrinetraLogo />
          </Link>
          <div className="flex items-center gap-3">
            <Link
              id="landing-login-btn"
              to="/login"
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-200 hover:text-white hover:bg-navy-800 transition-colors"
            >
              Sign in
            </Link>
            <Link
              id="landing-register-btn"
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-azure-600 hover:bg-azure-500 px-4 py-2 text-sm font-medium text-white transition-colors"
            >
              Create Account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-azure-400 mb-4">
              Android Remote Support Platform
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.15]">
              Secure, consent-first remote support for your Android devices.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              TRINETRA connects your web console to your own Android hardware over the internet
              with real-time WebRTC screen streaming, verified QR pairing, and transparent
              OS-compliant controls.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                id="hero-register-btn"
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-azure-600 hover:bg-azure-500 px-6 py-3 text-sm font-semibold text-white transition-colors"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                id="hero-login-btn"
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-navy-900 hover:bg-navy-800 px-6 py-3 text-sm font-semibold text-slate-200 transition-colors"
              >
                Operator Sign In
              </Link>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-slate-800/90 bg-navy-900/80 p-6 flex flex-col gap-3"
                >
                  <div className="h-10 w-10 rounded-lg bg-navy-800 border border-slate-700/70 flex items-center justify-center text-azure-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-semibold text-white">{feature.title}</h2>
                  <p className="text-sm text-slate-400 leading-relaxed">{feature.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section className="border-t border-slate-800/70 bg-navy-900/40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <h2 className="text-2xl font-semibold text-white tracking-tight">How TRINETRA Works</h2>
            <p className="mt-2 text-sm text-slate-400 max-w-2xl">
              Every connection requires explicit device ownership and visible Android-side consent.
            </p>
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-800/80 bg-navy-900 p-6"
                >
                  <span className="font-mono text-xs font-semibold text-azure-400">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-2 text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Security Commitments */}
        <section className="border-t border-slate-800/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
            <div className="rounded-2xl border border-slate-800 bg-navy-900/90 p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-azure-400">
                  <ShieldCheck className="h-4 w-4" />
                  Security &amp; Consent Architecture
                </div>
                <h2 className="text-2xl font-semibold text-white">
                  Zero hidden capture. Full Android compliance.
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  TRINETRA enforces Android&apos;s official MediaProjection consent prompt before
                  each stream, displays a persistent notification with a one-tap Stop action, and
                  never bypasses lock screens, DRM, or secure payment views.
                </p>
              </div>
              <div className="lg:col-span-5 space-y-3 text-sm text-slate-300">
                <div className="flex items-start gap-3 rounded-xl bg-navy-800/70 border border-slate-800 p-3.5">
                  <Lock className="h-4 w-4 text-azure-400 mt-0.5 shrink-0" />
                  <span>DTLS-SRTP encrypted WebRTC media &amp; short-lived session tokens</span>
                </div>
                <div className="flex items-start gap-3 rounded-xl bg-navy-800/70 border border-slate-800 p-3.5">
                  <Radio className="h-4 w-4 text-azure-400 mt-0.5 shrink-0" />
                  <span>Visible active-control indicator and instant emergency disconnect</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 bg-navy-900/50 py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>TRINETRA — shiva is watching you</span>
          <span>Authorized Android Remote Support Platform</span>
        </div>
      </footer>
    </div>
  );
}
