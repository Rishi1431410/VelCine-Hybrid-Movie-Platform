import { AuthSession } from '../types';

export interface DevicePairingSession {
  id: string;
  pairing_code: string;
  secret_token: string;
  qr_payload: string;
  status: 'pending' | 'authorized' | 'consumed' | 'expired';
  expires_at: string;
}

export interface IPairingRemoteClient {
  createPairingSession(
    pairingCode: string,
    secretToken: string,
    deviceInfo: Record<string, unknown>
  ): Promise<{ success: boolean; session_id: string; pairing_code: string; expires_at: string; error?: string }>;

  authorizePairing(
    pairingCode: string,
    authPayload: AuthSession
  ): Promise<{ success: boolean; message?: string; error?: string }>;

  claimPairing(
    pairingCode: string,
    secretToken: string
  ): Promise<{ success: boolean; user_id?: string; auth_payload?: AuthSession; status?: string; error?: string }>;
}

export class InMemoryPairingClient implements IPairingRemoteClient {
  private sessions = new Map<
    string,
    {
      id: string;
      pairingCode: string;
      secretToken: string;
      status: 'pending' | 'authorized' | 'consumed' | 'expired';
      authPayload: AuthSession | null;
      expiresAt: number;
    }
  >();

  async createPairingSession(
    pairingCode: string,
    secretToken: string
  ): Promise<{ success: boolean; session_id: string; pairing_code: string; expires_at: string; error?: string }> {
    const id = crypto.randomUUID();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    this.sessions.set(pairingCode.toUpperCase(), {
      id,
      pairingCode: pairingCode.toUpperCase(),
      secretToken,
      status: 'pending',
      authPayload: null,
      expiresAt
    });
    return {
      success: true,
      session_id: id,
      pairing_code: pairingCode.toUpperCase(),
      expires_at: new Date(expiresAt).toISOString()
    };
  }

  async authorizePairing(
    pairingCode: string,
    authPayload: AuthSession
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    const s = this.sessions.get(pairingCode.toUpperCase());
    if (!s || s.status !== 'pending' || s.expiresAt < Date.now()) {
      return { success: false, error: 'Invalid or expired pairing code' };
    }
    s.status = 'authorized';
    s.authPayload = authPayload;
    return { success: true, message: 'Device successfully authorized' };
  }

  async claimPairing(
    pairingCode: string,
    secretToken: string
  ): Promise<{ success: boolean; user_id?: string; auth_payload?: AuthSession; status?: string; error?: string }> {
    const s = this.sessions.get(pairingCode.toUpperCase());
    if (!s || s.secretToken !== secretToken || s.expiresAt < Date.now()) {
      return { success: false, error: 'Invalid pairing code or secret token' };
    }
    if (s.status === 'consumed') {
      return { success: false, status: 'consumed', error: 'Pairing session has already been claimed and consumed' };
    }
    if (s.status !== 'authorized') {
      return { success: false, status: s.status, error: 'Session not yet authorized by mobile device' };
    }
    s.status = 'consumed';
    const payload = s.authPayload!;
    s.authPayload = null; // Wipe on claim
    return {
      success: true,
      user_id: payload.user.id,
      auth_payload: payload
    };
  }
}

/**
 * Cross-Device Pairing Manager (QR Scan & 6-Character Code Login)
 * Connects desktop/TV apps to mobile accounts securely.
 */
export class DevicePairingManager {
  constructor(private client: IPairingRemoteClient = new InMemoryPairingClient()) {}

  /**
   * Generates a 6-character human-readable pairing code (e.g., 'V7K-9X2')
   */
  static generatePairingCode(): string {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let p1 = '';
    let p2 = '';
    for (let i = 0; i < 3; i++) {
      p1 += chars[Math.floor(Math.random() * chars.length)];
      p2 += chars[Math.floor(Math.random() * chars.length)];
    }
    return `${p1}-${p2}`;
  }

  /**
   * Step 1 (Desktop / TV): Create a new pairing session with QR payload and code.
   */
  async createSession(deviceInfo: Record<string, unknown> = {}): Promise<DevicePairingSession> {
    const pairingCode = DevicePairingManager.generatePairingCode();
    const secretToken = `sec_${crypto.randomUUID()}`;

    const res = await this.client.createPairingSession(pairingCode, secretToken, deviceInfo);
    if (!res.success) {
      throw new Error(res.error || 'Failed to initialize pairing session');
    }

    const qrPayload = JSON.stringify({
      app: 'velcine',
      action: 'pair',
      code: pairingCode,
      url: `https://velcine.app/pair?code=${pairingCode}`
    });

    return {
      id: res.session_id,
      pairing_code: pairingCode,
      secret_token: secretToken,
      qr_payload: qrPayload,
      status: 'pending',
      expires_at: res.expires_at
    };
  }

  /**
   * Step 2 (Mobile): Authorize the desktop session by submitting the user's active session.
   */
  async authorizeSession(pairingCode: string, session: AuthSession): Promise<void> {
    const cleanCode = pairingCode.trim().toUpperCase();
    const res = await this.client.authorizePairing(cleanCode, session);
    if (!res.success) {
      throw new Error(res.error || 'Failed to authorize pairing session');
    }
  }

  /**
   * Step 3 (Desktop / TV): Redeem the authorized pairing session to log in.
   */
  async claimSession(pairingCode: string, secretToken: string): Promise<AuthSession> {
    const cleanCode = pairingCode.trim().toUpperCase();
    const res = await this.client.claimPairing(cleanCode, secretToken);
    if (!res.success || !res.auth_payload) {
      throw new Error(res.error || 'Failed to claim pairing session');
    }
    return res.auth_payload;
  }

  /**
   * Helper (Desktop): Poll for mobile authorization until authorized or timed out.
   */
  async pollForAuthorization(
    pairingCode: string,
    secretToken: string,
    intervalMs = 1500,
    timeoutMs = 60000
  ): Promise<AuthSession> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const res = await this.client.claimPairing(pairingCode, secretToken);
      if (res.success && res.auth_payload) {
        return res.auth_payload;
      }
      await new Promise(r => setTimeout(r, intervalMs));
    }

    throw new Error('Pairing session timed out waiting for mobile authorization');
  }
}
