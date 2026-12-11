"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mail, Save, LoaderCircle, CheckCircle2 } from "lucide-react";
import { updateCommunicationPreferences, type ProfileResult } from "./actions";
import type { Json } from "@/shared/types/database.types";
export type CommunicationSettings = { language: "es" | "en"; manual: boolean; enabled: boolean; preferences: Json };
const categories = [
 ["projects", "Proyectos y acceso", "Projects and access"],
 ["tasks", "Tareas y progreso", "Tasks and progress"],
 ["deliveries", "Entregas", "Deliveries"],
 ["meetings", "Reuniones", "Meetings"],
 ["reminders", "Recordatorios", "Reminders"],
 ["services", "Servicios y presupuesto", "Services and budget"],
 ["finance", "Pagos y finanzas", "Payments and finance"],
] as const;
function Toggle({checked,disabled,onChange,label}:{checked:boolean;disabled:boolean;onChange:(v:boolean)=>void;label:string}) {
 return <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={()=>onChange(!checked)} className={`relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50 ${checked?"bg-violet-600":"bg-slate-400 dark:bg-slate-600"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${checked?"translate-x-0":"-translate-x-5"}`} style={{left:"50%"}} /></button>;
}
export default function CommunicationPreferences({lang,initial}:{lang:"es"|"en";initial:CommunicationSettings}) {
 const t=(es:string,en:string)=>lang==="es"?es:en;
 const router=useRouter();
 const [mode,setMode]=useState<"auto"|"es"|"en">(initial.manual?initial.language:"auto");
 const language=mode==="auto"?lang:mode;
 const [enabled,setEnabled]=useState(initial.enabled);
 const [prefs,setPrefs]=useState<Record<string,boolean>>(()=>Object.fromEntries(categories.map(([key])=>[key,initial.preferences!==null && typeof initial.preferences==="object" && !Array.isArray(initial.preferences) ? initial.preferences[key]===true : true])));
 const [pending,startTransition]=useTransition();
 const [confirm,setConfirm]=useState(false);
 const [message,setMessage]=useState<ProfileResult|null>(null);
 const busy=useRef(false);
 function save(){
  if(busy.current)return; busy.current=true;
  const form=new FormData();form.set("lang",lang);form.set("preferred_language",language);form.set("preferred_language_manual",String(mode!=="auto"));form.set("email_notifications_enabled",String(enabled));for(const [key] of categories)form.set(key,String(prefs[key]));setMessage(null);
  startTransition(async()=>{try{const result=await updateCommunicationPreferences(form);setMessage(result);setConfirm(false);if(result.ok)router.refresh();}catch{setMessage({ok:false,message:t("No se pudo guardar.","Unable to save.")});setConfirm(false);}finally{busy.current=false;}});
 }
 const locked=pending||confirm;
 return <section className="min-w-0 rounded-[22px] border border-slate-200 bg-white p-5 pb-24 shadow-sm dark:border-white/10 dark:bg-[#111820] sm:p-7">
 <header className="flex items-center gap-3"><Mail className="shrink-0 text-violet-600"/><div><h2 className="text-xl font-semibold">{t("Preferencias de comunicación","Communication preferences")}</h2><p className="text-sm text-slate-500 dark:text-slate-400">{t("Personaliza los correos de D/S Studio.","Customize D/S Studio emails.")}</p></div></header>
 <form className="mt-6 space-y-5" onSubmit={e=>{e.preventDefault();if(!locked){setMessage(null);setConfirm(true);}}}>
 <fieldset disabled={locked} className="space-y-3"><legend className="font-semibold">{t("Idioma preferido","Preferred language")}</legend><div className="flex flex-wrap gap-4">{([["auto",t("Automático","Automatic")],["es","Español"],["en","English"]] as const).map(([value,label])=><label key={value} className="flex items-center gap-2"><input type="radio" name="language" checked={mode===value} onChange={()=>setMode(value)} className="accent-violet-600"/>{label}</label>)}</div><p className="text-sm text-slate-500">{mode==="auto"?t(`Idioma del portal: ${language==="es"?"Español":"English"}.`,`Portal language: ${language==="es"?"Español":"English"}.`):t("Tu selección se conserva al cambiar el idioma del portal.","Your selection is retained when the portal language changes.")}</p></fieldset>
 <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-white/10"><span className="font-semibold">{t("Notificaciones por correo electrónico","Email notifications")}</span><Toggle label={t("Notificaciones por correo electrónico","Email notifications")} checked={enabled} disabled={locked} onChange={setEnabled}/></div>
 <fieldset disabled={!enabled||locked} className="space-y-1 disabled:opacity-60"><legend className="sr-only">{t("Categorías","Categories")}</legend>{categories.map(([key,es,en])=><div key={key} className="flex items-center justify-between gap-4 border-t border-slate-200 py-4 dark:border-white/10"><span>{t(es,en)}</span><Toggle label={t(es,en)} checked={prefs[key]} disabled={!enabled||locked} onChange={v=>setPrefs(old=>({...old,[key]:v}))}/></div>)}</fieldset>
 <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600 dark:bg-white/5 dark:text-slate-300">{t("Las notificaciones internas y los correos esenciales de seguridad permanecen activos.","In-app notifications and essential security emails remain active.")}</p>
 {message&&<p role="status" className={message.ok?"text-sm text-emerald-600 dark:text-emerald-400":"text-sm text-rose-600 dark:text-rose-400"}>{message.message}</p>}
 {confirm?<div role="group" aria-label={t("Confirmar preferencias","Confirm preferences")} className="space-y-3 rounded-xl border border-violet-500/30 p-4"><h3 className="font-semibold">{t("¿Confirmas los cambios?","Confirm changes?")}</h3><p className="text-sm">{t("Idioma","Language")}: {language==="es"?"Español":"English"} · {t("Correos","Emails")}: {enabled?t("Activos","Enabled"):t("Desactivados","Disabled")} · {enabled?Object.values(prefs).filter(Boolean).length:0}/7</p><div className="flex flex-wrap gap-2"><button type="button" disabled={pending} onClick={()=>setConfirm(false)} className="rounded-xl border px-4 py-3 text-sm">{t("Volver","Back")}</button><button type="button" disabled={pending} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{pending?<LoaderCircle size={17} className="animate-spin"/>:<CheckCircle2 size={17}/>} {t("Confirmar y guardar","Confirm and save")}</button></div></div>:<div className="flex justify-end"><button disabled={pending} type="submit" className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white"><Save size={17}/> {t("Guardar preferencias","Save preferences")}</button></div>}
 </form></section>;
}
