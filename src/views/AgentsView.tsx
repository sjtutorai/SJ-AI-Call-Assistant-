import { useState, type FormEvent } from 'react';
import {
  Plus,
  Play,
  Copy,
  Trash2,
  Power,
  Volume2,
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  Mic,
} from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import {
  agentFormSchema,
  DEFAULT_GEMINI_VOICES,
  LANGUAGE_LABELS,
  PERSONALITIES,
  type AgentPersonality,
  type LanguageCode,
  type VoiceAgent,
} from '../lib/domain';
import { readJsonResponse } from '../lib/safeFetch';

interface AgentsViewProps {
  onTestAgent: (agentId: string) => void;
}

const WIZARD_STEPS = [
  'Identity',
  'Personality',
  'Languages',
  'Voice',
  'Greeting',
  'Instructions',
  'Call Handling',
  'Review',
];

function emptyDraft(): Omit<VoiceAgent, 'id' | 'createdAt' | 'updatedAt'> {
  return {
    name: '',
    description: '',
    purpose: 'Customer inquiries and appointment requests',
    personality: 'Professional',
    defaultLanguage: 'en',
    autoDetectLanguage: true,
    supportedLanguages: ['en', 'kn', 'hi'],
    voiceName: 'Zephyr',
    greeting:
      'Namaskara! I am an AI voice assistant. I can help you in English, Kannada, or Hindi. How may I assist you today?',
    instructions:
      'Answer politely and concisely using verified business information. Clarify caller intent, detect their language automatically, and never invent policies or prices.',
    afterHoursGreeting:
      'Thank you for calling. We are currently outside business hours. Would you like to request a callback?',
    fallbackMessage:
      'I want to make sure you get accurate help. Let me connect you with our team or note a callback.',
    handoffEnabled: true,
    handoffDestination: '',
    maxDurationSeconds: 600,
    businessHours: 'Mon–Sat, 9:00 AM – 7:00 PM IST',
    status: 'active',
  };
}

export function AgentsView({ onTestAgent }: AgentsViewProps) {
  const {
    agents,
    saveAgent,
    setAgentStatus,
    duplicateAgent,
    deleteAgent,
  } = useWorkspace();

  const activeCount = agents.filter((a) => a.status === 'active').length;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(emptyDraft());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive' | 'archived'>('all');

  const filteredAgents = agents.filter((a) =>
    filterStatus === 'all' ? true : a.status === filterStatus
  );

  const openCreateWizard = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setStep(0);
    setFormError('');
    setPreviewError('');
    setWizardOpen(true);
  };

  const openEditWizard = (agent: VoiceAgent) => {
    setEditingId(agent.id);
    setDraft({
      name: agent.name,
      description: agent.description || '',
      purpose: agent.purpose || '',
      personality: agent.personality,
      defaultLanguage: agent.defaultLanguage,
      autoDetectLanguage: agent.autoDetectLanguage,
      supportedLanguages: agent.supportedLanguages?.length ? agent.supportedLanguages : [agent.defaultLanguage],
      voiceName: agent.voiceName,
      greeting: agent.greeting,
      instructions: agent.instructions || '',
      afterHoursGreeting: agent.afterHoursGreeting || '',
      fallbackMessage: agent.fallbackMessage || '',
      handoffEnabled: agent.handoffEnabled,
      handoffDestination: agent.handoffDestination || '',
      maxDurationSeconds: agent.maxDurationSeconds,
      businessHours: agent.businessHours || '',
      status: agent.status,
    });
    setStep(0);
    setFormError('');
    setPreviewError('');
    setWizardOpen(true);
  };

  const toggleLanguage = (code: LanguageCode) => {
    setDraft((prev) => {
      const exists = prev.supportedLanguages.includes(code);
      if (exists && prev.supportedLanguages.length === 1) return prev;
      const next = exists
        ? prev.supportedLanguages.filter((l) => l !== code)
        : [...prev.supportedLanguages, code];
      const nextDefault = next.includes(prev.defaultLanguage) ? prev.defaultLanguage : next[0];
      return { ...prev, supportedLanguages: next, defaultLanguage: nextDefault };
    });
  };

  const handlePreviewVoice = async () => {
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const res = await fetch('/api/v1/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: draft.greeting.slice(0, 260),
          voice: draft.voiceName,
          language: draft.defaultLanguage,
        }),
      });
      const parsed = await readJsonResponse<{ audioBase64?: string; mimeType?: string; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.audioBase64) {
        setPreviewError(parsed.errorText || parsed.data?.error || 'Voice preview unavailable.');
        return;
      }
      const audio = new Audio(`data:${parsed.data.mimeType || 'audio/wav'};base64,${parsed.data.audioBase64}`);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Unable to play voice preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSave = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const validation = agentFormSchema.safeParse({
      ...draft,
      maxDurationSeconds: Number(draft.maxDurationSeconds),
    });
    if (!validation.success) {
      setFormError(validation.error.issues[0]?.message || 'Please check required agent fields.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      await saveAgent({
        ...draft,
        id: editingId || undefined,
      });
      setWizardOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save agent.');
    } finally {
      setSaving(false);
    }
  };

  if (wizardOpen) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setWizardOpen(false)}
              className="p-2 rounded-lg surface-card hover:bg-[var(--bg-elevated)] cursor-pointer"
              aria-label="Back to agents list"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-2xl font-bold">
                {editingId ? 'Edit AI Agent' : 'Create AI Agent'}
              </h1>
              <p className="text-xs text-muted-token">
                Step {step + 1} of {WIZARD_STEPS.length} · {WIZARD_STEPS[step]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {saving ? 'Saving...' : 'Save Agent'}
          </button>
        </div>

        {/* Stepper bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {WIZARD_STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                idx === step
                  ? 'bg-[#3978FF] text-white'
                  : idx < step
                    ? 'surface-elevated text-[var(--text-primary)]'
                    : 'text-muted-token hover:text-[var(--text-primary)]'
              }`}
            >
              {idx + 1}. {label}
            </button>
          ))}
        </div>

        <div className="surface-card rounded-2xl p-6 sm:p-8 max-w-3xl">
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="agent-name" className="block text-xs font-medium text-muted-token mb-1.5">
                  Agent name
                </label>
                <input
                  id="agent-name"
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="e.g. Clinic Receptionist"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
              <div>
                <label htmlFor="agent-purpose" className="block text-xs font-medium text-muted-token mb-1.5">
                  Primary purpose
                </label>
                <input
                  id="agent-purpose"
                  type="text"
                  value={draft.purpose}
                  onChange={(e) => setDraft({ ...draft, purpose: e.target.value })}
                  placeholder="Inbound calls, appointment booking, FAQs"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
              <div>
                <label htmlFor="agent-desc" className="block text-xs font-medium text-muted-token mb-1.5">
                  Description
                </label>
                <textarea
                  id="agent-desc"
                  rows={3}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="Briefly describe what this agent handles..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid sm:grid-cols-2 gap-3">
              {PERSONALITIES.map((p: AgentPersonality) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDraft({ ...draft, personality: p })}
                  className={`p-4 rounded-xl text-left transition-colors cursor-pointer ${
                    draft.personality === p
                      ? 'bg-[#3978FF]/15 border border-[#3978FF]'
                      : 'surface-elevated hover:bg-[var(--bg-elevated)]/80'
                  }`}
                >
                  <div className="text-sm font-semibold">{p}</div>
                  <p className="text-xs text-muted-token mt-1">
                    {p === 'Professional' && 'Clear, courteous, business-ready tone.'}
                    {p === 'Friendly' && 'Warm, conversational, approachable phrasing.'}
                    {p === 'Formal' && 'Respectful, structured, executive voice.'}
                    {p === 'Helpful' && 'Proactive clarifying questions and guidance.'}
                    {p === 'Customer Support' && 'Empathetic, patient, resolution-focused.'}
                    {p === 'Custom' && 'Follow exact tone defined in your instructions.'}
                  </p>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium text-muted-token mb-2.5">
                  Supported languages
                </p>
                <div className="grid sm:grid-cols-3 gap-3">
                  {(['en', 'kn', 'hi'] as LanguageCode[]).map((code) => {
                    const selected = draft.supportedLanguages.includes(code);
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => toggleLanguage(code)}
                        className={`p-4 rounded-xl text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#36D9FF]/15 border border-[#36D9FF]'
                            : 'surface-elevated'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold">{LANGUAGE_LABELS[code]}</span>
                          {selected && <Check className="w-4 h-4 text-[#36D9FF]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="agent-def-lang" className="block text-xs font-medium text-muted-token mb-1.5">
                  Default starting language
                </label>
                <select
                  id="agent-def-lang"
                  value={draft.defaultLanguage}
                  onChange={(e) => setDraft({ ...draft, defaultLanguage: e.target.value as LanguageCode })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                >
                  {draft.supportedLanguages.map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoDetectLanguage}
                  onChange={(e) => setDraft({ ...draft, autoDetectLanguage: e.target.checked })}
                  className="w-4 h-4 accent-[#3978FF]"
                />
                <span className="text-sm">
                  Automatically detect caller language and switch naturally mid-call
                </span>
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid sm:grid-cols-2 gap-3">
                {DEFAULT_GEMINI_VOICES.map((voice) => (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, voiceName: voice.id })}
                    className={`p-4 rounded-xl text-left transition-colors cursor-pointer ${
                      draft.voiceName === voice.id
                        ? 'bg-[#8257FF]/15 border border-[#8257FF]'
                        : 'surface-elevated hover:bg-[var(--bg-elevated)]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{voice.label}</span>
                      <span className="text-xs text-muted-token">{voice.gender}</span>
                    </div>
                    <p className="text-xs text-muted-token mt-1">{voice.style}</p>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  disabled={previewLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#8257FF] hover:bg-[#7145eb] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  {previewLoading ? 'Generating preview...' : `Preview ${draft.voiceName} Greeting`}
                </button>
                {previewError && <span className="text-xs text-[#EF4444]">{previewError}</span>}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="agent-greeting" className="block text-xs font-medium text-muted-token mb-1.5">
                  Opening greeting (discloses AI identity)
                </label>
                <textarea
                  id="agent-greeting"
                  rows={4}
                  value={draft.greeting}
                  onChange={(e) => setDraft({ ...draft, greeting: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
              <div>
                <label htmlFor="agent-after-hours" className="block text-xs font-medium text-muted-token mb-1.5">
                  After-hours greeting
                </label>
                <textarea
                  id="agent-after-hours"
                  rows={3}
                  value={draft.afterHoursGreeting}
                  onChange={(e) => setDraft({ ...draft, afterHoursGreeting: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="agent-instructions" className="block text-xs font-medium text-muted-token mb-1.5">
                  System instructions & boundaries
                </label>
                <textarea
                  id="agent-instructions"
                  rows={6}
                  value={draft.instructions}
                  onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                  placeholder="Explain what the agent should ask, verify, and avoid inventing..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
              <div>
                <label htmlFor="agent-fallback" className="block text-xs font-medium text-muted-token mb-1.5">
                  Fallback message when uncertain
                </label>
                <textarea
                  id="agent-fallback"
                  rows={2}
                  value={draft.fallbackMessage}
                  onChange={(e) => setDraft({ ...draft, fallbackMessage: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                />
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.handoffEnabled}
                  onChange={(e) => setDraft({ ...draft, handoffEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#3978FF]"
                />
                <span className="text-sm font-medium">
                  Allow human handoff / callback escalation
                </span>
              </label>

              {draft.handoffEnabled && (
                <div>
                  <label htmlFor="agent-handoff" className="block text-xs font-medium text-muted-token mb-1.5">
                    Transfer destination number (Indian E.164 format)
                  </label>
                  <input
                    id="agent-handoff"
                    type="tel"
                    value={draft.handoffDestination}
                    onChange={(e) => setDraft({ ...draft, handoffDestination: e.target.value })}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[#3978FF]"
                  />
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="agent-max-dur" className="block text-xs font-medium text-muted-token mb-1.5">
                    Maximum call duration (seconds)
                  </label>
                  <input
                    id="agent-max-dur"
                    type="number"
                    min={30}
                    max={3600}
                    value={draft.maxDurationSeconds}
                    onChange={(e) =>
                      setDraft({ ...draft, maxDurationSeconds: Number(e.target.value) || 300 })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[#3978FF]"
                  />
                </div>
                <div>
                  <label htmlFor="agent-hours" className="block text-xs font-medium text-muted-token mb-1.5">
                    Operating hours
                  </label>
                  <input
                    id="agent-hours"
                    type="text"
                    value={draft.businessHours}
                    onChange={(e) => setDraft({ ...draft, businessHours: e.target.value })}
                    placeholder="Mon–Sat, 9 AM – 7 PM IST"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="surface-elevated rounded-xl p-4">
                  <p className="text-xs text-muted-token">Agent Name</p>
                  <p className="font-semibold mt-0.5">{draft.name || 'Untitled'}</p>
                </div>
                <div className="surface-elevated rounded-xl p-4">
                  <p className="text-xs text-muted-token">Personality & Voice</p>
                  <p className="font-semibold mt-0.5">
                    {draft.personality} · {draft.voiceName}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-4">
                  <p className="text-xs text-muted-token">Languages</p>
                  <p className="font-semibold mt-0.5">
                    {draft.supportedLanguages.map((l) => LANGUAGE_LABELS[l]).join(', ')}
                  </p>
                </div>
                <div className="surface-elevated rounded-xl p-4">
                  <p className="text-xs text-muted-token">Status on Save</p>
                  <select
                    aria-label="Status on save"
                    value={draft.status}
                    onChange={(e) =>
                      setDraft({ ...draft, status: e.target.value as VoiceAgent['status'] })
                    }
                    className="mt-1 px-2.5 py-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs font-medium"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-4 text-sm">
                <p className="text-xs text-muted-token">Opening Greeting</p>
                <p className="mt-1 leading-relaxed">{draft.greeting}</p>
              </div>
            </div>
          )}

          {formError && (
            <p role="alert" className="mt-5 text-sm text-[#EF4444]">
              {formError}
            </p>
          )}

          <div className="mt-8 pt-5 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl surface-elevated disabled:opacity-40 text-sm font-medium cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {step < WIZARD_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold cursor-pointer"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#22C55E] hover:bg-[#1ea850] text-white text-sm font-semibold cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save & Finish'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">AI Agent Studio</h1>
          <p className="text-sm text-muted-token mt-1">
            {activeCount} active · {agents.length} total AI voice {agents.length === 1 ? 'agent' : 'agents'}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateWizard}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create Agent
        </button>
      </div>

      {/* Filter Segmented Control */}
      <div className="inline-flex items-center gap-1 p-1 surface-card rounded-xl">
        {(['all', 'active', 'inactive', 'archived'] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilterStatus(status)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
              filterStatus === status
                ? 'bg-[#3978FF] text-white'
                : 'text-muted-token hover:text-[var(--text-primary)]'
            }`}
          >
            {status}
          </button>
        ))}
      </div>

      {filteredAgents.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center">
          <Mic className="w-8 h-8 text-muted-token mx-auto mb-3" />
          <p className="text-sm font-semibold mb-1">No matching AI agents</p>
          <p className="text-xs text-muted-token mb-5">
            Create an assistant configured for Kannada, Hindi, or English calls.
          </p>
          <button
            type="button"
            onClick={openCreateWizard}
            className="px-4 py-2 rounded-xl bg-[#3978FF] text-white text-xs font-semibold cursor-pointer"
          >
            Create First Agent
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredAgents.map((agent) => (
            <div key={agent.id} className="surface-card rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <h2 className="font-display text-base font-semibold">{agent.name}</h2>
                    <p className="text-xs text-muted-token mt-0.5">
                      {agent.personality} · Voice: {agent.voiceName}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize ${
                      agent.status === 'active'
                        ? 'text-[#22C55E]'
                        : agent.status === 'inactive'
                          ? 'text-[#F59E0B]'
                          : 'text-muted-token'
                    }`}
                  >
                    {agent.status}
                  </span>
                </div>

                <p className="text-xs text-muted-token leading-relaxed line-clamp-2 mb-4">
                  {agent.description || agent.purpose || agent.greeting}
                </p>

                <div className="text-xs text-muted-token space-y-1.5 pt-3 border-t border-[var(--border-subtle)]">
                  <div className="flex justify-between">
                    <span>Languages</span>
                    <span className="text-[var(--text-primary)] font-medium">
                      {agent.supportedLanguages.map((l) => l.toUpperCase()).join(' / ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Auto-detect</span>
                    <span className="text-[var(--text-primary)] font-medium">
                      {agent.autoDetectLanguage ? 'On' : 'Off'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Human handoff</span>
                    <span className="text-[var(--text-primary)] font-medium">
                      {agent.handoffEnabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onTestAgent(agent.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Test
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditWizard(agent)}
                    aria-label={`Edit ${agent.name}`}
                    className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void setAgentStatus(
                        agent.id,
                        agent.status === 'active' ? 'inactive' : 'active'
                      )
                    }
                    aria-label={
                      agent.status === 'active'
                        ? `Deactivate ${agent.name}`
                        : `Activate ${agent.name}`
                    }
                    className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void duplicateAgent(agent.id)}
                    aria-label={`Duplicate ${agent.name}`}
                    className="p-2 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteAgent(agent.id)}
                    aria-label={`Delete ${agent.name}`}
                    className="p-2 rounded-lg hover:bg-red-500/15 text-muted-token hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
