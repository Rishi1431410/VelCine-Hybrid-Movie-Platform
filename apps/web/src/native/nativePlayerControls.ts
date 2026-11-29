import { registerPlugin } from '@capacitor/core';
import { isNativeApp } from '../config/runtimeConfig';

export interface VelCinePipPluginInterface {
  isSupported(): Promise<{ supported: boolean }>;
  enterPictureInPicture(options?: {
    aspectRatioWidth?: number;
    aspectRatioHeight?: number;
  }): Promise<{ success: boolean }>;
}

export const VelCinePip = registerPlugin<VelCinePipPluginInterface>('VelCinePip');

class NativePlayerControlsManager {
  private isFullscreen = false;

  public getIsFullscreen(): boolean {
    return this.isFullscreen;
  }

  /**
   * Enters landscape fullscreen mode, hiding the status bar on mobile.
   */
  public async enterFullscreen(): Promise<void> {
    this.isFullscreen = true;

    if (!isNativeApp()) {
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Fullscreen request might require direct user gesture
      }
      return;
    }

    try {
      const { StatusBar } = await import('@capacitor/status-bar');
      await StatusBar.hide();
    } catch {
      // Ignore
    }

    try {
      const { ScreenOrientation } = await import('@capacitor/screen-orientation');
      await ScreenOrientation.lock({ orientation: 'landscape' });
    } catch {
      // Ignore orientation lock failure
    }
  }

  /**
   * Exits fullscreen mode, restoring the status bar and unlocking screen orientation.
   */
  public async exitFullscreen(): Promise<void> {
    this.isFullscreen = false;

    if (!isNativeApp()) {
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
      return;
    }

    try {
      const { StatusBar } = await import('@capacitor/status-bar');
      await StatusBar.show();
    } catch {
      // Ignore
    }

    try {
      const { ScreenOrientation } = await import('@capacitor/screen-orientation');
      await ScreenOrientation.unlock();
    } catch {
      // Ignore
    }
  }

  /**
   * Enters Picture-in-Picture (PiP) mode.
   * On Android native: invokes VelCinePip Kotlin/Java plugin with 16:9 ratio.
   * On Web browser: falls back to HTML5 video.requestPictureInPicture().
   */
  public async enterPictureInPicture(videoElement?: HTMLVideoElement | null): Promise<boolean> {
    if (isNativeApp()) {
      try {
        const sup = await VelCinePip.isSupported();
        if (sup?.supported) {
          const res = await VelCinePip.enterPictureInPicture({
            aspectRatioWidth: 16,
            aspectRatioHeight: 9,
          });
          return Boolean(res?.success);
        }
      } catch (err) {
        console.warn('[PiP] Native plugin call failed:', err);
      }
    }

    // Web Fallback
    if (videoElement && 'requestPictureInPicture' in videoElement) {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
          return false;
        } else {
          await videoElement.requestPictureInPicture();
          return true;
        }
      } catch (err) {
        console.warn('[PiP] HTML5 requestPictureInPicture failed:', err);
      }
    }

    return false;
  }
}

export const nativePlayerControls = new NativePlayerControlsManager();
