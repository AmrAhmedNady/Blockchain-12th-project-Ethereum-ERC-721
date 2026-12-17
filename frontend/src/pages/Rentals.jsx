import React, { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Banknote, Compass, KeyRound, ScrollText } from "lucide-react";
import GearRow from "../components/gear/GearRow.jsx";
import ReputationPill from "../components/gear/ReputationPill.jsx";
import ConnectPrompt from "../components/ui/ConnectPrompt.jsx";
import Button from "../components/ui/Button.jsx";
import { EmptyState, SectionTitle, StatCard } from "../components/ui/misc.jsx";
import { useMarket, useNow } from "../context/MarketContext.jsx";
import { useWallet } from "../context/WalletContext.jsx";
import { useTx } from "../context/TxContext.jsx";
import { gearPhase, deadlines } from "../lib/gear.js";
import { formatDateTime, formatDuration, formatEth, padId, sameAddr, timeAgo } from "../lib/format.js";

const NEEDS_ME = new Set(["overdue", "claimed"]);

export default function Rentals() {
  const { account } = useWallet();
  const { gear, events, me } = useMarket();
  const { run, busy } = useTx();
  const now = useNow(10000);
  const navigate = useNavigate();

  const mine = useMemo(() => gear.filter((g) => sameAddr(g.rental.renter, account)), [gear, account]);
  const history = useMemo(
    () =>
      events.filter(
        (e) =>
          (e.name === "RentalSettled" && sameAddr(e.actors[1], account)) ||
          (e.name === "RentalDefaulted" && sameAddr(e.actors[1], account)) ||
          (e.name === "GearRented" && sameAddr(e.actors[0], account))
      ),
    [events, account]
  );

  if (!account) {
    return (
      <ConnectPrompt title="Connect to see your rentals">
        Your active rentals, deposits in escrow and reputation are tied to your wallet address.
      </ConnectPrompt>
    );
  }

  const lockedDeposits = mine.reduce((s, g) => s + g.rental.deposit, 0n);

  const metaFor = (g) => {
    const phase = gearPhase(g, now);
    const d = deadlines(g);
    switch (phase) {
      case "rented":
        return `Due back in ${formatDuration(g.rental.endsAt - now)} · ${formatDateTime(g.rental.endsAt)}`;
      case "overdue":
        return `Overdue by ${formatDuration(now - g.rental.endsAt)}. Return it now to limit late fees.`;
      case "returned":
        return `Returned · owner inspects until ${formatDateTime(d.inspectionEnds)}`;
      case "claimed":
        return `Owner claims ${formatEth(g.rental.claimAmount)} ETH. Respond before ${formatDateTime(d.responseEnds)}.`;
      case "disputed":
        return "Under admin review";
      default:
        return null;
    }
  };

  return (
    <div className="animate-[fade-in_.3s_ease-out] space-y-10">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-white">My rentals</h1>
        <p className="mt-1 text-zinc-400">Gear you are renting right now, your deposits and your renter reputation.</p>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Open rentals" value={mine.length} icon={KeyRound} />
        <StatCard label="Deposits in escrow" value={`${formatEth(lockedDeposits)} ETH`} icon={Banknote} accent="text-cyan-200" />
        <div className="card p-5">
          <div className="mb-2 text-xs font-medium tracking-wide text-zinc-400 uppercase">Withdrawable</div>
          <div className="text-2xl font-bold text-emerald-300">{formatEth(me.pending)} ETH</div>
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

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <section>
          <SectionTitle title="Active & pending" subtitle="Anything still holding your deposit." />
          {mine.length === 0 ? (
            <EmptyState
              icon={Compass}
              title="You're not renting anything"
              action={<Button onClick={() => navigate("/")}>Explore gear</Button>}
            >
              Find a camera, drone or tool and rent it in one transaction.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {mine.map((g) => (
                <GearRow
                  key={g.id}
                  gear={g}
                  now={now}
                  meta={metaFor(g)}
                  highlight={NEEDS_ME.has(gearPhase(g, now))}
                  aside={
                    <>
                      <div className="font-mono text-white">{formatEth(g.rental.deposit)} ETH</div>
                      <div className="text-xs text-zinc-500">deposit</div>
                    </>
                  }
                />
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <div>
            <SectionTitle title="Your reputation" />
            <ReputationPill reputation={me.reputation} />
            <p className="mt-2 text-xs text-zinc-500">Stored on-chain and visible to every owner you rent from.</p>
          </div>
          <div>
            <SectionTitle title="Recent history" />
            {history.length === 0 ? (
              <p className="text-sm text-zinc-500">No rental history yet.</p>
            ) : (
              <ul className="space-y-2">
                {history.slice(0, 12).map((e) => (
                  <li key={e.id} className="card flex items-start gap-3 px-3.5 py-3">
                    <ScrollText className="mt-0.5 size-4 shrink-0 text-zinc-500" />
                    <div className="min-w-0 text-xs">
                      <Link to={`/gear/${e.tokenId}`} className="font-semibold text-white hover:text-violet-200">
                        {e.title} {padId(e.tokenId)}
                      </Link>
                      <p className="mt-0.5 text-zinc-400">{e.detail}</p>
                      <p className="mt-0.5 text-zinc-600">{timeAgo(e.timestamp, now)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
