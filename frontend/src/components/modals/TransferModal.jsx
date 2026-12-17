import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { Send } from "lucide-react";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { Field } from "../ui/Field.jsx";
import { sameAddr, ZERO } from "../../lib/format.js";
import { CONTRACT_ADDRESS } from "../../lib/config.js";
import { useTx } from "../../context/TxContext.jsx";
import { useMarket } from "../../context/MarketContext.jsx";

export default function TransferModal({ gear, open, onClose }) {
  const { run, busy } = useTx();
  const { stats } = useMarket();
  const [to, setTo] = useState("");

  useEffect(() => {
    if (open) setTo("");
  }, [open]);

  if (!gear) return null;
  const clean = to.trim();
  const error = !clean
    ? null
    : !ethers.isAddress(clean)
    ? "Not a valid Ethereum address."
    : sameAddr(clean, ZERO)
    ? "Cannot transfer to the zero address. Use Burn to retire gear."
    : sameAddr(clean, gear.owner)
    ? "That's already the owner."
    : sameAddr(clean, CONTRACT_ADDRESS)
    ? "Don't send NFTs to the marketplace contract."
    : sameAddr(clean, stats.admin)
    ? "Admin cannot own gear (separation of duties)."
    : null;

  const submit = async () => {
    const ok = await run(`Transfer ${gear.name}`, async (c) => {
      const from = await c.runner.getAddress();
      return c["safeTransferFrom(address,address,uint256)"](from, clean, gear.id);
    });
    if (ok) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={Boolean(busy)}
      size="sm"
      title="Transfer ownership"
      subtitle="Sell or gift this gear NFT. The new owner receives all future rental income."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button icon={Send} onClick={submit} disabled={!clean || Boolean(error)} loading={Boolean(busy)}>
            Transfer NFT
          </Button>
        </>
      }
    >
      <Field label="Recipient address" error={error}>
        <input className="input font-mono text-xs" placeholder="0x…" value={to} onChange={(e) => setTo(e.target.value)} />
      </Field>
    </Modal>
  );
}
