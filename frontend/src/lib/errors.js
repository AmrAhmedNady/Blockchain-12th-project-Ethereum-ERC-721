const CUSTOM_ERRORS = {
  OwnableUnauthorizedAccount: "Only the platform admin can do this.",
  EnforcedPause: "The marketplace is paused by the admin. New rentals and listings are disabled.",
  ExpectedPause: "The marketplace is not paused.",
  ERC721NonexistentToken: "This gear NFT does not exist (it may have been burned).",
  ERC721InvalidReceiver: "That address cannot receive ERC-721 tokens.",
  ERC721IncorrectOwner: "You are not the owner of this NFT.",
  ERC721InsufficientApproval: "You are not allowed to move this NFT.",
  ERC721InvalidReceiverAddress: "Invalid recipient address.",
  ReentrancyGuardReentrantCall: "Re-entrant call blocked.",
};

function matchReason(text) {
  const patterns = [
    /reverted with reason string '([^']+)'/i,
    /execution reverted: "?([^"\n]+)"?/i,
    /reason="([^"]+)"/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return null;
}

export function parseError(err) {
  if (!err) return "Something went wrong.";
  if (err.code === "ACTION_REJECTED" || err.code === 4001 || err.info?.error?.code === 4001) {
    return "You rejected the request in your wallet.";
  }
  if (err.revert?.name && CUSTOM_ERRORS[err.revert.name]) return CUSTOM_ERRORS[err.revert.name];
  if (err.revert?.name === "Error" && err.revert.args?.[0]) return err.revert.args[0];
  if (err.reason && typeof err.reason === "string") return err.reason;

  const text = String(
    err.info?.error?.data?.message ||
      err.info?.error?.message ||
      err.error?.message ||
      err.shortMessage ||
      err.message ||
      err
  );
  const lower = text.toLowerCase();
  if (lower.includes("insufficient funds") || lower.includes("doesn't have enough funds")) return "Your wallet doesn't have enough ETH for this transaction and gas.";
  if (lower.includes("user rejected") || lower.includes("user denied")) return "You rejected the request in your wallet.";
  if (lower.includes("nonce")) {
    return "MetaMask still remembers transactions from an older chain (the Hardhat node was restarted). Fix: MetaMask → Settings → Advanced → Clear activity tab data, then try again.";
  }
  if (lower.includes("failed to fetch") || lower.includes("could not detect network")) {
    return "Cannot reach the blockchain RPC node. Is it running?";
  }
  for (const name of Object.keys(CUSTOM_ERRORS)) {
    if (text.includes(name)) return CUSTOM_ERRORS[name];
  }
  return matchReason(text) || text.split("\n")[0].slice(0, 220);
}
