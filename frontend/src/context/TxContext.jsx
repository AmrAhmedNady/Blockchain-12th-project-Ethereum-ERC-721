import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { ethers } from "ethers";
import { ABI, CONTRACT_ADDRESS } from "../lib/config.js";
import { parseError } from "../lib/errors.js";
import { ensureTestFunds, repairWalletFunds, repairWalletNonce } from "../lib/devrpc.js";
import { useWallet } from "./WalletContext.jsx";
import { useMarket } from "./MarketContext.jsx";
import { useToast } from "./ToastContext.jsx";

const TxContext = createContext(null);

export function TxProvider({ children }) {
  const { account, wrongNetwork, switchNetwork, getSigner, connect } = useWallet();
  const { refresh } = useMarket();
  const toast = useToast();
  const [busy, setBusy] = useState(null);

  /**
   * Sends a contract transaction with consistent wallet checks, toasts and refresh.
   * `build` receives a signer-connected contract and must return a tx promise.
   */
  const run = useCallback(
    async (label, build) => {
      if (busy) return false;
      if (!account) {
        await connect();
        return false;
      }
      if (wrongNetwork && !(await switchNetwork())) return false;

      setBusy(label);
      const id = toast.push({ kind: "pending", title: label, message: "Confirm in your wallet…" });
      try {
        if (await ensureTestFunds(account).catch(() => false)) {
          await refresh();
          toast.update(id, {
            kind: "pending",
            message: "Your account had no test ETH, so it was funded with 100 ETH. Confirm in your wallet…",
          });
        }
        for (let attempt = 0; ; attempt++) {
          try {
            const signer = await getSigner();
            const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);
            const tx = await build(contract);
            toast.update(id, { kind: "pending", message: "Waiting for confirmation…", txHash: tx.hash });
            const receipt = await tx.wait();
            toast.update(id, { kind: "success", message: "Confirmed on-chain.", txHash: tx.hash });
            await refresh();
            return receipt || true;
          } catch (err) {
            if (attempt < 3 && (await repairWalletNonce(err, account).catch(() => false))) {
              toast.update(id, {
                kind: "pending",
                message: "Re-synced your wallet nonce with the local node. Please confirm again in MetaMask…",
              });
              continue;
            }
            if (attempt < 3 && (await repairWalletFunds(err, account).catch(() => false))) {
              await refresh();
              toast.update(id, {
                kind: "pending",
                message: "Your account had no test ETH, so it was funded with 100 ETH. Please confirm again in MetaMask…",
              });
              continue;
            }
            throw err;
          }
        }
      } catch (err) {
        toast.update(id, { kind: "error", title: `${label} failed`, message: parseError(err) });
        return false;
      } finally {
        setBusy(null);
      }
    },
    [busy, account, wrongNetwork, switchNetwork, getSigner, connect, refresh, toast]
  );

  const value = useMemo(() => ({ run, busy }), [run, busy]);
  return <TxContext.Provider value={value}>{children}</TxContext.Provider>;
}

export function useTx() {
  const ctx = useContext(TxContext);
  if (!ctx) throw new Error("useTx must be used inside TxProvider");
  return ctx;
}
