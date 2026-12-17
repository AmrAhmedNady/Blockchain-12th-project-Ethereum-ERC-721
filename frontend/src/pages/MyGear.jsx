import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BellRing, Boxes, Coins, Plus, TrendingUp } from "lucide-react";
import GearRow from "../components/gear/GearRow.jsx";
import MintGearModal from "../components/modals/MintGearModal.jsx";
import ConnectPrompt from "../components/ui/ConnectPrompt.jsx";
import Button from "../components/ui/Button.jsx";
import { EmptyState, SectionTitle, StatCard } from "../components/ui/misc.jsx";
import { useMarket, useNow } from "../context/MarketContext.jsx";
import { useWallet } from "../context/WalletContext.jsx";
import { useTx } from "../context/TxContext.jsx";
import { availableActions, deadlines, gearPhase } from "../lib/gear.js";
import { formatDateTime, formatDuration, formatEth, sameAddr } from "../lib/format.js";

export default function MyGear() {
  const { account } = useWallet();
  const { gear, events, me, stats, isAdmin } = useMarket();
  const { run, busy } = useTx();
  const now = useNow(10000);
  const navigate = useNavigate();
  const [minting, setMinting] = useState(false);

  const mine = useMemo(() => gear.filter((g) => sameAddr(g.owner, account)), [gear, account]);
  const lifetime = useMemo(
    () =>
      events
        .filter((e) => (e.name === "RentalSettled" || e.name === "RentalDefaulted") && sameAddr(e.actors[0], account))
        .length,
    [events, account]
  );

  if (!account) {
    return (
      <ConnectPrompt title="Connect to manage your gear">
        List equipment as ERC-721 NFTs, set your terms and collect rent directly from renters.
      </ConnectPrompt>
    );
  }

  const attention = [];
  const rest = [];
  for (const g of mine) {
    const a = availableActions(g, account, isAdmin, now);
    const phase = gearPhase(g, now);
    const d = deadlines(g);
    let note = null;
    if (a.canInspect) note = `Returned. Inspect before ${formatDateTime(d.inspectionEnds)} or the deposit is auto-released.`;
    else if (a.canClaimDefault) note = "Renter never returned it. You can claim the full deposit.";
    else if (a.canFinalize && phase === "claimed") note = "Renter ignored your claim. Finalize to collect it.";
    if (note) attention.push({ g, note });
    else rest.push(g);
  }

  const metaFor = (g) => {
    const phase = gearPhase(g, now);
    switch (phase) {
      case "available":
        return `${formatEth(g.dailyRate)} ETH/day · ${formatEth(g.deposit)} ETH deposit · ${g.timesRented}× rented`;
      case "rented":
        return `Rented · back in ${formatDuration(g.rental.endsAt - now)}`;
      case "overdue":
        return `Overdue by ${formatDuration(now - g.rental.endsAt)} · default possible ${formatDateTime(deadlines(g).defaultAt)}`;
      case "returned":
        return "Returned and awaiting your inspection";
      case "claimed":
        return `Claim of ${formatEth(g.rental.claimAmount)} ETH awaiting renter response`;
      case "disputed":
        return "Renter disputed. Waiting for admin decision.";
      case "unlisted":
        return "Hidden from the marketplace";
      case "blocked":
        return "Blocked by platform moderation";
      default:
        return null;
    }
  };

  const rentedNow = mine.filter((g) => g.rental.status !== 0).length;
  const escrowForMe = mine.reduce((s, g) => s + g.rental.rentPaid, 0n);

  return (
    <div className="animate-[fade-in_.3s_ease-out] space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">My gear</h1>
          <p className="mt-1 text-zinc-400">NFTs you own, what they're doing and what you've earned.</p>
        </div>
        <Button icon={Plus} onClick={() => setMinting(true)} disabled={stats.paused}>
          List new gear
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="NFTs owned" value={mine.length} icon={Boxes} />
        <StatCard label="Currently rented" value={rentedNow} icon={TrendingUp} />
        <StatCard label="Rent in escrow" value={`${formatEth(escrowForMe)} ETH`} hint="Paid out when rentals settle" icon={Coins} />
        <div className="card p-5">
          <div className="mb-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">Withdrawable</div>
          <div className="text-2xl font-bold text-emerald-300">{formatEth(me.pending)} ETH</div>
          <div className="mt-1 text-xs text-zinc-500">{lifetime} completed payouts</div>
          <Button
            size="sm"
            variant="success"
            className="mt-3"
            disabled={me.pending === 0n}
            loading={busy === "Withdraw earnings"}
            onClick={() => run("Withdraw earnings", (c) => c.withdraw())}
          >
            Withdraw
          </Button>
        </div>
      </div>

      {attention.length > 0 && (
        <section>
          <SectionTitle
            title={
              <span className="flex items-center gap-2">
                <BellRing className="size-4 text-amber-300" /> Needs your attention
              </span>
            }
          />
          <div className="space-y-3">
            {attention.map(({ g, note }) => (
              <GearRow key={g.id} gear={g} now={now} meta={note} highlight />
            ))}
          </div>
        </section>
      )}

      {(mine.length === 0 || rest.length > 0) && (
        <section>
          <SectionTitle
            title={attention.length > 0 ? "Other gear" : "All my gear"}
            subtitle={`${rest.length} ${rest.length === 1 ? "item" : "items"}`}
          />
          {mine.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title="You haven't listed anything yet"
              action={
                <Button icon={Plus} onClick={() => setMinting(true)} disabled={stats.paused}>
                  List your first item
                </Button>
              }
            >
              Mint an NFT for a camera, drone, laptop or tool you rarely use and earn ETH when others rent it.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {rest.map((g) => (
                <GearRow
                  key={g.id}
                  gear={g}
                  now={now}
                  meta={metaFor(g)}
                  aside={
                    <>
                      <div className="font-mono text-white">{formatEth(g.dailyRate)} ETH</div>
                      <div className="text-xs text-zinc-500">per day</div>
                    </>
                  }
                />
              ))}
            </div>
          )}
        </section>
      )}

      <MintGearModal open={minting} onClose={() => setMinting(false)} onMinted={(id) => navigate(`/gear/${id}`)} />
    </div>
  );
}
