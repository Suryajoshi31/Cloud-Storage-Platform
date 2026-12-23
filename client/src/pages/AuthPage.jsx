import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Cloud, Share2, Layers, Sparkles, Moon, Sun, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Logo } from '../components/Logo';

export function AuthPage({ defaultMode = 'login' }) {
  const [mode, setMode] = useState(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { login, register, theme, toggleTheme } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await login(email, password);
        toast(`Welcome back, ${user.name}`);
      } else {
        const user = await register(name, email, password);
        toast(`Vault created for ${user.name}`);
      }
      navigate('/');
    } catch (err) {
      toast(err.response?.data?.message || 'Authentication failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role) => {
    setMode('login');
    if (role === 'admin') {
      setEmail('admin@stratavault.io');
      setPassword('Admin@1234');
    } else {
      setEmail('demo@stratavault.io');
      setPassword('Demo@1234');
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Editorial Showcase */}
      <div className="lg:w-[54%] relative overflow-hidden bg-[#151412] text-[#F5F2EB] p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        {/* Subtle decorative radial glows */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-25"
          style={{ background: 'radial-gradient(circle, #D95D39, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-20"
          style={{ background: 'radial-gradient(circle, #2F6F5E, transparent 70%)' }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#D95D39] flex items-center justify-center font-extrabold text-white text-sm">
              SV
            </div>
            <div>
              <div className="font-extrabold tracking-tight text-base leading-none">
                Strata<span className="text-[#F06A42]">Vault</span>
              </div>
              <div className="text-[10px] font-mono-tech uppercase tracking-widest text-[#9C968A] mt-0.5">
                MERN • AWS S3 (ap-south-1)
              </div>
            </div>
          </div>

          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/15 transition text-white"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="relative z-10 my-12 lg:my-0 space-y-6 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-mono-tech text-[#F3B098]">
            <Sparkles className="w-3.5 h-3.5" />
            Spatial Cloud Storage & Smart Sharing
          </div>
          <h1 className="font-serif-display text-5xl sm:text-6xl leading-[1.04] tracking-tight">
            Your files, organized like an <span className="italic text-[#F06A42]">architectural</span> vault.
          </h1>
          <p className="text-sm sm:text-base text-[#B8B2A6] leading-relaxed">
            Upload, preview, cluster, and share files across every device with AWS S3 durability,
            SHA-256 deduplication, password-protected QR links, and role-based administrator governance.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3">
            {[
              { icon: Cloud, title: 'AWS S3 + MongoDB Atlas', desc: 'Scalable object storage in ap-south-1' },
              { icon: Share2, title: 'Smart Links & QR Handoff', desc: 'Password, expiry & max-download controls' },
              { icon: Layers, title: 'Smart Cluster & Previews', desc: 'Images, PDFs, audio, video & source code' },
              { icon: ShieldCheck, title: 'User & Admin Governance', desc: 'Quota controls, device sessions & audit trail' },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#D95D39]/20 text-[#F06A42] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">{feat.title}</p>
                    <p className="text-[11px] text-[#9C968A] mt-0.5">{feat.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono-tech text-[#8D877B]">
          <span>SHA-256 Verified Payloads</span>
          <span>End-to-End JWT Session Control</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 bg-[var(--bg-canvas)]">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <Logo subtitle="Cloud Storage Platform" />
          </div>

          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">
              {mode === 'login' ? 'Sign in to your vault' : 'Create your cloud vault'}
            </h2>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              {mode === 'login'
                ? 'Access your files seamlessly from any device.'
                : 'Start with 1 GB of instant cloud storage and smart sharing.'}
            </p>
          </div>

          {/* Mode switcher */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-xs font-bold transition ${mode === 'login' ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-ink)]' : 'text-[var(--text-muted)]'
                }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-2 rounded-lg text-xs font-bold transition ${mode === 'register'
                ? 'bg-[var(--bg-surface)] shadow-sm text-[var(--text-ink)]'
                : 'text-[var(--text-muted)]'
                }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Surya Narayan"
                  className="w-full px-4 py-3 rounded-xl text-sm surface-card focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1.5">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder=""
                className="w-full px-4 py-3 rounded-xl text-sm surface-card focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder=""
                  className="w-full pl-4 pr-11 py-3 rounded-xl text-sm surface-card focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-ink)] hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 transition disabled:opacity-50 shadow-sm cursor-pointer"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {submitting ? 'Authenticating...' : mode === 'login' ? 'Enter Vault' : 'Create Vault Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Quick Role Demo Access */}
          <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
            <p className="text-[11px] font-mono-tech uppercase tracking-wider text-[var(--text-muted)]">
              Instant Role Demo Credentials
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemo('user')}
                className="p-3 rounded-xl surface-card hover:border-[var(--accent)] text-left transition cursor-pointer"
              >
                <div className="text-xs font-bold">Normal User</div>
                <div className="text-[11px] font-mono-tech text-[var(--text-muted)] truncate mt-0.5">
                  demo@stratavault.io
                </div>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin')}
                className="p-3 rounded-xl surface-card hover:border-[var(--accent)] text-left transition cursor-pointer"
              >
                <div className="text-xs font-bold flex items-center gap-1.5">
                  Administrator
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                </div>
                <div className="text-[11px] font-mono-tech text-[var(--text-muted)] truncate mt-0.5">
                  admin@stratavault.io
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
