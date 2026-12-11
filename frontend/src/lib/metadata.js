const PREFIX = "data:application/json;base64,";

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * ERC-721 metadata JSON stored fully on-chain as a data URI.
 */
export function buildMetadataURI({ name, category, description, image }) {
  const json = {
    name,
    description: description || "",
    attributes: [{ trait_type: "Category", value: category }],
  };
  if (image) json.image = image;
  return PREFIX + toBase64(JSON.stringify(json));
}

export function parseMetadata(uri) {
  if (!uri) return null;
  if (uri.startsWith(PREFIX)) {
    try {
      return JSON.parse(fromBase64(uri.slice(PREFIX.length)));
    } catch {
      return null;
    }
  }
  return null;
}

export function resolveImage(url) {
  if (!url) return null;
  if (url.startsWith("ipfs://")) return `https://ipfs.io/ipfs/${url.slice(7)}`;
  if (/^https?:\/\//i.test(url) || url.startsWith("data:image/")) return url;
  return null;
}

export function describeURI(uri) {
  if (!uri) return "—";
  if (uri.startsWith(PREFIX)) return "On-chain JSON (data URI)";
  return uri;
}
