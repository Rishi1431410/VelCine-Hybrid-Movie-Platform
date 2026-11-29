import { describe, it, expect, beforeEach } from 'vitest';
import { DevicePairingManager, InMemoryPairingClient } from '../src/auth/device-pairing';
import { AuthSession } from '../src/types';

describe('DevicePairingManager (Cross-Device QR & 6-Char Code Login)', () => {
  let pairingClient: InMemoryPairingClient;
  let manager: DevicePairingManager;

  const mockMobileSession: AuthSession = {
    user: {
      id: 'usr_mobile_authorized_999',
      email: 'mobile_user@velcine.app',
      user_metadata: { username: 'MobileCinephile' },
      app_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString()
    },
    access_token: 'jwt_mock_access_token_mobile_auth',
    refresh_token: 'refresh_mock_token_mobile_auth',
    expires_in: 3600,
    token_type: 'bearer'
  };

  beforeEach(() => {
    pairingClient = new InMemoryPairingClient();
    manager = new DevicePairingManager(pairingClient);
  });

  it('generates 6-character human-friendly pairing code with hyphen', () => {
    const code = DevicePairingManager.generatePairingCode();
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}$/);
  });

  it('creates desktop pairing session with QR payload and code', async () => {
    const session = await manager.createSession({ platform: 'web', device: 'Chrome Desktop' });

    expect(session.id).toBeDefined();
    expect(session.pairing_code).toMatch(/^[2-9A-HJ-NP-Z]{3}-[2-9A-HJ-NP-Z]{3}$/);
    expect(session.secret_token).toMatch(/^sec_/);
    expect(session.status).toBe('pending');

    const qr = JSON.parse(session.qr_payload);
    expect(qr.app).toBe('velcine');
    expect(qr.action).toBe('pair');
    expect(qr.code).toBe(session.pairing_code);
    expect(qr.url).toContain(session.pairing_code);
  });

  it('completes full authorization & claim flow between mobile and desktop', async () => {
    // 1. Desktop creates session
    const session = await manager.createSession();

    // 2. Desktop attempts claim before mobile authorization -> fails
    await expect(
      manager.claimSession(session.pairing_code, session.secret_token)
    ).rejects.toThrow(/not yet authorized/i);

    // 3. Mobile authorizes session with user credentials
    await manager.authorizeSession(session.pairing_code, mockMobileSession);

    // 4. Desktop claims session -> successfully receives session tokens
    const claimedSession = await manager.claimSession(session.pairing_code, session.secret_token);

    expect(claimedSession.user.id).toBe('usr_mobile_authorized_999');
    expect(claimedSession.access_token).toBe('jwt_mock_access_token_mobile_auth');

    // 5. Single-use enforcement: subsequent claim fails because session was consumed & wiped
    await expect(
      manager.claimSession(session.pairing_code, session.secret_token)
    ).rejects.toThrow(/already been claimed|failed to claim/i);
  });

  it('rejects claim with invalid secret token', async () => {
    const session = await manager.createSession();
    await manager.authorizeSession(session.pairing_code, mockMobileSession);

    await expect(
      manager.claimSession(session.pairing_code, 'invalid_secret_token')
    ).rejects.toThrow(/invalid pairing code or secret token/i);
  });

  it('handles lowercase input and whitespace in pairing codes gracefully', async () => {
    const session = await manager.createSession();
    const messyCode = `  ${session.pairing_code.toLowerCase()}  `;

    await manager.authorizeSession(messyCode, mockMobileSession);
    const claimed = await manager.claimSession(messyCode, session.secret_token);

    expect(claimed.user.id).toBe('usr_mobile_authorized_999');
  });
});
