/**
 * SSRF Guard - Validates outbound proxy URLs against local and private IP boundaries.
 */
export function isSafeExternalUrl(rawUrl: string): { safe: boolean; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { safe: false, reason: `Unsupported protocol ${parsed.protocol}; only http: and https: permitted.` };
    }

    const hostname = parsed.hostname.toLowerCase();

    // Loopback hostnames
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1' || hostname === '0.0.0.0') {
      return { safe: false, reason: 'Loopback and localhost destinations are prohibited.' };
    }

    // Cloud metadata endpoints
    if (hostname === '169.254.169.254' || hostname.startsWith('169.254.')) {
      return { safe: false, reason: 'Cloud instance metadata destinations are prohibited.' };
    }

    // IPv6 loopback & link-local
    if (hostname === '::1' || hostname === '[::1]' || hostname.startsWith('fe80:') || hostname.startsWith('fc00:')) {
      return { safe: false, reason: 'Private or loopback IPv6 destinations are prohibited.' };
    }

    // IPv4 private RFC1918 ranges
    const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const b0 = parseInt(ipv4Match[1], 10);
      const b1 = parseInt(ipv4Match[2], 10);
      if (b0 === 10) {
        return { safe: false, reason: 'Private network destination (10.0.0.0/8) is prohibited.' };
      }
      if (b0 === 172 && b1 >= 16 && b1 <= 31) {
        return { safe: false, reason: 'Private network destination (172.16.0.0/12) is prohibited.' };
      }
      if (b0 === 192 && b1 === 168) {
        return { safe: false, reason: 'Private network destination (192.168.0.0/16) is prohibited.' };
      }
      if (b0 === 127) {
        return { safe: false, reason: 'Loopback network destination (127.0.0.0/8) is prohibited.' };
      }
      if (b0 === 0) {
        return { safe: false, reason: 'Zero-address network destination is prohibited.' };
      }
    }

    return { safe: true };
  } catch {
    return { safe: false, reason: 'Malformed URL.' };
  }
}
