import React from "react";

const TONES = {
  emerald: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
  amber: "bg-amber-400/10 text-amber-300 ring-amber-400/25",
  rose: "bg-rose-400/10 text-rose-300 ring-rose-400/30",
  sky: "bg-sky-400/10 text-sky-300 ring-sky-400/25",
  orange: "bg-orange-400/10 text-orange-300 ring-orange-400/25",
  fuchsia: "bg-fuchsia-400/10 text-fuchsia-300 ring-fuchsia-400/25",
  violet: "bg-violet-400/10 text-violet-300 ring-violet-400/25",
  cyan: "bg-cyan-400/10 text-cyan-300 ring-cyan-400/25",
  red: "bg-red-500/15 text-red-300 ring-red-400/30",
  zinc: "bg-white/5 text-zinc-300 ring-white/10",
};

const DOTS = {
  emerald: "bg-emerald-400",
  amber: "bg-amber-400",
  rose: "bg-rose-400",
  sky: "bg-sky-400",
  orange: "bg-orange-400",
  fuchsia: "bg-fuchsia-400",
  violet: "bg-violet-400",
  cyan: "bg-cyan-400",
  red: "bg-red-400",
  zinc: "bg-zinc-400",
};

export default function Badge({ tone = "zinc", dot = false, className = "", children }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${TONES[tone] || TONES.zinc} ${className}`}
    >
      {dot && <span className={`size-1.5 rounded-full ${DOTS[tone] || DOTS.zinc}`} />}
      {children}
    </span>
  );
}
