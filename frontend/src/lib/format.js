import { ethers } from "ethers";

export const ZERO = ethers.ZeroAddress;

export function sameAddr(a, b) {
  return Boolean(a && b) && a.toLowerCase() === b.toLowerCase();
}

export function shortAddr(addr) {
  if (!addr || addr === ZERO) return "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function formatEth(wei, maxDecimals = 4) {
  if (wei === undefined || wei === null) return "—";
  const n = Number(ethers.formatEther(wei));
  if (n === 0) return "0";
  if (n < 10 ** -maxDecimals) return `<${10 ** -maxDecimals}`;
  return n.toLocaleString("en-US", { maximumFractionDigits: maxDecimals });
}

export function parseEthInput(value) {
  const v = String(value ?? "").trim();
  if (!v) return null;
  try {
    const wei = ethers.parseEther(v);
    return wei >= 0n ? wei : null;
  } catch {
    return null;
  }
}

export function padId(id) {
  return `#${String(id).padStart(3, "0")}`;
}

export function formatDateTime(ts) {
  if (!ts) return "—";
  return new Date(Number(ts) * 1000).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${Math.max(1, m)}m`;
}

export function timeAgo(ts, now) {
  if (!ts) return "";
  const diff = now - Number(ts);
  if (diff < 60) return "just now";
  return `${formatDuration(diff)} ago`;
}

export function bpsToPercent(bps) {
  return `${(Number(bps) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
}
