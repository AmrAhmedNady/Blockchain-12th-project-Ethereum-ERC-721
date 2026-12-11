import React from "react";
import { Camera, Plane, Mic, Lightbulb, Activity, Cpu, Glasses, Printer, Hammer, Package } from "lucide-react";
import { resolveImage } from "../../lib/metadata.js";

const ICONS = {
  Camera,
  Drone: Plane,
  Audio: Mic,
  Lighting: Lightbulb,
  Electronics: Activity,
  Compute: Cpu,
  "VR / AR": Glasses,
  Fabrication: Printer,
  Tools: Hammer,
};

export function CategoryIcon({ category, className = "size-4" }) {
  const Icon = ICONS[category] || Package;
  return <Icon className={className} />;
}

function hueFor(id, category) {
  let h = 0;
  const s = `${category}:${id}`;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

/**
 * Deterministic generative cover art for a gear NFT (used when metadata has no image).
 */
export default function GearArt({ gear, className = "", large = false }) {
  const img = resolveImage(gear.image);
  if (img) {
    return (
      <div className={`relative overflow-hidden bg-ink-800 ${className}`}>
        <img src={img} alt={gear.name} className="size-full object-cover" loading="lazy" />
      </div>
    );
  }

  const h = hueFor(gear.id, gear.category);
  const h2 = (h + 55) % 360;
  const Icon = ICONS[gear.category] || Package;

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{
        background: `radial-gradient(120% 90% at 15% 10%, hsl(${h} 80% 55% / .55), transparent 55%),
                     radial-gradient(90% 80% at 90% 100%, hsl(${h2} 85% 55% / .45), transparent 60%),
                     linear-gradient(160deg, hsl(${h} 35% 14%), hsl(${h2} 40% 9%))`,
      }}
    >
      <svg className="absolute inset-0 size-full opacity-[0.18]" aria-hidden="true">
        <defs>
          <pattern id={`grid-${gear.id}`} width="22" height="22" patternUnits="userSpaceOnUse">
            <path d="M22 0H0V22" fill="none" stroke="white" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${gear.id})`} />
      </svg>
      <div
        className="absolute -right-10 -top-10 rounded-full border border-white/20"
        style={{ width: large ? 260 : 150, height: large ? 260 : 150 }}
      />
      <div
        className="absolute -right-4 -top-4 rounded-full border border-white/10"
        style={{ width: large ? 190 : 100, height: large ? 190 : 100 }}
      />
      <div className="absolute inset-0 grid place-items-center">
        <div
          className={`grid place-items-center rounded-3xl border border-white/20 bg-white/10 shadow-2xl shadow-black/30 backdrop-blur-md ${
            large ? "size-36" : "size-20"
          }`}
        >
          <Icon className={`${large ? "size-16" : "size-9"} text-white drop-shadow`} strokeWidth={1.5} />
        </div>
      </div>
      <div className="absolute bottom-3 left-3 font-mono text-[11px] font-semibold tracking-wider text-white/70">
        GEAR #{String(gear.id).padStart(3, "0")}
      </div>
    </div>
  );
}
