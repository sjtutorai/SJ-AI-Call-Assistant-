import { useMemo, useState, type FormEvent } from 'react';
import {
  Phone,
  Plus,
  Trash2,
  AlertCircle,
  Copy,
  Check,
  Smartphone,
  PhoneIncoming,
  Clock,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import {
  buildCarrierForwardingCodes,
  buildExotelRingFirstFlow,
  type AnswerMode,
} from '../lib/domain';
import {
  AndroidPermissionsSection,
  ContactsCallerIdSection,
} from '../components/ContactsPermissionsPanel';

interface PhoneNumbersViewProps {
  onTestRingFlow?: () => void;
}

type PhoneTab = 'routing' | 'contacts' | 'permissions';

const TIMEOUT_OPTIONS = [5, 10, 15, 20, 25, 30];

export function PhoneNumbersView({ onTestRingFlow }: PhoneNumbersViewProps) {
  const {
    business,
    updateBusiness,
    phoneNumbers,
    contacts,
    agents,
    integrations,
    addPhoneNumber,
    updatePhoneNumber,
    deletePhoneNumber,
  } = useWorkspace();
  const exotel = integrations.find((i) => i.id === 'exotel');

  const [activeTab, setActiveTab] = useState<PhoneTab>('routing');
  const [registeredNumber, setRegisteredNumber] = useState(business.registeredNumber || '');
  const [answerMode, setAnswerMode] = useState<AnswerMode>(
    business.answerMode === 'ai_immediate' ? 'ai_immediate' : 'ring_then_ai'
  );
  const [ringTimeoutSeconds, setRingTimeoutSeconds] = useState<number>(
    business.ringTimeoutSeconds ?? 15
  );
  const [routingSaved, setRoutingSaved] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [number, setNumber] = useState('');
  const [label, setLabel] = useState('');
  const [assignedAgentId, setAssignedAgentId] = useState(agents[0]?.id || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const primaryExotelNumber = phoneNumbers[0]?.number || '';
  const forwardingCodes = useMemo(
    () => buildCarrierForwardingCodes(primaryExotelNumber, ringTimeoutSeconds),
    [primaryExotelNumber, ringTimeoutSeconds]
  );

  const activeAgentName =
    agents.find((a) => a.status === 'active')?.name || agents[0]?.name || 'AI Assistant';

  const routingFlow = useMemo(
    () =>
      buildExotelRingFirstFlow({
        answerMode,
        registeredNumber,
        ringTimeoutSeconds,
        ownerDisplayName: business.name,
        agentName: activeAgentName,
      }),
    [activeAgentName, answerMode, business.name, registeredNumber, ringTimeoutSeconds]
  );

  const handleSaveRouting = (e: FormEvent) => {
    e.preventDefault();
    updateBusiness({
      registeredNumber: registeredNumber.trim(),
      answerMode,
      ringTimeoutSeconds,
    });
    setRoutingSaved('Call answering rule saved.');
    setTimeout(() => setRoutingSaved(''), 3000);
  };

  const copyCode = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCode(key);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = number.trim();
    if (cleaned.length < 8 || !/^[+0-9\s\-()]+$/.test(cleaned)) {
      setError('Enter a valid Indian phone number (e.g. +91 80XXXXXXXX).');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await addPhoneNumber({
        number: cleaned,
        label: label.trim() || 'Inbound Line',
        assignedAgentId,
      });
      setNumber('');
      setLabel('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register number.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Phone Numbers & Call Routing</h1>
          <p className="text-sm text-muted-token mt-1">
            Ring your phone first for a few seconds, then automatically continue the call with AI
          </p>
        </div>
        {onTestRingFlow && (
          <button
            type="button"
            onClick={onTestRingFlow}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PhoneIncoming className="w-4 h-4" />
            Try Ring-First Call
          </button>
        )}
      </div>

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Phone and caller settings"
        className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] w-fit max-w-full overflow-x-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'routing'}
          onClick={() => setActiveTab('routing')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
            activeTab === 'routing'
              ? 'bg-[#3978FF] text-white'
              : 'text-muted-token hover:text-[var(--text-primary)]'
          }`}
        >
          <Phone className="w-3.5 h-3.5" />
          Routing & Exotel
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'contacts'}
          onClick={() => setActiveTab('contacts')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
            activeTab === 'contacts'
              ? 'bg-[#3978FF] text-white'
              : 'text-muted-token hover:text-[var(--text-primary)]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Contacts & Caller ID ({contacts.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'permissions'}
          onClick={() => setActiveTab('permissions')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
            activeTab === 'permissions'
              ? 'bg-[#3978FF] text-white'
              : 'text-muted-token hover:text-[var(--text-primary)]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Android Permissions
        </button>
      </div>

      {activeTab === 'contacts' && <ContactsCallerIdSection />}
      {activeTab === 'permissions' && <AndroidPermissionsSection />}

      {activeTab === 'routing' && (
      <div className="space-y-6">
      {/* Ring-First -> AI Fallback Settings Card */}
      <form onSubmit={handleSaveRouting} className="surface-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold">Incoming Call Answering Mode</h2>
            <p className="text-xs text-muted-token mt-0.5">
              When someone calls your registered number, decide whether you get the call first or AI answers immediately
            </p>
          </div>
          <span className="text-xs font-medium text-[#36D9FF] whitespace-nowrap">
            {answerMode === 'ring_then_ai'
              ? `Rings you ${ringTimeoutSeconds}s → AI`
              : 'AI answers immediately'}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setAnswerMode('ring_then_ai')}
            className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
              answerMode === 'ring_then_ai'
                ? 'border-[#3978FF] bg-[#3978FF]/10'
                : 'border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]/50'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <PhoneIncoming className="w-4 h-4 text-[#36D9FF]" />
              <span className="text-sm font-semibold">Ring Me First, Then AI Takes Over</span>
            </div>
            <p className="text-xs text-muted-token">
              Your phone rings for the selected seconds. If you don't pick up (or decline), the AI continues the call.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setAnswerMode('ai_immediate')}
            className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
              answerMode === 'ai_immediate'
                ? 'border-[#3978FF] bg-[#3978FF]/10'
                : 'border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]/50'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <Phone className="w-4 h-4 text-[#8257FF]" />
              <span className="text-sm font-semibold">AI Answers Immediately</span>
            </div>
            <p className="text-xs text-muted-token">
              Every incoming call goes straight to your active AI voice agent without ringing your handset.
            </p>
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-phone" className="block text-xs font-medium text-muted-token mb-1.5">
              Registered person's phone number
            </label>
            <input
              id="reg-phone"
              type="tel"
              value={registeredNumber}
              onChange={(e) => setRegisteredNumber(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[#3978FF]"
            />
          </div>

          <div>
            <label
              htmlFor="ring-timeout"
              className="block text-xs font-medium text-muted-token mb-1.5"
            >
              Ring duration before AI answers
            </label>
            <div className="relative flex items-center gap-2">
              <Clock className="w-4 h-4 text-muted-token shrink-0" />
              <select
                id="ring-timeout"
                value={ringTimeoutSeconds}
                disabled={answerMode === 'ai_immediate'}
                onChange={(e) => setRingTimeoutSeconds(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num disabled:opacity-50"
              >
                {TIMEOUT_OPTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec} seconds
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live 2-Step Sequence Preview */}
        <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2.5">
          <p className="text-xs font-semibold text-muted-token">Active Call Sequence</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {routingFlow.steps.map((s) => (
              <div key={s.order} className="surface-elevated rounded-lg p-3">
                <p className="text-xs font-semibold text-[#36D9FF]">
                  Step {s.order}:{' '}
                  {s.action === 'ring_registered_number'
                    ? `Ring ${s.target || 'Registered Number'} (${s.timeoutSeconds}s)`
                    : `AI Agent "${s.target}" Answers`}
                </p>
                <p className="text-[11px] text-muted-token mt-1">{s.condition}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-[#22C55E]">{routingSaved}</span>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold cursor-pointer"
          >
            Save Answering Rule
          </button>
        </div>
      </form>

      {/* Honest Android & Carrier Forwarding Guide */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-[#36D9FF] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed space-y-1.5">
            <p className="font-semibold text-sm text-[var(--text-primary)]">
              How this works on real Android phone calls
            </p>
            <p className="text-muted-token">
              You can install this app directly on your Android home screen using{' '}
              <span className="text-[var(--text-primary)] font-medium">Install App</span> and try
              the complete Ring-First → AI takeover call flow immediately in{' '}
              <span className="text-[var(--text-primary)] font-medium">Live Voice</span>. Because
              Android browsers cannot intercept native SIM calls directly, real carrier calls use
              conditional forwarding (ring your phone first, then forward only if unanswered) to an
              Exotel number—or a native Android APK dialer built from this project.
            </p>
          </div>
        </div>

        {forwardingCodes && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
            {[
              { key: 'noAnswer', label: `Forward if no answer (${ringTimeoutSeconds}s)`, code: forwardingCodes.noAnswer },
              { key: 'busy', label: 'Forward if busy', code: forwardingCodes.busy },
              { key: 'unreachable', label: 'Forward if unreachable', code: forwardingCodes.unreachable },
              { key: 'cancelAll', label: 'Turn off forwarding', code: forwardingCodes.cancelAll },
            ].map((item) => (
              <div
                key={item.key}
                className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-token truncate">{item.label}</p>
                  <p className="text-xs font-mono-num font-semibold mt-0.5 truncate">
                    {item.code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyCode(item.key, item.code)}
                  aria-label={`Copy ${item.label} code`}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token shrink-0 cursor-pointer"
                >
                  {copiedCode === item.key ? (
                    <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Exotel Status */}
      <div className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-start gap-3">
          <AlertCircle
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              exotel?.configured ? 'text-[#22C55E]' : 'text-[#F59E0B]'
            }`}
          />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-sm text-[var(--text-primary)] mb-1">
              {exotel?.configured
                ? 'Exotel Telephony Configured'
                : 'Exotel Provider Configuration Required'}
            </p>
            <p className="text-muted-token">
              {exotel?.configured
                ? 'Point your ExoPhone incoming webhook URL below. Verified calls automatically receive your Ring-First → AI Fallback rule.'
                : 'Real Airtel/Jio/Vi calls cannot be answered directly by a browser website. Add your 5 Exotel credentials in Secrets and dial the forwarding code above to send unanswered calls to this webhook.'}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] text-muted-token">Exotel Incoming Webhook URL</p>
            <p className="text-xs font-mono-num truncate">
              {typeof window !== 'undefined'
                ? `${window.location.origin}/api/v1/webhooks/telephony/incoming`
                : '/api/v1/webhooks/telephony/incoming'}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void copyCode(
                'webhook',
                typeof window !== 'undefined'
                  ? `${window.location.origin}/api/v1/webhooks/telephony/incoming`
                  : '/api/v1/webhooks/telephony/incoming'
              )
            }
            aria-label="Copy webhook URL"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token shrink-0 cursor-pointer"
          >
            {copiedCode === 'webhook' ? (
              <Check className="w-3.5 h-3.5 text-[#22C55E]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Add Exotel Number Form */}
      <form
        onSubmit={handleAdd}
        className="surface-card rounded-2xl p-6 grid sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-4">
          <label htmlFor="pn-number" className="block text-xs font-medium text-muted-token mb-1.5">
            AI / Exotel forwarding number
          </label>
          <input
            id="pn-number"
            type="tel"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="+91 80 4000 0000"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[#3978FF]"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="pn-label" className="block text-xs font-medium text-muted-token mb-1.5">
            Line label
          </label>
          <input
            id="pn-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Main Reception"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="pn-agent" className="block text-xs font-medium text-muted-token mb-1.5">
            Assign AI agent
          </label>
          <select
            id="pn-agent"
            value={assignedAgentId}
            onChange={(e) => setAssignedAgentId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
          >
            <option value="">Unassigned</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
        {error && <p className="sm:col-span-12 text-xs text-[#EF4444]">{error}</p>}
      </form>

      <div className="surface-card rounded-2xl overflow-hidden">
        {phoneNumbers.length === 0 ? (
          <div className="p-12 text-center">
            <Phone className="w-7 h-7 text-muted-token mx-auto mb-3" />
            <p className="text-sm font-semibold mb-1">No forwarding numbers added yet</p>
            <p className="text-xs text-muted-token">
              Add an Exotel ExoPhone above to generate ready-to-dial GSM conditional forwarding codes.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-muted-token">
                  <th className="py-3 px-6 font-medium">Number</th>
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium">Assigned Agent</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-6 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {phoneNumbers.map((pn) => (
                  <tr key={pn.id}>
                    <td className="py-3 px-6 font-mono-num font-medium">{pn.number}</td>
                    <td className="py-3 px-4 text-muted-token">{pn.label || '—'}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Assign agent for ${pn.number}`}
                        value={pn.assignedAgentId || ''}
                        onChange={(e) =>
                          void updatePhoneNumber(pn.id, { assignedAgentId: e.target.value })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
                      >
                        <option value="">Unassigned</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium ${
                          pn.status === 'connected' ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {pn.status === 'connected'
                          ? 'Connected'
                          : pn.status === 'pending_configuration'
                            ? 'Pending Exotel Setup'
                            : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => void deletePhoneNumber(pn.id)}
                        aria-label={`Remove ${pn.number}`}
                        className="p-2 rounded-lg hover:bg-red-500/15 text-muted-token hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </div>
      )}
    </div>
  );
}
