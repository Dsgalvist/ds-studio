"use client";

import { useRef, useState } from "react";
import { CheckCircle2, LoaderCircle, CircleAlert } from "lucide-react";

type Phase = "idle" | "pending" | "success" | "error";
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export function useAuthTransition(operation: "login" | "logout", lang: string) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const busy = phase === "pending" || phase === "success";
  async function run(form: FormData) {
    if (locked.current) return;
    locked.current = true;
    setError(null);
    setPhase("pending");
    const started = performance.now();
    form.set("operation", operation);
    try {
      const response = await fetch("/api/portal/session", {
        method: "POST", body: form, credentials: "same-origin", cache: "no-store",
        headers: { "x-ds-auth": "1" },
      });
      const result = await response.json();
      await wait(Math.max(0, 1000 - (performance.now() - started)));
      if (!response.ok || result.ok !== true) {
        setError(typeof result.error === "string" ? result.error : "auth");
        setPhase("error");
        locked.current = false;
        return;
      }
      const locale = lang === "es" ? "es" : "en";
      const destinations = operation === "login"
        ? [`/${locale}/portal/admin/dashboard`, `/${locale}/portal/client/dashboard`]
        : [`/${locale}/portal/login`];
      if (!destinations.includes(result.destination)) throw new Error("Invalid destination");
      setPhase("success");
      await wait(500);
      window.location.replace(result.destination);
    } catch {
      await wait(Math.max(0, 1000 - (performance.now() - started)));
      setError("auth");
      setPhase("error");
      locked.current = false;
    }
  }
  function reset() { if (!locked.current) { setPhase("idle"); setError(null); } }
  return { phase, busy, error, run, reset };
}

export default function AuthTransition({ phase, operation, lang }: {
  phase: Phase; operation: "login" | "logout"; lang: string;
}) {
  const es = lang === "es";
  const label = phase === "pending" ? (operation === "login" ? (es ? "Validando credenciales…" : "Validating credentials…") : (es ? "Finalizando sesión…" : "Ending session…"))
    : phase === "success" ? (operation === "login" ? (es ? "Acceso autorizado" : "Access granted") : (es ? "Sesión cerrada" : "Signed out"))
    : phase === "error" ? (es ? "Reintentar" : "Try again")
    : operation === "login" ? (es ? "Iniciar sesión" : "Sign in") : (es ? "Aceptar" : "Confirm");
  return <span role="status" aria-live="polite" className="inline-flex items-center justify-center gap-2">
    {phase === "pending" && <LoaderCircle size={19} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
    {phase === "success" && <CheckCircle2 size={20} className="motion-safe:animate-[ds-auth-check_.35s_ease-out_both]" aria-hidden="true" />}
    {phase === "error" && <CircleAlert size={19} aria-hidden="true" />}
    {label}
    <style jsx global>{`@keyframes ds-auth-check { from { opacity: 0; transform: scale(.55); } to { opacity: 1; transform: scale(1); } }`}</style>
  </span>;
}
