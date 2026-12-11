import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CircleCheck, CircleExclamationPoint, ExternalLink, LoaderCircle, X, Info } from "lucide-react";
import { txUrl } from "../lib/config.js";
import { shortAddr } from "../lib/format.js";

const ToastContext = createContext(null);

const STYLES = {
  pending: { icon: LoaderCircle, ring: "border-violet-400/30", iconCls: "text-violet-300 animate-spin" },
  success: { icon: CircleCheck, ring: "border-emerald-400/30", iconCls: "text-emerald-300" },
  error: { icon: CircleExclamationPoint, ring: "border-rose-400/40", iconCls: "text-rose-300" },
  info: { icon: Info, ring: "border-sky-400/30", iconCls: "text-sky-300" },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((t) => t.filter((x) => x.id !== id));
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  }, []);

  const schedule = useCallback(
    (id, kind) => {
      clearTimeout(timers.current.get(id));
      if (kind === "pending") return;
      timers.current.set(id, setTimeout(() => dismiss(id), kind === "error" ? 9000 : 5000));
    },
    [dismiss]
  );

  const push = useCallback(
    (toast) => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-4), { id, kind: "info", ...toast }]);
      schedule(id, toast.kind || "info");
      return id;
    },
    [schedule]
  );

  const update = useCallback(
    (id, patch) => {
      setToasts((t) => t.map((x) => (x.id === id ? { ...x, ...patch } : x)));
      schedule(id, patch.kind || "info");
    },
    [schedule]
  );

  const value = useMemo(() => ({ push, update, dismiss }), [push, update, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        {toasts.map((t) => {
          const s = STYLES[t.kind] || STYLES.info;
          const Icon = s.icon;
          const link = txUrl(t.txHash);
          return (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className={`pointer-events-auto animate-[toast-in_.2s_ease-out] rounded-xl border ${s.ring} bg-ink-900/95 p-3.5 shadow-2xl shadow-black/40 backdrop-blur`}
            >
              <div className="flex gap-3">
                <Icon className={`mt-0.5 size-5 shrink-0 ${s.iconCls}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{t.title}</p>
                  {t.message && <p className="mt-0.5 text-[13px] leading-snug text-zinc-400 break-words">{t.message}</p>}
                  {t.txHash && (
                    <p className="mt-1 font-mono text-[11px] text-zinc-500">
                      {link ? (
                        <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-violet-300">
                          tx {shortAddr(t.txHash)} <ExternalLink className="size-3" />
                        </a>
                      ) : (
                        `tx ${shortAddr(t.txHash)}`
                      )}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  className="self-start rounded-md p-1 text-zinc-500 hover:bg-white/5 hover:text-zinc-200"
                  aria-label="Dismiss"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
