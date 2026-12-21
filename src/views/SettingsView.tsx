import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sun,
  Moon,
  Shield,
} from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import { LANGUAGE_LABELS, type LanguageCode } from '../lib/domain';

export function SettingsView({
  theme,
  onToggleTheme,
}: {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}) {
  const { business, integrations, refreshIntegrations, updateBusiness } = useWorkspace();
  const [refreshing, setRefreshing] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [form, setForm] = useState({
    name: business.name,
    industry: business.industry || '',
    businessHours: business.businessHours || '',
    address: business.address || '',
    contactPhone: business.contactPhone || '',
    handoffPhone: business.handoffPhone || '',
    description: business.description || '',
    defaultLanguage: business.defaultLanguage,
  });

  const handleSaveBusiness = (e: FormEvent) => {
    e.preventDefault();
    updateBusiness(form);
    setSavedMsg('Assistant business details saved.');
    setTimeout(() => setSavedMsg(''), 3000);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshIntegrations();
    setRefreshing(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Settings</h1>
          <p className="text-sm text-muted-token mt-1">
            Assistant business info, appearance, privacy retention, and required services
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl surface-card hover:bg-[var(--bg-elevated)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Recheck Services
        </button>
      </div>

      {/* Business Profile used directly by Gemini tools */}
      <form onSubmit={handleSaveBusiness} className="surface-card rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold">Assistant Business Details</h2>
          <p className="text-xs text-muted-token mt-0.5">
            Shared with your AI agents when callers ask about hours, services, or contact details
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="biz-name" className="block text-xs font-medium text-muted-token mb-1.5">
              Business or assistant name
            </label>
            <input
              id="biz-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="biz-ind" className="block text-xs font-medium text-muted-token mb-1.5">
              Industry
            </label>
            <input
              id="biz-ind"
              type="text"
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              placeholder="Healthcare, Retail, Education..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="biz-hours" className="block text-xs font-medium text-muted-token mb-1.5">
              Business hours
            </label>
            <input
              id="biz-hours"
              type="text"
              value={form.businessHours}
              onChange={(e) => setForm({ ...form, businessHours: e.target.value })}
              placeholder="Mon–Sat, 9 AM – 7 PM IST"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
          <div>
            <label htmlFor="biz-lang" className="block text-xs font-medium text-muted-token mb-1.5">
              Default language
            </label>
            <select
              id="biz-lang"
              value={form.defaultLanguage}
              onChange={(e) =>
                setForm({ ...form, defaultLanguage: e.target.value as LanguageCode })
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            >
              {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((c) => (
                <option key={c} value={c}>
                  {LANGUAGE_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="biz-phone" className="block text-xs font-medium text-muted-token mb-1.5">
              Contact phone
            </label>
            <input
              id="biz-phone"
              type="tel"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              placeholder="+91 98XXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="biz-address" className="block text-xs font-medium text-muted-token mb-1.5">
              Address / location
            </label>
            <input
              id="biz-address"
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Bengaluru, Karnataka"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="biz-desc" className="block text-xs font-medium text-muted-token mb-1.5">
              Short description
            </label>
            <textarea
              id="biz-desc"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm"
            />
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[#22C55E]">{savedMsg}</span>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold cursor-pointer"
          >
            Save Details
          </button>
        </div>
      </form>

      {/* Appearance & Privacy */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="surface-card rounded-2xl p-6 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold">Theme Appearance</h2>
            <p className="text-xs text-muted-token mt-1">
              Default dark navy theme with optional light theme
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl surface-elevated text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F59E0B]" />
            ) : (
              <Moon className="w-4 h-4 text-[#3978FF]" />
            )}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        <div className="surface-card rounded-2xl p-6 flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#22C55E]" />
              <h2 className="font-display text-base font-semibold">Data Retention</h2>
            </div>
            <p className="text-xs text-muted-token mt-1">
              Call recording remains disabled unless explicit consent is granted.
            </p>
          </div>
          <select
            aria-label="Data retention period"
            value={business.dataRetentionDays || 90}
            onChange={(e) =>
              updateBusiness({ dataRetentionDays: Number(e.target.value) })
            }
            className="min-w-[116px] shrink-0 px-3.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-mono-num"
          >
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={180}>180 days</option>
            <option value={365}>365 days</option>
          </select>
        </div>
      </div>

      {/* Only required services */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="font-display text-base font-semibold">Required Services</h2>
          <p className="text-xs text-muted-token mt-0.5">
            Live environment check. Secret values are never displayed.
          </p>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {integrations.map((item) => (
            <div key={item.id} className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  {item.configured ? (
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  )}
                  <h3 className="text-sm font-semibold">{item.name}</h3>
                  <span className="text-xs text-muted-token">· {item.category}</span>
                </div>
                <p className="text-xs text-muted-token leading-relaxed">{item.description}</p>
                <p className="text-xs text-[var(--text-primary)] pt-1">{item.setupNote}</p>
                {item.missingVars.length > 0 && (
                  <p className="text-[11px] text-muted-token font-mono-num pt-1">
                    Missing variables: {item.missingVars.join(', ')}
                  </p>
                )}
              </div>
              <span
                className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                  item.configured ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                }`}
              >
                {item.configured ? 'Configured' : 'Setup Required'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
