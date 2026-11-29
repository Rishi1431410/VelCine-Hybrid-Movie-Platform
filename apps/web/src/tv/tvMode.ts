export interface VelCineNativeMeta {
  platform: 'android' | 'web';
  isTv: boolean;
  appVersion: string;
}

declare global {
  interface Window {
    __VELCINE_NATIVE__?: VelCineNativeMeta;
    VelCineNativeBridge?: {
      getNativeMetaJson?: () => string;
      setImeInputActive?: (active: boolean) => void;
    };
    __velcineTvKeyHandler?: (keyName: string) => boolean;
  }
}

const TV_SESSION_KEY = 'velcine_tv_session_override';

export function getNativeBridgeMeta(): VelCineNativeMeta | null {
  if (typeof window === 'undefined') return null;
  if (window.__VELCINE_NATIVE__) return window.__VELCINE_NATIVE__;
  try {
    const json = window.VelCineNativeBridge?.getNativeMetaJson?.();
    if (json) {
      const parsed = JSON.parse(json) as VelCineNativeMeta;
      window.__VELCINE_NATIVE__ = parsed;
      return parsed;
    }
  } catch {
    // Ignore malformed bridge metadata
  }
  return null;
}

/**
 * Returns true ONLY when running on real Android TV hardware OR when `?tv=1` is passed for TV QA testing.
 * Keeps Phones, Tablets, and Desktop Web browsers 100% isolated.
 */
export function isAndroidTv(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const qs = new URLSearchParams(window.location.search);
    const param = qs.get('tv');
    if (param === '1' || param === 'true') {
      sessionStorage.setItem(TV_SESSION_KEY, '1');
      return true;
    }
    if (param === '0' || param === 'false') {
      sessionStorage.removeItem(TV_SESSION_KEY);
      return false;
    }
    if (sessionStorage.getItem(TV_SESSION_KEY) === '1') {
      return true;
    }
  } catch {
    // Ignore sessionStorage restrictions
  }

  const nativeMeta = getNativeBridgeMeta();
  if (nativeMeta?.isTv) {
    return true;
  }

  try {
    const ua = navigator.userAgent || '';
    if (/(Android TV|GoogleTV|MIBOX|BRAVIA|SHIELD Android TV|AFT[A-Z])/i.test(ua)) {
      return true;
    }
  } catch {
    // Ignore navigator errors
  }

  return false;
}

export function syncTvDocumentAttribute(): boolean {
  const tvActive = isAndroidTv();
  if (typeof document !== 'undefined' && document.documentElement) {
    if (tvActive) {
      document.documentElement.setAttribute('data-device', 'tv');
    } else if (document.documentElement.getAttribute('data-device') === 'tv') {
      document.documentElement.removeAttribute('data-device');
    }
  }
  return tvActive;
}
