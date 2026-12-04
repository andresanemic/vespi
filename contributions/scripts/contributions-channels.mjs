// Creates and funds the channel accounts the sponsor uses for onboarding, on testnet or mainnet.
//
//   node scripts/contributions-channels.mjs --network mainnet --channels 3 --balance 1.5 [--fee 100] [--submit]
//
// The sponsor secret is read from stdin only (never an argument, a file or an environment variable). Typed at
// a terminal it is read without echo (run it in PowerShell or cmd: Git Bash/mintty is not a TTY and would echo);
// it can also be piped. Without --submit nothing is sent: the script prints
// the plan (sponsor, spendable balance, cost) and stops; the channel keys are generated at submit time. With
// --submit it sends one transaction with one createAccount per channel and writes the channel secrets, before
// submitting, to a file outside the repository (~/.vespi/channels-<network>.env, readable only by the owner),
// never to the screen. It refuses to run if that file already exists, and if the submission fails it tells
// whether the channels exist. Paste the file's line into Vercel, then delete the file.
import { chmodSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { Horizon, Keypair, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';

const NETWORKS = {
  testnet: { passphrase: Networks.TESTNET, horizon: 'https://horizon-testnet.stellar.org', variable: 'CONTRIB_CHANNEL_SECRETS' },
  mainnet: { passphrase: Networks.PUBLIC, horizon: 'https://horizon.stellar.org', variable: 'CONTRIB_CHANNEL_SECRETS_MAINNET' },
};
const TIMEOUT_SECONDS = 120;

function args(argv) {
  const out = { submit: false, fee: '100' };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--submit') out.submit = true;
    else if (['--network', '--channels', '--balance', '--fee'].includes(flag)) out[flag.slice(2)] = argv[++i];
    else throw new Error(`unknown argument ${flag}`);
  }
  return out;
}

// Typed at a terminal: raw mode without echo, Enter ends. Piped: the whole input.
async function readSecret() {
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8').trim();
  }
  process.stderr.write('Sponsor secret (not shown): ');
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    process.stdin.on('data', chunk => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\r' || char === '\n') {
          process.stdin.setRawMode(false); process.stdin.pause(); process.stderr.write('\n');
          resolve(value.trim()); return;
        }
        if (char === '\u0003') { process.stdin.setRawMode(false); reject(new Error('cancelled')); return; }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    });
  });
}

// Stroops from a decimal XLM string with at most 7 decimals, without floating point.
function stroops(xlm) {
  if (!/^\d+(\.\d{1,7})?$/.test(xlm)) throw new Error(`invalid amount ${xlm}`);
  const [whole, fraction = ''] = xlm.split('.');
  return BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, '0'));
}

function xlm(value) {
  const sign = value < 0n ? '-' : '';
  const abs = value < 0n ? -value : value;
  return `${sign}${abs / 10_000_000n}.${String(abs % 10_000_000n).padStart(7, '0')}`;
}

// Owner-only file outside the repository. On Windows mode bits are ignored, so the ACL is reset with icacls.
function writePrivate(path, text) {
  writeFileSync(path, text, { flag: 'wx', mode: 0o600 });
  if (process.platform === 'win32') {
    execFileSync('icacls', [path, '/inheritance:r', '/grant:r', `${userInfo().username}:F`], { stdio: 'ignore' });
  } else chmodSync(path, 0o600);
}

const options = args(process.argv.slice(2));
const network = NETWORKS[options.network];
if (!network) throw new Error('--network must be testnet or mainnet');
const count = Number(options.channels);
if (!Number.isSafeInteger(count) || count < 1 || count > 20) throw new Error('--channels must be 1 to 20');
const balance = stroops(options.balance ?? '');
if (balance <= 10_000_000n) throw new Error('--balance must be more than 1 XLM (two base reserves plus fees)');
if (!/^\d+$/.test(options.fee) || BigInt(options.fee) < 100n || BigInt(options.fee) > 100_000n) {
  throw new Error('--fee must be 100 to 100000 stroops per operation');
}

const dir = join(homedir(), '.vespi');
const out = join(dir, `channels-${options.network}.env`);
if (options.submit && existsSync(out)) throw new Error(`${out} already exists; paste it into Vercel and delete it before creating more channels`);

const sponsor = Keypair.fromSecret(await readSecret());
const horizon = new Horizon.Server(network.horizon);
const account = await horizon.loadAccount(sponsor.publicKey());
const native = account.balances.find(entry => entry.asset_type === 'native');
const ledger = await horizon.ledgers().order('desc').limit(1).call();
const baseReserve = BigInt(ledger.records[0].base_reserve_in_stroops);
// What the sponsor must keep: two base reserves plus one per subentry and per reserve it sponsors.
const locked = (2n + BigInt(account.subentry_count) + BigInt(account.num_sponsoring ?? 0) - BigInt(account.num_sponsored ?? 0)) * baseReserve;
const spendable = stroops(native.balance) - locked - stroops(native.selling_liabilities ?? '0');
const fee = BigInt(options.fee) * BigInt(count);
const cost = balance * BigInt(count) + fee;

console.log(`network: ${options.network}`);
console.log(`sponsor: ${sponsor.publicKey()}`);
console.log(`spendable: ${xlm(spendable)} XLM (balance ${native.balance}, locked ${xlm(locked)})`);
console.log(`cost: ${xlm(cost)} XLM (${count} channels x ${xlm(balance)} + fee ${xlm(fee)})`);
if (cost > spendable) throw new Error('the sponsor cannot cover this; nothing was sent');
if (!options.submit) {
  console.log('plan only: nothing was sent. The channel keys are generated when you run again with --submit.');
  process.exit(0);
}

const channels = Array.from({ length: count }, () => Keypair.random());
let builder = new TransactionBuilder(account, { fee: options.fee, networkPassphrase: network.passphrase }).setTimeout(TIMEOUT_SECONDS);
for (const channel of channels) {
  builder = builder.addOperation(Operation.createAccount({ destination: channel.publicKey(), startingBalance: xlm(balance) }));
}
const tx = builder.build();
tx.sign(sponsor);
const hash = tx.hash().toString('hex');
for (const channel of channels) console.log(`channel: ${channel.publicKey()}`);
// Secrets are written before submitting: if the network answers late, funded channels are never orphaned.
mkdirSync(dir, { recursive: true });
writePrivate(out, `${network.variable}=${channels.map(channel => channel.secret()).join(',')}\n`);

async function verdict() {
  // The transaction is atomic: either every channel exists or none does. Wait out its time bound.
  const deadline = Date.now() + (TIMEOUT_SECONDS + 30) * 1000;
  while (Date.now() < deadline) {
    try {
      const found = await horizon.transactions().transaction(hash).call();
      return found.successful ? 'created' : 'failed';
    } catch (error) {
      // 404 means not yet; a network error is retried until the deadline instead of ending without a verdict.
      if (error?.response?.status && error.response.status !== 404) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  return 'absent';
}

let state;
try {
  await horizon.submitTransaction(tx);
  state = 'created';
} catch (error) {
  const status = error?.response?.status;
  const codes = error?.response?.data?.extras?.result_codes;
  if (status && status !== 504) state = 'failed';
  else state = await verdict();
  if (state !== 'created') console.log(`submission: ${status ?? 'no answer'} ${codes ? JSON.stringify(codes) : ''}`.trim());
}
if (state !== 'created') {
  renameSync(out, `${out}.failed-${Date.now()}`);
  const spent = state === 'failed' ? 'only the network fee may have been charged' : 'no XLM was spent';
  console.log(`not created (${state}); ${spent}. The unused secrets file was renamed with .failed; delete it.`);
  process.exit(1);
}
console.log(`created: ${hash}`);
for (const channel of channels) {
  const created = await horizon.loadAccount(channel.publicKey());
  const funded = created.balances.find(entry => entry.asset_type === 'native')?.balance;
  console.log(`verified: ${channel.publicKey()} ${funded} XLM`);
}
console.log(`secrets: ${out} (owner only). Paste its line into Vercel as ${network.variable}, then delete the file.`);
