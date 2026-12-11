import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ScrollText } from "lucide-react";
import Badge from "../components/ui/Badge.jsx";
import { EmptyState, ExtLink } from "../components/ui/misc.jsx";
import { useMarket, useNow } from "../context/MarketContext.jsx";
import { useWallet } from "../context/WalletContext.jsx";
import { EVENT_DOT, EVENT_KINDS } from "../lib/events.js";
import { txUrl } from "../lib/config.js";
import { formatDateTime, padId, sameAddr, timeAgo } from "../lib/format.js";

const FILTERS = ["All", "Listings", "Rentals", "Returns", "Claims", "Payments", "Admin"];

export default function Activity() {
  const { events, gearById } = useMarket();
  const { account } = useWallet();
  const now = useNow(15000);
  const [filter, setFilter] = useState("All");
  const [mineOnly, setMineOnly] = useState(false);
  const [limit, setLimit] = useState(50);

  const list = useMemo(
    () =>
      events.filter(
        (e) =>
          (filter === "All" || EVENT_KINDS[e.kind]?.label === filter) &&
          (!mineOnly || e.actors.some((a) => sameAddr(a, account)) || sameAddr(gearById(e.tokenId)?.owner, account))
      ),
    [events, filter, mineOnly, account, gearById]
  );

  return (
    <div className="animate-[fade-in_.3s_ease-out]">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">Activity</h1>
        <p className="mt-1 text-zinc-400">Every state change, read straight from contract event logs.</p>
      </header>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              filter === f ? "border-violet-400/50 bg-violet-500/15 text-white" : "border-white/10 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {f}
          </button>
        ))}
        {account && (
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="accent-violet-500" />
            Involving me
          </label>
        )}
      </div>

      {list.length === 0 ? (
        <EmptyState icon={ScrollText} title="No events yet">
          Transactions will appear here as soon as they are mined.
        </EmptyState>
      ) : (
        <div className="card divide-y divide-white/5">
          {list.slice(0, limit).map((e) => {
            const kind = EVENT_KINDS[e.kind] || { label: "Other", tone: "zinc" };
            const g = e.tokenId ? gearById(e.tokenId) : null;
            return (
              <div key={e.id} className="flex items-start gap-4 px-5 py-4">
                <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${EVENT_DOT[kind.tone]}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{e.title}</span>
                    {e.tokenId ? (
                      <Link to={`/gear/${e.tokenId}`} className="text-sm text-violet-300 hover:text-violet-200">
                        {g ? g.name : "Burned gear"} {padId(e.tokenId)}
                      </Link>
                    ) : null}
                    <Badge tone={kind.tone}>{kind.label}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-zinc-400">{e.detail}</p>
                </div>
                <div className="shrink-0 text-right text-xs text-zinc-500" title={formatDateTime(e.timestamp)}>
                  <div>{timeAgo(e.timestamp, now)}</div>
                  <div className="mt-0.5 font-mono">
                    <ExtLink href={txUrl(e.txHash)}>block {e.blockNumber}</ExtLink>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {list.length > limit && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => setLimit((l) => l + 50)} className="text-sm text-violet-300 hover:text-violet-200">
            Show more ({list.length - limit} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
