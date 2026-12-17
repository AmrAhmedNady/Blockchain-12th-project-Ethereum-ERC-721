import React, { useState } from "react";
import { ethers } from "ethers";
import { Ban, CirclePause, CirclePlay, Coins, Gavel, Percent, ShieldCheck, ShieldExclamationPoint, Vault } from "lucide-react";
import GearRow from "../components/gear/GearRow.jsx";
import ResolveModal from "../components/modals/ResolveModal.jsx";
import ConfirmModal from "../components/modals/ConfirmModal.jsx";
import Button from "../components/ui/Button.jsx";
import { Field } from "../components/ui/Field.jsx";
import { EmptyState, SectionTitle, StatCard } from "../components/ui/misc.jsx";
import { useMarket, useNow } from "../context/MarketContext.jsx";
import { useWallet } from "../context/WalletContext.jsx";
import { useTx } from "../context/TxContext.jsx";
import { RentalStatus } from "../lib/gear.js";
import { bpsToPercent, formatEth, shortAddr } from "../lib/format.js";

export default function Admin() {
  const { isAdmin, stats, gear } = useMarket();
  const { account } = useWallet();
  const { run, busy } = useTx();
  const now = useNow(10000);
  const [feePct, setFeePct] = useState("");
  const [feeTo, setFeeTo] = useState("");
  const [resolving, setResolving] = useState(null);
  const [confirmPause, setConfirmPause] = useState(false);

  if (!isAdmin) {
    return (
      <EmptyState icon={ShieldExclamationPoint} title="Admin only">
        This console is restricted to the contract owner ({shortAddr(stats.admin)}). All admin functions are protected on-chain by
        Ownable.
      </EmptyState>
    );
  }

  const owed = stats.totalEscrowed + stats.totalPending + stats.accruedFees;
  const solvent = stats.contractBalance >= owed;
  const disputes = gear.filter((g) => g.rental.status === RentalStatus.Disputed);

  const feeTrimmed = feePct.trim();
  const pctNum = Number(feeTrimmed);
  const feeError =
    feeTrimmed === ""
      ? null
      : !Number.isFinite(pctNum) || pctNum < 0 || pctNum > 10
      ? "Between 0% and 10%."
      : Math.abs(pctNum * 100 - Math.round(pctNum * 100)) > 1e-6
      ? "Use at most 2 decimal places (e.g. 2.5)."
      : null;
  const bps = Math.round(pctNum * 100);

  const recipient = feeTo.trim() || account;
  const recipientError = feeTo.trim() && !ethers.isAddress(feeTo.trim()) ? "Invalid address." : null;

  return (
    <div className="animate-[fade-in_.3s_ease-out] space-y-10">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-white">Platform admin</h1>
        <p className="mt-1 text-zinc-400">Arbitrate disputes, moderate listings and manage the protocol fee.</p>
      </header>

      <div className="card grid gap-4 p-5 text-sm sm:grid-cols-2">
        <div>
          <p className="mb-2 flex items-center gap-2 font-semibold text-emerald-200">
            <ShieldCheck className="size-4" /> Admin can
          </p>
          <ul className="space-y-1 text-zinc-400">
            <li>Resolve disputed damage claims</li>
            <li>Block / unblock listings</li>
            <li>Set the platform fee (max 10%) and collect fees</li>
            <li>Pause / resume new listings and rentals</li>
          </ul>
        </div>
        <div>
          <p className="mb-2 flex items-center gap-2 font-semibold text-rose-200">
            <Ban className="size-4" /> Enforced by the contract: admin cannot
          </p>
          <ul className="space-y-1 text-zinc-400">
            <li>List (mint), own or receive gear NFTs</li>
            <li>Rent gear, so it is never a party to a dispute it judges</li>
            <li>Touch escrowed deposits or users' balances</li>
            <li>Hand the role to an account that owns gear or is renting</li>
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Contract balance" value={`${formatEth(stats.contractBalance)} ETH`} icon={Vault} />
        <StatCard label="Escrowed (rentals)" value={`${formatEth(stats.totalEscrowed)} ETH`} icon={Coins} />
        <StatCard label="Owed to users" value={`${formatEth(stats.totalPending)} ETH`} hint="Unwithdrawn payouts" icon={Coins} />
        <StatCard label="Accrued fees" value={`${formatEth(stats.accruedFees)} ETH`} icon={Percent} accent="text-emerald-300" />
      </div>

      <div
        className={`flex items-center gap-3 rounded-2xl border px-5 py-4 text-sm ${
          solvent ? "border-emerald-400/25 bg-emerald-500/[0.06] text-emerald-100" : "border-rose-400/30 bg-rose-500/10 text-rose-100"
        }`}
      >
        {solvent ? <ShieldCheck className="size-5" /> : <ShieldExclamationPoint className="size-5" />}
        <span>
          <b>{solvent ? "Fully backed." : "Accounting mismatch!"}</b> Balance {formatEth(stats.contractBalance, 6)} ETH vs. obligations{" "}
          {formatEth(owed, 6)} ETH (escrow + pending + fees).
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
            {stats.paused ? <CirclePause className="size-4 text-amber-300" /> : <CirclePlay className="size-4 text-emerald-300" />}
            Marketplace status
          </h3>
          <p className="mb-4 text-sm text-zinc-400">
            {stats.paused ? "Paused: no new listings or rentals." : "Live: listings and rentals are open."}
          </p>
          {stats.paused ? (
            <Button variant="success" className="w-full" loading={busy === "Unpause"} onClick={() => run("Unpause", (c) => c.unpause())}>
              Resume marketplace
            </Button>
          ) : (
            <Button variant="warning" className="w-full" onClick={() => setConfirmPause(true)}>
              Pause marketplace
            </Button>
          )}
        </div>

        <div className="card p-6">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
            <Percent className="size-4 text-violet-300" /> Platform fee
          </h3>
          <p className="mb-4 text-sm text-zinc-400">
            Currently <b className="text-white">{bpsToPercent(stats.feeBps)}</b> of rent. Open rentals keep the fee they started with.
          </p>
          <Field error={feeError}>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  className="input pr-8 font-mono"
                  inputMode="decimal"
                  placeholder={(stats.feeBps / 100).toString()}
                  value={feePct}
                  onChange={(e) => setFeePct(e.target.value)}
                />
                <span className="absolute inset-y-0 right-3 flex items-center text-xs text-zinc-500">%</span>
              </div>
              <Button
                disabled={feeTrimmed === "" || Boolean(feeError) || bps === stats.feeBps}
                loading={busy === "Update fee"}
                onClick={async () => (await run("Update fee", (c) => c.setPlatformFee(bps))) && setFeePct("")}
              >
                Set
              </Button>
            </div>
          </Field>
        </div>

        <div className="card p-6">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-white">
            <Coins className="size-4 text-emerald-300" /> Collect fees
          </h3>
          <p className="mb-4 text-sm text-zinc-400">{formatEth(stats.accruedFees)} ETH available.</p>
          <Field error={recipientError}>
            <input
              className="input mb-2 font-mono text-xs"
              placeholder={`Recipient (default: ${shortAddr(account)})`}
              value={feeTo}
              onChange={(e) => setFeeTo(e.target.value)}
            />
          </Field>
          <Button
            variant="success"
            className="w-full"
            disabled={stats.accruedFees === 0n || Boolean(recipientError)}
            loading={busy === "Withdraw fees"}
            onClick={() => run("Withdraw fees", (c) => c.withdrawFees(recipient))}
          >
            Withdraw fees
          </Button>
        </div>
      </div>

      <section>
        <SectionTitle title="Dispute queue" subtitle="Renters who contested a damage claim. Decide how much of the claim the owner receives." />
        {disputes.length === 0 ? (
          <EmptyState icon={Gavel} title="No open disputes">
            Nice and quiet.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {disputes.map((g) => (
              <div key={g.id} className="flex items-center gap-3">
                <div className="flex-1">
                  <GearRow
                    gear={g}
                    now={now}
                    meta={`Owner ${shortAddr(g.owner)} claims ${formatEth(g.rental.claimAmount)} ETH from renter ${shortAddr(g.rental.renter)}`}
                  />
                </div>
                <Button icon={Gavel} onClick={() => setResolving(g)}>
                  Resolve
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle title="Moderation" subtitle="Blocking hides a listing and prevents new rentals. Open rentals continue unaffected." />
        <div className="card divide-y divide-white/5">
          {gear.map((g) => (
            <div key={g.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {g.name} <span className="font-mono text-xs text-zinc-500">#{g.id}</span>
                </p>
                <p className="text-xs text-zinc-500">
                  {g.category} · owner {shortAddr(g.owner)}
                </p>
              </div>
              <Button
                size="sm"
                variant={g.blocked ? "secondary" : "ghost"}
                icon={g.blocked ? ShieldCheck : Ban}
                loading={busy === `${g.blocked ? "Unblock" : "Block"} #${g.id}`}
                onClick={() => run(`${g.blocked ? "Unblock" : "Block"} #${g.id}`, (c) => c.setGearBlocked(g.id, !g.blocked))}
                className={g.blocked ? "" : "hover:text-rose-300"}
              >
                {g.blocked ? "Unblock" : "Block"}
              </Button>
            </div>
          ))}
        </div>
      </section>

      <ResolveModal gear={resolving && gear.find((g) => g.id === resolving.id)} open={Boolean(resolving)} onClose={() => setResolving(null)} />
      <ConfirmModal
        open={confirmPause}
        onClose={() => setConfirmPause(false)}
        title="Pause the marketplace?"
        variant="warning"
        confirmLabel="Pause"
        onConfirm={() => run("Pause", (c) => c.pause())}
      >
        New listings and rentals will be rejected by the contract. Renters can still return gear and everyone can still settle and
        withdraw, so no funds get stuck.
      </ConfirmModal>
    </div>
  );
}
