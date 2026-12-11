import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import GearArt from "./GearArt.jsx";
import PhaseBadge from "./PhaseBadge.jsx";
import { gearPhase } from "../../lib/gear.js";
import { padId } from "../../lib/format.js";

/**
 * Compact list row for dashboards. `meta` is a short status line, `aside` sits on the right.
 */
export default function GearRow({ gear, now, meta, aside, highlight }) {
  return (
    <Link
      to={`/gear/${gear.id}`}
      className={`group flex items-center gap-4 rounded-2xl border p-3 transition hover:bg-white/[0.03] ${
        highlight ? "border-amber-400/30 bg-amber-400/[0.03]" : "border-white/5 bg-ink-900/40"
      }`}
    >
      <GearArt gear={gear} className="size-16 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-semibold text-white group-hover:text-violet-200">{gear.name}</span>
          <span className="font-mono text-xs text-zinc-500">{padId(gear.id)}</span>
          <PhaseBadge phase={gearPhase(gear, now)} />
        </div>
        {meta && <div className="mt-1 text-xs text-zinc-400">{meta}</div>}
      </div>
      {aside && <div className="hidden text-right text-sm sm:block">{aside}</div>}
      <ChevronRight className="size-4 shrink-0 text-zinc-600 group-hover:text-zinc-300" />
    </Link>
  );
}
