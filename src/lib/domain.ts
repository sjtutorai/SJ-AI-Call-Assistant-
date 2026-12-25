import { z } from 'zod';

export type LanguageCode = 'en' | 'kn' | 'hi';

export type AgentPersonality =
  | 'Professional'
  | 'Friendly'
  | 'Formal'
  | 'Helpful'
  | 'Customer Support'
  | 'Custom';

export type AgentStatus = 'active' | 'inactive' | 'archived';

export type CallStatus =
  | 'Incoming'
  | 'Routing'
  | 'Answering'
  | 'Connecting'
  | 'Active'
  | 'Handoff Requested'
  | 'Transferred'
  | 'Completed'
  | 'Failed'
  | 'Rejected'
  | 'Timed Out';

export type CallSource = 'gemini_live_test' | 'gemini_voice_chat' | 'exotel_inbound';

export type VoiceVisualizerState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'disconnected';

export type AnswerMode = 'ring_then_ai' | 'ai_immediate';

export interface BusinessProfile {
  name: string;
  industry?: string;
  description?: string;
  businessHours?: string;
  timezone?: string;
  contactPhone?: string;
  address?: string;
  handoffPhone?: string;
  registeredNumber?: string;
  answerMode?: AnswerMode;
  ringTimeoutSeconds?: number;
  defaultLanguage: LanguageCode;
  dataRetentionDays?: number;
}

export interface CallRoutingPolicy {
  answerMode: AnswerMode;
  registeredNumber: string;
  ringTimeoutSeconds: number;
  shouldRingHumanFirst: boolean;
  aiTakeoverOnNoAnswer: boolean;
}

export interface CarrierForwardingCodes {
  noAnswer: string;
  busy: string;
  unreachable: string;
  cancelAll: string;
  sanitizedNumber: string;
}

export interface ExotelRingFirstFlow {
  mode: AnswerMode;
  steps: Array<{
    order: number;
    action: 'ring_registered_number' | 'connect_ai_agent';
    target?: string;
    timeoutSeconds?: number;
    condition: string;
  }>;
  takeoverGreetingHint: string;
}

export function sanitizeDialNumber(raw: string): string {
  return (raw || '').replace(/[^\d+]/g, '');
}

export function resolveCallRoutingPolicy(input: {
  answerMode?: AnswerMode;
  registeredNumber?: string;
  ringTimeoutSeconds?: number;
}): CallRoutingPolicy {
  const registeredNumber = sanitizeDialNumber(input.registeredNumber || '');
  const rawTimeout = Number(input.ringTimeoutSeconds ?? 15);
  const ringTimeoutSeconds = Number.isFinite(rawTimeout)
    ? Math.max(5, Math.min(45, Math.round(rawTimeout)))
    : 15;
  const requestedMode: AnswerMode =
    input.answerMode === 'ai_immediate' ? 'ai_immediate' : 'ring_then_ai';
  const shouldRingHumanFirst = requestedMode === 'ring_then_ai' && registeredNumber.length >= 8;

  return {
    answerMode: requestedMode,
    registeredNumber,
    ringTimeoutSeconds,
    shouldRingHumanFirst,
    aiTakeoverOnNoAnswer: true,
  };
}

export function buildCarrierForwardingCodes(
  forwardingTargetNumber: string,
  ringTimeoutSeconds = 15
): CarrierForwardingCodes | null {
  const sanitized = sanitizeDialNumber(forwardingTargetNumber);
  if (sanitized.length < 8) return null;
  // Standard GSM conditional call forwarding codes supported across Indian carriers (Airtel, Jio, Vi)
  // Delay on *61* is rounded to nearest 5s bucket (5..30s) per GSM spec
  const gsmDelay = Math.max(5, Math.min(30, Math.round(ringTimeoutSeconds / 5) * 5));
  return {
    noAnswer: `**61*${sanitized}*11*${gsmDelay}#`,
    busy: `**67*${sanitized}#`,
    unreachable: `**62*${sanitized}#`,
    cancelAll: '##002#',
    sanitizedNumber: sanitized,
  };
}

export function detectLanguageFromText(
  text: string,
  fallback: LanguageCode = 'en'
): LanguageCode {
  const sample = (text || '').trim();
  if (!sample) return fallback;

  // Check native scripts first (highest confidence)
  const kannadaChars = (sample.match(/[\u0C80-\u0CFF]/g) ?? []).length;
  const devanagariChars = (sample.match(/[\u0900-\u097F]/g) ?? []).length;
  if (kannadaChars > 0 && kannadaChars >= devanagariChars) return 'kn';
  if (devanagariChars > 0) return 'hi';

  // Check common Romanized Kannada / Hindi words for typed/transliterated input
  const lower = sample.toLowerCase();
  const knHints = /\b(namaskara|nanna|nimma|beku|illa|hegidira|dhanyavada|dhanyavadagalu|kannada|yavaga|samaya|elli|helu)\b/;
  const hiHints = /\b(namaste|mujhe|chahiye|hindi|kaise|kab|samay|kahan|nahi|shukriya|dhanyavad|insaan|baat|karni|hai)\b/;
  if (knHints.test(lower)) return 'kn';
  if (hiHints.test(lower)) return 'hi';

  return fallback;
}

export function buildExotelRingFirstFlow(input: {
  answerMode?: AnswerMode;
  registeredNumber?: string;
  ringTimeoutSeconds?: number;
  ownerDisplayName?: string;
  agentName?: string;
  language?: LanguageCode;
}): ExotelRingFirstFlow {
  const policy = resolveCallRoutingPolicy(input);
  const owner = (input.ownerDisplayName || 'the registered person').trim();
  const agent = (input.agentName || 'SJ AI Call Assistant').trim();
  const lang: LanguageCode = input.language ?? 'en';

  const immediateGreeting =
    lang === 'kn'
      ? `ನಮಸ್ಕಾರ! ನಾನು ${agent}. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?`
      : lang === 'hi'
        ? `नमस्ते! मैं ${agent} हूँ। मैं आपकी कैसे मदद कर सकता हूँ?`
        : `Hello! I am ${agent}. How can I help you?`;

  const takeoverGreeting =
    lang === 'kn'
      ? `ನಮಸ್ಕಾರ! ${owner} ಅವರು ಈಗ ಕರೆ ಸ್ವೀಕರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ನಾನು ${agent}. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?`
      : lang === 'hi'
        ? `नमस्ते! ${owner} अभी कॉल नहीं उठा पाए। मैं ${agent} हूँ। मैं आपकी कैसे मदद कर सकता हूँ?`
        : `Hello! ${owner} could not answer right now. I am ${agent}. How can I help you?`;

  if (!policy.shouldRingHumanFirst) {
    return {
      mode: 'ai_immediate',
      steps: [
        {
          order: 1,
          action: 'connect_ai_agent',
          target: agent,
          condition: 'Immediately on incoming call',
        },
      ],
      takeoverGreetingHint: immediateGreeting,
    };
  }

  return {
    mode: 'ring_then_ai',
    steps: [
      {
        order: 1,
        action: 'ring_registered_number',
        target: policy.registeredNumber,
        timeoutSeconds: policy.ringTimeoutSeconds,
        condition: 'Incoming call rings registered phone first',
      },
      {
        order: 2,
        action: 'connect_ai_agent',
        target: agent,
        condition: `If unanswered after ${policy.ringTimeoutSeconds}s, busy, or declined`,
      },
    ],
    takeoverGreetingHint: takeoverGreeting,
  };
}

export type ContactRule = 'ring_then_ai' | 'allow_human_only' | 'ai_immediate' | 'block';

export interface SavedContact {
  id: string;
  name: string;
  phone: string;
  label?: string;
  rule: ContactRule;
  isSpam?: boolean;
  createdAt?: string;
}

export interface CallerLookupResult {
  matchedContact: SavedContact | null;
  displayName: string;
  rule: ContactRule;
  isSpam: boolean;
  shouldRingHuman: boolean;
  shouldSendToAi: boolean;
  shouldBlock: boolean;
}

export const CONTACT_RULE_LABELS: Record<ContactRule, string> = {
  ring_then_ai: 'Ring First → AI',
  allow_human_only: 'Always Allow (No AI)',
  ai_immediate: 'Straight to AI',
  block: 'Block Caller',
};

export function normalizePhoneMatchKey(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function resolveIncomingCallerRule(
  contacts: SavedContact[],
  callerNumber: string,
  defaultAnswerMode: AnswerMode = 'ring_then_ai'
): CallerLookupResult {
  const cleanedCaller = (callerNumber || '').trim();
  const key = normalizePhoneMatchKey(cleanedCaller);
  const matched =
    key.length >= 7
      ? contacts.find((c) => normalizePhoneMatchKey(c.phone) === key) ?? null
      : null;

  if (matched) {
    const rule: ContactRule = matched.rule;
    return {
      matchedContact: matched,
      displayName: matched.name || cleanedCaller || 'Unknown Caller',
      rule,
      isSpam: Boolean(matched.isSpam),
      shouldRingHuman: rule === 'ring_then_ai' || rule === 'allow_human_only',
      shouldSendToAi: rule === 'ring_then_ai' || rule === 'ai_immediate',
      shouldBlock: rule === 'block',
    };
  }

  const fallbackRule: ContactRule =
    defaultAnswerMode === 'ai_immediate' ? 'ai_immediate' : 'ring_then_ai';
  return {
    matchedContact: null,
    displayName: cleanedCaller || 'Unknown Caller',
    rule: fallbackRule,
    isSpam: false,
    shouldRingHuman: fallbackRule === 'ring_then_ai',
    shouldSendToAi: true,
    shouldBlock: false,
  };
}

export function parseContactsImport(
  text: string
): Array<{ name: string; phone: string; label?: string }> {
  const content = (text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!content) return [];

  const results: Array<{ name: string; phone: string; label?: string }> = [];
  const seenKeys = new Set<string>();

  const pushUnique = (name: string, phone: string, label?: string) => {
    const cleanPhone = sanitizeDialNumber(phone);
    const key = normalizePhoneMatchKey(cleanPhone);
    if (key.length < 7 || seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push({
      name: name.trim() || cleanPhone,
      phone: cleanPhone,
      ...(label && label.trim() ? { label: label.trim() } : {}),
    });
  };

  // Detect vCard (.vcf) format
  if (/BEGIN:VCARD/i.test(content)) {
    const blocks = content.split(/BEGIN:VCARD/i).slice(1);
    for (const block of blocks) {
      const lines = block.split('\n');
      let name = '';
      let note = '';
      const phones: string[] = [];
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (/^END:VCARD/i.test(line)) break;
        const fnMatch = line.match(/^FN(?:;[^:]*)?:(.*)$/i);
        if (fnMatch && !name) {
          name = fnMatch[1].trim();
          continue;
        }
        const nMatch = line.match(/^N(?:;[^:]*)?:([^;]*);([^;]*)/i);
        if (nMatch && !name) {
          name = `${nMatch[2]} ${nMatch[1]}`.trim();
          continue;
        }
        const telMatch = line.match(/^TEL(?:;[^:]*)?:(.*)$/i);
        if (telMatch) {
          phones.push(telMatch[1].trim());
          continue;
        }
        const noteMatch = line.match(/^NOTE(?:;[^:]*)?:(.*)$/i);
        if (noteMatch && !note) {
          note = noteMatch[1].trim();
        }
      }
      for (const phone of phones) {
        pushUnique(name, phone, note);
      }
    }
    return results;
  }

  // Fallback: CSV format (name,phone,label)
  const lines = content.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i += 1) {
    const row = lines[i]
      .split(',')
      .map((cell) => cell.trim().replace(/^"(.*)"$/, '$1'));
    if (row.length < 2) continue;
    const [first, second, third] = row;
    // Skip header rows
    if (
      i === 0 &&
      /name/i.test(first) &&
      /(phone|number|tel|mobile)/i.test(second)
    ) {
      continue;
    }
    // Support either (name, phone) or (phone, name)
    const firstDigits = first.replace(/\D/g, '').length;
    const secondDigits = second.replace(/\D/g, '').length;
    if (secondDigits >= 7) {
      pushUnique(first, second, third);
    } else if (firstDigits >= 7) {
      pushUnique(second, first, third);
    }
  }

  return results;
}

export function buildNativeRuleMap(contacts: SavedContact[]): Record<string, ContactRule> {
  const map: Record<string, ContactRule> = {};
  for (const contact of contacts) {
    const key = normalizePhoneMatchKey(contact.phone);
    if (key.length >= 7) {
      map[key] = contact.rule;
    }
  }
  return map;
}

export interface VoiceAgent {
  id: string;
  name: string;
  description?: string;
  purpose?: string;
  personality: AgentPersonality;
  defaultLanguage: LanguageCode;
  autoDetectLanguage: boolean;
  supportedLanguages: LanguageCode[];
  voiceName: string;
  greeting: string;
  instructions?: string;
  afterHoursGreeting?: string;
  fallbackMessage?: string;
  handoffEnabled: boolean;
  handoffDestination?: string;
  maxDurationSeconds: number;
  businessHours?: string;
  status: AgentStatus;
  createdAt?: string | unknown;
  updatedAt?: string | unknown;
}

export interface PhoneNumberRecord {
  id: string;
  number: string;
  provider: 'exotel' | 'custom';
  label?: string;
  assignedAgentId?: string;
  status: 'pending_configuration' | 'connected' | 'inactive';
  createdAt?: string | unknown;
  updatedAt?: string | unknown;
}

export interface KnowledgeChunk {
  id: string;
  docId: string;
  docTitle: string;
  text: string;
  index: number;
}

export interface KnowledgeBaseDoc {
  id: string;
  title: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  status: 'processing' | 'indexed' | 'failed';
  chunkCount: number;
  excerpt?: string;
  assignedAgentIds: string[];
  chunks?: KnowledgeChunk[];
  createdAt?: string | unknown;
  updatedAt?: string | unknown;
}

export interface TranscriptEntry {
  role: 'caller' | 'agent' | 'tool';
  text: string;
  timestamp: string;
  toolName?: string;
}

export interface CallRecord {
  id: string;
  callerNumber: string;
  calledNumber?: string;
  agentId: string;
  agentName?: string;
  source: CallSource;
  status: CallStatus;
  language: LanguageCode;
  durationSeconds: number;
  summary?: string;
  transcript?: TranscriptEntry[];
  consentGranted: boolean;
  recordingEnabled: boolean;
  handoffRequested?: boolean;
  sentiment?: 'positive' | 'neutral' | 'negative';
  feedbackRating?: number;
  createdAt?: string | unknown;
}

export interface AppointmentRequest {
  id: string;
  customerName: string;
  contact?: string;
  requestedDate: string;
  requestedTime: string;
  reason?: string;
  agentId?: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  createdAt?: string | unknown;
}

export interface IntegrationStatus {
  id: string;
  name: string;
  category: 'AI' | 'Database' | 'Telephony';
  configured: boolean;
  description: string;
  requiredVars: string[];
  missingVars: string[];
  setupNote: string;
}

export const LANGUAGE_LABELS: Record<LanguageCode, string> = {
  en: 'English',
  kn: 'Kannada (ಕನ್ನಡ)',
  hi: 'Hindi (हिन्दी)',
};

export const LANGUAGE_SHORT: Record<LanguageCode, string> = {
  en: 'English',
  kn: 'ಕನ್ನಡ',
  hi: 'हिन्दी',
};

export const PERSONALITIES: AgentPersonality[] = [
  'Professional',
  'Friendly',
  'Formal',
  'Helpful',
  'Customer Support',
  'Custom',
];

export const DEFAULT_GEMINI_VOICES = [
  { id: 'Zephyr', label: 'Zephyr', gender: 'Female', style: 'Warm, articulate, bright' },
  { id: 'Kore', label: 'Kore', gender: 'Female', style: 'Calm, confident, professional' },
  { id: 'Puck', label: 'Puck', gender: 'Male', style: 'Friendly, energetic, approachable' },
  { id: 'Charon', label: 'Charon', gender: 'Male', style: 'Deep, authoritative, composed' },
  { id: 'Fenrir', label: 'Fenrir', gender: 'Male', style: 'Steady, clear, formal' },
];

const VALID_CALL_TRANSITIONS: Record<CallStatus, CallStatus[]> = {
  Incoming: ['Routing', 'Rejected', 'Failed', 'Timed Out'],
  Routing: ['Answering', 'Handoff Requested', 'Rejected', 'Failed', 'Timed Out'],
  Answering: ['Connecting', 'Active', 'Failed', 'Timed Out'],
  Connecting: ['Active', 'Failed', 'Timed Out'],
  Active: ['Handoff Requested', 'Completed', 'Failed', 'Timed Out'],
  'Handoff Requested': ['Transferred', 'Active', 'Completed', 'Failed', 'Timed Out'],
  Transferred: ['Completed', 'Failed'],
  Completed: [],
  Failed: [],
  Rejected: [],
  'Timed Out': [],
};

export function canTransitionCallStatus(from: CallStatus, to: CallStatus): boolean {
  return VALID_CALL_TRANSITIONS[from]?.includes(to) ?? false;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDateTime(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds: unknown }).seconds);
    if (!Number.isNaN(secs)) {
      return new Date(secs * 1000).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    }
  }
  return 'Just now';
}

export function toDateObject(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds: unknown }).seconds);
    return Number.isNaN(secs) ? null : new Date(secs * 1000);
  }
  return null;
}

export function safeId(prefix = 'id'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'id';
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${cleanPrefix}_${ts}_${rand}`;
}

export function chunkText(text: string, maxChars = 700, overlap = 100): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(normalized.length, start + maxChars);
    if (end < normalized.length) {
      const lastNewline = normalized.lastIndexOf('\n', end);
      const lastPeriod = normalized.lastIndexOf('. ', end);
      const breakPoint = Math.max(lastNewline, lastPeriod);
      if (breakPoint > start + Math.floor(maxChars * 0.45)) {
        end = breakPoint + 1;
      }
    }
    const piece = normalized.slice(start, end).trim();
    if (piece.length > 0) {
      chunks.push(piece);
    }
    if (end >= normalized.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks.slice(0, 200);
}

export function retrieveRelevantChunks(
  chunks: KnowledgeChunk[],
  query: string,
  topK = 4
): KnowledgeChunk[] {
  const cleanQuery = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (cleanQuery.length === 0 || chunks.length === 0) {
    return chunks.slice(0, topK);
  }

  const scored = chunks.map((chunk) => {
    const haystack = `${chunk.docTitle} ${chunk.text}`.toLowerCase();
    let score = 0;
    for (const token of cleanQuery) {
      if (haystack.includes(token)) {
        score += 1;
        if (chunk.docTitle.toLowerCase().includes(token)) {
          score += 0.5;
        }
      }
    }
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const matches = scored.filter((s) => s.score > 0).slice(0, topK).map((s) => s.chunk);
  return matches.length > 0 ? matches : chunks.slice(0, Math.min(2, topK));
}

export interface AnalyticsSummary {
  totalCalls: number;
  answeredCalls: number;
  failedCalls: number;
  handoffCount: number;
  totalMinutes: number;
  averageDurationSeconds: number;
  byLanguage: Array<{ language: string; code: LanguageCode; count: number }>;
  byAgent: Array<{ agentId: string; agentName: string; count: number; minutes: number }>;
  byDay: Array<{ date: string; calls: number; answered: number; failed: number }>;
}

export function computeAnalytics(calls: CallRecord[]): AnalyticsSummary {
  const totalCalls = calls.length;
  const answeredStatuses: ReadonlySet<CallStatus> = new Set([
    'Completed',
    'Active',
    'Transferred',
    'Handoff Requested',
  ]);
  const failedStatuses: ReadonlySet<CallStatus> = new Set(['Failed', 'Rejected', 'Timed Out']);

  let answeredCalls = 0;
  let failedCalls = 0;
  let handoffCount = 0;
  let totalDurationSeconds = 0;

  const langMap = new Map<LanguageCode, number>([
    ['en', 0],
    ['kn', 0],
    ['hi', 0],
  ]);
  const agentMap = new Map<string, { agentName: string; count: number; seconds: number }>();
  const dayMap = new Map<string, { calls: number; answered: number; failed: number }>();

  for (const call of calls) {
    const isAnswered = answeredStatuses.has(call.status);
    const isFailed = failedStatuses.has(call.status);
    if (isAnswered) answeredCalls += 1;
    if (isFailed) failedCalls += 1;
    if (call.handoffRequested || call.status === 'Handoff Requested' || call.status === 'Transferred') {
      handoffCount += 1;
    }
    totalDurationSeconds += Math.max(0, call.durationSeconds || 0);

    langMap.set(call.language, (langMap.get(call.language) ?? 0) + 1);

    const prevAgent = agentMap.get(call.agentId) ?? {
      agentName: call.agentName || call.agentId,
      count: 0,
      seconds: 0,
    };
    prevAgent.count += 1;
    prevAgent.seconds += Math.max(0, call.durationSeconds || 0);
    agentMap.set(call.agentId, prevAgent);

    const d = toDateObject(call.createdAt) ?? new Date();
    const dayKey = d.toISOString().slice(0, 10);
    const prevDay = dayMap.get(dayKey) ?? { calls: 0, answered: 0, failed: 0 };
    prevDay.calls += 1;
    if (isAnswered) prevDay.answered += 1;
    if (isFailed) prevDay.failed += 1;
    dayMap.set(dayKey, prevDay);
  }

  const byDay = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, stats]) => ({
      date: date.slice(5),
      ...stats,
    }));

  return {
    totalCalls,
    answeredCalls,
    failedCalls,
    handoffCount,
    totalMinutes: Math.round((totalDurationSeconds / 60) * 10) / 10,
    averageDurationSeconds: totalCalls > 0 ? Math.round(totalDurationSeconds / totalCalls) : 0,
    byLanguage: [
      { language: 'English', code: 'en', count: langMap.get('en') ?? 0 },
      { language: 'Kannada', code: 'kn', count: langMap.get('kn') ?? 0 },
      { language: 'Hindi', code: 'hi', count: langMap.get('hi') ?? 0 },
    ],
    byAgent: Array.from(agentMap.entries()).map(([agentId, info]) => ({
      agentId,
      agentName: info.agentName,
      count: info.count,
      minutes: Math.round((info.seconds / 60) * 10) / 10,
    })),
    byDay,
  };
}

export const agentFormSchema = z.object({
  name: z.string().trim().min(2, 'Agent name must be at least 2 characters').max(100),
  description: z.string().trim().max(500).optional(),
  purpose: z.string().trim().max(200).optional(),
  personality: z.enum([
    'Professional',
    'Friendly',
    'Formal',
    'Helpful',
    'Customer Support',
    'Custom',
  ]),
  defaultLanguage: z.enum(['en', 'kn', 'hi']),
  autoDetectLanguage: z.boolean(),
  supportedLanguages: z.array(z.enum(['en', 'kn', 'hi'])).min(1).max(3),
  voiceName: z.string().trim().min(1).max(64),
  greeting: z.string().trim().min(5, 'Greeting must be at least 5 characters').max(800),
  instructions: z.string().trim().max(4000).optional(),
  afterHoursGreeting: z.string().trim().max(800).optional(),
  fallbackMessage: z.string().trim().max(800).optional(),
  handoffEnabled: z.boolean(),
  handoffDestination: z.string().trim().max(40).optional(),
  maxDurationSeconds: z.number().int().min(30).max(3600),
  businessHours: z.string().trim().max(300).optional(),
});

export interface ParsedJsonResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorText?: string;
}

export function parseJsonBodySafe<T>(
  rawText: string,
  status: number,
  contentType?: string | null
): ParsedJsonResponse<T> {
  const trimmed = rawText.trim();
  const isHttpOk = status >= 200 && status < 300;
  const looksHtml =
    (contentType ? /text\/html/i.test(contentType) : false) ||
    /^<!doctype html|^<html/i.test(trimmed);

  const friendlyHttpFallback = (): string => {
    if (status === 504 || status === 408 || /timed?\s*out/i.test(trimmed)) {
      return 'The server took too long to respond. Please try again.';
    }
    if (status === 502 || status === 503) {
      return 'The server is temporarily unavailable or restarting. Please try again in a moment.';
    }
    if (status === 404) {
      return 'The requested API endpoint was not found. Please refresh the app.';
    }
    if (status === 413) {
      return 'The uploaded file is too large. Please choose a smaller file (max 10 MB).';
    }
    if (/^the page c/i.test(trimmed) || looksHtml) {
      return 'The server returned an error page instead of data. Please try again.';
    }
    return `The server returned an unexpected response (HTTP ${status}). Please try again.`;
  };

  if (!trimmed) {
    if (isHttpOk) {
      return { ok: true, status, data: null };
    }
    return { ok: false, status, data: null, errorText: friendlyHttpFallback() };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    if (isHttpOk) {
      return { ok: true, status, data: parsed };
    }
    const serverError =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : friendlyHttpFallback();
    return { ok: false, status, data: parsed, errorText: serverError };
  } catch {
    return { ok: false, status, data: null, errorText: friendlyHttpFallback() };
  }
}

