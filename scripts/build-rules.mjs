// Fills the admin list into firestore.rules and writes build/firestore.rules.
// Admin emails come from ADMIN_EMAILS (comma-separated) in the environment or .env.local,
// so they never land in the public repository.
import fs from 'node:fs';

function fromEnvFile() {
  try {
    const line = fs.readFileSync('.env.local', 'utf8').split('\n').find((l) => l.startsWith('ADMIN_EMAILS='));
    return line?.slice('ADMIN_EMAILS='.length).trim();
  } catch {
    return undefined;
  }
}

const raw = process.env.ADMIN_EMAILS || fromEnvFile() || '';
const emails = raw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
if (!emails.length) {
  console.error('ADMIN_EMAILS is not set (add ADMIN_EMAILS=you@example.com to .env.local).');
  process.exit(1);
}
if (emails.some((e) => !/^[^@\s'"\\]+@[^@\s'"\\]+\.[^@\s'"\\]+$/.test(e))) {
  console.error('ADMIN_EMAILS contains an invalid address.');
  process.exit(1);
}
const list = `[${emails.map((e) => `'${e}'`).join(', ')}]`;
const out = fs.readFileSync('firestore.rules', 'utf8').replace('__ADMIN_EMAILS__', list);
fs.mkdirSync('build', { recursive: true });
fs.writeFileSync('build/firestore.rules', out);
console.log(`build/firestore.rules written with ${emails.length} admin${emails.length > 1 ? 's' : ''}.`);
