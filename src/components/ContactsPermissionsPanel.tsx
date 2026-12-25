import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Users,
  Upload,
  Plus,
  Search,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Mic,
  Bell,
  PhoneCall,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { useWorkspace } from '../lib/workspaceStore';
import {
  CONTACT_RULE_LABELS,
  parseContactsImport,
  type ContactRule,
} from '../lib/domain';
import {
  getNativePermissionSnapshot,
  isNativeAndroidApp,
  reopenPermissionPrompt,
  requestNativeAllCallPermissions,
  requestNativeCallScreeningRole,
  requestNativeDefaultDialerRole,
  type NativePermissionStatus,
} from '../lib/nativeAndroidBridge';

type BrowserContactResult = {
  name?: string[];
  tel?: string[];
};

type NavigatorWithContacts = Navigator & {
  contacts?: {
    select: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<BrowserContactResult[]>;
  };
};

type PermissionVisualState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const RULE_OPTIONS: ContactRule[] = [
  'ring_then_ai',
  'allow_human_only',
  'ai_immediate',
  'block',
];

function supportsContactPicker(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithContacts;
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
}

function StatusLabel({ state }: { state: PermissionVisualState }) {
  if (state === 'granted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22C55E]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Allowed
      </span>
    );
  }
  if (state === 'denied') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EF4444]">
        <AlertCircle className="w-3.5 h-3.5" />
        Blocked
      </span>
    );
  }
  if (state === 'unsupported') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-token">
        <Lock className="w-3.5 h-3.5" />
        Unsupported
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-[#F59E0B]">Not asked yet</span>
  );
}

export function ContactsCallerIdSection() {
  const { contacts, addContact, importContacts, updateContact, deleteContact } = useWorkspace();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [label, setLabel] = useState('');
  const [rule, setRule] = useState<ContactRule>('ring_then_ai');
  const [isSpam, setIsSpam] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const pickerSupported = supportsContactPicker();

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.label || '').toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const showNotice = (msg: string) => {
    setError('');
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const handleManualAdd = (e: FormEvent) => {
    e.preventDefault();
    const cleanedPhone = phone.trim();
    const digits = cleanedPhone.replace(/\D/g, '');
    if (!name.trim()) {
      setError('Enter a contact name.');
      return;
    }
    if (digits.length < 7) {
      setError('Enter a valid phone number (at least 7 digits).');
      return;
    }
    addContact({
      name: name.trim(),
      phone: cleanedPhone,
      label: label.trim() || undefined,
      rule,
      isSpam,
    });
    setName('');
    setPhone('');
    setLabel('');
    setRule('ring_then_ai');
    setIsSpam(false);
    showNotice('Contact caller ID rule saved.');
  };

  const handlePickFromPhone = async () => {
    const nav = navigator as NavigatorWithContacts;
    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      setError(
        'Phone Contact Picker is supported on Android Chrome. Use .vcf / .csv import or add manually on this browser.'
      );
      return;
    }
    setError('');
    try {
      const selected = await nav.contacts.select(['name', 'tel'], { multiple: true });
      const items: Array<{ name: string; phone: string; label?: string }> = [];
      for (const entry of selected) {
        const contactName = (entry.name?.[0] || '').trim();
        const numbers = entry.tel ?? [];
        for (const num of numbers) {
          if (num.trim()) {
            items.push({ name: contactName || num.trim(), phone: num.trim(), label: 'Phone Contact' });
          }
        }
      }
      if (items.length === 0) {
        showNotice('No phone numbers were selected.');
        return;
      }
      const added = importContacts(items);
      showNotice(
        added > 0
          ? `Imported ${added} new contact${added === 1 ? '' : 's'} from your phone.`
          : 'Selected contacts are already saved.'
      );
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setError('Could not access contacts. Please check browser permission and try again.');
      }
    }
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = parseContactsImport(text);
      if (parsed.length === 0) {
        setError('No valid contacts found. Upload a standard .vcf (vCard) or .csv (Name,Phone,Label) file.');
        return;
      }
      const added = importContacts(parsed);
      showNotice(
        added > 0
          ? `Imported ${added} contact${added === 1 ? '' : 's'} from ${file.name}.`
          : `All contacts in ${file.name} are already saved.`
      );
    } catch {
      setError('Unable to read that file. Try exporting a .vcf or .csv contacts file.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Import Actions Card */}
      <div className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Users className="w-5 h-5 text-[#36D9FF] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-semibold">Contacts & Caller ID Rules</h2>
            <p className="text-xs text-muted-token mt-0.5">
              Choose who rings you directly (like VIP family), who goes to AI after a few seconds, who goes straight to AI, or who is blocked.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handlePickFromPhone()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            {pickerSupported ? 'Pick Phone Contacts' : 'Phone Contacts (Android Chrome)'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#8257FF]" />
            Import .vcf / .csv
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".vcf,.csv,text/vcard,text/csv"
            onChange={(e) => void handleFileImport(e)}
            className="hidden"
            aria-label="Import contacts vCard or CSV file"
          />
        </div>
      </div>

      {/* Add Contact Form */}
      <form onSubmit={handleManualAdd} className="surface-card rounded-2xl p-6 space-y-4">
        <div className="grid sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label htmlFor="cnt-name" className="block text-xs font-medium text-muted-token mb-1.5">
              Name
            </label>
            <input
              id="cnt-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Appa"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="cnt-phone" className="block text-xs font-medium text-muted-token mb-1.5">
              Phone number
            </label>
            <input
              id="cnt-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98450 12345"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[#3978FF]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cnt-label" className="block text-xs font-medium text-muted-token mb-1.5">
              Label
            </label>
            <input
              id="cnt-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Family / Client"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[#3978FF]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cnt-rule" className="block text-xs font-medium text-muted-token mb-1.5">
              Call rule
            </label>
            <select
              id="cnt-rule"
              value={rule}
              onChange={(e) => setRule(e.target.value as ContactRule)}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[#3978FF]"
            >
              {RULE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {CONTACT_RULE_LABELS[opt]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Save
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-muted-token cursor-pointer">
            <input
              type="checkbox"
              checked={isSpam}
              onChange={(e) => setIsSpam(e.target.checked)}
              className="accent-[#EF4444]"
            />
            Mark as spam caller
          </label>
          <div className="text-xs">
            {error && <span className="text-[#EF4444]">{error}</span>}
            {!error && notice && <span className="text-[#22C55E]">{notice}</span>}
          </div>
        </div>
      </form>

      {/* Saved Contacts Table */}
      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-semibold text-muted-token">
            Saved Caller ID Rules ({contacts.length})
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-muted-token absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or number..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[#3978FF]"
            />
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-7 h-7 text-muted-token mx-auto mb-3" />
            <p className="text-sm font-semibold mb-1">
              {contacts.length === 0 ? 'No contacts saved yet' : 'No matching contacts'}
            </p>
            <p className="text-xs text-muted-token">
              {contacts.length === 0
                ? 'Import from your Android phone, upload a .vcf / .csv file, or add a contact above to customize how each caller is handled.'
                : 'Try a different name or phone number.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-xs text-muted-token">
                  <th className="py-3 px-6 font-medium">Name</th>
                  <th className="py-3 px-4 font-medium">Number</th>
                  <th className="py-3 px-4 font-medium">Label</th>
                  <th className="py-3 px-4 font-medium">Call Rule</th>
                  <th className="py-3 px-4 font-medium">Spam</th>
                  <th className="py-3 px-6 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredContacts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 px-6 font-medium">
                      <div className="flex items-center gap-2">
                        {c.isSpam ? (
                          <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0" />
                        ) : (
                          <ShieldCheck className="w-4 h-4 text-[#36D9FF] shrink-0" />
                        )}
                        <span>{c.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-xs text-muted-token">{c.phone}</td>
                    <td className="py-3 px-4 text-xs text-muted-token">{c.label || '—'}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Call rule for ${c.name}`}
                        value={c.rule}
                        onChange={(e) =>
                          updateContact(c.id, { rule: e.target.value as ContactRule })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs"
                      >
                        {RULE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {CONTACT_RULE_LABELS[opt]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => updateContact(c.id, { isSpam: !c.isSpam })}
                        className={`text-xs font-medium cursor-pointer ${
                          c.isSpam ? 'text-[#EF4444]' : 'text-muted-token hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {c.isSpam ? 'Spam' : 'Mark spam'}
                      </button>
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => deleteContact(c.id)}
                        aria-label={`Delete ${c.name}`}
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
  );
}

export function AndroidPermissionsSection() {
  const { importContacts } = useWorkspace();
  const [micState, setMicState] = useState<PermissionVisualState>('prompt');
  const [notifState, setNotifState] = useState<PermissionVisualState>('prompt');
  const [contactsStatusText, setContactsStatusText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [nativeStatus, setNativeStatus] = useState<NativePermissionStatus | null>(() =>
    getNativePermissionSnapshot()
  );

  const inNativeApk = isNativeAndroidApp();
  const pickerAvailable = supportsContactPicker();

  useEffect(() => {
    const syncNative = () => setNativeStatus(getNativePermissionSnapshot());
    window.addEventListener('sj-native-permissions-updated', syncNative);

    // Query real Notification permission state
    if (typeof Notification === 'undefined') {
      setNotifState('unsupported');
    } else if (Notification.permission === 'granted') {
      setNotifState('granted');
    } else if (Notification.permission === 'denied') {
      setNotifState('denied');
    } else {
      setNotifState('prompt');
    }

    // Query real Microphone permission state when browser supports permissions.query
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicState('unsupported');
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          setMicState(status.state as PermissionVisualState);
          status.onchange = () => setMicState(status.state as PermissionVisualState);
        })
        .catch(() => setMicState('prompt'));
    }

    return () => {
      window.removeEventListener('sj-native-permissions-updated', syncNative);
    };
  }, []);

  const requestMicrophone = async () => {
    setFeedback('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicState('granted');
      setFeedback('Microphone permission granted for live AI voice calls.');
    } catch {
      setMicState('denied');
      setFeedback('Microphone permission was denied in browser settings.');
    }
  };

  const requestNotifications = async () => {
    setFeedback('');
    if (typeof Notification === 'undefined') {
      setNotifState('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifState(result as PermissionVisualState);
      if (result === 'granted') {
        setFeedback('Notification permission granted for missed-call AI summaries.');
      }
    } catch {
      setNotifState('denied');
    }
  };

  const requestContactsPicker = async () => {
    setFeedback('');
    const nav = navigator as NavigatorWithContacts;
    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      setContactsStatusText('Use Android Chrome for direct picker, or import .vcf/.csv');
      return;
    }
    try {
      const selected = await nav.contacts.select(['name', 'tel'], { multiple: true });
      const items: Array<{ name: string; phone: string; label?: string }> = [];
      for (const entry of selected) {
        const contactName = (entry.name?.[0] || '').trim();
        for (const num of entry.tel ?? []) {
          if (num.trim()) items.push({ name: contactName || num.trim(), phone: num.trim() });
        }
      }
      const added = importContacts(items);
      setContactsStatusText(
        added > 0 ? `${added} contact(s) imported` : `${items.length} contact(s) checked`
      );
      setFeedback('Contacts imported into Caller ID Rules.');
    } catch {
      setContactsStatusText('Picker cancelled or blocked');
    }
  };

  const nativeOnlyPermissions = [
    {
      name: 'Call Screening Role',
      androidKey: 'ROLE_CALL_SCREENING',
      purpose: 'Identify callers and screen spam or apply AI rules before your phone rings—just like Truecaller.',
      granted: Boolean(nativeStatus?.callScreeningRole),
      onRequest: () => requestNativeCallScreeningRole(),
    },
    {
      name: 'Answer & Manage Calls',
      androidKey: 'ROLE_DIALER · ANSWER_PHONE_CALLS',
      purpose: 'Ring your handset first, detect unanswered calls after your timeout, and bridge into SJ AI Call Assistant.',
      granted: Boolean(nativeStatus?.defaultDialerRole && nativeStatus?.answerPhoneCalls),
      onRequest: () => requestNativeDefaultDialerRole(),
    },
    {
      name: 'Read Call Logs',
      androidKey: 'READ_CALL_LOG',
      purpose: 'Match recent missed/incoming SIM calls inside the app call history.',
      granted: Boolean(nativeStatus?.readCallLog),
      onRequest: () => requestNativeAllCallPermissions(),
    },
    {
      name: 'Read Phone State',
      androidKey: 'READ_PHONE_STATE',
      purpose: 'Know when Airtel / Jio / Vi SIM line is ringing, answered, or idle.',
      granted: Boolean(nativeStatus?.readPhoneState),
      onRequest: () => requestNativeAllCallPermissions(),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-[#36D9FF] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed space-y-1">
            <p className="font-semibold text-sm text-[var(--text-primary)]">
              {inNativeApk
                ? 'Native Android APK Active — Call Permissions Connected'
                : 'Real Permissions Status (Web App vs Native Android APK)'}
            </p>
            <p className="text-muted-token">
              {inNativeApk
                ? 'All call, contacts, and role permissions prompt automatically on first launch and reflect live Android status below.'
                : (
                  <>
                    Browser-supported permissions below ask Android directly right now. System-level SIM call permissions cannot be granted to a browser tab—they prompt automatically when you open the compiled Android APK (<span className="font-mono-num text-[var(--text-primary)]">android-native/</span>).
                  </>
                )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={reopenPermissionPrompt}
          className="px-3.5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
        >
          Run Setup Prompt
        </button>
      </div>

      {/* Browser-supported real permission prompts */}
      <div className="surface-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        <div className="px-5 py-3.5 bg-[var(--bg-elevated)]/30">
          <h2 className="font-display text-sm font-semibold">Available Right Now in This Browser</h2>
        </div>

        {/* Microphone */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Mic className="w-5 h-5 text-[#3978FF] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Microphone</p>
              <p className="text-xs text-muted-token mt-0.5">
                Required for live two-way voice conversations with Gemini Live AI.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StatusLabel state={micState} />
            {micState !== 'granted' && micState !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void requestMicrophone()}
                className="px-3.5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold cursor-pointer"
              >
                Allow Mic
              </button>
            )}
          </div>
        </div>

        {/* Notifications */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-[#8257FF] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Notifications</p>
              <p className="text-xs text-muted-token mt-0.5">
                Alerts you when AI finishes handling a missed call or saves a summary.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <StatusLabel state={notifState} />
            {notifState !== 'granted' && notifState !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void requestNotifications()}
                className="px-3.5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold cursor-pointer"
              >
                Allow Alerts
              </button>
            )}
          </div>
        </div>

        {/* Contacts Picker */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Users className="w-5 h-5 text-[#36D9FF] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Contacts Picker</p>
              <p className="text-xs text-muted-token mt-0.5">
                Uses the browser Contact Picker on Android Chrome to import selected numbers into Caller ID Rules.
              </p>
              {contactsStatusText && (
                <p className="text-[11px] text-[#36D9FF] mt-1">{contactsStatusText}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-medium text-muted-token">
              {pickerAvailable ? 'Supported' : 'Android Chrome only'}
            </span>
            <button
              type="button"
              onClick={() => void requestContactsPicker()}
              className="px-3.5 py-2 rounded-xl surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {pickerAvailable ? 'Select Contacts' : 'Check Support'}
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <p className="text-xs text-[#22C55E] px-1">{feedback}</p>
      )}

      {/* Native Android OS Permissions (Live inside APK, honest lock on web) */}
      <div className="surface-card rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        <div className="px-5 py-3.5 bg-[var(--bg-elevated)]/30 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold">Native Android OS Permissions (Truecaller Mode)</h2>
          <span
            className={`text-[11px] font-medium whitespace-nowrap ${
              inNativeApk ? 'text-[#22C55E]' : 'text-[#F59E0B]'
            }`}
          >
            {inNativeApk ? 'Connected to Android APK' : 'Requires Native Android APK'}
          </span>
        </div>
        {nativeOnlyPermissions.map((perm) => (
          <div
            key={perm.androidKey}
            className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <PhoneCall className="w-4 h-4 text-muted-token shrink-0 mt-1" />
              <div>
                <p className="text-sm font-semibold">{perm.name}</p>
                <p className="text-xs text-muted-token mt-0.5">{perm.purpose}</p>
                <p className="text-[11px] font-mono-num text-muted-token/80 mt-1">
                  {perm.androidKey}
                </p>
              </div>
            </div>
            {inNativeApk ? (
              perm.granted ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22C55E] shrink-0 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Allowed
                </span>
              ) : (
                <button
                  type="button"
                  onClick={perm.onRequest}
                  className="px-3.5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
                >
                  Allow
                </button>
              )
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-token shrink-0 whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />
                APK Build Required
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
