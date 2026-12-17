import React, { useMemo, useState } from "react";
import { ethers } from "ethers";
import { Sparkles } from "lucide-react";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Field, EthInput } from "../ui/Field.jsx";
import GearArt from "../gear/GearArt.jsx";
import { ABI, CATEGORIES } from "../../lib/config.js";
import { buildMetadataURI, resolveImage } from "../../lib/metadata.js";
import { formatEth, parseEthInput } from "../../lib/format.js";
import { useTx } from "../../context/TxContext.jsx";
import { useMarket } from "../../context/MarketContext.jsx";

const EMPTY = { name: "", category: "Camera", description: "", image: "", rate: "0.005", deposit: "0.05", maxDays: "14" };
const iface = new ethers.Interface(ABI);

function mintedIdFromReceipt(receipt, fallback) {
  for (const log of receipt?.logs || []) {
    try {
      const parsed = iface.parseLog(log);
      if (parsed?.name === "GearMinted") return Number(parsed.args.tokenId);
    } catch {
      // ignore unrelated logs
    }
  }
  return fallback;
}

export default function MintGearModal({ open, onClose, onMinted }) {
  const { run, busy } = useTx();
  const { stats } = useMarket();
  const [f, setF] = useState(EMPTY);
  const [touched, setTouched] = useState(false);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: typeof v === "string" ? v : v.target.value }));

  const rate = parseEthInput(f.rate);
  const deposit = parseEthInput(f.deposit);
  const maxDays = Number(f.maxDays);
  const nameBytes = new TextEncoder().encode(f.name.trim()).length;

  const errors = useMemo(() => {
    const e = {};
    if (nameBytes === 0) e.name = "Give your gear a name.";
    else if (nameBytes > 64) e.name = "Name is too long (max 64 bytes).";
    if (!rate || rate <= 0n) e.rate = "Daily rate must be greater than 0.";
    if (deposit === null) e.deposit = "Enter a valid deposit (0 allowed).";
    if (!Number.isInteger(maxDays) || maxDays < 1 || maxDays > 90) e.maxDays = "Between 1 and 90 days.";
    if (f.description.length > 280) e.description = "Keep it under 280 characters.";
    if (f.image.trim() && !resolveImage(f.image.trim())) e.image = "Use an https:// or ipfs:// URL.";
    return e;
  }, [nameBytes, rate, deposit, maxDays, f.description, f.image]);
  const valid = Object.keys(errors).length === 0;

  const close = () => {
    if (busy) return;
    setF(EMPTY);
    setTouched(false);
    onClose();
  };

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    const name = f.name.trim();
    const uri = buildMetadataURI({
      name,
      category: f.category,
      description: f.description.trim(),
      image: f.image.trim() || undefined,
    });
    const receipt = await run(`List "${name}"`, (c) => c.mintGear(name, f.category, uri, rate, deposit, maxDays));
    if (receipt) {
      const newId = mintedIdFromReceipt(receipt, stats.totalMinted + 1);
      setF(EMPTY);
      setTouched(false);
      onClose();
      onMinted?.(newId);
    }
  };

  const preview = {
    id: stats.totalMinted + 1,
    name: f.name || "Your gear",
    category: f.category,
    image: f.image.trim() || null,
  };
  const err = (k) => (touched ? errors[k] : undefined);

  return (
    <Modal
      open={open}
      onClose={close}
      locked={Boolean(busy)}
      size="lg"
      title="List new gear"
      subtitle="Mints an ERC-721 NFT to your wallet. Metadata is stored fully on-chain."
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button type="submit" form="mint-form" icon={Sparkles} loading={Boolean(busy)}>
            Mint & list
          </Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[1fr_220px]">
        <form id="mint-form" onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Name" htmlFor="m-name" error={err("name")}>
            <input id="m-name" className="input" value={f.name} onChange={set("name")} placeholder="e.g. Sony A7 IV camera kit" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="m-cat">
              <select id="m-cat" className="input" value={f.category} onChange={set("category")}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Max rental length (days)" htmlFor="m-days" error={err("maxDays")}>
              <input id="m-days" type="number" min={1} max={90} className="input font-mono" value={f.maxDays} onChange={set("maxDays")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Daily rate" htmlFor="m-rate" error={err("rate")}>
              <EthInput id="m-rate" value={f.rate} onChange={set("rate")} />
            </Field>
            <Field label="Security deposit" htmlFor="m-dep" error={err("deposit")} hint="Refunded to the renter on a clean return.">
              <EthInput id="m-dep" value={f.deposit} onChange={set("deposit")} />
            </Field>
          </div>
          <Field label="Description" htmlFor="m-desc" error={err("description")} hint={`${f.description.length}/280`}>
            <textarea
              id="m-desc"
              rows={3}
              className="input resize-none"
              value={f.description}
              onChange={set("description")}
              placeholder="What's included, condition, pickup notes…"
            />
          </Field>
          <Field label="Image URL (optional)" htmlFor="m-img" error={err("image")} hint="https:// or ipfs:// link. Leave empty for generated art.">
            <input id="m-img" className="input font-mono text-xs" value={f.image} onChange={set("image")} placeholder="ipfs://…" />
          </Field>
        </form>

        <div className="hidden md:block">
          <p className="label">Preview</p>
          <div className="card overflow-hidden">
            <GearArt gear={preview} className="aspect-square w-full" />
            <div className="p-3">
              <p className="line-clamp-1 text-sm font-semibold text-white">{preview.name}</p>
              <p className="mt-1 text-xs text-zinc-400">
                {rate ? formatEth(rate) : "—"} ETH/day · {deposit !== null ? formatEth(deposit) : "—"} deposit
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-zinc-500">
            Renters pay rent + deposit into escrow. You receive the rent minus the {stats.feeBps / 100}% platform fee when the
            rental settles.
          </p>
        </div>
      </div>
    </Modal>
  );
}
