import React, { useEffect, useState } from "react";
import { ShieldCheck, ShieldExclamationPoint, Shield } from "lucide-react";
import { useMarket } from "../../context/MarketContext.jsx";

function reputationTone(rep) {
  if (!rep) return { tone: "zinc", label: "Unknown", Icon: Shield };
  if (rep.defaults > 0) return { tone: "rose", label: "Has defaulted", Icon: ShieldExclamationPoint };
  if (rep.completed === 0) return { tone: "zinc", label: "New renter", Icon: Shield };
  if (rep.late + rep.damageClaims > rep.completed / 2) return { tone: "amber", label: "Mixed record", Icon: Shield };
  return { tone: "emerald", label: "Trusted renter", Icon: ShieldCheck };
}

const TONE_CLS = {
  rose: "border-rose-400/30 bg-rose-400/5 text-rose-200",
  amber: "border-amber-400/30 bg-amber-400/5 text-amber-200",
  emerald: "border-emerald-400/30 bg-emerald-400/5 text-emerald-200",
  zinc: "border-white/10 bg-white/[0.03] text-zinc-300",
};

export default function ReputationPill({ address, reputation }) {
  const { getReputation, version } = useMarket();
  const [rep, setRep] = useState(reputation || null);

  useEffect(() => {
    if (reputation) {
      setRep(reputation);
      return undefined;
    }
    let cancelled = false;
    if (address) getReputation(address).then((r) => !cancelled && setRep(r)).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [address, reputation, getReputation, version]);

  const { tone, label, Icon } = reputationTone(rep);
  return (
    <div className={`rounded-xl border px-3.5 py-3 ${TONE_CLS[tone]}`}>
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4" /> {label}
      </div>
      {rep && (
        <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[11px] text-zinc-400">
          {[
            ["Done", rep.completed],
            ["Late", rep.late],
            ["Claims", rep.damageClaims],
            ["Defaults", rep.defaults],
          ].map(([k, v]) => (
            <div key={k}>
              <div className="font-mono text-base font-bold text-white">{v}</div>
              {k}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
