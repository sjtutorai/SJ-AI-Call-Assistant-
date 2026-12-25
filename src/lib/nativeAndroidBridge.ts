import { buildNativeRuleMap, type SavedContact } from './domain';

export interface NativePermissionStatus {
  readContacts: boolean;
  readPhoneState: boolean;
  readCallLog: boolean;
  answerPhoneCalls: boolean;
  callPhone: boolean;
  recordAudio: boolean;
  callScreeningRole: boolean;
  defaultDialerRole: boolean;
}

interface SJNativeAndroidInterface {
  getPermissionStatusJson?: () => string;
  requestAllCallPermissions?: () => void;
  requestCallScreeningRole?: () => void;
  requestDefaultDialerRole?: () => void;
  syncCallerRulesJson?: (json: string) => void;
  syncRingTimeoutSeconds?: (seconds: number) => void;
}

declare global {
  interface Window {
    SJNativeAndroid?: SJNativeAndroidInterface;
  }
}

export const PERMISSION_ONBOARDING_KEY = 'sj_perm_onboarding_done';
export const OPEN_PERMISSION_PROMPT_EVENT = 'sj-open-permission-prompt';

export function getNativeAndroidBridge(): SJNativeAndroidInterface | null {
  if (typeof window === 'undefined') return null;
  return window.SJNativeAndroid ?? null;
}

export function isNativeAndroidApp(): boolean {
  return getNativeAndroidBridge() !== null;
}

export function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export function getNativePermissionSnapshot(): NativePermissionStatus | null {
  const bridge = getNativeAndroidBridge();
  if (!bridge?.getPermissionStatusJson) return null;
  try {
    const parsed = JSON.parse(bridge.getPermissionStatusJson()) as Partial<NativePermissionStatus>;
    return {
      readContacts: Boolean(parsed.readContacts),
      readPhoneState: Boolean(parsed.readPhoneState),
      readCallLog: Boolean(parsed.readCallLog),
      answerPhoneCalls: Boolean(parsed.answerPhoneCalls),
      callPhone: Boolean(parsed.callPhone),
      recordAudio: Boolean(parsed.recordAudio),
      callScreeningRole: Boolean(parsed.callScreeningRole),
      defaultDialerRole: Boolean(parsed.defaultDialerRole),
    };
  } catch {
    return null;
  }
}

export function requestNativeAllCallPermissions(): boolean {
  const bridge = getNativeAndroidBridge();
  if (!bridge?.requestAllCallPermissions) return false;
  bridge.requestAllCallPermissions();
  return true;
}

export function requestNativeCallScreeningRole(): boolean {
  const bridge = getNativeAndroidBridge();
  if (!bridge?.requestCallScreeningRole) return false;
  bridge.requestCallScreeningRole();
  return true;
}

export function requestNativeDefaultDialerRole(): boolean {
  const bridge = getNativeAndroidBridge();
  if (!bridge?.requestDefaultDialerRole) return false;
  bridge.requestDefaultDialerRole();
  return true;
}

export function syncCallerRulesToNative(contacts: SavedContact[]): void {
  const bridge = getNativeAndroidBridge();
  if (!bridge?.syncCallerRulesJson) return;
  try {
    bridge.syncCallerRulesJson(JSON.stringify(buildNativeRuleMap(contacts)));
  } catch {
    // Ignore bridge sync errors
  }
}

export function syncRingTimeoutToNative(seconds: number): void {
  const bridge = getNativeAndroidBridge();
  if (!bridge?.syncRingTimeoutSeconds) return;
  try {
    bridge.syncRingTimeoutSeconds(Math.max(5, Math.min(45, Math.round(seconds || 15))));
  } catch {
    // Ignore bridge sync errors
  }
}

export function reopenPermissionPrompt(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OPEN_PERMISSION_PROMPT_EVENT));
  }
}
