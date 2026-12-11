import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import { ABI, CHAIN_ID, CONTRACT_ADDRESS, DEPLOY_BLOCK, POLL_MS, RPC_URL } from "../lib/config.js";
import { normalizeGear } from "../lib/gear.js";
import { describeEvent } from "../lib/events.js";
import { parseError } from "../lib/errors.js";
import { sameAddr } from "../lib/format.js";
import { useWallet } from "./WalletContext.jsx";

const MarketContext = createContext(null);
const LOG_CHUNK = 9000;
const iface = new ethers.Interface(ABI);

const EMPTY_STATS = {
  admin: "",
  feeBps: 0,
  accruedFees: 0n,
  totalEscrowed: 0n,
  totalPending: 0n,
  contractBalance: 0n,
  paused: false,
  totalMinted: 0,
};

export function MarketProvider({ children }) {
  const { account } = useWallet();
  const provider = useMemo(
    () => (RPC_URL ? new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID, { staticNetwork: true }) : null),
    []
  );
  const contract = useMemo(
    () => (provider && CONTRACT_ADDRESS ? new ethers.Contract(CONTRACT_ADDRESS, ABI, provider) : null),
    [provider]
  );

  const [status, setStatus] = useState("loading"); // loading | ready | missing | error
  const [error, setError] = useState(null);
  const [gear, setGear] = useState([]);
  const [events, setEvents] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [me, setMe] = useState({ pending: 0n, balance: null, reputation: null });
  const [clockOffset, setClockOffset] = useState(0);
  const [lastSync, setLastSync] = useState(null);
  const [version, setVersion] = useState(0);

  const seq = useRef(0);
  const logCursor = useRef(DEPLOY_BLOCK - 1);
  const blockTimes = useRef(new Map());
  const logsInFlight = useRef(false);
  const accountRef = useRef(account);
  accountRef.current = account;

  const fetchNewEvents = useCallback(
    async (latestBlock) => {
      if (latestBlock < logCursor.current) {
        logCursor.current = DEPLOY_BLOCK - 1;
        blockTimes.current.clear();
        setEvents([]);
      }
      const from = logCursor.current + 1;
      if (from > latestBlock) return;

      const logs = [];
      for (let start = from; start <= latestBlock; start += LOG_CHUNK) {
        const end = Math.min(start + LOG_CHUNK - 1, latestBlock);
        logs.push(...(await provider.getLogs({ address: CONTRACT_ADDRESS, fromBlock: start, toBlock: end })));
      }
      logCursor.current = latestBlock;

      const fresh = [];
      for (const log of logs) {
        try {
          const parsed = iface.parseLog(log);
          const entry = parsed && describeEvent(parsed, log);
          if (entry) fresh.push(entry);
        } catch {
          // unknown log
        }
      }
      if (fresh.length === 0) return;

      const missing = [...new Set(fresh.map((e) => e.blockNumber))].filter((b) => !blockTimes.current.has(b));
      await Promise.all(
        missing.slice(-200).map(async (b) => {
          const blk = await provider.getBlock(b);
          if (blk) blockTimes.current.set(b, blk.timestamp);
        })
      );
      fresh.forEach((e) => (e.timestamp = blockTimes.current.get(e.blockNumber) || 0));
      setEvents((prev) => [...fresh.reverse(), ...prev]);
    },
    [provider]
  );

  const refresh = useCallback(async () => {
    if (!contract) {
      setStatus("error");
      setError("No RPC URL configured for this network. Set VITE_RPC_URL in frontend/.env.");
      return;
    }
    const id = ++seq.current;
    const stale = () => id !== seq.current;
    const acc = accountRef.current;

    try {
      const latest = await provider.getBlock("latest");
      if (stale()) return;
      const code = await provider.getCode(CONTRACT_ADDRESS);
      if (stale()) return;
      if (code === "0x") {
        setStatus("missing");
        setGear([]);
        setEvents([]);
        logCursor.current = DEPLOY_BLOCK - 1;
        return;
      }

      const [all, admin, feeBps, accrued, escrowed, pending, paused, minted, contractBalance, myData] =
        await Promise.all([
          contract.getAllGear(),
          contract.owner(),
          contract.platformFeeBps(),
          contract.accruedFees(),
          contract.totalEscrowed(),
          contract.totalPending(),
          contract.paused(),
          contract.totalMinted(),
          provider.getBalance(CONTRACT_ADDRESS),
          acc
            ? Promise.all([contract.pendingWithdrawals(acc), provider.getBalance(acc), contract.getReputation(acc)])
            : Promise.resolve(null),
        ]);
      if (stale()) return;

      setGear(all.map(normalizeGear));
      setStats({
        admin,
        feeBps: Number(feeBps),
        accruedFees: accrued,
        totalEscrowed: escrowed,
        totalPending: pending,
        contractBalance,
        paused,
        totalMinted: Number(minted),
      });
      setMe(
        myData
          ? {
              pending: myData[0],
              balance: myData[1],
              reputation: {
                completed: Number(myData[2].completed),
                late: Number(myData[2].late),
                damageClaims: Number(myData[2].damageClaims),
                defaults: Number(myData[2].defaults),
              },
            }
          : { pending: 0n, balance: null, reputation: null }
      );
      const localNow = Math.floor(Date.now() / 1000);
      setClockOffset(Math.max(0, Number(latest.timestamp) - localNow));
      setStatus("ready");
      setError(null);
      setLastSync(Date.now());
      setVersion((v) => v + 1);

      if (!logsInFlight.current) {
        logsInFlight.current = true;
        try {
          await fetchNewEvents(Number(latest.number));
        } catch {
          // history is best-effort; the next poll retries from the same cursor
        } finally {
          logsInFlight.current = false;
        }
      }
    } catch (err) {
      if (stale()) return;
      setStatus((s) => (s === "ready" ? s : "error"));
      setError(parseError(err));
    }
  }, [contract, provider, fetchNewEvents]);

  useEffect(() => {
    refresh();
  }, [refresh, account]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  const getReputation = useCallback(
    async (address) => {
      const r = await contract.getReputation(address);
      return {
        completed: Number(r.completed),
        late: Number(r.late),
        damageClaims: Number(r.damageClaims),
        defaults: Number(r.defaults),
      };
    },
    [contract]
  );

  const value = useMemo(
    () => ({
      status,
      error,
      gear,
      events,
      stats,
      me,
      clockOffset,
      lastSync,
      version,
      isAdmin: sameAddr(account, stats.admin),
      refresh,
      getReputation,
      readContract: contract,
      gearById: (id) => gear.find((g) => g.id === Number(id)) || null,
    }),
    [status, error, gear, events, stats, me, clockOffset, lastSync, version, account, refresh, getReputation, contract]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error("useMarket must be used inside MarketProvider");
  return ctx;
}

/**
 * Chain-aligned "now" (seconds) that ticks locally between refreshes.
 */
export function useNow(intervalMs = 1000) {
  const { clockOffset } = useMarket();
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now + clockOffset;
}
