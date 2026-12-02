"use client";

import { useEffect, useState } from "react";

type Props = { lang: string; isAdmin: boolean; canManage: boolean };

const sections = [
  { id: "overview", es: "Resumen", en: "Overview", icon: "▦" },
  { id: "tasks", es: "Tareas", en: "Tasks", icon: "☑" },
  { id: "contracts", es: "Contratos", en: "Contracts", icon: "▤" },
  { id: "team", es: "Miembros", en: "Members", icon: "♙" },
  { id: "payments", es: "Pagos", en: "Payments", icon: "↗" },
  { id: "access", es: "Acceso", en: "Access", icon: "◇" },
  { id: "hours", es: "Horas", en: "Hours", icon: "◷" },
];

export default function ProjectNavigation({ lang, isAdmin, canManage }: Props) {
  const es = lang === "es";
  const [active, setActive] = useState("overview");
  const visible = sections.filter((section) =>
    section.id === "access" ? canManage : section.id === "hours" ? isAdmin : true
  );

  useEffect(() => {
    const initial = window.location.hash.slice(1);
    if (visible.some((item) => item.id === initial)) setActive(initial);
  }, [canManage, isAdmin]);

  function navigate(id: string) {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  }

  return (
    <nav aria-label={es ? "Secciones del proyecto" : "Project sections"}
      className="sticky top-16 z-30 -mx-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-[#151E2B]/95 sm:-mx-6 sm:px-6 md:top-0 lg:-mx-8 lg:px-8">
      <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visible.map((section) => (
          <button key={section.id} type="button" onClick={() => navigate(section.id)}
            aria-current={active === section.id ? "location" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors ${active === section.id
              ? "bg-blue-600 text-white shadow-sm shadow-blue-600/20"
              : "text-slate-600 hover:bg-slate-100 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"}`}>
            <span aria-hidden="true">{section.icon}</span>
            {es ? section.es : section.en}
          </button>
        ))}
      </div>
    </nav>
  );
}
