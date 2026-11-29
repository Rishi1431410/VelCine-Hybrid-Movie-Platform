import { loadWorkspaceEnv } from '../config/env';
import { PlatformStore } from '../store/platform-store';

loadWorkspaceEnv();

function getCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return undefined;
}

const cliEmail = getCliArg('--email');
const cliPassword = getCliArg('--password');
if (cliEmail) process.env.VELCINE_ADMIN_EMAIL = cliEmail;
if (cliPassword) process.env.VELCINE_ADMIN_PASSWORD = cliPassword;

const email = (process.env.VELCINE_ADMIN_EMAIL || '').trim();
const password = (process.env.VELCINE_ADMIN_PASSWORD || '').trim();

if (!email || !password) {
  console.error(
    'Missing admin credentials. Set VELCINE_ADMIN_EMAIL and VELCINE_ADMIN_PASSWORD in root .env or pass --email and --password.'
  );
  process.exit(1);
}

const store = new PlatformStore();
const result = store.ensureEnvAdminBootstrap({ forcePassword: true });
console.log(
  `VelCine Admin Seed Complete: ${email} (role=admin, passwordUpdated=true, totalAdmins=${store.getAdminCount()})`
);
