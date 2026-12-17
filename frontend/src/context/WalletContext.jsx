import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import { CHAIN_ID, CHAIN_PARAMS } from "../lib/config.js";
import { parseError } from "../lib/errors.js";

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const eth = typeof window !== "undefined" ? window.ethereum : undefined;
  const [account, setAccount] = useState("");
  const [walletChainId, setWalletChainId] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!eth) return undefined;
    eth.request({ method: "eth_accounts" }).then((a) => setAccount(a[0] || "")).catch(() => {});
    eth.request({ method: "eth_chainId" }).then((c) => setWalletChainId(parseInt(c, 16))).catch(() => {});

    const onAccounts = (a) => setAccount(a[0] || "");
    const onChain = (c) => setWalletChainId(parseInt(c, 16));
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => {
      eth.removeListener?.("accountsChanged", onAccounts);
      eth.removeListener?.("chainChanged", onChain);
    };
  }, [eth]);

  const switchNetwork = useCallback(async () => {
    if (!eth) return false;
    try {
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_PARAMS.chainId }] });
      const chain = parseInt(await eth.request({ method: "eth_chainId" }), 16);
      setWalletChainId(chain);
      return true;
    } catch (err) {
      if (err?.code === 4902 || err?.data?.originalError?.code === 4902) {
        try {
          await eth.request({ method: "wallet_addEthereumChain", params: [CHAIN_PARAMS] });
          const chain = parseInt(await eth.request({ method: "eth_chainId" }), 16);
          setWalletChainId(chain);
          return true;
        } catch (addErr) {
          setError(parseError(addErr));
          return false;
        }
      }
      setError(parseError(err));
      return false;
    }
  }, [eth]);

  const connect = useCallback(
    async (pickAccount = false) => {
      if (!eth) {
        setError("No Ethereum wallet found. Install MetaMask to continue.");
        return;
      }
      setConnecting(true);
      setError(null);
      try {
        if (pickAccount) {
          await eth.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
        }
        const accounts = await eth.request({ method: "eth_requestAccounts" });
        setAccount(accounts[0] || "");
        const chain = parseInt(await eth.request({ method: "eth_chainId" }), 16);
        setWalletChainId(chain);
        if (chain !== CHAIN_ID) await switchNetwork();
      } catch (err) {
        setError(parseError(err));
      } finally {
        setConnecting(false);
      }
    },
    [eth, switchNetwork]
  );

  const disconnect = useCallback(async () => {
    try {
      await eth?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
    } catch {
      // older wallets cannot revoke; just forget the account locally
    }
    setAccount("");
  }, [eth]);

  const getSigner = useCallback(async () => {
    if (!eth) throw new Error("No Ethereum wallet found.");
    return new ethers.BrowserProvider(eth).getSigner();
  }, [eth]);

  const value = useMemo(
    () => ({
      hasWallet: Boolean(eth),
      account,
      walletChainId,
      wrongNetwork: Boolean(account) && walletChainId !== null && walletChainId !== CHAIN_ID,
      connecting,
      error,
      clearError: () => setError(null),
      connect,
      disconnect,
      switchNetwork,
      getSigner,
    }),
    [eth, account, walletChainId, connecting, error, connect, disconnect, switchNetwork, getSigner]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
