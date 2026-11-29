import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import {
  CapacitorBarcodeScanner,
  CapacitorBarcodeScannerTypeHintALLOption,
} from '@capacitor/barcode-scanner';
import { isNativeApp } from '../config/runtimeConfig';
import { hapticSuccess, hapticError } from './haptics';

export interface SharePayload {
  title: string;
  text?: string;
  url: string;
  dialogTitle?: string;
}

/**
 * Native Android Share Sheet with fallback to Web Share or Clipboard.
 */
export async function shareContent(payload: SharePayload): Promise<{ success: boolean; method: 'native' | 'web-share' | 'clipboard' }> {
  try {
    if (isNativeApp()) {
      await Share.share({
        title: payload.title,
        text: payload.text || payload.title,
        url: payload.url,
        dialogTitle: payload.dialogTitle || 'Share via VelCine',
      });
      return { success: true, method: 'native' };
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return { success: true, method: 'web-share' };
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(payload.url);
      return { success: true, method: 'clipboard' };
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { success: false, method: 'web-share' }; // User cancelled
    }
    console.warn('[Share] Share error, falling back to clipboard:', err);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(payload.url);
        return { success: true, method: 'clipboard' };
      }
    } catch {
      // Ignore
    }
  }

  return { success: false, method: 'clipboard' };
}

/**
 * Scans a QR Code using device camera with CapacitorBarcodeScanner.
 */
export async function scanPairingQrCode(): Promise<string | null> {
  if (!isNativeApp()) {
    console.info('[QR] Native QR scanner is only available on Android app');
    return null;
  }

  try {
    const result = await CapacitorBarcodeScanner.scanBarcode({
      hint: CapacitorBarcodeScannerTypeHintALLOption.ALL,
      scanInstructions: 'Point camera at VelCine Pairing QR code',
      scanButton: false,
    });

    if (result && result.ScanResult) {
      await hapticSuccess();
      return result.ScanResult.trim();
    }
    return null;
  } catch (err) {
    console.warn('[QR] Scan cancelled or camera error:', err);
    await hapticError();
    return null;
  }
}

/**
 * Checks if biometric hardware is available on the device.
 */
export async function isBiometricsAvailable(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const check = await NativeBiometric.isAvailable();
    return !!check?.isAvailable;
  } catch {
    return false;
  }
}

/**
 * Authenticates user via fingerprint / face biometric check.
 */
export async function verifyDeviceBiometrics(reason = 'Unlock VelCine BYOK Key Vault'): Promise<boolean> {
  if (!isNativeApp()) {
    return true; // Web fallback
  }

  try {
    const available = await isBiometricsAvailable();
    if (!available) {
      return true; // Graceful bypass if device lacks biometric sensor
    }

    await NativeBiometric.verifyIdentity({
      reason,
      title: 'VelCine Vault',
      subtitle: 'Biometric Verification',
      description: 'Confirm your identity to unlock encrypted keys',
    });

    await hapticSuccess();
    return true;
  } catch (err) {
    console.warn('[Biometrics] Verification failed or cancelled:', err);
    await hapticError();
    return false;
  }
}

/**
 * Schedules a local notification for download completion.
 */
export async function notifyDownloadComplete(title: string, filename: string): Promise<void> {
  try {
    await hapticSuccess();

    if (!isNativeApp()) {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(`Download Complete: ${title}`, {
          body: `Saved ${filename} for offline playback.`,
          icon: '/favicon.ico',
        });
      }
      return;
    }

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.floor(Math.random() * 100000),
          title: `Download Complete: ${title}`,
          body: `Saved ${filename} for offline playback. Tap to watch in Library.`,
          largeBody: `Your offline copy of ${title} has been verified and stored securely in local app storage.`,
          summaryText: 'VelCine Offline Cinema',
          schedule: { at: new Date(Date.now() + 500) },
          sound: undefined,
          actionTypeId: 'OPEN_LIBRARY',
          extra: { route: '/library' },
        },
      ],
    });
  } catch (err) {
    console.warn('[Notifications] Failed to schedule notification:', err);
  }
}

/**
 * Schedules a reminder notification for an upcoming or airing title.
 */
export async function scheduleTitleReminder(id: string, title: string, releaseDateStr: string): Promise<boolean> {
  try {
    if (!isNativeApp()) {
      return false;
    }

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return false;
    }

    const releaseTime = new Date(releaseDateStr).getTime();
    // Default to 1 hour before release or 10s from now for testing
    const notifyTime = Math.max(Date.now() + 5000, releaseTime > Date.now() ? releaseTime - 3600000 : Date.now() + 5000);

    const numericId = Math.abs(id.split('').reduce((acc, char) => (acc << 5) - acc + char.charCodeAt(0), 0)) % 1000000;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: numericId,
          title: `Airing Soon: ${title}`,
          body: `${title} is premiering soon! Tap to watch on VelCine.`,
          schedule: { at: new Date(notifyTime) },
          actionTypeId: 'OPEN_TITLE',
          extra: { id },
        },
      ],
    });

    await hapticSuccess();
    return true;
  } catch (err) {
    console.warn('[Notifications] Failed to schedule reminder:', err);
    return false;
  }
}
