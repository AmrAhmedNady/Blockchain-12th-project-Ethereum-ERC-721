import { parseMetadata } from "./metadata.js";
import { INSPECTION_PERIOD, GRACE_PERIOD } from "./config.js";
import { sameAddr } from "./format.js";

export const RentalStatus = { None: 0, Active: 1, Returned: 2, Claimed: 3, Disputed: 4 };

export const PHASES = {
  available: { label: "Available", tone: "emerald" },
  rented: { label: "Rented", tone: "amber" },
  overdue: { label: "Overdue", tone: "rose" },
  returned: { label: "Awaiting inspection", tone: "sky" },
  claimed: { label: "Damage claimed", tone: "orange" },
  disputed: { label: "In dispute", tone: "fuchsia" },
  unlisted: { label: "Unlisted", tone: "zinc" },
  blocked: { label: "Blocked", tone: "red" },
};

export function normalizeGear(v) {
  const r = v.rental;
  const meta = parseMetadata(v.tokenURI);
  return {
    id: Number(v.tokenId),
    owner: v.owner,
    tokenURI: v.tokenURI,
    description: meta?.description || "",
    image: meta?.image || null,
    name: v.gear.name,
    category: v.gear.category,
    dailyRate: v.gear.dailyRate,
    deposit: v.gear.deposit,
    maxDays: Number(v.gear.maxDays),
    listed: v.gear.listed,
    blocked: v.gear.blocked,
    timesRented: Number(v.gear.timesRented),
    currentUser: v.currentUser,
    userExpires: Number(v.userExpires),
    rental: {
      renter: r.renter,
      startedAt: Number(r.startedAt),
      endsAt: Number(r.endsAt),
      returnedAt: Number(r.returnedAt),
      claimedAt: Number(r.claimedAt),
      feeBps: Number(r.feeBps),
      rentPaid: r.rentPaid,
      deposit: r.deposit,
      lateFee: r.lateFee,
      claimAmount: r.claimAmount,
      status: Number(r.status),
    },
  };
}

export function gearPhase(g, now) {
  switch (g.rental.status) {
    case RentalStatus.Active:
      return now > g.rental.endsAt ? "overdue" : "rented";
    case RentalStatus.Returned:
      return "returned";
    case RentalStatus.Claimed:
      return "claimed";
    case RentalStatus.Disputed:
      return "disputed";
    default:
      if (g.blocked) return "blocked";
      if (!g.listed) return "unlisted";
      return "available";
  }
}

export function isRentable(g) {
  return g.rental.status === RentalStatus.None && g.listed && !g.blocked;
}

/**
 * Late fee the contract would charge if returned at `now` (mirrors _lateFee).
 */
export function estimateLateFee(g, now) {
  if (g.rental.status !== RentalStatus.Active) return g.rental.lateFee;
  if (now <= g.rental.endsAt) return 0n;
  const lateDays = BigInt(Math.ceil((now - g.rental.endsAt) / 86400));
  const fee = lateDays * g.dailyRate;
  return fee > g.rental.deposit ? g.rental.deposit : fee;
}

export function deadlines(g) {
  const r = g.rental;
  return {
    inspectionEnds: r.returnedAt ? r.returnedAt + INSPECTION_PERIOD : 0,
    responseEnds: r.claimedAt ? r.claimedAt + INSPECTION_PERIOD : 0,
    defaultAt: r.endsAt ? r.endsAt + GRACE_PERIOD : 0,
  };
}

/**
 * Actions the connected account can take on a gear item right now.
 */
export function availableActions(g, account, isAdmin, now) {
  const isOwner = sameAddr(g.owner, account);
  const isRenter = sameAddr(g.rental.renter, account);
  const s = g.rental.status;
  const d = deadlines(g);
  return {
    isAdmin,
    isOwner,
    isRenter,
    canRent: Boolean(account) && !isAdmin && !isOwner && isRentable(g),
    canReturn: isRenter && s === RentalStatus.Active,
    canInspect: isOwner && s === RentalStatus.Returned && now <= d.inspectionEnds,
    canRespond: isRenter && s === RentalStatus.Claimed,
    canDispute: isRenter && s === RentalStatus.Claimed && now <= d.responseEnds,
    canClaimDefault: isOwner && s === RentalStatus.Active && now > d.defaultAt,
    canFinalize:
      Boolean(account) &&
      ((s === RentalStatus.Returned && now > d.inspectionEnds) ||
        (s === RentalStatus.Claimed && now > d.responseEnds)),
    canResolve: isAdmin && s === RentalStatus.Disputed,
    canEdit: isOwner && s === RentalStatus.None,
  };
}
