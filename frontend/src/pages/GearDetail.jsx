import React, { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarClock,
  CircleCheck,
  Clock,
  Flame,
  Gavel,
  Hourglass,
  Pencil,
  Scale,
  ScrollText,
  Send,
  ShieldExclamationPoint,
  Undo2,
  Wallet,
} from "lucide-react";
import GearArt, { CategoryIcon } from "../components/gear/GearArt.jsx";
import PhaseBadge from "../components/gear/PhaseBadge.jsx";
import ReputationPill from "../components/gear/ReputationPill.jsx";
import EditListingModal from "../components/modals/EditListingModal.jsx";
import InspectModal from "../components/modals/InspectModal.jsx";
import ResolveModal from "../components/modals/ResolveModal.jsx";
import TransferModal from "../components/modals/TransferModal.jsx";
import ConfirmModal from "../components/modals/ConfirmModal.jsx";
import Button from "../components/ui/Button.jsx";
import Badge from "../components/ui/Badge.jsx";
import { Address, EmptyState, ExtLink, Progress } from "../components/ui/misc.jsx";
import { useMarket, useNow } from "../context/MarketContext.jsx";
import { useWallet } from "../context/WalletContext.jsx";
import { useTx } from "../context/TxContext.jsx";
import { CONTRACT_ADDRESS, nftUrl, txUrl } from "../lib/config.js";
import { availableActions, deadlines, estimateLateFee, gearPhase, RentalStatus } from "../lib/gear.js";
import { EVENT_DOT, EVENT_KINDS } from "../lib/events.js";
import { describeURI } from "../lib/metadata.js";
import { bpsToPercent, formatDateTime, formatDuration, formatEth, padId, timeAgo, ZERO } from "../lib/format.js";

export default function GearDetail() {
  const { id } = useParams();
  const { gearById, events, isAdmin, stats } = useMarket();
  const navigate = useNavigate();
  const gear = gearById(id);
  const tokenEvents = useMemo(() => events.filter((e) => e.tokenId === Number(id)), [events, id]);

  if (!gear) {
    return (
      <EmptyState
        icon={ShieldExclamationPoint}
        title={`Gear ${padId(id)} not found`}
        action={
          <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate("/")}>
            Back to marketplace
          </Button>
        }
      >
        It may have been burned by its owner, or the token ID does not exist.
      </EmptyState>
    );
  }

  return <GearDetailView key={gear.id} gear={gear} events={tokenEvents} isAdmin={isAdmin} paused={stats.paused} />;
}

function GearDetailView({ gear, events, isAdmin, paused }) {
  const { account } = useWallet();
  const now = useNow();
  const phase = gearPhase(gear, now);
  const actions = availableActions(gear, account, isAdmin, now);
  const [modal, setModal] = useState(null);
  const close = () => setModal(null);
  const { run } = useTx();
  const navigate = useNavigate();

  const userActive = gear.currentUser !== ZERO && gear.userExpires >= now;

  return (
    <div className="animate-[fade-in_.3s_ease-out]">
      <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white">
        <ArrowLeft className="size-4" /> Marketplace
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        {/* Left column */}
        <div className="space-y-6">
          <div className="card overflow-hidden">
            <GearArt gear={gear} large className="aspect-[4/3] w-full" />
          </div>

          <div className="card p-6">
            <h2 className="mb-3 text-sm font-semibold text-white">About this gear</h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              {gear.description || <span className="text-zinc-500">The owner did not add a description.</span>}
            </p>
          </div>

          <div className="card p-6">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-white">On-chain details</h2>
              <Badge tone="violet">ERC-721</Badge>
              <Badge tone="cyan">ERC-4907</Badge>
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Detail k="Token ID">
                <ExtLink href={nftUrl(gear.id)}>
                  <span className="font-mono">{gear.id}</span>
                </ExtLink>
              </Detail>
              <Detail k="Contract">
                <Address address={CONTRACT_ADDRESS} />
              </Detail>
              <Detail k="ownerOf() — NFT holder">
                <Address address={gear.owner} />
              </Detail>
              <Detail k="userOf() — rental right">
                {userActive ? <Address address={gear.currentUser} /> : <span className="text-zinc-500">none</span>}
              </Detail>
              <Detail k="userExpires()">
                <span className="font-mono">{userActive ? formatDateTime(gear.userExpires) : "—"}</span>
              </Detail>
              <Detail k="tokenURI()">
                <span className="text-zinc-300">{describeURI(gear.tokenURI)}</span>
              </Detail>
              <Detail k="Times rented">
                <span className="font-mono">{gear.timesRented}</span>
              </Detail>
              <Detail k="Max rental">
                <span className="font-mono">{gear.maxDays} days</span>
              </Detail>
            </dl>
          </div>

          <Timeline events={events} now={now} />
        </div>

        {/* Right column */}
        <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <CategoryIcon category={gear.category} className="size-3.5" /> {gear.category}
              <span className="text-zinc-600">·</span>
              <span className="font-mono">{padId(gear.id)}</span>
            </div>
            <div className="mt-2 flex items-start justify-between gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-white">{gear.name}</h1>
              <PhaseBadge phase={phase} className="mt-1.5 shrink-0" />
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-white">{formatEth(gear.dailyRate)}</span>
              <span className="text-sm text-zinc-400">ETH / day</span>
            </div>
            <p className="mt-1 text-sm text-zinc-500">+ {formatEth(gear.deposit)} ETH refundable security deposit</p>
            {actions.isOwner && (
              <p className="mt-3 rounded-lg bg-violet-500/10 px-3 py-2 text-xs font-medium text-violet-200">
                You own this NFT. Rental income is paid to you.
              </p>
            )}
          </div>

          <ActionPanel gear={gear} phase={phase} actions={actions} now={now} paused={paused} openModal={setModal} />

          {gear.rental.status !== RentalStatus.None && (actions.isOwner || isAdmin) && (
            <div className="card p-6">
              <h3 className="mb-3 text-sm font-semibold text-white">Renter reputation</h3>
              <div className="mb-3">
                <Address address={gear.rental.renter} />
              </div>
              <ReputationPill address={gear.rental.renter} />
            </div>
          )}

          {actions.canEdit && (
            <div className="card p-6">
              <h3 className="mb-3 text-sm font-semibold text-white">Manage your NFT</h3>
              <div className="grid grid-cols-3 gap-2">
                <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setModal("edit")}>
                  Edit
                </Button>
                <Button variant="secondary" size="sm" icon={Send} onClick={() => setModal("transfer")}>
                  Transfer
                </Button>
                <Button variant="secondary" size="sm" icon={Flame} onClick={() => setModal("burn")} className="hover:text-rose-300">
                  Burn
                </Button>
              </div>
              <p className="mt-3 text-xs text-zinc-500">Transfers and burns are blocked by the contract while a rental is open.</p>
            </div>
          )}
        </div>
      </div>

      <EditListingModal gear={gear} open={modal === "edit"} onClose={close} />
      <TransferModal gear={gear} open={modal === "transfer"} onClose={close} />
      <InspectModal gear={gear} open={modal === "inspect"} onClose={close} />
      <ResolveModal gear={gear} open={modal === "resolve"} onClose={close} />
      <ConfirmModal
        open={modal === "burn"}
        onClose={close}
        title="Burn this NFT?"
        confirmLabel="Burn permanently"
        onConfirm={async () => {
          const ok = await run(`Burn ${gear.name}`, (c) => c.burnGear(gear.id));
          if (ok) navigate("/my-gear");
          return ok;
        }}
      >
        This permanently retires <b>{gear.name}</b> from the marketplace. Its rental history stays on-chain, but the token cannot be
        recovered.
      </ConfirmModal>
    </div>
  );
}

function Detail({ k, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-zinc-500">{k}</dt>
      <dd className="mt-0.5 truncate">{children}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ActionPanel({ gear, phase, actions, now, paused, openModal }) {
  const { account, connect } = useWallet();
  const { run, busy } = useTx();
  const r = gear.rental;
  const d = deadlines(gear);

  const tx = (label, fn) => run(label, fn);

  if (phase === "available" || phase === "unlisted" || phase === "blocked") {
    if (phase !== "available") {
      return (
        <Panel icon={ShieldExclamationPoint} title={phase === "blocked" ? "Blocked by moderation" : "Not available right now"}>
          {phase === "blocked"
            ? "The platform admin has hidden this listing. It cannot be rented until unblocked."
            : actions.isOwner
            ? "You unlisted this item. Edit the listing to make it available again."
            : "The owner has temporarily unlisted this item."}
        </Panel>
      );
    }
    if (actions.isOwner) {
      return (
        <Panel icon={CircleCheck} title="Listed and ready" tone="emerald">
          Your gear is visible to renters. You will be notified here when someone rents it.
        </Panel>
      );
    }
    if (actions.isAdmin) {
      return (
        <Panel icon={Gavel} title="Admin view">
          The platform admin arbitrates disputes, so the contract forbids it from renting or owning gear. Switch to a user account in
          MetaMask to rent this item.
        </Panel>
      );
    }
    return <RentPanel gear={gear} account={account} connect={connect} paused={paused} />;
  }

  if (phase === "rented" || phase === "overdue") {
    const total = r.endsAt - r.startedAt;
    const elapsed = Math.min(total, now - r.startedAt);
    const lateFee = estimateLateFee(gear, now);
    return (
      <div className="card p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <CalendarClock className="size-4 text-amber-300" /> Rental in progress
          </h3>
          <span className={`font-mono text-sm ${phase === "overdue" ? "text-rose-300" : "text-amber-200"}`}>
            {phase === "overdue" ? `${formatDuration(now - r.endsAt)} overdue` : `${formatDuration(r.endsAt - now)} left`}
          </span>
        </div>
        <Progress value={(elapsed / total) * 100} tone={phase === "overdue" ? "rose" : "violet"} />
        <div className="mt-2 flex justify-between text-xs text-zinc-500">
          <span>{formatDateTime(r.startedAt)}</span>
          <span>due {formatDateTime(r.endsAt)}</span>
        </div>

        <dl className="mt-5 space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
          <Row k="Renter" v={<Address address={r.renter} />} />
          <Row k="Rent paid" v={`${formatEth(r.rentPaid)} ETH`} />
          <Row k="Deposit in escrow" v={`${formatEth(r.deposit)} ETH`} />
          <Row k="Platform fee (locked at rent)" v={bpsToPercent(r.feeBps)} />
          {phase === "overdue" && <Row k="Late fee if returned now" v={`${formatEth(lateFee)} ETH`} danger />}
        </dl>

        {actions.canReturn && (
          <>
            <Button
              className="mt-5 w-full"
              size="lg"
              icon={Undo2}
              loading={busy === "Return gear"}
              onClick={() => tx("Return gear", (c) => c.returnGear(gear.id))}
            >
              Return gear
            </Button>
            <p className="mt-2 text-center text-xs text-zinc-500">
              {phase === "overdue"
                ? `Late fee: one daily rate per started late day, capped at the deposit. The owner can claim default after ${formatDateTime(d.defaultAt)}.`
                : "Returning early does not refund unused days. The owner then has 3 days to inspect."}
            </p>
          </>
        )}

        {actions.isOwner &&
          (actions.canClaimDefault ? (
            <>
              <Button
                className="mt-5 w-full"
                variant="danger"
                size="lg"
                icon={Gavel}
                loading={busy === "Claim default"}
                onClick={() => tx("Claim default", (c) => c.claimDefault(gear.id))}
              >
                Claim default · keep deposit
              </Button>
              <p className="mt-2 text-center text-xs text-zinc-500">
                The renter is past the 2-day grace period. You receive rent (minus fee) + the full deposit; the item is unlisted.
              </p>
            </>
          ) : (
            <p className="mt-4 text-xs text-zinc-500">
              {phase === "overdue"
                ? `If the renter still hasn't returned it by ${formatDateTime(d.defaultAt)}, you can claim the full deposit.`
                : "Waiting for the renter to return the gear."}
            </p>
          ))}
      </div>
    );
  }

  if (phase === "returned") {
    return (
      <div className="card p-6">
        <PanelHeader icon={Hourglass} tone="text-sky-300" title="Returned · awaiting inspection" />
        <Deadline label="Inspection window closes" ts={d.inspectionEnds} now={now} />
        <dl className="mt-4 space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
          <Row k="Returned" v={formatDateTime(r.returnedAt)} />
          <Row k="Deposit held" v={`${formatEth(r.deposit)} ETH`} />
          <Row k="Late fee (fixed at return)" v={`${formatEth(r.lateFee)} ETH`} danger={r.lateFee > 0n} />
        </dl>
        {actions.canInspect && (
          <Button className="mt-5 w-full" size="lg" icon={Scale} onClick={() => openModal("inspect")}>
            Inspect & settle
          </Button>
        )}
        {actions.isRenter && (
          <p className="mt-4 text-xs text-zinc-500">
            The owner is checking the item. If they don't respond in time, anyone can release your deposit.
          </p>
        )}
        <FinalizeButton gear={gear} actions={actions} label="Release deposit (owner missed deadline)" />
      </div>
    );
  }

  if (phase === "claimed") {
    return (
      <div className="card p-6">
        <PanelHeader icon={ShieldExclamationPoint} tone="text-orange-300" title="Damage claim filed" />
        <Deadline label="Renter response window closes" ts={d.responseEnds} now={now} />
        <dl className="mt-4 space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
          <Row k="Deposit held" v={`${formatEth(r.deposit)} ETH`} />
          <Row k="Late fee" v={`${formatEth(r.lateFee)} ETH`} />
          <Row k="Owner claims" v={`${formatEth(r.claimAmount)} ETH`} danger />
          <Row k="Renter refund if accepted" v={`${formatEth(r.deposit - r.lateFee - r.claimAmount)} ETH`} />
        </dl>
        {actions.canRespond && (
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              loading={busy === "Accept claim"}
              onClick={() => tx("Accept claim", (c) => c.acceptClaim(gear.id))}
            >
              Accept
            </Button>
            <Button
              variant="warning"
              icon={Gavel}
              disabled={!actions.canDispute}
              loading={busy === "Dispute claim"}
              onClick={() => tx("Dispute claim", (c) => c.disputeClaim(gear.id))}
            >
              Dispute
            </Button>
          </div>
        )}
        {actions.isOwner && (
          <p className="mt-4 text-xs text-zinc-500">
            Waiting for the renter. If they ignore the claim until the window closes, it is enforced automatically.
          </p>
        )}
        <FinalizeButton gear={gear} actions={actions} label="Enforce claim (renter missed deadline)" />
      </div>
    );
  }

  // disputed
  return (
    <div className="card p-6">
      <PanelHeader icon={Gavel} tone="text-fuchsia-300" title="In dispute · admin arbitration" />
      <dl className="space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
        <Row k="Claimed by owner" v={`${formatEth(r.claimAmount)} ETH`} />
        <Row k="Deposit held" v={`${formatEth(r.deposit)} ETH`} />
        <Row k="Late fee" v={`${formatEth(r.lateFee)} ETH`} />
      </dl>
      {actions.canResolve ? (
        <Button className="mt-5 w-full" size="lg" icon={Gavel} onClick={() => openModal("resolve")}>
          Resolve dispute
        </Button>
      ) : (
        <p className="mt-4 text-xs text-zinc-500">
          The platform admin will decide how much of the claim goes to the owner. The funds stay locked in escrow until then.
        </p>
      )}
    </div>
  );
}

function RentPanel({ gear, account, connect, paused }) {
  const { run, busy } = useTx();
  const { stats } = useMarket();
  const [days, setDays] = useState(Math.min(3, gear.maxDays));
  const safeDays = Math.min(days, gear.maxDays);
  const valid = Number.isInteger(safeDays) && safeDays >= 1 && safeDays <= gear.maxDays;
  const rent = valid ? gear.dailyRate * BigInt(safeDays) : 0n;
  const total = rent + gear.deposit;

  const submit = () =>
    run(`Rent ${gear.name}`, (c) => c.rent(gear.id, safeDays, { value: total }));

  return (
    <div className="card p-6">
      <h3 className="mb-4 text-sm font-semibold text-white">Rent this gear</h3>
      <div className="flex items-center justify-between">
        <span className="label mb-0">Duration</span>
        <span className="font-mono text-sm text-white">
          {safeDays} {safeDays === 1 ? "day" : "days"}
        </span>
      </div>
      <input
        type="range"
        min={1}
        max={gear.maxDays}
        value={safeDays}
        onChange={(e) => setDays(Number(e.target.value))}
        className="mt-3 w-full accent-violet-500"
        aria-label="Rental days"
      />
      <div className="mt-1 flex justify-between text-[11px] text-zinc-500">
        <span>1 day</span>
        <span>{gear.maxDays} days max</span>
      </div>

      <dl className="mt-5 space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
        <Row k={`${formatEth(gear.dailyRate)} × ${safeDays} days`} v={`${formatEth(rent)} ETH`} />
        <Row k="Refundable deposit" v={`${formatEth(gear.deposit)} ETH`} />
        <div className="my-2 border-t border-white/10" />
        <Row k="Total sent to escrow" v={`${formatEth(total, 6)} ETH`} strong />
      </dl>
      <p className="mt-2 text-xs text-zinc-500">
        The owner receives rent minus the {bpsToPercent(stats.feeBps)} platform fee after the rental settles. You get the deposit back
        after a clean return.
      </p>

      {!account ? (
        <Button className="mt-5 w-full" size="lg" icon={Wallet} onClick={() => connect()}>
          Connect wallet to rent
        </Button>
      ) : (
        <Button
          className="mt-5 w-full"
          size="lg"
          disabled={!valid || paused}
          loading={busy === `Rent ${gear.name}`}
          onClick={submit}
        >
          {paused ? "Marketplace paused" : `Rent for ${formatEth(total)} ETH`}
        </Button>
      )}
    </div>
  );
}

function FinalizeButton({ gear, actions, label }) {
  const { run, busy } = useTx();
  if (!actions.canFinalize) return null;
  return (
    <Button
      className="mt-4 w-full"
      variant="secondary"
      icon={Clock}
      loading={busy === "Finalize rental"}
      onClick={() => run("Finalize rental", (c) => c.finalizeExpired(gear.id))}
    >
      {label}
    </Button>
  );
}

function Panel({ icon: Icon, title, children, tone }) {
  return (
    <div className="card p-6">
      <PanelHeader icon={Icon} title={title} tone={tone === "emerald" ? "text-emerald-300" : "text-zinc-400"} />
      <p className="text-sm text-zinc-400">{children}</p>
    </div>
  );
}

function PanelHeader({ icon: Icon, title, tone }) {
  return (
    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
      <Icon className={`size-4 ${tone}`} /> {title}
    </h3>
  );
}

function Deadline({ label, ts, now }) {
  const left = ts - now;
  return (
    <div className={`rounded-xl px-3.5 py-2.5 text-sm ${left > 0 ? "bg-white/[0.04] text-zinc-300" : "bg-rose-500/10 text-rose-200"}`}>
      {label}: <span className="font-mono">{left > 0 ? `in ${formatDuration(left)}` : "expired"}</span>
      <span className="ml-1 text-xs text-zinc-500">({formatDateTime(ts)})</span>
    </div>
  );
}

function Row({ k, v, strong, danger }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-zinc-400">{k}</dt>
      <dd className={`font-mono ${strong ? "font-bold text-white" : danger ? "text-rose-300" : "text-zinc-200"}`}>{v}</dd>
    </div>
  );
}

function Timeline({ events, now }) {
  return (
    <div className="card p-6">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
        <ScrollText className="size-4 text-zinc-400" /> History
      </h2>
      {events.length === 0 ? (
        <p className="text-sm text-zinc-500">No on-chain events yet.</p>
      ) : (
        <ol className="relative space-y-5 border-l border-white/10 pl-5">
          {events.map((e) => {
            const tone = EVENT_KINDS[e.kind]?.tone || "zinc";
            return (
              <li key={e.id} className="relative">
                <span className={`absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-ink-900 ${EVENT_DOT[tone]}`} />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-white">{e.title}</span>
                  <ExtLink href={txUrl(e.txHash)}>
                    <span className="text-xs text-zinc-500">{timeAgo(e.timestamp, now)}</span>
                  </ExtLink>
                </div>
                <p className="mt-0.5 text-xs text-zinc-400">{e.detail}</p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}