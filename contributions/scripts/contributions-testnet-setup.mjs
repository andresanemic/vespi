// Creates a TESTNET sponsor and 20 channel accounts with Friendbot and stores their secrets in .env.local.
// Testnet only. Secrets are written to .env.local (git-ignored) and never printed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { Keypair } from '@stellar/stellar-sdk';

const ENV_PATH = new URL('../.env.local', import.meta.url);
const FRIENDBOT = 'https://friendbot.stellar.org';
const CHANNELS = 20;

function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match) env[match[1]] = match[2];
  }
  return env;
}

async function fund(publicKey) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(`${FRIENDBOT}?addr=${encodeURIComponent(publicKey)}`);
    if (response.ok) return;
    if (attempt === 3) throw new Error(`friendbot failed for ${publicKey}: HTTP ${response.status}`);
    await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
  }
}

const existingText = existsSync(ENV_PATH) ? readFileSync(ENV_PATH, 'utf8') : '';
const existing = parseEnv(existingText);
const additions = {};

if (!existing.CONTRIB_SPONSOR_SECRET) {
  const sponsor = Keypair.random();
  await fund(sponsor.publicKey());
  additions.CONTRIB_SPONSOR_SECRET = sponsor.secret();
  console.log(`sponsor created: ${sponsor.publicKey()}`);
} else {
  console.log(`sponsor kept: ${Keypair.fromSecret(existing.CONTRIB_SPONSOR_SECRET).publicKey()}`);
}

// Existing channels are kept in order; only the missing ones up to CHANNELS are created and appended.
const keptChannels = (existing.CONTRIB_CHANNEL_SECRETS ?? '').split(',').map(secret => secret.trim()).filter(Boolean);
for (const secret of keptChannels) console.log(`channel kept: ${Keypair.fromSecret(secret).publicKey()}`);
const newChannels = Array.from({ length: Math.max(0, CHANNELS - keptChannels.length) }, () => Keypair.random());
for (const channel of newChannels) {
  await fund(channel.publicKey());
  console.log(`channel created: ${channel.publicKey()}`);
}
const channelLine = newChannels.length
  ? [...keptChannels, ...newChannels.map(channel => channel.secret())].join(',')
  : null;

const limits = {
  CONTRIB_SPONSOR_MAX_FEE: '100000',
  CONTRIB_SPONSOR_MAX_RESERVE: '10000000',
  CONTRIB_SPONSOR_EXPIRES_AT: '2026-12-13T23:59:59.000Z',
  // 32 random bytes, hex-encoded; handlers use the UTF-8 bytes of the value (64 >= 32).
  CONTRIB_TOKEN_KEY: randomBytes(32).toString('hex'),
};
for (const [key, value] of Object.entries(limits)) {
  if (existing[key] === undefined) additions[key] = value;
  else console.log(`${key} kept`);
}

let text = existingText;
let channelsAppended = false;
if (channelLine !== null && existing.CONTRIB_CHANNEL_SECRETS !== undefined) {
  // Rewrite only the channel line, keeping the existing secrets at its start.
  text = text.replace(/^\s*CONTRIB_CHANNEL_SECRETS\s*=.*$/m, () => `CONTRIB_CHANNEL_SECRETS=${channelLine}`);
  channelsAppended = true;
} else if (channelLine !== null) {
  additions.CONTRIB_CHANNEL_SECRETS = channelLine;
}
const added = Object.keys(additions);
if (added.length) {
  const prefix = text && !text.endsWith('\n') ? '\n' : '';
  text += prefix + added.map(key => `${key}=${additions[key]}`).join('\n') + '\n';
}
if (text !== existingText) writeFileSync(ENV_PATH, text);
console.log(`.env.local: added ${added.length ? added.join(', ') : 'nothing'}` +
  (channelsAppended ? `; appended ${newChannels.length} channels to CONTRIB_CHANNEL_SECRETS` : ''));
