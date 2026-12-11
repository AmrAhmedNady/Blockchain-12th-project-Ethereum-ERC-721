import { IS_LOCAL, RPC_URL } from "./config.js";

/**
 * Raw JSON-RPC call to the local Hardhat node (dev-only helpers such as evm_increaseTime).
 */
export async function devRpc(method, params = []) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message);
  return json.result;
}

function errorText(err) {
  try {
    return `${err?.message || ""} ${JSON.stringify(err, (_, v) => (typeof v === "bigint" ? v.toString() : v))}`;
  } catch {
    return String(err?.message || err);
  }
}

/**
 * MetaMask keeps its own nonce counter per account. After the Hardhat node restarts it
 * signs with a nonce from the old chain and Hardhat rejects it ("Nonce too high. Expected
 * nonce to be X but got Y"). On a local chain we can simply raise the account's on-chain
 * nonce to what MetaMask expects. Returns true if a repair was applied.
 */
export async function repairWalletNonce(err, account) {
  if (!IS_LOCAL || !account) return false;
  const m = errorText(err).match(/expected nonce to be (\d+) but got (\d+)/i);
  if (!m) return false;
  const expected = Number(m[1]);
  const got = Number(m[2]);
  if (got <= expected) return false;
  await devRpc("hardhat_setNonce", [account, `0x${got.toString(16)}`]);
  await devRpc("evm_mine");
  return true;
}

const TEST_FUNDS_HEX = "0x56BC75E2D63100000"; // 100 ETH

/**
 * Gives an account 100 test ETH on the local Hardhat chain.
 */
export async function fundTestAccount(account) {
  await devRpc("hardhat_setBalance", [account, TEST_FUNDS_HEX]);
  // MetaMask only re-reads balances when it sees a new block
  await devRpc("evm_mine");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * MetaMask refuses to even submit a tx from an empty account, so on the local chain make
 * sure the account has gas money before opening the wallet. Returns true if it was funded.
 */
export async function ensureTestFunds(account, minWei = 10n ** 18n) {
  if (!IS_LOCAL || !account) return false;
  const balance = BigInt(await devRpc("eth_getBalance", [account, "latest"]));
  if (balance >= minWei) return false;
  await fundTestAccount(account);
  await sleep(2500);
  return true;
}

/**
 * Wallet accounts that are not Hardhat's pre-funded ones start with 0 ETH on the local
 * chain. Top them up when the node rejects a tx for lack of funds. Returns true if funded.
 */
export async function repairWalletFunds(err, account) {
  if (!IS_LOCAL || !account) return false;
  if (!/(doesn't have enough funds|insufficient funds)/i.test(errorText(err))) return false;
  await fundTestAccount(account);
  return true;
}
