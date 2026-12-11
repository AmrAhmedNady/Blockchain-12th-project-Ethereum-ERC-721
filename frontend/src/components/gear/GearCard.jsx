import React from "react";
import { Link } from "react-router-dom";
import { Clock, Repeat } from "lucide-react";
import GearArt, { CategoryIcon } from "./GearArt.jsx";
import PhaseBadge from "./PhaseBadge.jsx";
import { gearPhase } from "../../lib/gear.js";
import { formatDuration, formatEth, sameAddr, shortAddr } from "../../lib/format.js";
import { useWallet } from "../../context/WalletContext.jsx";

export default function GearCard({ gear, now }) {
  const { account } = useWallet();
  const phase = gearPhase(gear, now);
  const mine = sameAddr(gear.owner, account);
  const renting = sameAddr(gear.rental.renter, account);
  const active = phase === "rented" || phase === "overdue";

  return (
    <Link
      to={`/gear/${gear.id}`}
      className="card card-hover group flex flex-col overflow-hidden focus-visible:outline-violet-400"
    >
      <div className="relative">
        <GearArt gear={gear} className="aspect-[4/3] w-full" />
        <div className="absolute left-3 top-3 rounded-full bg-ink-950/70 backdrop-blur">
          <PhaseBadge phase={phase} />
        </div>
        {(mine || renting) && (
          <span className="absolute right-3 top-3 rounded-full bg-ink-950/70 px-2.5 py-0.5 text-[11px] font-bold text-violet-200 ring-1 ring-violet-400/30 backdrop-blur">
            {mine ? "YOUR GEAR" : "YOU'RE RENTING"}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-1.5 text-xs text-zinc-400">
          <CategoryIcon category={gear.category} className="size-3.5" />
          {gear.category}
          <span className="text-zinc-600">·</span>
          <span className="font-mono">{shortAddr(gear.owner)}</span>
        </div>
        <h3 className="mt-1.5 line-clamp-1 font-semibold text-white group-hover:text-violet-200">{gear.name}</h3>

        <div className="mt-auto flex items-end justify-between pt-4">
          <div>
            <div className="text-lg font-bold text-white">
              {formatEth(gear.dailyRate)} <span className="text-xs font-medium text-zinc-400">ETH / day</span>
            </div>
            <div className="text-xs text-zinc-500">+ {formatEth(gear.deposit)} ETH refundable deposit</div>
          </div>
          <div className="text-right text-[11px] text-zinc-500">
            {active ? (
              <span className={`inline-flex items-center gap-1 ${phase === "overdue" ? "text-rose-300" : "text-amber-200"}`}>
                <Clock className="size-3" />
                {phase === "overdue"
                  ? `${formatDuration(now - gear.rental.endsAt)} late`
                  : formatDuration(gear.rental.endsAt - now)}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Repeat className="size-3" />
                {gear.timesRented}× rented
              </span>
            )}
            <div>max {gear.maxDays} days</div>
          </div>
        </div>
      </div>
    </Link>
  );
}
