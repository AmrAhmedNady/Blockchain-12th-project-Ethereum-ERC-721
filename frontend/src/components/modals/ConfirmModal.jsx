import React from "react";
import Modal from "../ui/Modal.jsx";
import Button from "../ui/Button.jsx";
import { useTx } from "../../context/TxContext.jsx";

export default function ConfirmModal({ open, onClose, title, children, confirmLabel = "Confirm", variant = "danger", onConfirm }) {
  const { busy } = useTx();
  const confirm = async () => {
    const ok = await onConfirm();
    if (ok !== false) onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      locked={Boolean(busy)}
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button variant={variant} onClick={confirm} loading={Boolean(busy)} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-zinc-300">{children}</div>
    </Modal>
  );
}
