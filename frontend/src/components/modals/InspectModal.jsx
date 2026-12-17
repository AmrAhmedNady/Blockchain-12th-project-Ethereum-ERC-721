import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { CircleCheck, TriangleExclamationPoint } from "lucide-react";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Field, EthInput } from "../ui/Field.jsx";
import { formatEth, parseEthInput } from "../../lib/format.js";
import { useTx } from "../../context/TxContext.jsx";

export default function InspectModal({ gear, open, onClose }) {
  const { run, busy } = useTx();
  const [mode, setMode] = useState("ok");
  const [amount, setAmount] = useState("");

  useEffect(() => {
    if (open) {
      setMode("ok");
      setAmount("");
    }
  }, [open]);

  if (!gear) return null;
  const r = gear.rental;
  const maxClaim = r.deposit - r.lateFee;
  const claim = mode === "ok" ? 0n : parseEthInput(amount);
  const claimError =
    mode === "damage" && (claim === null || claim <= 0n)
      ? "Enter the amount to claim."
      : mode === "damage" && claim > maxClaim
      ? `Max ${formatEth(maxClaim)} ETH (deposit minus late fee).`
      : null;
  const refund = r.deposit - r.lateFee - (claim || 0n);

  const submit = async () => {
    const ok = await run(mode === "ok" ? "Release deposit" : "File damage claim", (c) => c.confirmReturn(gear.id, claim));
    if (ok) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={Boolean(busy)}
      title="Inspect returned gear"
      subtitle={gear.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button
            variant={mode === "ok" ? "success" : "warning"}
            onClick={submit}
            disabled={Boolean(claimError)}
            loading={Boolean(busy)}
          >
            {mode === "ok" ? "Confirm & release deposit" : "File claim"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {[
          ["ok", CircleCheck, "Everything is fine", "Settle now. The renter gets their deposit back (minus any late fee).", "emerald", false],
          [
            "damage",
            TriangleExclamationPoint,
            "Something is damaged or missing",
            maxClaim === 0n
              ? "No deposit left to claim (covered by late fee or 0 ETH deposit)."
              : "Claim part of the deposit. The renter can accept or dispute it with the admin.",
            "amber",
            maxClaim === 0n,
          ],
        ].map(([k, Icon, title, desc, tone, disabled]) => (
          <button
            key={k}
            type="button"
            disabled={disabled}
            onClick={() => setMode(k)}
            className={`flex w-full gap-3 rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
              mode === k
                ? tone === "emerald"
                  ? "border-emerald-400/50 bg-emerald-400/[0.06]"
                  : "border-amber-400/50 bg-amber-400/[0.06]"
                : "border-white/10 hover:border-white/20"
            }`}
          >
            <Icon className={`mt-0.5 size-5 ${tone === "emerald" ? "text-emerald-300" : "text-amber-300"}`} />
            <span>
              <span className="block text-sm font-semibold text-white">{title}</span>
              <span className="mt-0.5 block text-xs text-zinc-400">{desc}</span>
            </span>
          </button>
        ))}

        {mode === "damage" && (
          <Field label="Claim amount" error={claimError} hint={`Up to ${formatEth(maxClaim)} ETH`}>
            <div className="flex gap-2">
              <EthInput value={amount} onChange={setAmount} />
              <Button variant="secondary" onClick={() => setAmount(ethers.formatEther(maxClaim))}>
                Max
              </Button>
            </div>
          </Field>
        )}

        <dl className="mt-2 space-y-1.5 rounded-xl bg-black/25 p-4 text-sm">
          <Row k="Deposit held" v={`${formatEth(r.deposit)} ETH`} />
          <Row k="Automatic late fee" v={`− ${formatEth(r.lateFee)} ETH`} muted={r.lateFee === 0n} />
          {mode === "damage" && <Row k="Your damage claim" v={`− ${claim ? formatEth(claim) : "0"} ETH`} />}
          <div className="my-2 border-t border-white/10" />
          <Row k="Renter refund" v={`${formatEth(refund >= 0n ? refund : 0n)} ETH`} strong />
        </dl>
      </div>
    </Modal>
  );
}

function Row({ k, v, strong, muted }) {
  return (
    <div className={`flex justify-between ${muted ? "text-zinc-500" : ""}`}>
      <dt className="text-zinc-400">{k}</dt>
      <dd className={`font-mono ${strong ? "font-bold text-white" : ""}`}>{v}</dd>
    </div>
  );
}
