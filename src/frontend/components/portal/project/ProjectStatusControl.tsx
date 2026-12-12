"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { updateProjectStatus } from "@/backend/projects/actions";
import type { Database } from "@/shared/types/database.types";

type Status = Database["public"]["Enums"]["project_status"];
type Option = { value: Status; label: string };

export default function ProjectStatusControl({ lang, projectId, current, options }: {
  lang: string; projectId: string; current: Status; options: Option[];
}) {
  const es = lang === "es";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Status | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const label = (value: Status) => options.find(o => o.value === value)?.label ?? value;
  async function save() {
    if (!selected || selected === current || lock.current) return;
    lock.current = true;
    setPending(true);
    setMessage("");
    try {
      const result = await updateProjectStatus(projectId, selected);
      if (result.success && result.status === selected) {
        setSelected(null);
        setOpen(false);
        router.refresh();
      } else {
        setMessage(es ? "No se pudo confirmar el cambio. Revisa el estado actual e inténtalo nuevamente." : "Unable to confirm the change. Check the current status and try again.");
        router.refresh();
      }
    } catch {
      setMessage(es ? "No se pudo confirmar el cambio." : "Unable to confirm the change.");
      router.refresh();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return <div className="flex max-w-64 flex-col items-end gap-2 text-right">
    <button type="button" disabled={pending} aria-expanded={open} aria-label={es ? "Cambiar estado" : "Change status"} onClick={() => { setOpen(!open); setSelected(null); setMessage(""); }} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"><ChevronDown className={`h-5 w-5 ${open ? "rotate-180" : ""}`} /></button>
    {open && <div className="w-full rounded-xl border border-slate-200 p-1 dark:border-white/10">{options.filter(o => o.value !== current).map(o => <button key={o.value} type="button" className="block w-full rounded-lg px-3 py-2 text-right text-sm hover:bg-slate-100 dark:hover:bg-white/10" onClick={() => { setSelected(o.value); setOpen(false); }}>{o.label}</button>)}</div>}
    {selected && selected !== current && <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-white/10">
      <p>{es ? "¿Confirmar cambio de estado?" : "Confirm status change?"}</p><p className="font-semibold">{label(current)} → {label(selected)}</p>
      <div className="flex flex-wrap justify-end gap-2"><button type="button" disabled={pending} onClick={() => { setSelected(null); setMessage(""); }} className="rounded-lg px-3 py-2 text-slate-500">{es ? "Cancelar" : "Cancel"}</button><button type="button" disabled={pending} onClick={save} className="rounded-lg bg-blue-600 px-3 py-2 font-semibold text-white disabled:opacity-50">{pending ? (es ? "Guardando..." : "Saving...") : (es ? "Confirmar cambio" : "Confirm change")}</button></div>
    </div>}
    {message && <p role="alert" className="text-xs text-rose-600">{message}</p>}
  </div>;
}
