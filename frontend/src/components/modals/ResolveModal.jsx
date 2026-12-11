import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { Gavel } from "lucide-react";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Address } from "../ui/misc.jsx";
import { formatEth } from "../../lib/format.js";
import { useTx } from "../../context/TxContext.jsx";

export default function ResolveModal({ gear, open, onClose }) {
  const { run, busy } = useTx();
  const [pct, setPct] = useState(50);

  useEffect(() => {
    if (open) setPct(50);
  }, [open]);

  if (!gear) return null;
  const r = gear.rental;
  const award = (r.claimAmount * BigInt(pct)) / 100n;
  const refund = r.deposit - r.lateFee - award;

  const submit = async () => {
    const ok = await run(`Resolve dispute #${gear.id}`, (c) => c.resolveDispute(gear.id, award));
    if (ok) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={Boolean(busy)}
      title="Resolve dispute"
      subtitle={gear.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button icon={Gavel} onClick={submit} loading={Boolean(busy)}>
            Award {formatEth(award)} ETH to owner
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl bg-black/25 p-3">
            <p className="text-xs text-zinc-500">Owner (claimant)</p>
            <Address address={gear.owner} />
          </div>
          <div className="rounded-xl bg-black/25 p-3">
            <p className="text-xs text-zinc-500">Renter (disputing)</p>
            <Address address={r.renter} />
          </div>
        </div>

        <div>
          <div className="mb-2 flex justify-between text-sm">
            <span className="text-zinc-400">Share of the claim awarded to the owner</span>
            <span className="font-mono font-bold text-white">{pct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={pct}
            onChange={(e) => setPct(Number(e.target.value))}
            className="w-full accent-violet-500"
            aria-label="Award percentage"
          />
          <div className="mt-1 flex justify-between text-[11px] text-zinc-500">
            <span>Renter wins</span>
            <span>Split</span>
            <span>Owner wins</span>
          </div>
        </div>

        <dl className="space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-zinc-400">Claimed by owner</dt>
            <dd className="font-mono">{formatEth(r.claimAmount)} ETH</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-400">Late fee (automatic)</dt>
            <dd className="font-mono">{formatEth(r.lateFee)} ETH</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-400">Awarded to owner</dt>
            <dd className="font-mono text-amber-200">{ethers.formatEther(award)} ETH</dd>
          </div>
          <div className="flex justify-between border-t border-white/10 pt-2">
            <dt className="text-zinc-300">Renter refund</dt>
            <dd className="font-mono font-bold text-emerald-300">{formatEth(refund)} ETH</dd>
          </div>
        </dl>
      </div>
    </Modal>
  );
}
