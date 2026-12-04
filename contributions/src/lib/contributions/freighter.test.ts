import './test-imports.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Account, Keypair, Memo, Networks, Operation, Transaction, TransactionBuilder } from '@stellar/stellar-sdk/base';
const { connectWallet }: typeof import('./freighter') = await import(new URL('./freighter.ts', import.meta.url).href);
const { walletErrorText }: typeof import('../../app/app/wallet-session') =
  await import(new URL('../../app/app/wallet-session.ts', import.meta.url).href);

const key = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1));
const address = key.publicKey();
const other = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2));

function transaction(passphrase: string, sequence = '1', memo = 'a', source = address, bumpTo = '0') {
  return new TransactionBuilder(new Account(source, sequence), { fee: '100', networkPassphrase: passphrase })
    .addOperation(Operation.bumpSequence({ bumpTo })).addMemo(Memo.hash(memo.repeat(64))).setTimebounds(0, 100).build();
}

for (const network of ['testnet', 'mainnet'] as const) test(`Freighter verifies and attaches only the requested signature on ${network}`, async () => {
  const passphrase = network === 'testnet' ? Networks.TESTNET : Networks.PUBLIC;
  const wrong = network === 'testnet' ? Networks.PUBLIC : Networks.TESTNET;
  let activeAddress = address;
  let activeNetwork: string = passphrase;
  const wallet = {
    isAvailable: async () => true,
    getAddress: async () => ({ address: activeAddress }),
    getNetwork: async () => ({ networkPassphrase: activeNetwork }),
    signTransaction: async (input: string, opts: { address: string; networkPassphrase: string }) => {
      assert.deepEqual(opts, { address, networkPassphrase: passphrase });
      const tx = new Transaction(input, passphrase);
      tx.sign(key);
      return { signedTxXdr: tx.toXDR(), signerAddress: address };
    },
  };
  const signer = await connectWallet(network, wallet);
  const original = wallet.signTransaction;
  const tx = transaction(passphrase);
  const signing = signer.wallet!;
  await signing.signTransaction(tx);
  assert.equal(tx.signatures.length, 1);
  assert.ok(key.verify(tx.hash(), tx.signatures[0].signature()));
  await assert.rejects(signer.sign(tx.hash()), /wallet-raw-signing/);
  await assert.rejects(signing.signMessage(new Uint8Array()), /wallet-message-unsupported/);

  const unsigned = transaction(passphrase);
  const unchanged = unsigned.toXDR();
  activeAddress = other.publicKey();
  await assert.rejects(signing.signTransaction(unsigned), /wallet-account/);
  activeAddress = address;
  activeNetwork = wrong;
  await assert.rejects(signing.signTransaction(unsigned), /wallet-network/);
  activeNetwork = passphrase;
  wallet.signTransaction = async (...args) => { activeAddress = other.publicKey(); return original(...args); };
  await assert.rejects(signing.signTransaction(unsigned), /wallet-account/);
  activeAddress = address;
  wallet.signTransaction = async (...args) => { activeNetwork = wrong; return original(...args); };
  await assert.rejects(signing.signTransaction(unsigned), /wallet-network/);
  activeNetwork = passphrase;
  for (const modified of [transaction(passphrase, '2'), transaction(passphrase, '1', 'b'),
    transaction(passphrase, '1', 'a', other.publicKey()), transaction(passphrase, '1', 'a', address, '20')]) {
    modified.sign(key);
    wallet.signTransaction = async () => ({ signedTxXdr: modified.toXDR(), signerAddress: address });
    await assert.rejects(signing.signTransaction(unsigned), /wallet-transaction-changed/);
  }
  wallet.signTransaction = async input => {
    const changedNetwork = new Transaction(input, wrong);
    changedNetwork.sign(key);
    return { signedTxXdr: changedNetwork.toXDR(), signerAddress: address };
  };
  await assert.rejects(signing.signTransaction(unsigned), /wallet-signature/);
  wallet.signTransaction = async (...args) => ({ ...await original(...args), signerAddress: other.publicKey() });
  await assert.rejects(signing.signTransaction(unsigned), /wallet-account/);
  for (const [message, code] of [['User declined access', 'wallet-rejected'], ['Wallet is locked', 'wallet-locked']]) {
    wallet.signTransaction = async () => { throw new Error(message); };
    await assert.rejects(signing.signTransaction(unsigned), new RegExp(code));
  }
  assert.equal(unsigned.toXDR(), unchanged);
  signing.disconnect();
  await assert.rejects(signing.signTransaction(unsigned), /wallet-disconnected/);
});

test('LOBSTR verifies its signature against the original mainnet envelope and account', async () => {
  let signingKey = key;
  let signingNetwork: string = Networks.PUBLIC;
  let changed = false;
  const wallet = {
    isAvailable: async () => true,
    getAddress: async () => ({ address }),
    getNetwork: async (): Promise<never> => assert.fail('LOBSTR cannot report a Stellar passphrase'),
    signTransaction: async (input: string) => {
      const tx = changed ? transaction(signingNetwork, '2') : new Transaction(input, signingNetwork);
      tx.sign(signingKey);
      return { signedTxXdr: tx.toXDR() };
    },
  };
  await assert.rejects(connectWallet('testnet', wallet, 'lobstr'), /lobstr-mainnet-only/);
  const { wallet: signer } = await connectWallet('mainnet', wallet, 'lobstr');
  const tx = transaction(Networks.PUBLIC);
  const unsigned = tx.toXDR();
  signingNetwork = Networks.TESTNET;
  await assert.rejects(signer.signTransaction(tx), /lobstr-signature/);
  signingNetwork = Networks.PUBLIC;
  signingKey = other;
  await assert.rejects(signer.signTransaction(tx), /lobstr-signature/);
  signingKey = key;
  changed = true;
  await assert.rejects(signer.signTransaction(tx), /wallet-transaction-changed/);
  assert.equal(tx.toXDR(), unsigned);
  changed = false;
  await signer.signTransaction(tx);
  assert.equal(tx.signatures.length, 1);
  assert.ok(key.verify(tx.hash(), tx.signatures[0].signature()));
  await assert.rejects(signer.signMessage(new Uint8Array()), /wallet-message-unsupported/);
});

test('provider errors use literals from Wallets Kit 2.8, Freighter API 6 and LOBSTR API 3', async () => {
  let error: unknown;
  const fail = async (): Promise<never> => { throw error; };
  const wallet = {
    isAvailable: async () => true,
    getAddress: async () => ({ address }),
    getNetwork: async () => ({ networkPassphrase: Networks.PUBLIC }),
    signTransaction: fail, signMessage: fail,
  };
  const varial = (await connectWallet('mainnet', wallet)).wallet;
  const lobstr = (await connectWallet('mainnet', wallet, 'lobstr')).wallet;
  for (const [message, reason] of [
    ['Varial is not connected', 'wallet-unavailable'],
    ['Unhandled error from the wallet', 'wallet-unavailable'],
    ['Getting the address from Varial is not allowed, please request access first.', 'wallet-disconnected'],
    ['The user rejected this request.', 'wallet-rejected'],
    ['The wallet encountered an internal error. Please try again or contact the wallet if the problem persists.', 'wallet-unavailable'],
    ['Node environment is not supported', 'wallet-unavailable'],
    ['signedMessage returned from Varial is undefined.', 'wallet-message-unsupported'],
  ]) {
    error = { message };
    await assert.rejects(varial.signMessage(new TextEncoder().encode('vespi:' + 'a'.repeat(40))), { message: reason });
  }
  for (const [message, reason] of [
    ['User declined access', 'wallet-rejected'], ['Signing request timed out', 'lobstr-timeout'],
    ['The connected wallet belongs to a different network', 'lobstr-signature'], ['Network is not supported', 'lobstr-signature'],
    ['No wallet connected on the requested network', 'lobstr-signature'],
    ['The connection key is missing', 'wallet-disconnected'], ['Associated account not found', 'wallet-disconnected'],
    ['Reconnect the wallet to continue', 'wallet-disconnected'], ['Unable to send message to extension', 'wallet-unavailable'],
    ["Couldn't open access prompt", 'wallet-unavailable'], ['A wallet cannot be connected from this page', 'wallet-unavailable'],
    ['This type of signing is not supported on this network', 'wallet-message-unsupported'],
    ['The transaction payload is not valid for this network', 'wallet-signing-failed'],
    ['The transaction payload is too large', 'wallet-signing-failed'], ['Sign failed', 'wallet-signing-failed'],
    ['The data to sign is missing', 'wallet-signing-failed'], ['This request type is not supported', 'wallet-signing-failed'],
  ]) {
    error = new Error(message);
    await assert.rejects(lobstr.signTransaction(transaction(Networks.PUBLIC)), { message: reason });
    for (const lang of ['es', 'en'] as const) {
      assert.ok(walletErrorText(reason, lang, 'lobstr'));
      assert.doesNotMatch(walletErrorText(reason, lang, 'lobstr')!, /Varial/i);
    }
  }
  assert.match(walletErrorText('wallet-message-expired', 'es', 'varial')!, /venció/);
});
