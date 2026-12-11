import React, { useState } from "react";
import { FastForward, Fuel, Wrench, X } from "lucide-react";
import { IS_LOCAL } from "../../lib/config.js";
import { devRpc as rpc, fundTestAccount } from "../../lib/devrpc.js";
import { formatDateTime } from "../../lib/format.js";
import { useMarket, useNow } from "../../context/MarketContext.jsx";
import { useWallet } from "../../context/WalletContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";

/**
 * Local-only helpers to demo time-dependent flows (late fees, deadlines, defaults).
 */
export default function DevTools() {
  const { refresh } = useMarket();
  const { account } = useWallet();
  const toast = useToast();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);

  if (!IS_LOCAL) return null;

  const act = async (label, fn) => {
    setWorking(true);
    try {
      await fn();
      await refresh();
      toast.push({ kind: "success", title: "Dev tools", message: label });
    } catch (err) {
      toast.push({ kind: "error", title: "Dev tools", message: err.message });
    } finally {
      setWorking(false);
    }
  };

  const travel = (seconds, label) =>
    act(`Advanced chain time by ${label}`, async () => {
      await rpc("evm_increaseTime", [seconds]);
      await rpc("evm_mine");
    });

  const fund = () =>
    act("Set balance to 100 ETH", () => fundTestAccount(account));

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 left-5 z-40 flex items-center gap-2 rounded-full border border-white/10 bg-ink-900/90 px-4 py-2.5 text-xs font-semibold text-zinc-300 shadow-xl backdrop-blur hover:text-white"
      >
        <Wrench className="size-4 text-cyan-300" /> Dev tools
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 left-5 z-40 w-72 animate-[pop-in_.15s_ease-out] rounded-2xl border border-white/10 bg-ink-900/95 p-4 shadow-2xl backdrop-blur-xl">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          <Wrench className="size-4 text-cyan-300" /> Local dev tools
        </p>
        <button type="button" onClick={() => setOpen(false)} className="text-zinc-500 hover:text-white" aria-label="Close dev tools">
          <X className="size-4" />
        </button>
      </div>
      <p className="mb-3 text-xs text-zinc-500">
        Chain time: <span className="font-mono text-zinc-300">{formatDateTime(now)}</span>
      </p>
      <p className="label flex items-center gap-1.5">
        <FastForward className="size-3.5" /> Time travel
      </p>
      <div className="grid grid-cols-4 gap-1.5">
        {[
          [3600, "1h"],
          [86400, "1d"],
          [3 * 86400 + 60, "3d"],
          [7 * 86400, "7d"],
        ].map(([s, l]) => (
          <button
            key={l}
            type="button"
            disabled={working}
            onClick={() => travel(s, l)}
            className="rounded-lg border border-white/10 bg-white/[0.04] py-2 text-xs font-semibold text-zinc-200 hover:border-cyan-400/40 hover:text-white disabled:opacity-40"
          >
            +{l}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={working || !account}
        onClick={fund}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] py-2 text-xs font-semibold text-zinc-200 hover:border-emerald-400/40 hover:text-white disabled:opacity-40"
      >
        <Fuel className="size-3.5" /> Top up my wallet to 100 ETH
      </button>
      <p className="mt-3 text-[11px] leading-relaxed text-zinc-500">
        Use time travel to demo late fees, the 3-day inspection window and the 2-day grace period before default.
      </p>
    </div>
  );
}
