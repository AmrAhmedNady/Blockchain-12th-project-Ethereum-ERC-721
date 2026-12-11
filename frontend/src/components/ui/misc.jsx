import React, { useState } from "react";
import { Check, Copy, ExternalLink, LoaderCircle } from "lucide-react";
import { addressUrl } from "../../lib/config.js";
import { sameAddr, shortAddr, ZERO } from "../../lib/format.js";
import { useWallet } from "../../context/WalletContext.jsx";

export function Spinner({ className = "size-5" }) {
  return <LoaderCircle className={`animate-spin text-violet-300 ${className}`} />;
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center">
      {Icon && (
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-cyan-500/10 ring-1 ring-white/10">
          <Icon className="size-6 text-violet-200" />
        </div>
      )}
      <h3 className="text-base font-semibold text-white">{title}</h3>
      {children && <p className="mt-1.5 max-w-md text-sm text-zinc-400">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, accent = "text-white" }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium tracking-wide text-zinc-400 uppercase">{label}</span>
        {Icon && <Icon className="size-4 text-zinc-500" />}
      </div>
      <div className={`mt-2 text-2xl font-bold tracking-tight ${accent}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}

export function Address({ address, link = true, className = "" }) {
  const { account } = useWallet();
  const [copied, setCopied] = useState(false);
  if (!address || address === ZERO) return <span className="text-zinc-500">—</span>;
  const url = link ? addressUrl(address) : null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // clipboard blocked
    }
  };
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[13px] ${className}`} title={address}>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className="hover:text-violet-300">
          {shortAddr(address)}
        </a>
      ) : (
        shortAddr(address)
      )}
      {sameAddr(address, account) && (
        <span className="rounded bg-violet-500/20 px-1.5 py-px font-sans text-[10px] font-bold text-violet-200">YOU</span>
      )}
      <button type="button" onClick={copy} className="text-zinc-500 hover:text-zinc-200" aria-label="Copy address">
        {copied ? <Check className="size-3.5 text-emerald-300" /> : <Copy className="size-3.5" />}
      </button>
    </span>
  );
}

export function ExtLink({ href, children }) {
  if (!href) return children;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-violet-300">
      {children}
      <ExternalLink className="size-3" />
    </a>
  );
}

export function Progress({ value, tone = "violet" }) {
  const pct = Math.max(0, Math.min(100, value));
  const bar =
    tone === "rose"
      ? "from-rose-500 to-orange-400"
      : tone === "emerald"
      ? "from-emerald-500 to-teal-400"
      : "from-violet-500 to-cyan-400";
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
      <div className={`h-full rounded-full bg-gradient-to-r ${bar} transition-[width] duration-700`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function SectionTitle({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-zinc-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
