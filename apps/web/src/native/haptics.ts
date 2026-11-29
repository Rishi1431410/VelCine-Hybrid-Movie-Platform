import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNativeApp } from '../config/runtimeConfig';

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

/**
 * Trigger a light haptic impact (nav tabs, buttons, card hover/clicks).
 */
export async function hapticLight(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Graceful no-op on unsupported platforms
  }
}

/**
 * Trigger a medium haptic impact (play/pause toggle, double-tap seek).
 */
export async function hapticMedium(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    // Graceful no-op
  }
}

/**
 * Trigger a heavy haptic impact (critical actions, delete, error).
 */
export async function hapticHeavy(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Heavy });
  } catch {
    // Graceful no-op
  }
}

/**
 * Trigger a success notification vibration (watchlist add, download complete).
 */
export async function hapticSuccess(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Graceful no-op
  }
}

export async function hapticWarning(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Warning });
  } catch {
    // Graceful no-op
  }
}

export async function hapticError(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.notification({ type: NotificationType.Error });
  } catch {
    // Graceful no-op
  }
}

/**
 * Trigger a selection change haptic.
 */
export async function hapticSelection(): Promise<void> {
  if (!hapticsEnabled || !isNativeApp()) return;
  try {
    await Haptics.selectionChanged();
  } catch {
    // Graceful no-op
  }
}
