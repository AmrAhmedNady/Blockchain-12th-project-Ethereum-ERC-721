import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Field, EthInput, Toggle } from "../ui/Field.jsx";
import { parseEthInput } from "../../lib/format.js";
import { useTx } from "../../context/TxContext.jsx";

export default function EditListingModal({ gear, open, onClose }) {
  const { run, busy } = useTx();
  const [rate, setRate] = useState("");
  const [deposit, setDeposit] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [listed, setListed] = useState(true);

  useEffect(() => {
    if (open && gear) {
      setRate(ethers.formatEther(gear.dailyRate));
      setDeposit(ethers.formatEther(gear.deposit));
      setMaxDays(String(gear.maxDays));
      setListed(gear.listed);
    }
  }, [open, gear]);

  if (!gear) return null;
  const r = parseEthInput(rate);
  const d = parseEthInput(deposit);
  const m = Number(maxDays);
  const errors = {
    rate: !r || r <= 0n ? "Must be greater than 0." : null,
    deposit: d === null ? "Enter a valid amount." : null,
    maxDays: !Number.isInteger(m) || m < 1 || m > 90 ? "Between 1 and 90." : null,
  };
  const valid = !errors.rate && !errors.deposit && !errors.maxDays;

  const save = async () => {
    const ok = await run(`Update ${gear.name}`, (c) => c.updateListing(gear.id, r, d, m, listed));
    if (ok) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={Boolean(busy)}
      title="Edit listing"
      subtitle={gear.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!valid} loading={Boolean(busy)}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Daily rate" error={errors.rate}>
            <EthInput value={rate} onChange={setRate} />
          </Field>
          <Field label="Security deposit" error={errors.deposit}>
            <EthInput value={deposit} onChange={setDeposit} />
          </Field>
        </div>
        <Field label="Max rental length (days)" error={errors.maxDays}>
          <input type="number" min={1} max={90} className="input font-mono" value={maxDays} onChange={(e) => setMaxDays(e.target.value)} />
        </Field>
        <Toggle
          checked={listed}
          onChange={setListed}
          label="Available for rent"
          description="Turn off to hide the item from renters without burning the NFT."
        />
      </div>
    </Modal>
  );
}
