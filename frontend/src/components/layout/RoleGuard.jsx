import React from "react";
import { useNavigate } from "react-router-dom";
import { Gavel } from "lucide-react";
import Button from "../ui/Button.jsx";
import { EmptyState } from "../ui/misc.jsx";
import { useMarket } from "../../context/MarketContext.jsx";
import { useWallet } from "../../context/WalletContext.jsx";

/**
 * Blocks marketplace-user pages for the platform admin (mirrors the on-chain notAdmin rule).
 */
export function UserOnly({ children }) {
  const { isAdmin } = useMarket();
  const { connect } = useWallet();
  const navigate = useNavigate();
  if (!isAdmin) return children;
  return (
    <EmptyState
      icon={Gavel}
      title="Not available for the admin account"
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => navigate("/admin")}>Open admin console</Button>
          <Button variant="secondary" onClick={() => connect(true)}>
            Switch account
          </Button>
        </div>
      }
    >
      The admin is the neutral arbiter of disputes, so the contract does not let it list, rent or own gear. Use a regular account
      (for example Alice, Bob or Carol) for marketplace actions.
    </EmptyState>
  );
}
