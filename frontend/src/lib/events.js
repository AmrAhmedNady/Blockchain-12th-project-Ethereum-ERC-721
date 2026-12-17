import { ZERO, formatEth, shortAddr } from "./format.js";

const n = (v) => Number(v);

/**
 * Turns a parsed contract log into a feed entry, or null for logs that only
 * duplicate a domain event (UpdateUser, MetadataUpdate, mint/burn Transfer).
 */
export function describeEvent(parsed, log) {
  const a = parsed.args;
  const base = {
    id: `${log.transactionHash}-${log.index}`,
    txHash: log.transactionHash,
    blockNumber: log.blockNumber,
    name: parsed.name,
    tokenId: null,
    actors: [],
  };

  switch (parsed.name) {
    case "GearMinted":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.owner],
        kind: "mint",
        title: "Listed new gear",
        detail: `${shortAddr(a.owner)} minted "${a.name}" at ${formatEth(a.dailyRate)} ETH/day`,
      };
    case "ListingUpdated":
      return {
        ...base,
        tokenId: n(a.tokenId),
        kind: "update",
        title: a.listed ? "Listing updated" : "Listing paused",
        detail: `${formatEth(a.dailyRate)} ETH/day · ${formatEth(a.deposit)} ETH deposit · max ${n(a.maxDays)}d`,
      };
    case "GearRented":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.renter, a.owner],
        kind: "rent",
        title: "Rented",
        detail: `${shortAddr(a.renter)} rented for ${n(a.numDays)}d · ${formatEth(a.rentPaid + a.deposit)} ETH escrowed`,
      };
    case "GearReturned":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.renter],
        kind: "return",
        title: "Returned",
        detail:
          a.lateFee > 0n
            ? `${shortAddr(a.renter)} returned late · ${formatEth(a.lateFee)} ETH late fee`
            : `${shortAddr(a.renter)} returned on time`,
      };
    case "DamageClaimed":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.owner],
        kind: "claim",
        title: "Damage claimed",
        detail: `Owner claimed ${formatEth(a.amount)} ETH from the deposit`,
      };
    case "ClaimDisputed":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.renter],
        kind: "dispute",
        title: "Claim disputed",
        detail: `${shortAddr(a.renter)} escalated to the platform admin`,
      };
    case "DisputeResolved":
      return {
        ...base,
        tokenId: n(a.tokenId),
        kind: "resolve",
        title: "Dispute resolved",
        detail: `Admin awarded ${formatEth(a.awardedToOwner)} ETH to the owner`,
      };
    case "RentalSettled":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.owner, a.renter],
        kind: "settle",
        title: "Rental settled",
        detail: `Owner +${formatEth(a.toOwner)} · renter refund ${formatEth(a.toRenter)} · fee ${formatEth(a.platformFee)} ETH`,
      };
    case "RentalDefaulted":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.owner, a.renter],
        kind: "default",
        title: "Renter defaulted",
        detail: `${shortAddr(a.renter)} never returned it · owner kept ${formatEth(a.toOwner)} ETH`,
      };
    case "GearBlocked":
      return {
        ...base,
        tokenId: n(a.tokenId),
        kind: "admin",
        title: a.blocked ? "Blocked by admin" : "Unblocked by admin",
        detail: a.blocked ? "Listing hidden from renters" : "Listing restored",
      };
    case "GearBurned":
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.owner],
        kind: "burn",
        title: "Gear retired",
        detail: `${shortAddr(a.owner)} burned the NFT`,
      };
    case "Transfer":
      if (a.from === ZERO || a.to === ZERO) return null;
      return {
        ...base,
        tokenId: n(a.tokenId),
        actors: [a.from, a.to],
        kind: "transfer",
        title: "Ownership transferred",
        detail: `${shortAddr(a.from)} → ${shortAddr(a.to)}`,
      };
    case "Withdrawn":
      return {
        ...base,
        actors: [a.account],
        kind: "withdraw",
        title: "Withdrawal",
        detail: `${shortAddr(a.account)} withdrew ${formatEth(a.amount)} ETH`,
      };
    case "PlatformFeeUpdated":
      return {
        ...base,
        kind: "admin",
        title: "Platform fee changed",
        detail: `${n(a.oldBps) / 100}% → ${n(a.newBps) / 100}%`,
      };
    case "FeesWithdrawn":
      return {
        ...base,
        kind: "admin",
        title: "Fees withdrawn",
        detail: `${formatEth(a.amount)} ETH to ${shortAddr(a.to)}`,
      };
    case "Paused":
      return { ...base, kind: "admin", title: "Marketplace paused", detail: "New rentals and listings disabled" };
    case "Unpaused":
      return { ...base, kind: "admin", title: "Marketplace resumed", detail: "Rentals and listings enabled" };
    default:
      return null;
  }
}

export const EVENT_KINDS = {
  mint: { label: "Listings", tone: "violet" },
  update: { label: "Listings", tone: "violet" },
  rent: { label: "Rentals", tone: "amber" },
  return: { label: "Returns", tone: "sky" },
  claim: { label: "Claims", tone: "orange" },
  dispute: { label: "Claims", tone: "fuchsia" },
  resolve: { label: "Claims", tone: "fuchsia" },
  settle: { label: "Payments", tone: "emerald" },
  withdraw: { label: "Payments", tone: "emerald" },
  default: { label: "Rentals", tone: "rose" },
  burn: { label: "Listings", tone: "zinc" },
  transfer: { label: "Listings", tone: "cyan" },
  admin: { label: "Admin", tone: "zinc" },
};

export const EVENT_DOT = {
  violet: "bg-violet-400",
  amber: "bg-amber-400",
  sky: "bg-sky-400",
  orange: "bg-orange-400",
  fuchsia: "bg-fuchsia-400",
  emerald: "bg-emerald-400",
  rose: "bg-rose-400",
  cyan: "bg-cyan-400",
  zinc: "bg-zinc-400",
};
