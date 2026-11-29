import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';

// Ensure standard Web Crypto is globally available in Node test runner
if (!globalThis.crypto?.subtle) {
  // @ts-expect-error polyfill webcrypto on globalThis
  globalThis.crypto = webcrypto;
}
