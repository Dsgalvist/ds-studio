"use client";

import { useActionState } from "react";
import { Mail, LoaderCircle, CheckCircle2 } from "lucide-react";
import { requestPasswordRecovery, type RecoveryState } from "./actions";

const initialState: RecoveryState = {};

export default function RecoveryForm({ lang }: { lang: "es" | "en" }) {
  const es = lang === "es";
  const [state, action, pending] = useActionState(requestPasswordRecovery, initialState);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <label className="block space-y-2">
        <span className="text-sm font-medium text-slate-200">{es ? "Correo electrónico" : "Email address"}</span>
        <input name="email" type="email" autoComplete="email" required maxLength={254} disabled={pending} placeholder="name@example.com" className="w-full rounded-xl border border-white/15 bg-[#0b1018] px-4 py-3 text-white outline-none focus:border-blue-400 disabled:opacity-60" />
      </label>
      {state.error && <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">{state.error}</p>}
      {state.success && <div role="status" className="flex gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300"><CheckCircle2 className="h-5 w-5 shrink-0" />{state.success}</div>}
      <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
        {pending ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />}
        {pending ? (es ? "Procesando..." : "Processing...") : (es ? "Enviar enlace de recuperación" : "Send recovery link")}
      </button>
    </form>
  );
}
