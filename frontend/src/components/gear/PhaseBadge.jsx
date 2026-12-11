import React from "react";
import Badge from "../ui/Badge.jsx";
import { PHASES } from "../../lib/gear.js";

export default function PhaseBadge({ phase, className = "" }) {
  const p = PHASES[phase] || PHASES.unlisted;
  return (
    <Badge tone={p.tone} dot className={className}>
      {p.label}
    </Badge>
  );
}
