import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  ChevronDown,
  Copy,
  LogOut,
  Menu,
  RefreshCw,
  Users,
  Wallet,
  X,
  Banknote,
  Boxes,
} from "lucide-react";
import Button from "../ui/Button.jsx";
import { useWallet } from "../../context/WalletContext.jsx";
import { useMarket } from "../../context/MarketContext.jsx";
import { useTx } from "../../context/TxContext.jsx";
import { NETWORK_LABEL } from "../../lib/config.js";
import { formatEth, shortAddr } from "../../lib/format.js";

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 shadow-lg shadow-violet-500/30">
        <Boxes className="size-5 text-white" strokeWidth={2.2} />
      </span>
      <span className="text-lg font-bold tracking-tight text-white">
        Gear<span className="text-gradient">Loop</span>
      </span>
    </Link>
  );
}

function WalletMenu() {
  const { account, disconnect, connect } = useWallet();
  const { me } = useMarket();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] pl-1.5 pr-3 text-sm font-medium text-zinc-100 hover:border-white/20"
      >
        <span
          className="size-7 rounded-lg"
          style={{ background: `linear-gradient(135deg, #${account.slice(2, 8)}, #${account.slice(-6)})` }}
        />
        <span className="font-mono">{shortAddr(account)}</span>
        <ChevronDown className="size-4 text-zinc-500" />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-64 animate-[pop-in_.15s_ease-out] rounded-2xl border border-white/10 bg-ink-900/95 p-2 shadow-2xl backdrop-blur-xl">
          <div className="px-3 py-2">
            <p className="text-xs text-zinc-500">Wallet balance</p>
            <p className="font-mono text-lg font-bold text-white">{formatEth(me.balance)} ETH</p>
          </div>
          <div className="my-1 border-t border-white/5" />
          <MenuItem
            icon={Copy}
            onClick={() => {
              navigator.clipboard?.writeText(account).catch(() => {});
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
          >
            {copied ? "Copied!" : "Copy address"}
          </MenuItem>
          <MenuItem icon={Users} onClick={() => connect(true)}>
            Switch account
          </MenuItem>
          <MenuItem icon={LogOut} onClick={disconnect} danger>
            Disconnect
          </MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon: Icon, children, onClick, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-white/[0.06] ${
        danger ? "text-rose-300" : "text-zinc-200"
      }`}
    >
      <Icon className="size-4" /> {children}
    </button>
  );
}

export default function Navbar() {
  const { account, hasWallet, connect, connecting, wrongNetwork, switchNetwork } = useWallet();
  const { isAdmin, me, refresh, lastSync } = useMarket();
  const { run, busy } = useTx();
  const [mobile, setMobile] = useState(false);
  const [spinning, setSpinning] = useState(false);

  const links = isAdmin
    ? [
        ["/admin", "Admin console"],
        ["/", "Marketplace"],
        ["/activity", "Activity"],
      ]
    : [
        ["/", "Explore"],
        ["/rentals", "My Rentals"],
        ["/my-gear", "My Gear"],
        ["/activity", "Activity"],
      ];

  const manualRefresh = async () => {
    setSpinning(true);
    await refresh();
    setTimeout(() => setSpinning(false), 400);
  };

  const navCls = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${
      isActive ? "bg-white/[0.08] text-white" : "text-zinc-400 hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-ink-950/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Logo />
        <nav className="ml-4 hidden items-center gap-1 lg:flex">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"} className={navCls}>
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={manualRefresh}
            title={lastSync ? `Synced ${new Date(lastSync).toLocaleTimeString()}` : "Sync"}
            className="hidden h-10 items-center gap-2 rounded-xl px-3 text-xs text-zinc-400 hover:bg-white/[0.05] hover:text-white sm:flex"
          >
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
            </span>
            {NETWORK_LABEL}
            <RefreshCw className={`size-3.5 ${spinning ? "animate-spin" : ""}`} />
          </button>

          {account && me.pending > 0n && (
            <Button
              variant="success"
              size="sm"
              icon={Banknote}
              loading={busy === "Withdraw earnings"}
              onClick={() => run("Withdraw earnings", (c) => c.withdraw())}
              className="hidden sm:inline-flex"
            >
              Withdraw {formatEth(me.pending)} ETH
            </Button>
          )}

          {!account ? (
            <Button icon={Wallet} onClick={() => connect()} loading={connecting}>
              {hasWallet ? "Connect wallet" : "Install MetaMask"}
            </Button>
          ) : wrongNetwork ? (
            <Button variant="warning" onClick={switchNetwork}>
              Switch to {NETWORK_LABEL}
            </Button>
          ) : (
            <>
              <span
                className={`hidden rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ring-1 sm:inline ${
                  isAdmin ? "bg-amber-400/10 text-amber-200 ring-amber-400/30" : "bg-violet-400/10 text-violet-200 ring-violet-400/25"
                }`}
              >
                {isAdmin ? "ADMIN" : "USER"}
              </span>
              <WalletMenu />
            </>
          )}

          <button
            type="button"
            className="grid size-10 place-items-center rounded-xl text-zinc-300 hover:bg-white/[0.06] lg:hidden"
            onClick={() => setMobile((m) => !m)}
            aria-label="Toggle navigation"
          >
            {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {mobile && (
        <nav className="flex flex-col gap-1 border-t border-white/5 px-4 py-3 lg:hidden">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"} className={navCls} onClick={() => setMobile(false)}>
              {label}
            </NavLink>
          ))}
          {account && me.pending > 0n && (
            <Button variant="success" size="sm" icon={Banknote} onClick={() => run("Withdraw earnings", (c) => c.withdraw())}>
              Withdraw {formatEth(me.pending)} ETH
            </Button>
          )}
        </nav>
      )}
    </header>
  );
}
