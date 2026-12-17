import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Gavel, Plus, Search, PackageSearch, ShieldCheck, Coins, Layers, Lock } from "lucide-react";
import GearCard from "../components/gear/GearCard.jsx";
import { CategoryIcon } from "../components/gear/GearArt.jsx";
import MintGearModal from "../components/modals/MintGearModal.jsx";
import Button from "../components/ui/Button.jsx";
import { EmptyState, StatCard } from "../components/ui/misc.jsx";
import { useMarket, useNow } from "../context/MarketContext.jsx";
import { useWallet } from "../context/WalletContext.jsx";
import { CATEGORIES } from "../lib/config.js";
import { gearPhase, isRentable } from "../lib/gear.js";
import { formatEth, bpsToPercent } from "../lib/format.js";

const SORTS = {
  newest: (a, b) => b.id - a.id,
  cheapest: (a, b) => (a.dailyRate < b.dailyRate ? -1 : a.dailyRate > b.dailyRate ? 1 : 0),
  popular: (a, b) => b.timesRented - a.timesRented,
};

export default function Explore() {
  const { gear, stats, isAdmin } = useMarket();
  const { account, connect } = useWallet();
  const now = useNow(15000);
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sort, setSort] = useState("newest");
  const [minting, setMinting] = useState(false);

  const catalogGear = useMemo(
    () => gear.filter((g) => (!g.blocked && g.listed) || g.rental.status !== 0),
    [gear]
  );

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return catalogGear
      .filter((g) => cat === "All" || g.category === cat)
      .filter((g) => !onlyAvailable || isRentable(g))
      .filter(
        (g) =>
          !term ||
          g.name.toLowerCase().includes(term) ||
          g.category.toLowerCase().includes(term) ||
          g.description.toLowerCase().includes(term) ||
          String(g.id) === term.replace("#", "")
      )
      .sort(SORTS[sort]);
  }, [catalogGear, q, cat, onlyAvailable, sort]);

  const available = catalogGear.filter(isRentable).length;
  const activeRentals = gear.filter((g) => ["rented", "overdue"].includes(gearPhase(g, now))).length;
  const usedCats = new Set(catalogGear.map((g) => g.category));

  const openMint = () => (account ? setMinting(true) : connect());

  return (
    <div className="animate-[fade-in_.3s_ease-out]">
      <section className="relative mb-10 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-violet-600/20 via-ink-900 to-cyan-500/10 px-6 py-12 sm:px-10">
        <div className="pointer-events-none absolute -right-20 -top-20 size-80 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-300">
            <span className="size-1.5 rounded-full bg-emerald-400" /> ERC-721 + ERC-4907 rentable NFTs
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Rent gear from people, <span className="text-gradient">not companies.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-zinc-300">
            Every camera, drone and tool is an NFT owned by its lister. Renters receive time-limited usage rights on-chain while the
            deposit sits in a trustless escrow, so no middleman holds your money.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {isAdmin ? (
              <Button size="lg" icon={Gavel} onClick={() => navigate("/admin")}>
                Open admin console
              </Button>
            ) : (
              <Button size="lg" icon={Plus} onClick={openMint} disabled={stats.paused}>
                List your gear
              </Button>
            )}
            <Button size="lg" variant="secondary" onClick={() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" })}>
              Browse {catalogGear.length} items
            </Button>
          </div>
        </div>
        <div className="relative mt-10 grid gap-3 text-sm sm:grid-cols-3">
          {[
            [Lock, "Escrowed deposits", "Rent + deposit are locked in the contract until the rental settles."],
            [ShieldCheck, "Fair disputes", "Owners claim damage, renters can dispute, the admin arbitrates."],
            [Coins, "Automatic payouts", "Late fees and refunds are computed on-chain; withdraw any time."],
          ].map(([Icon, t, d]) => (
            <div key={t} className="rounded-2xl border border-white/5 bg-black/20 p-4">
              <Icon className="size-5 text-cyan-300" />
              <p className="mt-2 font-semibold text-white">{t}</p>
              <p className="mt-1 text-xs text-zinc-400">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Gear listed" value={catalogGear.length} hint={`${available} available now`} icon={Layers} />
        <StatCard label="Active rentals" value={activeRentals} icon={PackageSearch} />
        <StatCard label="Value in escrow" value={`${formatEth(stats.totalEscrowed)} ETH`} icon={Lock} accent="text-cyan-200" />
        <StatCard label="Platform fee" value={bpsToPercent(stats.feeBps)} hint="Taken from rent only, never deposits" icon={Coins} />
      </section>

      <section id="catalog" className="scroll-mt-24">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            <input
              className="input pl-10"
              placeholder="Search by name, category or #id…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="flex gap-3">
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-ink-850 px-3.5 text-sm text-zinc-300">
              <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} className="accent-violet-500" />
              Available only
            </label>
            <select className="input w-40" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="newest">Newest</option>
              <option value="cheapest">Cheapest</option>
              <option value="popular">Most rented</option>
            </select>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap gap-2">
          {["All", ...CATEGORIES.filter((c) => usedCats.has(c))].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                cat === c
                  ? "border-violet-400/50 bg-violet-500/15 text-white"
                  : "border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
              }`}
            >
              {c !== "All" && <CategoryIcon category={c} className="size-3.5" />}
              {c}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title={catalogGear.length === 0 ? "No gear yet" : "Nothing matches your filters"}
            action={
              catalogGear.length === 0 && !isAdmin ? (
                <Button icon={Plus} onClick={openMint} disabled={stats.paused}>
                  List the first item
                </Button>
              ) : catalogGear.length === 0 ? null : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQ("");
                    setCat("All");
                    setOnlyAvailable(false);
                  }}
                >
                  Clear filters
                </Button>
              )
            }
          >
            {catalogGear.length === 0 ? "Mint an NFT for your equipment and start earning." : "Try a different search or category."}
          </EmptyState>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((g) => (
              <GearCard key={g.id} gear={g} now={now} />
            ))}
          </div>
        )}
      </section>

      <MintGearModal open={minting} onClose={() => setMinting(false)} onMinted={(id) => navigate(`/gear/${id}`)} />
    </div>
  );
}
