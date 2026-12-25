import { useCallback, useEffect, useState } from 'react';
import {
  PhoneCall,
  Mic,
  Bell,
  Users,
  ShieldCheck,
  CheckCircle2,
  Lock,
  X,
  Smartphone,
} from 'lucide-react';
import {
  OPEN_PERMISSION_PROMPT_EVENT,
  PERMISSION_ONBOARDING_KEY,
  getNativePermissionSnapshot,
  isAndroidBrowser,
  isNativeAndroidApp,
  requestNativeAllCallPermissions,
  type NativePermissionStatus,
} from '../lib/nativeAndroidBridge';
import { useWorkspace } from '../lib/workspaceStore';

type SimpleState = 'granted' | 'denied' | 'prompt' | 'unsupported';

type BrowserContactResult = { name?: string[]; tel?: string[] };
type NavigatorWithContacts = Navigator & {
  contacts?: {
    select: (props: string[], opts?: { multiple?: boolean }) => Promise<BrowserContactResult[]>;
  };
};

export function FirstLaunchPermissionModal() {
  const { importContacts } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [micState, setMicState] = useState<SimpleState>('prompt');
  const [notifState, setNotifState] = useState<SimpleState>('prompt');
  const [contactsNote, setContactsNote] = useState('');
  const [nativeStatus, setNativeStatus] = useState<NativePermissionStatus | null>(() =>
    getNativePermissionSnapshot()
  );

  const inNativeApk = isNativeAndroidApp();
  const inAndroidWeb = isAndroidBrowser();
  const pickerSupported =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as NavigatorWithContacts).contacts?.select);

  const refreshBrowserStates = useCallback(() => {
    if (typeof Notification === 'undefined') {
      setNotifState('unsupported');
    } else {
      setNotifState(Notification.permission as SimpleState);
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicState('unsupported');
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => setMicState(status.state as SimpleState))
        .catch(() => setMicState('prompt'));
    }

    setNativeStatus(getNativePermissionSnapshot());
  }, []);

  useEffect(() => {
    refreshBrowserStates();
    // Show automatically on first open after download/install until dismissed
    try {
      const done = localStorage.getItem(PERMISSION_ONBOARDING_KEY);
      if (done !== 'true') {
        setOpen(true);
      }
    } catch {
      setOpen(true);
    }

    const handleOpen = () => {
      refreshBrowserStates();
      setOpen(true);
    };
    const handleNativeUpdate = () => setNativeStatus(getNativePermissionSnapshot());

    window.addEventListener(OPEN_PERMISSION_PROMPT_EVENT, handleOpen);
    window.addEventListener('sj-native-permissions-updated', handleNativeUpdate);
    return () => {
      window.removeEventListener(OPEN_PERMISSION_PROMPT_EVENT, handleOpen);
      window.removeEventListener('sj-native-permissions-updated', handleNativeUpdate);
    };
  }, [refreshBrowserStates]);

  const dismiss = () => {
    try {
      localStorage.setItem(PERMISSION_ONBOARDING_KEY, 'true');
    } catch {
      // Ignore storage error
    }
    setOpen(false);
  };

  const allowMicrophone = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicState('granted');
    } catch {
      setMicState('denied');
    }
  };

  const allowNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setNotifState('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifState(result as SimpleState);
    } catch {
      setNotifState('denied');
    }
  };

  const allowContacts = async () => {
    const nav = navigator as NavigatorWithContacts;
    if (!nav.contacts?.select) {
      setContactsNote('Android Chrome only — you can also upload .vcf/.csv later.');
      return;
    }
    try {
      const selected = await nav.contacts.select(['name', 'tel'], { multiple: true });
      const items: Array<{ name: string; phone: string }> = [];
      for (const entry of selected) {
        const name = (entry.name?.[0] || '').trim();
        for (const phone of entry.tel ?? []) {
          if (phone.trim()) items.push({ name: name || phone.trim(), phone: phone.trim() });
        }
      }
      const added = importContacts(items);
      setContactsNote(added > 0 ? `Imported ${added} contact(s)` : `${items.length} checked`);
    } catch {
      setContactsNote('Skipped or cancelled');
    }
  };

  const allNativeCallsGranted = Boolean(
    nativeStatus?.readContacts &&
      nativeStatus?.readPhoneState &&
      nativeStatus?.readCallLog &&
      nativeStatus?.answerPhoneCalls &&
      nativeStatus?.callScreeningRole
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="perm-setup-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
    >
      <div
        className="fixed inset-0 bg-black/80"
        onClick={dismiss}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg max-h-[90vh] flex flex-col bg-white dark:bg-[#0D1426] rounded-2xl border border-[var(--border-subtle)] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 pt-4 pb-3.5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#3978FF]/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#36D9FF]" />
            </div>
            <div>
              <h2 id="perm-setup-title" className="font-display text-base font-bold">
                Call & Caller ID Permissions
              </h2>
              <p className="text-xs text-muted-token mt-0.5">
                {inNativeApk
                  ? 'Grant call permissions so SJ Call AI can screen incoming calls and answer when you miss them.'
                  : 'Enable the permissions supported by your browser now. Full SIM call permissions prompt automatically in the Android APK.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close permissions prompt"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-muted-token cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Permission rows */}
        <div className="p-4 sm:p-5 space-y-2.5 flex-1 min-h-0 overflow-y-auto">
          {/* Native Android Call Screening & Phone Permissions */}
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <PhoneCall className="w-4 h-4 text-[#36D9FF] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold">Phone Calls & Call Screening</p>
                <p className="text-[11px] text-muted-token mt-0.5">
                  {inNativeApk
                    ? 'Contacts, Call Logs, Phone State, Answer Calls & Caller ID role.'
                    : 'Prompts automatically when you open the installed Android APK.'}
                </p>
              </div>
            </div>
            {inNativeApk ? (
              allNativeCallsGranted ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#22C55E] shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Allowed
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => requestNativeAllCallPermissions()}
                  className="px-3 py-1.5 rounded-lg bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Allow Calls
                </button>
              )
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F59E0B] shrink-0 whitespace-nowrap">
                <Lock className="w-3 h-3" />
                Android APK
              </span>
            )}
          </div>

          {/* Microphone */}
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Mic className="w-4 h-4 text-[#3978FF] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Microphone</p>
                <p className="text-[11px] text-muted-token mt-0.5">
                  Speak with SJ AI Call Assistant in English, Kannada, or Hindi.
                </p>
              </div>
            </div>
            {micState === 'granted' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#22C55E] shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Allowed
              </span>
            ) : micState === 'unsupported' ? (
              <span className="text-[11px] text-muted-token shrink-0">Unsupported</span>
            ) : (
              <button
                type="button"
                onClick={() => void allowMicrophone()}
                className="px-3 py-1.5 rounded-lg bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                {micState === 'denied' ? 'Retry' : 'Allow'}
              </button>
            )}
          </div>

          {/* Notifications */}
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Bell className="w-4 h-4 text-[#8257FF] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold">Call Alerts & Notifications</p>
                <p className="text-[11px] text-muted-token mt-0.5">
                  Get alerts when AI handles a missed call or saves a summary.
                </p>
              </div>
            </div>
            {notifState === 'granted' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#22C55E] shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Allowed
              </span>
            ) : notifState === 'unsupported' ? (
              <span className="text-[11px] text-muted-token shrink-0">Unsupported</span>
            ) : notifState === 'denied' ? (
              <span className="text-[11px] font-medium text-[#EF4444] shrink-0">Blocked</span>
            ) : (
              <button
                type="button"
                onClick={() => void allowNotifications()}
                className="px-3 py-1.5 rounded-lg bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Allow
              </button>
            )}
          </div>

          {/* Contacts */}
          {!inNativeApk && (
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Users className="w-4 h-4 text-[#36D9FF] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold">Contacts</p>
                  <p className="text-[11px] text-muted-token mt-0.5">
                    {contactsNote || 'Import saved callers like Appa for VIP or Spam AI rules.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void allowContacts()}
                className="px-3 py-1.5 rounded-lg surface-elevated hover:bg-[var(--bg-elevated)]/80 text-xs font-semibold shrink-0 cursor-pointer whitespace-nowrap"
              >
                {pickerSupported ? 'Pick' : inAndroidWeb ? 'Check' : 'Later'}
              </button>
            </div>
          )}

          {!inNativeApk && (
            <div className="rounded-xl bg-[#3978FF]/10 border border-[#3978FF]/25 p-3 flex items-start gap-2.5 text-[11px] text-muted-token leading-relaxed">
              <Smartphone className="w-4 h-4 text-[#36D9FF] shrink-0 mt-0.5" />
              <span>
                Browsers do not allow websites to trigger Android&apos;s SIM call permission popup. Compile the included{' '}
                <span className="font-mono-num text-[var(--text-primary)]">android-native/</span>{' '}
                project in Android Studio so the app asks for Phone, Contacts, Call Logs, and Call Screening automatically when opened after download.
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={dismiss}
            className="text-xs font-medium text-muted-token hover:text-[var(--text-primary)] cursor-pointer"
          >
            Skip for now
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="px-5 py-2 rounded-xl bg-[#3978FF] hover:bg-[#2d66e6] text-white text-xs font-semibold cursor-pointer"
          >
            Continue to App
          </button>
        </div>
      </div>
    </div>
  );
}
