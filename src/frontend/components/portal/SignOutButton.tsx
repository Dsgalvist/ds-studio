"use client";
import { useId, useRef } from "react";
import { LogOut } from "lucide-react";
import { logout } from "@/backend/auth/actions";

export default function SignOutButton({lang, compact = false}: {lang:string; compact?:boolean}) {
  const es = lang === "es";
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const label = es ? "Cerrar sesión" : "Sign out";
  return <>
    <button type="button" title={label} aria-label={label} onClick={() => dialog.current?.showModal()} className={`flex min-h-11 items-center gap-3 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 ${compact ? "w-10 justify-center" : "w-full justify-center px-3 lg:justify-start"}`}>
      <LogOut size={20} className="shrink-0" />{!compact && <span className="inline md:hidden lg:inline">{label}</span>}
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-black/60 dark:border-white/10 dark:bg-[#151E2B] dark:text-white">
      <h2 id={titleId} className="text-xl font-bold">{es ? "¿Cerrar sesión?" : "Sign out?"}</h2>
      <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{es ? "¿Estás seguro de que quieres cerrar sesión?" : "Are you sure you want to sign out?"}</p>
      <form action={logout} className="mt-6 grid grid-cols-2 gap-3">
        <input type="hidden" name="locale" value={lang}/>
        <button autoFocus type="button" onClick={() => dialog.current?.close()} className="rounded-xl border border-red-600 px-3 py-3 text-sm font-semibold text-red-600 dark:text-red-400">{es ? "Cancelar" : "Cancel"}</button>
        <button type="submit" className="rounded-xl bg-blue-600 px-3 py-3 text-sm font-semibold text-white hover:bg-blue-700">{es ? "Aceptar" : "Confirm"}</button>
      </form>
    </dialog>
  </>;
}
