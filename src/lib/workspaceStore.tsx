import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  type AppointmentRequest,
  type BusinessProfile,
  type CallRecord,
  type ContactRule,
  type IntegrationStatus,
  type KnowledgeBaseDoc,
  type PhoneNumberRecord,
  type SavedContact,
  type VoiceAgent,
  normalizePhoneMatchKey,
  safeId,
} from './domain';
import {
  syncCallerRulesToNative,
  syncRingTimeoutToNative,
} from './nativeAndroidBridge';
import { readJsonResponse } from './safeFetch';

interface AssistantWorkspaceData {
  business: BusinessProfile;
  agents: VoiceAgent[];
  phoneNumbers: PhoneNumberRecord[];
  contacts: SavedContact[];
  knowledgeBases: KnowledgeBaseDoc[];
  calls: CallRecord[];
  appointments: AppointmentRequest[];
}

const STORAGE_KEY = 'sj_call_ai_assistant_v2';
const LEGACY_STORAGE_KEY = 'sj_call_ai_workspace_v1';

function createInitialData(): AssistantWorkspaceData {
  const now = new Date().toISOString();
  return {
    business: {
      name: 'SJ Call AI Assistant',
      industry: 'Technology & Services',
      description:
        'Multilingual AI voice calling assistant supporting English, Kannada, and Hindi.',
      businessHours: 'Mon–Sat, 9:00 AM – 7:00 PM IST',
      timezone: 'Asia/Kolkata',
      contactPhone: '',
      address: 'Bengaluru, Karnataka, India',
      handoffPhone: '',
      registeredNumber: '',
      answerMode: 'ring_then_ai',
      ringTimeoutSeconds: 15,
      defaultLanguage: 'en',
      dataRetentionDays: 90,
    },
    agents: [
      {
        id: 'agent_frontdesk_01',
        name: 'SJ AI Call Assistant',
        description:
          'Multilingual AI call assistant that answers unanswered calls, FAQs, and appointments.',
        purpose: 'Inbound call answering and appointment scheduling',
        personality: 'Professional',
        defaultLanguage: 'en',
        autoDetectLanguage: true,
        supportedLanguages: ['en', 'kn', 'hi'],
        voiceName: 'Zephyr',
        greeting:
          'Hello! I am SJ AI Call Assistant. How can I help you today?',
        instructions:
          'Greet callers politely, answer verified FAQs from the knowledge base, check appointment requests, and ask clear clarifying questions. Never invent pricing or medical advice.',
        afterHoursGreeting:
          'Thank you for calling. Our office is currently closed. Please leave your preferred callback time and I will note it for our team.',
        fallbackMessage:
          'I want to make sure you get accurate help. Would you like me to request a human callback from our team?',
        handoffEnabled: true,
        handoffDestination: '',
        maxDurationSeconds: 600,
        businessHours: 'Mon–Sat, 9:00 AM – 7:00 PM IST',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    ],
    phoneNumbers: [],
    contacts: [],
    knowledgeBases: [],
    calls: [],
    appointments: [],
  };
}

function loadInitialData(): AssistantWorkspaceData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AssistantWorkspaceData>;
      const defaults = createInitialData();
      return {
        business: parsed.business ?? defaults.business,
        agents: Array.isArray(parsed.agents) && parsed.agents.length > 0 ? parsed.agents : defaults.agents,
        phoneNumbers: Array.isArray(parsed.phoneNumbers) ? parsed.phoneNumbers : [],
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
        knowledgeBases: Array.isArray(parsed.knowledgeBases) ? parsed.knowledgeBases : [],
        calls: Array.isArray(parsed.calls) ? parsed.calls : [],
        appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
      };
    }
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<{
        organization: Partial<BusinessProfile>;
        agents: VoiceAgent[];
        phoneNumbers: PhoneNumberRecord[];
        knowledgeBases: KnowledgeBaseDoc[];
        calls: CallRecord[];
        appointments: AppointmentRequest[];
      }>;
      const defaults = createInitialData();
      const org = legacy.organization;
      return {
        business: {
          name: org?.name || defaults.business.name,
          industry: org?.industry ?? defaults.business.industry,
          description: org?.description ?? defaults.business.description,
          businessHours: org?.businessHours ?? defaults.business.businessHours,
          timezone: org?.timezone ?? defaults.business.timezone,
          contactPhone: org?.contactPhone ?? defaults.business.contactPhone,
          address: org?.address ?? defaults.business.address,
          handoffPhone: org?.handoffPhone ?? defaults.business.handoffPhone,
          registeredNumber: org?.registeredNumber ?? defaults.business.registeredNumber,
          answerMode: org?.answerMode ?? defaults.business.answerMode,
          ringTimeoutSeconds: org?.ringTimeoutSeconds ?? defaults.business.ringTimeoutSeconds,
          defaultLanguage: org?.defaultLanguage ?? defaults.business.defaultLanguage,
          dataRetentionDays: org?.dataRetentionDays ?? defaults.business.dataRetentionDays,
        },
        agents: Array.isArray(legacy.agents) && legacy.agents.length > 0 ? legacy.agents : defaults.agents,
        phoneNumbers: Array.isArray(legacy.phoneNumbers) ? legacy.phoneNumbers : [],
        contacts: [],
        knowledgeBases: Array.isArray(legacy.knowledgeBases) ? legacy.knowledgeBases : [],
        calls: Array.isArray(legacy.calls) ? legacy.calls : [],
        appointments: Array.isArray(legacy.appointments) ? legacy.appointments : [],
      };
    }
  } catch {
    // Fallback to initial data
  }
  return createInitialData();
}

function saveData(data: AssistantWorkspaceData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

interface WorkspaceContextValue {
  business: BusinessProfile;
  agents: VoiceAgent[];
  phoneNumbers: PhoneNumberRecord[];
  contacts: SavedContact[];
  knowledgeBases: KnowledgeBaseDoc[];
  calls: CallRecord[];
  appointments: AppointmentRequest[];
  integrations: IntegrationStatus[];

  refreshIntegrations: () => Promise<void>;
  updateBusiness: (updates: Partial<BusinessProfile>) => void;

  saveAgent: (
    agent: Omit<VoiceAgent, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<VoiceAgent>;
  setAgentStatus: (agentId: string, status: VoiceAgent['status']) => Promise<void>;
  duplicateAgent: (agentId: string) => Promise<void>;
  deleteAgent: (agentId: string) => Promise<void>;

  addPhoneNumber: (payload: {
    number: string;
    label: string;
    assignedAgentId?: string;
  }) => Promise<void>;
  updatePhoneNumber: (id: string, updates: Partial<PhoneNumberRecord>) => Promise<void>;
  deletePhoneNumber: (id: string) => Promise<void>;

  addContact: (payload: {
    name: string;
    phone: string;
    label?: string;
    rule: ContactRule;
    isSpam?: boolean;
  }) => SavedContact;
  importContacts: (
    items: Array<{ name: string; phone: string; label?: string; rule?: ContactRule; isSpam?: boolean }>
  ) => number;
  updateContact: (id: string, updates: Partial<SavedContact>) => void;
  deleteContact: (id: string) => void;

  addKnowledgeDoc: (docInput: Omit<KnowledgeBaseDoc, 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateKnowledgeDoc: (id: string, updates: Partial<KnowledgeBaseDoc>) => Promise<void>;
  deleteKnowledgeDoc: (id: string) => Promise<void>;

  addCallRecord: (callInput: Omit<CallRecord, 'createdAt'>) => Promise<void>;
  rateCall: (callId: string, rating: number) => Promise<void>;
  deleteCall: (callId: string) => Promise<void>;

  addAppointment: (
    input: Omit<AppointmentRequest, 'id' | 'createdAt' | 'status'>
  ) => Promise<void>;
  updateAppointmentStatus: (id: string, status: AppointmentRequest['status']) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AssistantWorkspaceData>(() => loadInitialData());
  const [integrations, setIntegrations] = useState<IntegrationStatus[]>([]);

  const persist = useCallback(
    (updater: (prev: AssistantWorkspaceData) => AssistantWorkspaceData) => {
      setData((prev) => {
        const next = updater(prev);
        saveData(next);
        return next;
      });
    },
    []
  );

  const refreshIntegrations = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/integrations/status');
      const parsed = await readJsonResponse<{ integrations?: IntegrationStatus[] }>(res);
      if (parsed.ok && parsed.data) {
        setIntegrations(parsed.data.integrations ?? []);
      }
    } catch {
      // Offline or server restarting
    }
  }, []);

  useEffect(() => {
    void refreshIntegrations();
  }, [refreshIntegrations]);

  useEffect(() => {
    const defaultAgent = data.agents.find((a) => a.status === 'active') || data.agents[0];
    void fetch('/api/v1/routing/policy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answerMode: data.business.answerMode === 'ai_immediate' ? 'ai_immediate' : 'ring_then_ai',
        registeredNumber: data.business.registeredNumber || '',
        ringTimeoutSeconds: data.business.ringTimeoutSeconds ?? 15,
        ownerDisplayName: data.business.name,
        defaultAgentName: defaultAgent?.name || 'AI Assistant',
      }),
    }).catch(() => {
      // Offline or server restarting
    });
  }, [
    data.agents,
    data.business.answerMode,
    data.business.name,
    data.business.registeredNumber,
    data.business.ringTimeoutSeconds,
  ]);

  useEffect(() => {
    syncCallerRulesToNative(data.contacts);
  }, [data.contacts]);

  useEffect(() => {
    syncRingTimeoutToNative(data.business.ringTimeoutSeconds ?? 15);
  }, [data.business.ringTimeoutSeconds]);

  const updateBusiness = useCallback(
    (updates: Partial<BusinessProfile>) => {
      persist((prev) => ({
        ...prev,
        business: { ...prev.business, ...updates },
      }));
    },
    [persist]
  );

  const saveAgent = useCallback(
    async (
      input: Omit<VoiceAgent, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
    ): Promise<VoiceAgent> => {
      const now = new Date().toISOString();
      const id = input.id && input.id.trim() ? input.id : safeId('agent');
      const existing = data.agents.find((a) => a.id === id);
      const agent: VoiceAgent = {
        ...input,
        id,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      persist((prev) => ({
        ...prev,
        agents: existing
          ? prev.agents.map((a) => (a.id === id ? agent : a))
          : [agent, ...prev.agents],
      }));
      return agent;
    },
    [data.agents, persist]
  );

  const setAgentStatus = useCallback(
    async (agentId: string, status: VoiceAgent['status']) => {
      const target = data.agents.find((a) => a.id === agentId);
      if (!target) return;
      await saveAgent({ ...target, status });
    },
    [data.agents, saveAgent]
  );

  const duplicateAgent = useCallback(
    async (agentId: string) => {
      const target = data.agents.find((a) => a.id === agentId);
      if (!target) return;
      await saveAgent({
        ...target,
        id: safeId('agent'),
        name: `${target.name} (Copy)`,
        status: 'inactive',
      });
    },
    [data.agents, saveAgent]
  );

  const deleteAgent = useCallback(
    async (agentId: string) => {
      persist((prev) => ({
        ...prev,
        agents: prev.agents.filter((a) => a.id !== agentId),
      }));
    },
    [persist]
  );

  const addPhoneNumber = useCallback(
    async (payload: { number: string; label: string; assignedAgentId?: string }) => {
      const now = new Date().toISOString();
      const exotelConfigured = integrations.find((i) => i.id === 'exotel')?.configured ?? false;
      const record: PhoneNumberRecord = {
        id: safeId('phone'),
        number: payload.number.trim(),
        label: payload.label.trim(),
        provider: 'exotel',
        assignedAgentId: payload.assignedAgentId || '',
        status: exotelConfigured ? 'connected' : 'pending_configuration',
        createdAt: now,
        updatedAt: now,
      };
      persist((prev) => ({ ...prev, phoneNumbers: [record, ...prev.phoneNumbers] }));
    },
    [integrations, persist]
  );

  const updatePhoneNumber = useCallback(
    async (id: string, updates: Partial<PhoneNumberRecord>) => {
      const now = new Date().toISOString();
      persist((prev) => ({
        ...prev,
        phoneNumbers: prev.phoneNumbers.map((p) =>
          p.id === id ? { ...p, ...updates, updatedAt: now } : p
        ),
      }));
    },
    [persist]
  );

  const deletePhoneNumber = useCallback(
    async (id: string) => {
      persist((prev) => ({
        ...prev,
        phoneNumbers: prev.phoneNumbers.filter((p) => p.id !== id),
      }));
    },
    [persist]
  );

  const addContact = useCallback(
    (payload: {
      name: string;
      phone: string;
      label?: string;
      rule: ContactRule;
      isSpam?: boolean;
    }): SavedContact => {
      const now = new Date().toISOString();
      const record: SavedContact = {
        id: safeId('cnt'),
        name: payload.name.trim(),
        phone: payload.phone.trim(),
        ...(payload.label?.trim() ? { label: payload.label.trim() } : {}),
        rule: payload.rule,
        isSpam: Boolean(payload.isSpam),
        createdAt: now,
      };
      persist((prev) => {
        const key = normalizePhoneMatchKey(record.phone);
        const existingIdx = key
          ? prev.contacts.findIndex((c) => normalizePhoneMatchKey(c.phone) === key)
          : -1;
        if (existingIdx >= 0) {
          const nextContacts = prev.contacts.map((c, idx) =>
            idx === existingIdx ? { ...c, ...record, id: c.id } : c
          );
          return { ...prev, contacts: nextContacts };
        }
        return { ...prev, contacts: [record, ...prev.contacts] };
      });
      return record;
    },
    [persist]
  );

  const importContacts = useCallback(
    (
      items: Array<{
        name: string;
        phone: string;
        label?: string;
        rule?: ContactRule;
        isSpam?: boolean;
      }>
    ): number => {
      let addedCount = 0;
      const now = new Date().toISOString();
      persist((prev) => {
        const existingKeys = new Set(
          prev.contacts.map((c) => normalizePhoneMatchKey(c.phone)).filter(Boolean)
        );
        const newcomers: SavedContact[] = [];
        for (const item of items) {
          const key = normalizePhoneMatchKey(item.phone);
          if (key.length < 7 || existingKeys.has(key)) continue;
          existingKeys.add(key);
          newcomers.push({
            id: safeId('cnt'),
            name: item.name.trim() || item.phone.trim(),
            phone: item.phone.trim(),
            ...(item.label?.trim() ? { label: item.label.trim() } : {}),
            rule: item.rule ?? 'ring_then_ai',
            isSpam: Boolean(item.isSpam),
            createdAt: now,
          });
        }
        addedCount = newcomers.length;
        return newcomers.length > 0
          ? { ...prev, contacts: [...newcomers, ...prev.contacts] }
          : prev;
      });
      return addedCount;
    },
    [persist]
  );

  const updateContact = useCallback(
    (id: string, updates: Partial<SavedContact>) => {
      persist((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) => (c.id === id ? { ...c, ...updates } : c)),
      }));
    },
    [persist]
  );

  const deleteContact = useCallback(
    (id: string) => {
      persist((prev) => ({
        ...prev,
        contacts: prev.contacts.filter((c) => c.id !== id),
      }));
    },
    [persist]
  );

  const addKnowledgeDoc = useCallback(
    async (docInput: Omit<KnowledgeBaseDoc, 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const record: KnowledgeBaseDoc = {
        ...docInput,
        createdAt: now,
        updatedAt: now,
      };
      persist((prev) => ({
        ...prev,
        knowledgeBases: [record, ...prev.knowledgeBases],
      }));
    },
    [persist]
  );

  const updateKnowledgeDoc = useCallback(
    async (id: string, updates: Partial<KnowledgeBaseDoc>) => {
      const now = new Date().toISOString();
      persist((prev) => ({
        ...prev,
        knowledgeBases: prev.knowledgeBases.map((k) =>
          k.id === id ? { ...k, ...updates, updatedAt: now } : k
        ),
      }));
    },
    [persist]
  );

  const deleteKnowledgeDoc = useCallback(
    async (id: string) => {
      persist((prev) => ({
        ...prev,
        knowledgeBases: prev.knowledgeBases.filter((k) => k.id !== id),
      }));
    },
    [persist]
  );

  const addCallRecord = useCallback(
    async (callInput: Omit<CallRecord, 'createdAt'>) => {
      const record: CallRecord = {
        ...callInput,
        createdAt: new Date().toISOString(),
      };
      persist((prev) => ({
        ...prev,
        calls: [record, ...prev.calls],
      }));
    },
    [persist]
  );

  const rateCall = useCallback(
    async (callId: string, rating: number) => {
      persist((prev) => ({
        ...prev,
        calls: prev.calls.map((c) => (c.id === callId ? { ...c, feedbackRating: rating } : c)),
      }));
    },
    [persist]
  );

  const deleteCall = useCallback(
    async (callId: string) => {
      persist((prev) => ({
        ...prev,
        calls: prev.calls.filter((c) => c.id !== callId),
      }));
    },
    [persist]
  );

  const addAppointment = useCallback(
    async (input: Omit<AppointmentRequest, 'id' | 'createdAt' | 'status'>) => {
      const record: AppointmentRequest = {
        ...input,
        id: safeId('appt'),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      persist((prev) => ({
        ...prev,
        appointments: [record, ...prev.appointments],
      }));
    },
    [persist]
  );

  const updateAppointmentStatus = useCallback(
    async (id: string, status: AppointmentRequest['status']) => {
      persist((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) => (a.id === id ? { ...a, status } : a)),
      }));
    },
    [persist]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        business: data.business,
        agents: data.agents,
        phoneNumbers: data.phoneNumbers,
        contacts: data.contacts,
        knowledgeBases: data.knowledgeBases,
        calls: data.calls,
        appointments: data.appointments,
        integrations,
        refreshIntegrations,
        updateBusiness,
        saveAgent,
        setAgentStatus,
        duplicateAgent,
        deleteAgent,
        addPhoneNumber,
        updatePhoneNumber,
        deletePhoneNumber,
        addContact,
        importContacts,
        updateContact,
        deleteContact,
        addKnowledgeDoc,
        updateKnowledgeDoc,
        deleteKnowledgeDoc,
        addCallRecord,
        rateCall,
        deleteCall,
        addAppointment,
        updateAppointmentStatus,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
