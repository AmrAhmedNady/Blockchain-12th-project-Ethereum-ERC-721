import React from "react";
import { useNavigate } from "react-router-dom";
import { Compass } from "lucide-react";
import Button from "../components/ui/Button.jsx";
import { EmptyState } from "../components/ui/misc.jsx";

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <EmptyState icon={Compass} title="Page not found" action={<Button onClick={() => navigate("/")}>Back to marketplace</Button>}>
      The page you're looking for doesn't exist.
    </EmptyState>
  );
}
