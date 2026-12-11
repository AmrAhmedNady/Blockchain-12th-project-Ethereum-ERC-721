import React, { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { ethers } from "ethers";
import { CirclePause, CloudOff, Fuel, TriangleExclamationPoint } from "lucide-react";
import { fundTestAccount } from "./lib/devrpc.js";
import Navbar from "./components/layout/Navbar.jsx";
import DevTools from "./components/layout/DevTools.jsx";
import { UserOnly } from "./components/layout/RoleGuard.jsx";
import { Spinner } from "./components/ui/misc.jsx";
import Button from "./components/ui/Button.jsx";
import { useMarket } from "./context/MarketContext.jsx";
import { useWallet } from "./context/WalletContext.jsx";
import { CONTRACT_ADDRESS, IS_LOCAL, NETWORK_LABEL, RPC_URL } from "./lib/config.js";
import Explore from "./pages/Explore.jsx";
import GearDetail from "./pages/GearDetail.jsx";
import Rentals from "./pages/Rentals.jsx";
import MyGear from "./pages/MyGear.jsx";
import Activity from "./pages/Activity.jsx";
import Admin from "./pages/Admin.jsx";
import NotFound from "./pages/NotFound.jsx";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Banner({ tone, icon: Icon, children, action }) {
  const cls =
    tone === "rose"
      ? "border-rose-400/25 bg-rose-500/10 text-rose-100"
      : "border-amber-400/25 bg-amber-500/10 text-amber-100";
  return (
    <div className={`mb-6 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${cls}`}>
      <Icon className="size-5 shrink-0" />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  );
}

function LowBalanceBanner() {
  const { me, refresh } = useMarket();
  const { account, wrongNetwork } = useWallet();
  const [funding, setFunding] = useState(false);
  if (!IS_LOCAL || !account || wrongNetwork || me.balance === null || me.balance >= ethers.parseEther("0.05")) return null;

  const fund = async () => {
    setFunding(true);
    try {
      await fundTestAccount(account);
      await refresh();
    } finally {
      setFunding(false);
    }
  };

  return (
    <Banner
      tone="amber"
      icon={Fuel}
      action={
        <Button size="sm" variant="warning" icon={Fuel} loading={funding} onClick={fund}>
          Get 100 test ETH
        </Button>
      }
    >
      <b>This account has no ETH on the local Hardhat chain.</b> It isn't one of Hardhat's pre-funded test accounts, so transactions
      would fail. Fund it with free test ETH (local chain only).
    </Banner>
  );
}

function Gate({ children }) {
  const { status, error, refresh, stats } = useMarket();
  const { error: walletError, clearError } = useWallet();

  if (status === "loading") {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <div className="flex items-center gap-3 text-zinc-400">
          <Spinner /> Loading marketplace from {NETWORK_LABEL}…
        </div>
      </div>
    );
  }

  if (status === "missing" || status === "error") {
    return (
      <div className="card mx-auto mt-10 max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-rose-500/10 ring-1 ring-rose-400/20">
          <CloudOff className="size-6 text-rose-300" />
        </div>
        <h2 className="text-lg font-semibold text-white">
          {status === "missing" ? "Contract not found on this network" : "Cannot reach the blockchain"}
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          {status === "missing"
            ? `No GearLoop contract at ${CONTRACT_ADDRESS}. If you restarted the Hardhat node, redeploy it.`
            : error}
        </p>
        <pre className="mt-5 rounded-xl bg-black/40 p-4 text-left font-mono text-xs leading-relaxed text-zinc-300">
          {`npx hardhat node\nnpx hardhat run scripts/deploy.js --network localhost`}
        </pre>
        <p className="mt-3 text-xs text-zinc-500">RPC: {RPC_URL || "not configured"}</p>
        <Button className="mt-5" onClick={refresh}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <>
      {walletError && (
        <Banner
          tone="rose"
          icon={TriangleExclamationPoint}
          action={
            <Button size="sm" variant="ghost" onClick={clearError}>
              Dismiss
            </Button>
          }
        >
          {walletError}
        </Banner>
      )}
      <LowBalanceBanner />
      {stats.paused && (
        <Banner tone="amber" icon={CirclePause}>
          <b>Marketplace paused by the admin.</b> New listings and rentals are disabled. Returns, settlements and withdrawals still
          work.
        </Banner>
      )}
      {error && (
        <Banner tone="rose" icon={TriangleExclamationPoint}>
          Last sync failed: {error}. Showing cached data.
        </Banner>
      )}
      {children}
    </>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollToTop />
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Gate>
          <Routes>
            <Route path="/" element={<Explore />} />
            <Route path="/gear/:id" element={<GearDetail />} />
            <Route
              path="/rentals"
              element={
                <UserOnly>
                  <Rentals />
                </UserOnly>
              }
            />
            <Route
              path="/my-gear"
              element={
                <UserOnly>
                  <MyGear />
                </UserOnly>
              }
            />
            <Route path="/activity" element={<Activity />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Gate>
      </main>
      <footer className="border-t border-white/5 py-6 text-center text-xs text-zinc-500">
        GearLoop · peer-to-peer equipment rentals · ERC-721 ownership + ERC-4907 rental rights ·{" "}
        <span className="font-mono">{CONTRACT_ADDRESS?.slice(0, 10)}…</span>
      </footer>
      <DevTools />
    </div>
  );
}
