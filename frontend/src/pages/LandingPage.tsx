import React from 'react'
import { Link } from 'react-router-dom'
import {
  Wifi,
  ShieldCheck,
  Activity,
  Cpu,
  BrainCircuit,
  BarChart3,
  AlertTriangle,
  ArrowRight,
  Radio,
  Layers,
  GitBranch,
  Waves,
  Sparkles,
  CheckCircle2,
} from 'lucide-react'
import { WiSenseLogo } from '@/components/layout/WiSenseLogo'
import { Button, Badge } from '@/components/ui'

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL || 'https://github.com/Riddhima-06/wisense'

export function LandingPage() {
  return (
    <div className="min-h-screen bg-ws-bg text-ws-text overflow-x-hidden">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-ws-bg/85 backdrop-blur-md border-b border-ws-border/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/">
            <WiSenseLogo size="sm" />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-ws-muted">
            <a href="#features" className="hover:text-ws-text transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-ws-text transition-colors">
              Pipeline
            </a>
            <a href="#architecture" className="hover:text-ws-text transition-colors">
              Technology
            </a>
            <a href="#research" className="hover:text-ws-text transition-colors">
              Research
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="primary" size="sm">
                Launch Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative signal-grid-bg pt-20 pb-24 border-b border-ws-border/60">
        <div className="absolute inset-0 bg-gradient-to-b from-ws-accent/10 via-transparent to-ws-bg pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <Badge variant="cyan" className="mb-5 px-3 py-1">
              <Waves className="w-3.5 h-3.5" />
              Camera-Free Wireless Sensing Research Platform
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] bg-gradient-to-r from-white via-slate-100 to-cyan-200 bg-clip-text text-transparent">
              Understand Human Activity Through Wi-Fi.
            </h1>
            <p className="mt-6 text-base sm:text-lg text-ws-muted leading-relaxed max-w-2xl mx-auto">
              An intelligent wireless sensing platform that transforms Channel State Information into
              meaningful human activity insights — without relying on cameras.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Link to="/dashboard">
                <Button variant="primary" size="lg" className="shadow-glow">
                  Launch Dashboard
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <a href="#features">
                <Button variant="secondary" size="lg">
                  Explore Platform
                </Button>
              </a>
              <Link to="/experiments">
                <Button variant="outline" size="lg">
                  View Research
                </Button>
              </Link>
            </div>
          </div>

          {/* Animated Wireless Sensing Pipeline Illustration */}
          <div className="mt-16 max-w-6xl mx-auto glass-panel rounded-2xl p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-ws-cyan">
                  End-to-End CSI Sensing Architecture
                </p>
                <p className="text-xs text-ws-muted mt-0.5">
                  Conceptual flow from RF multipath propagation to real-time activity inference
                </p>
              </div>
              <Badge variant="outline">IEEE 802.11n/ac OFDM Subcarriers</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-center">
              {[
                {
                  step: '01',
                  title: 'Wi-Fi Transmitter',
                  desc: 'Broadcasts OFDM subcarriers across 2.4 / 5 GHz bands',
                  icon: Wifi,
                  color: 'text-blue-400 border-blue-500/30 bg-blue-500/10',
                },
                {
                  step: '02',
                  title: 'Human Interaction',
                  desc: 'Body movement perturbs multipath amplitude & phase',
                  icon: Activity,
                  color: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
                },
                {
                  step: '03',
                  title: 'CSI Receiver',
                  desc: 'Extracts complex channel matrices H(f, t) per packet',
                  icon: Radio,
                  color: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/10',
                },
                {
                  step: '04',
                  title: 'AI / Signal Engine',
                  desc: 'Filtering, windowing, SVM / RF / 1D-CNN / LSTM inference',
                  icon: BrainCircuit,
                  color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
                },
                {
                  step: '05',
                  title: 'Activity Prediction',
                  desc: 'Class probabilities, confidence gating & anomaly alerts',
                  icon: Sparkles,
                  color: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
                },
              ].map((node, idx) => {
                const Icon = node.icon
                return (
                  <div key={node.step} className="relative flex flex-col">
                    <div className="rounded-xl bg-ws-bg2/90 border border-ws-border p-4 h-full hover:border-ws-accent/50 transition-colors">
                      <div className="flex items-center justify-between mb-3">
                        <div className={`w-9 h-9 rounded-lg border flex items-center justify-center ${node.color}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="font-mono text-[11px] text-ws-muted">{node.step}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-ws-text">{node.title}</h3>
                      <p className="text-xs text-ws-muted mt-1 leading-relaxed">{node.desc}</p>
                    </div>
                    {idx < 4 && (
                      <div className="hidden md:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-10">
                        <ArrowRight className="w-4 h-4 text-ws-cyan animate-pulse" />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Subtle Animated Waveform SVG */}
            <div className="mt-6 rounded-xl bg-ws-bg/80 border border-ws-border/70 px-4 py-3 overflow-hidden">
              <div className="flex items-center justify-between text-[11px] font-mono text-ws-muted mb-1">
                <span>CONCEPTUAL MULTIPATH CSI ENVELOPE — |H(f, t)|</span>
                <span className="text-ws-cyan">Subcarriers k = 1…30 × 3 Rx Antennas</span>
              </div>
              <svg viewBox="0 0 900 70" className="w-full h-14" aria-hidden="true">
                <defs>
                  <linearGradient id="csiGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#3B82F6" />
                    <stop offset="50%" stopColor="#06B6D4" />
                    <stop offset="100%" stopColor="#22C55E" />
                  </linearGradient>
                </defs>
                <path
                  d="M0,38 Q45,15 90,36 T180,32 T270,22 T360,44 T450,18 T540,40 T630,28 T720,46 T810,24 T900,35"
                  fill="none"
                  stroke="url(#csiGrad1)"
                  strokeWidth="2.4"
                  className="animate-wave"
                />
                <path
                  d="M0,44 Q45,56 90,40 T180,48 T270,35 T360,26 T450,50 T540,30 T630,45 T720,25 T810,42 T900,38"
                  fill="none"
                  stroke="#3B82F6"
                  strokeOpacity="0.45"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-ws-cyan">Capabilities</p>
          <h2 className="text-3xl font-bold tracking-tight mt-2">
            Built for rigorous wireless sensing research.
          </h2>
          <p className="text-ws-muted mt-3">
            Every workflow is backed by real signal processing pipelines, leak-free ML evaluation, and honest hardware integration boundaries.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mt-12">
          {[
            {
              icon: ShieldCheck,
              title: 'Camera-Free Sensing',
              desc: 'Privacy-preserving activity inference using ambient Wi-Fi Channel State Information rather than optical cameras or wearables.',
            },
            {
              icon: Waves,
              title: 'Real-Time Signal Analysis',
              desc: 'Interactive Butterworth, moving average, median filtering, outlier handling, normalisation and sliding-window segmentation.',
            },
            {
              icon: BrainCircuit,
              title: 'AI Activity Recognition',
              desc: 'Train and benchmark SVM, Random Forest, KNN, 1D-CNN, LSTM and CNN-LSTM models with subject-independent split support.',
            },
            {
              icon: AlertTriangle,
              title: 'Anomaly & Unknown Detection',
              desc: 'Separates classifier confidence gating from unsupervised Isolation Forest anomaly scoring so unfamiliar patterns are flagged honestly.',
            },
            {
              icon: BarChart3,
              title: 'Research Analytics & SHAP',
              desc: 'Confusion matrices, macro/weighted F1, ROC-AUC, inference latency profiling, feature importance, SHAP explanations and PDF/CSV reports.',
            },
            {
              icon: Cpu,
              title: 'Extensible Wireless Architecture',
              desc: 'Modular dataset adapters (UT-HAR ready; WiFi-Wild, Widar 3.0, WiAR interfaces) and ESP32 CSI receiver transport adapters.',
            },
          ].map((f) => {
            const Icon = f.icon
            return (
              <div
                key={f.title}
                className="rounded-xl bg-ws-card border border-ws-border p-6 hover:border-ws-accent/40 transition-colors"
              >
                <div className="w-10 h-10 rounded-lg bg-ws-accent/15 border border-ws-accent/30 flex items-center justify-center text-ws-cyan mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-ws-text">{f.title}</h3>
                <p className="text-sm text-ws-muted mt-2 leading-relaxed">{f.desc}</p>
              </div>
            )
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 bg-ws-bg2/60 border-y border-ws-border/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-ws-cyan">Methodology</p>
            <h2 className="text-3xl font-bold tracking-tight mt-2">How WiSense works</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mt-10">
            {[
              ['1. Capture CSI', 'Upload UT-HAR / custom CSV, NPZ, NPY recordings or connect an ESP32 CSI bridge.'],
              ['2. Process Signals', 'Denoise amplitudes and phases with reproducible filters and outlier handling.'],
              ['3. Extract Features', 'Compute statistical, energy, RMS, spectral entropy and subcarrier features.'],
              ['4. Apply Machine Learning', 'Fit scalers strictly on training folds and train traditional or PyTorch models.'],
              ['5. Display Predictions', 'Inspect real-time activity labels, probabilities, anomalies and audit reports.'],
            ].map(([title, body]) => (
              <div key={title} className="rounded-xl bg-ws-card border border-ws-border p-5">
                <p className="text-sm font-semibold text-ws-cyan">{title}</p>
                <p className="text-xs text-ws-muted mt-2 leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tech Stack & Research Applications */}
      <section id="architecture" className="py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-ws-cyan">
              Technology Stack
            </p>
            <h2 className="text-2xl font-bold tracking-tight mt-2">
              Modular monolith engineered for reproducibility
            </h2>
            <p className="text-sm text-ws-muted mt-3">
              Clean separation between the interactive React workspace, FastAPI REST/WebSocket control plane, PostgreSQL metadata store, and the standalone Python ML engine.
            </p>
            <div className="grid grid-cols-2 gap-3 mt-6">
              {[
                ['Frontend', 'React 19, TypeScript, Vite, Tailwind CSS, Recharts, TanStack Query'],
                ['Backend', 'Python 3.11, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, WebSockets'],
                ['ML & DSP', 'NumPy, SciPy, Pandas, Scikit-learn, PyTorch, SHAP, Joblib'],
                ['Infrastructure', 'PostgreSQL, Docker Compose, Pytest, Vitest & Testing Library'],
              ].map(([cat, stack]) => (
                <div key={cat} className="rounded-xl bg-ws-card border border-ws-border p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ws-text">
                    <Layers className="w-3.5 h-3.5 text-ws-accent" />
                    {cat}
                  </div>
                  <p className="text-xs text-ws-muted mt-1.5 leading-relaxed">{stack}</p>
                </div>
              ))}
            </div>
          </div>

          <div id="research">
            <p className="text-xs font-semibold uppercase tracking-widest text-ws-cyan">
              Research & Applications
            </p>
            <h2 className="text-2xl font-bold tracking-tight mt-2">
              Designed for wireless sensing benchmarks
            </h2>
            <p className="text-sm text-ws-muted mt-3">
              Supports the UT-HAR activity recognition schema out of the box, with extensible adapter interfaces for multi-environment datasets and hardware research.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                'Ambient assisted living & non-intrusive activity analytics (experimental research only)',
                'Smart building occupancy, motion profiling and energy automation research',
                'Cross-model benchmarking between hand-crafted DSP features and deep sequence networks',
                'Open-set unknown activity rejection and RF anomaly investigation',
                'ESP32-S3 / Intel 5300 / Nexmon CSI receiver adapter prototyping',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-ws-muted">
                  <CheckCircle2 className="w-4 h-4 text-ws-success shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-ws-border bg-ws-bg2/80 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div>
            <WiSenseLogo size="sm" showTagline />
            <p className="text-xs text-ws-muted mt-2">
              Wi-Fi CSI Human Activity Recognition & Wireless Sensing Research Platform.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs text-ws-muted">
            <Link to="/dashboard" className="hover:text-ws-text">
              Dashboard
            </Link>
            <Link to="/datasets" className="hover:text-ws-text">
              Dataset Lab
            </Link>
            <Link to="/models" className="hover:text-ws-text">
              AI Model Lab
            </Link>
            <Link to="/experiments" className="hover:text-ws-text">
              Experiments
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-ws-cyan hover:underline"
            >
              <GitBranch className="w-3.5 h-3.5" />
              GitHub Repository
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
