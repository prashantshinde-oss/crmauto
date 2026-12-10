import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Database,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import { IMG_ELECTRIC_SEDAN } from '../constants/images';
import {
  apiLogin,
  fetchLoginDirectory,
  type LoginDirectoryCompany,
} from '../services/apiClient';
import { CompanyTenant, CompanyUser } from '../types';

interface LoginScreenProps {
  onLoginSuccess: (payload: {
    token: string;
    company: CompanyTenant;
    user: CompanyUser;
  }) => void;
}

const DEMO_PIN_HINTS: Record<string, string> = {
  'vikram@apexcrestmotors.in': '1111',
  'rohan@apexcrestmotors.in': '1001',
  'ananya@apexcrestmotors.in': '1002',
  'rajesh@sterlingoverland.in': '2222',
  'karthik@sterlingoverland.in': '2001',
  'natasha@veloceelectra.in': '3333',
  'kabir@veloceelectra.in': '3001',
};

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [directory, setDirectory] = useState<LoginDirectoryCompany[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [pin, setPin] = useState<string>('');
  const [showPin, setShowPin] = useState<boolean>(false);
  const [loadingDir, setLoadingDir] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { companies } = await fetchLoginDirectory();
        if (!mounted) return;
        setDirectory(companies);
        if (companies.length > 0) {
          const first = companies[0];
          setSelectedCompanyId(first.id);
          const defaultStaff =
            first.staffHints.find((s) => s.role === 'salesperson') ?? first.staffHints[0];
          if (defaultStaff) {
            setEmail(defaultStaff.email);
            setPin(DEMO_PIN_HINTS[defaultStaff.email] ?? '');
          }
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Could not load dealerships.');
        }
      } finally {
        if (mounted) setLoadingDir(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const selectedCompany = useMemo(
    () => directory.find((c) => c.id === selectedCompanyId) ?? directory[0],
    [directory, selectedCompanyId]
  );

  const handleCompanyChange = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setError('');
    const comp = directory.find((c) => c.id === companyId);
    const defaultStaff =
      comp?.staffHints.find((s) => s.role === 'salesperson') ?? comp?.staffHints[0];
    if (defaultStaff) {
      setEmail(defaultStaff.email);
      setPin(DEMO_PIN_HINTS[defaultStaff.email] ?? '');
    } else {
      setEmail('');
      setPin('');
    }
  };

  const handleSelectStaff = (staffEmail: string) => {
    setEmail(staffEmail);
    setPin(DEMO_PIN_HINTS[staffEmail] ?? '1234');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !email.trim() || !pin.trim()) {
      setError('Please choose your dealership and enter your work email and PIN.');
      return;
    }

    try {
      setSubmitting(true);
      setError('');
      const result = await apiLogin({
        companyId: selectedCompanyId,
        email: email.trim(),
        pin: pin.trim(),
      });
      onLoginSuccess(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const accent = selectedCompany?.accentColor ?? '#1D4ED8';

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F6F9] text-slate-900">
      {/* Left Executive Showroom Showcase Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-[#0B1220] text-white flex-col justify-between p-10 overflow-hidden">
        <img
          src={IMG_ELECTRIC_SEDAN}
          alt="Modern automobile showroom floor"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/70 to-[#0B1220]/45" />

        <div className="relative z-10 flex items-center justify-between">
          <span className="text-xl font-bold tracking-tight font-display">AutoPulse CRM</span>
          <span className="text-xs text-slate-300 font-medium">
            Multi-Dealership Showroom Platform
          </span>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight font-display">
            Every showroom enquiry, follow-up, and WhatsApp quotation in one place.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Built for automobile dealerships running separate company databases with mobile-first sales tracking and instant budget-matched PDF quotes.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2 border-t border-white/15 text-xs text-slate-200">
            <div className="flex items-center gap-3">
              <Database className="h-4 w-4 text-slate-300 shrink-0" />
              <span>Isolated company partitions under separate dealership workspaces</span>
            </div>
            <div className="flex items-center gap-3">
              <Smartphone className="h-4 w-4 text-slate-300 shrink-0" />
              <span>Mobile showroom pipeline with user-scoped follow-up reminders</span>
            </div>
            <div className="flex items-center gap-3">
              <FileText className="h-4 w-4 text-slate-300 shrink-0" />
              <span>One-tap proforma PDF quotation & WhatsApp customer delivery</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Authorized Showroom Portal · Encrypted Session Access
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:col-span-6 flex flex-col justify-center items-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand Header */}
          <div className="lg:hidden text-center space-y-1">
            <span className="text-xl font-bold tracking-tight text-slate-900 font-display block">
              AutoPulse CRM
            </span>
            <p className="text-xs text-slate-500">
              Showroom Sales & Dealership Admin Sign-In
            </p>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: accent }}
                />
                <span className="text-xs font-semibold text-slate-500">
                  Dealership Workspace Sign-In
                </span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 font-display">
                Sign in to your showroom
              </h2>
              <p className="text-xs text-slate-500">
                Select your automobile company and authenticate with your advisor PIN.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {loadingDir ? (
              <div className="space-y-3 py-4">
                <div className="h-11 bg-slate-100 rounded-xl animate-pulse" />
                <div className="h-11 bg-slate-100 rounded-xl animate-pulse" />
                <div className="h-11 bg-slate-100 rounded-xl animate-pulse" />
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Automobile Company / Dealership
                  </label>
                  <div className="relative">
                    <Building2 className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      aria-label="Automobile Company"
                      value={selectedCompanyId}
                      onChange={(e) => handleCompanyChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
                    >
                      {directory.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="advisor@dealership.in"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Showroom PIN
                  </label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPin ? 'text' : 'password'}
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Enter 4-digit PIN"
                      className="w-full rounded-xl border border-slate-200 pl-10 pr-11 py-2.5 text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900 min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                    >
                      {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-white text-sm font-semibold transition-opacity hover:opacity-95 disabled:opacity-60 min-h-[46px]"
                  style={{ backgroundColor: accent }}
                >
                  <span>{submitting ? 'Signing in...' : 'Sign In to Showroom'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* Quick Staff Selector for Preview & Testing */}
            {selectedCompany && selectedCompany.staffHints.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-500">
                  Quick Account Fill ({selectedCompany.name})
                </p>
                <div className="space-y-1.5">
                  {selectedCompany.staffHints.map((staff) => {
                    const isSelected = email.toLowerCase() === staff.email.toLowerCase();
                    const demoPin = DEMO_PIN_HINTS[staff.email];
                    return (
                      <button
                        key={staff.id}
                        type="button"
                        onClick={() => handleSelectStaff(staff.email)}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors min-h-[42px] ${
                          isSelected
                            ? 'border-slate-900 bg-slate-50'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {staff.role === 'admin' ? (
                            <ShieldCheck className="h-3.5 w-3.5 text-slate-700 shrink-0" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900 block truncate">
                              {staff.name}
                            </span>
                            <span className="text-[11px] text-slate-500 block truncate">
                              {staff.designation} · {staff.role === 'admin' ? 'Admin' : 'Salesperson'}
                            </span>
                          </div>
                        </div>
                        {demoPin && (
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            PIN {demoPin}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
