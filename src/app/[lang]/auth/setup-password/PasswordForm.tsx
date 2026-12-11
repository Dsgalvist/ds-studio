"use client";
import { useActionState, useState } from "react";
import { setupPassword, type PasswordState } from "./actions";
const initial: PasswordState = {};
export default function PasswordForm({ lang }: { lang: string }) {
  const es = lang === "es";
  const [state, action, pending] = useActionState(setupPassword, initial);
  const [visible, setVisible] = useState(false);
  return <form action={action} className="space-y-5">
    <input type="hidden" name="lang" value={lang} />
    {([ ["password", es ? "Nueva contraseña" : "New password"], ["confirmation", es ? "Confirmar contraseña" : "Confirm password"] ] as const).map(([name,label]) => <label key={name} className="block space-y-2 text-sm"><span>{label}</span><input name={name} type={visible ? "text" : "password"} autoComplete="new-password" required minLength={8} maxLength={72} className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 outline-none focus:border-blue-400" /></label>)}
    <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={visible} onChange={e => setVisible(e.target.checked)} />{es ? "Mostrar contraseñas" : "Show passwords"}</label>
    <p className="text-xs leading-relaxed text-slate-400">{es ? "Mínimo 8 caracteres, una mayúscula, una minúscula, un número y un símbolo." : "At least 8 characters, an uppercase letter, a lowercase letter, a number and a symbol."}</p>
    {state.error && <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">{state.error}</p>}
    <button disabled={pending} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500 disabled:opacity-50">{pending ? (es ? "Guardando..." : "Saving...") : (es ? "Establecer contraseña" : "Set password")}</button>
  </form>;
}
