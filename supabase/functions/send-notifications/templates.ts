export type EmailContext = {
  recipient_name: string | null;
  language: "es" | "en";
  project_id: string;
  project_name: string;
  company_name: string;
  actor_name: string | null;
  event_type: string;
  metadata: Record<string, unknown>;
  created_at: string;
};
type Labels = readonly [string, string];
const events: Record<string, Labels> = {
  "project.created": ["Nuevo proyecto", "New project"],
  "project.completed": ["Proyecto completado", "Project completed"],
  "project.status_changed": [
    "Estado del proyecto actualizado",
    "Project status updated",
  ],
  "project.progress_updated": [
    "Progreso del proyecto actualizado",
    "Project progress updated",
  ],
  "member.invited": ["Invitación al proyecto", "Project invitation"],
  "member.assigned": ["Nuevo miembro del proyecto", "New project member"],
  "task.assigned": ["Tarea asignada", "Task assigned"],
  "task.reassigned": ["Tarea reasignada", "Task reassigned"],
  "delivery.created": ["Nueva entrega", "New delivery"],
  "delivery.updated": ["Entrega actualizada", "Delivery updated"],
  "delivery.rescheduled": ["Entrega reprogramada", "Delivery rescheduled"],
  "delivery.approved": ["Entrega aprobada", "Delivery approved"],
  "delivery.rejected": ["Entrega rechazada", "Delivery rejected"],
  "meeting.created": ["Nueva propuesta de reunión", "New meeting proposal"],
  "meeting.confirmed": ["Reunión confirmada", "Meeting confirmed"],
  "meeting.rejected": [
    "Propuesta de reunión rechazada",
    "Meeting proposal declined",
  ],
  "meeting.reschedule_requested": [
    "Solicitud de reprogramación",
    "Rescheduling request",
  ],
  "meeting.rescheduled": ["Reunión reprogramada", "Meeting rescheduled"],
  "meeting.cancelled": [
    "Cancelación de reunión aceptada",
    "Meeting cancellation accepted",
  ],
  "meeting.change_rejected": [
    "Cambio de reunión rechazado",
    "Meeting change declined",
  ],
  "meeting.reminder": ["Recordatorio de reunión", "Meeting reminder"],
  "meeting.completed": ["Reunión completada", "Meeting completed"],
  "service.created": ["Nuevo servicio adicional", "New additional service"],
  "payment.recorded": ["Nuevo pago registrado", "New payment recorded"],
  "finance.fully_paid": [
    "Proyecto pagado en su totalidad",
    "Project fully paid",
  ],
  "finance.credit_generated": [
    "Saldo a favor generado",
    "Credit balance generated",
  ],
};
const descriptions: Record<string, Labels> = {
  "project.created": [
    "ha creado un nuevo proyecto",
    "has created a new project",
  ],
  "project.completed": [
    "ha marcado el proyecto como completado",
    "has marked the project as completed",
  ],
  "project.status_changed": [
    "ha actualizado el estado del proyecto",
    "has updated the project status",
  ],
  "project.progress_updated": [
    "ha actualizado el progreso del proyecto",
    "has updated the project progress",
  ],
  "member.invited": [
    "ha enviado una invitación al proyecto",
    "has sent a project invitation",
  ],
  "member.assigned": [
    "ha incorporado un miembro al proyecto",
    "has added a project member",
  ],
  "task.assigned": ["ha asignado una tarea", "has assigned a task"],
  "task.reassigned": ["ha reasignado una tarea", "has reassigned a task"],
  "delivery.created": [
    "ha creado una nueva entrega",
    "has created a new delivery",
  ],
  "delivery.updated": ["ha actualizado una entrega", "has updated a delivery"],
  "delivery.rescheduled": [
    "ha reprogramado una entrega",
    "has rescheduled a delivery",
  ],
  "delivery.approved": ["ha aprobado una entrega", "has approved a delivery"],
  "delivery.rejected": ["ha rechazado una entrega", "has rejected a delivery"],
  "meeting.created": ["ha propuesto una reunión", "has proposed a meeting"],
  "meeting.confirmed": ["ha confirmado una reunión", "has confirmed a meeting"],
  "meeting.rejected": [
    "ha rechazado una propuesta de reunión",
    "has declined a meeting proposal",
  ],
  "meeting.reschedule_requested": [
    "ha solicitado reprogramar una reunión",
    "has requested to reschedule a meeting",
  ],
  "meeting.rescheduled": [
    "ha aceptado la reprogramación de una reunión",
    "has accepted a meeting reschedule",
  ],
  "meeting.cancelled": [
    "ha aceptado la cancelación de una reunión",
    "has accepted a meeting cancellation",
  ],
  "meeting.change_rejected": [
    "ha rechazado una solicitud de cambio de reunión",
    "has declined a meeting change request",
  ],
  "meeting.completed": [
    "ha registrado una reunión como completada",
    "has recorded a meeting as completed",
  ],
  "service.created": [
    "ha añadido un servicio adicional al proyecto",
    "has added an additional service to the project",
  ],
  "payment.recorded": [
    "ha registrado un nuevo pago correspondiente a tu proyecto",
    "has recorded a new payment for your project",
  ],
};
const categories: Record<string, Labels> = {
  project: ["Proyectos", "Projects"],
  member: ["Acceso al proyecto", "Project access"],
  task: ["Tareas", "Tasks"],
  delivery: ["Entregas", "Deliveries"],
  meeting: ["Reuniones", "Meetings"],
  service: ["Servicios y presupuesto", "Services and budget"],
  payment: ["Pagos y finanzas", "Payments and finance"],
  finance: ["Pagos y finanzas", "Payments and finance"],
};
const routes: Record<string, string> = {
  member: "/members",
  task: "/tasks",
  delivery: "/deliveries",
  meeting: "/meetings",
  service: "/payments",
  payment: "/payments",
  finance: "/payments",
};
function escapeHtml(v: string): string {
  return v.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  );
}
export function notificationTemplate(site: string, c: EmailContext) {
  const base = new URL(site);
  if (!["https:", "http:"].includes(base.protocol))
    throw new Error("Invalid site URL");
  if (c.language !== "es" && c.language !== "en")
    throw new Error("Invalid language");
  const lang = c.language,
    es = lang === "es",
    i = es ? 0 : 1,
    locale = es ? "es-CO" : "en-CA";
  const category = c.event_type.split(".")[0];
  const m = c.metadata ?? {};
  const title = (events[c.event_type] ?? [
    "Nueva notificación",
    "New notification",
  ])[i];
  const section = (categories[category] ?? [
    "Actividad del proyecto",
    "Project activity",
  ])[i];
  const path = `/${lang}/portal/projects/${encodeURIComponent(c.project_id)}`;
  const url = new URL(
    path +
      (c.event_type === "project.progress_updated"
        ? "/tasks"
        : (routes[category] ?? "")),
    base,
  ).href;
  const preferences = new URL(`/${lang}/portal/profile`, base).href;
  const logo = new URL("/images/hero/logo.png", base).href;
  const rows: [string, string, boolean?][] = [];
  const add = (label: Labels, v: unknown) => {
    if (typeof v === "string" && v.trim()) rows.push([label[i], v]);
  };
  add(["Empresa", "Company"], c.company_name);
  add(["Proyecto", "Project"], c.project_name);
  add(["Registrado por", "Recorded by"], c.actor_name);
  if (["task", "delivery", "meeting", "service"].includes(category))
    add(["Nombre", "Name"], m.title ?? m.name);
  const currency =
    typeof m.currency === "string" && /^[A-Z]{3}$/.test(m.currency)
      ? m.currency
      : null;
  const money = (label: Labels, v: unknown) => {
    if (currency && typeof v === "number" && Number.isFinite(v))
      rows.push([
        label[i],
        new Intl.NumberFormat(locale, {
          style: "currency",
          currency,
          currencyDisplay: "code",
        }).format(v),
        true,
      ]);
  };
  if (category === "payment" || category === "service")
    money(["Importe", "Amount"], m.amount);
  if (category === "finance") {
    money(["Valor acordado", "Agreed amount"], m.agreed_amount);
    money(["Total recibido", "Total received"], m.received_amount);
    money(["Saldo a favor", "Credit balance"], m.credit_amount);
  }
  if (
    c.event_type === "project.progress_updated" &&
    typeof m.new_percentage === "number"
  )
    add(["Progreso", "Progress"], `${m.new_percentage}%`);
  const statuses: Record<string, Labels> = {
    pending: ["Pendiente", "Pending"],
    active: ["Activo", "Active"],
    in_progress: ["En progreso", "In progress"],
    completed: ["Completado", "Completed"],
    cancelled: ["Cancelado", "Cancelled"],
    on_hold: ["En pausa", "On hold"],
    planned: ["Planificado", "Planned"],
  };
  if (category === "project" && typeof m.new_status === "string")
    add(["Estado", "Status"], statuses[m.new_status]?.[i]);
  if (
    category === "payment" &&
    typeof m.paid_on === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(m.paid_on)
  ) {
    const d = new Date(`${m.paid_on}T00:00:00Z`);
    if (
      Number.isFinite(d.getTime()) &&
      d.toISOString().slice(0, 10) === m.paid_on
    )
      add(
        ["Fecha del pago", "Payment date"],
        new Intl.DateTimeFormat(locale, {
          dateStyle: "long",
          timeZone: "UTC",
        }).format(d),
      );
  }
  if (
    ["meeting", "delivery"].includes(category) &&
    typeof m.scheduled_at === "string"
  ) {
    const d = new Date(m.scheduled_at);
    if (Number.isFinite(d.getTime()))
      add(
        ["Fecha programada (UTC)", "Scheduled time (UTC)"],
        new Intl.DateTimeFormat(locale, {
          dateStyle: "long",
          timeStyle: "short",
          timeZone: "UTC",
        }).format(d),
      );
  }
  if (c.event_type === "meeting.reminder") {
    const minutes = m.reminder_minutes;
    if (minutes === 1440 || minutes === 60)
      add(
        ["Recordatorio", "Reminder"],
        minutes === 1440
          ? es
            ? "24 horas antes"
            : "24 hours before"
          : es
            ? "1 hora antes"
            : "1 hour before",
      );
    if (m.meeting_mode === "online") {
      add(["Modalidad", "Mode"], es ? "Virtual" : "Online");
      if (typeof m.meeting_url === "string") {
        try {
          const link = new URL(m.meeting_url);
          if (["https:", "http:"].includes(link.protocol))
            add(["Enlace de reunión", "Meeting link"], link.href);
        } catch {
          /* Invalid URL omitted. */
        }
      }
    } else if (m.meeting_mode === "in_person") {
      add(["Modalidad", "Mode"], es ? "Presencial" : "In person");
      add(["Ubicación", "Location"], m.meeting_location);
    }
    if (typeof m.duration_minutes === "number")
      add(["Duración", "Duration"], `${m.duration_minutes} min`);
  }
  const greeting = es
    ? `Hola${c.recipient_name ? ", " + c.recipient_name : ""}.`
    : `Hello${c.recipient_name ? ", " + c.recipient_name : ""}.`;
  const action = descriptions[c.event_type];
  const actor =
    c.actor_name?.trim() ||
    (es ? "Un miembro del proyecto" : "A project member");
  const standalone: Record<string, Labels> = {
    "meeting.reminder": [
      "Tienes una próxima reunión programada. Revisa la fecha y los detalles para prepararte.",
      "You have an upcoming scheduled meeting. Review the date and details to prepare.",
    ],
    "finance.fully_paid": [
      "El importe recibido cubre la totalidad del valor acordado del proyecto.",
      "The amount received covers the full agreed project value.",
    ],
    "finance.credit_generated": [
      "Los pagos registrados superan el valor acordado del proyecto y han generado un saldo a favor.",
      "Recorded payments exceed the agreed project value and have generated a credit balance.",
    ],
  };
  const detail =
    standalone[c.event_type]?.[i] ??
    (action
      ? `${actor} ${action[i]}.`
      : es
        ? "Se ha registrado una nueva actividad en tu proyecto."
        : "New activity has been recorded in your project.");
  const body =
    detail +
    " " +
    (category === "payment" || category === "finance"
      ? es
        ? "Consulta los detalles y el estado financiero en el portal."
        : "View the details and financial status in the portal."
      : es
        ? "Consulta los detalles en el portal."
        : "View the details in the portal.");
  const button = es ? "Ver detalles" : "View details";
  const pref = es
    ? "Administrar preferencias de comunicación"
    : "Manage communication preferences";
  const footer = es
    ? "Este correo de actividad se ha generado automáticamente."
    : "This activity email was generated automatically.";
  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${e(title)}</title>
<style>@media only screen and (max-width:480px){.content{padding:24px 16px!important}.heading{font-size:23px!important}.outer{padding:16px 8px!important}}</style></head>
<body style="margin:0;padding:0;background:#f1f2f4;font-family:Arial,Helvetica,sans-serif;color:#202124;-webkit-text-size-adjust:100%">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f1f2f4"><tr><td class="outer" align="center" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;table-layout:fixed;background:#ffffff;border:1px solid #e2e4e8;border-radius:16px;overflow:hidden">
<tr><td align="center" bgcolor="#101010" style="padding:36px 24px;border-bottom:3px solid #c9a96e"><img src="${e(logo)}" width="160" alt="D/S Studio" style="display:block;width:160px;max-width:100%;height:auto;margin:0 auto;border:0;color:#c9a96e;font-size:24px;font-weight:bold"><p style="margin:18px 0 0;color:#c9a96e;font-size:10px;letter-spacing:4px;font-weight:bold">DIGITAL SOLUTIONS</p></td></tr>
<tr><td class="content" bgcolor="#ffffff" style="padding:36px 28px;overflow-wrap:anywhere;word-wrap:break-word">
<p style="margin:0 0 12px;color:#94733c;font-size:11px;letter-spacing:2px;font-weight:bold;text-transform:uppercase">${e(section)} · ${es ? "PORTAL DE CLIENTES" : "CLIENT PORTAL"}</p>
<h1 class="heading" style="margin:0 0 20px;font-size:27px;line-height:1.3;color:#171717">${e(title)}</h1>
<table role="presentation" width="48" cellspacing="0" cellpadding="0"><tr><td bgcolor="#c9a96e" height="2" style="font-size:0;line-height:0">&nbsp;</td></tr></table>
<p style="margin:26px 0 14px;font-size:15px;line-height:1.7;color:#333333">${e(greeting)}</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#555555">${e(body)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;table-layout:fixed;background:#fafafa;border:1px solid #e8e8e8;border-radius:8px">
${rows.map(([k, v, financial], index) => `<tr><td style="padding:14px 16px;${index < rows.length - 1 ? "border-bottom:1px solid #e8e8e8;" : ""}overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word"><span style="font-size:12px;line-height:1.5;color:#666666">${e(k)}</span><br><strong style="font-size:${financial ? 22 : 16}px;line-height:1.5;color:#202124;overflow-wrap:anywhere;word-break:break-word">${e(v)}</strong></td></tr>`).join("")}
</table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:32px 0"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="#c9a96e" style="border-radius:8px;mso-padding-alt:17px 26px"><a href="${e(url)}" style="display:inline-block;padding:17px 26px;color:#101010;font-size:14px;line-height:1.5;font-weight:bold;text-decoration:none;border-radius:8px;mso-padding-alt:0">${e(button)}</a></td></tr></table></td></tr></table>
<p style="margin:0;font-size:15px;line-height:1.7;color:#555555">${es ? "Saludos," : "Regards,"}<br><strong style="color:#202124">${es ? "Equipo D/S Studio" : "D/S Studio team"}</strong></p>
</td></tr>
<tr><td align="center" bgcolor="#101010" style="padding:28px 20px;border-top:2px solid #c9a96e;overflow-wrap:anywhere"><p style="margin:0 0 8px;color:#c9a96e;font-size:16px;font-weight:bold;letter-spacing:2px">D/S STUDIO</p><p style="margin:0 0 16px;color:#b5b5b5;font-size:12px;line-height:1.6">Digital Solutions &amp; Development</p><a href="${e(preferences)}" style="color:#c9a96e;font-size:12px;line-height:1.7;text-decoration:underline">${e(pref)}</a><p style="margin:20px 0 0;color:#b5b5b5;font-size:11px;line-height:1.7">${e(footer)}</p><p style="margin:14px 0 0;color:#b5b5b5;font-size:11px">&copy; ${new Date().getUTCFullYear()} D/S Studio</p></td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return {
    subject: `D/S Studio | ${title}`,
    text: [
      title,
      greeting,
      body,
      ...rows.map(([k, v]) => `${k}: ${v}`),
      `${button}: ${url}`,
      footer,
      `${pref}: ${preferences}`,
      "D/S Studio",
    ].join("\n\n"),
    html,
  };
}
