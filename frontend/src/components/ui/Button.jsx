import React from "react";
import { LoaderCircle } from "lucide-react";

const VARIANTS = {
  primary:
    "bg-gradient-to-r from-violet-500 to-cyan-500 text-white shadow-lg shadow-violet-500/20 hover:brightness-110 active:brightness-95",
  secondary: "border border-white/10 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.08] hover:border-white/20",
  ghost: "text-zinc-300 hover:bg-white/[0.06] hover:text-white",
  danger: "bg-rose-500/90 text-white hover:bg-rose-500 shadow-lg shadow-rose-500/20",
  success: "bg-emerald-500/90 text-white hover:bg-emerald-500 shadow-lg shadow-emerald-500/20",
  warning: "bg-amber-500/90 text-ink-950 hover:bg-amber-400",
};

const SIZES = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-xl",
};

export default function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon: Icon,
  className = "",
  children,
  disabled,
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition disabled:pointer-events-none disabled:opacity-45 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" /> : null}
      {children}
    </button>
  );
}
