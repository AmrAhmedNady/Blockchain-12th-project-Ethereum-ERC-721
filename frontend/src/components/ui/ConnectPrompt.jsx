import React from "react";
import { Wallet } from "lucide-react";
import Button from "./Button.jsx";
import { EmptyState } from "./misc.jsx";
import { useWallet } from "../../context/WalletContext.jsx";

export default function ConnectPrompt({ title, children }) {
  const { connect, connecting, hasWallet } = useWallet();
  return (
    <EmptyState
      icon={Wallet}
      title={title}
      action={
        <Button icon={Wallet} onClick={() => connect()} loading={connecting}>
          {hasWallet ? "Connect wallet" : "Install MetaMask"}
        </Button>
      }
    >
      {children}
    </EmptyState>
  );
}
