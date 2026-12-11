import { createClient } from "npm:@supabase/supabase-js@2";
import { notificationTemplate, type EmailContext } from "./templates.ts";

type Job = {
  recipient_id: string;
  attempt: number;
  email: string;
  event_type: string;
  project_id: string;
};
Deno.serve(async (req) => {
  const secret = Deno.env.get("EMAIL_WORKER_SECRET");
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response("Unauthorized", { status: 401 });
  if (req.method !== "POST")
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "POST" },
    });
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resend = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("NOTIFICATION_FROM");
  const site = Deno.env.get("SITE_URL");
  if (!url || !key || !resend || !from || !site)
    return new Response("Missing configuration", { status: 503 });
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const sweep = await db.rpc("ds_skip_ineligible_notification_emails");
  if (sweep.error)
    return new Response("Eligibility sweep failed", { status: 500 });
  const { data, error } = await db.rpc("ds_claim_notification_emails", {
    p_limit: 10,
  });
  if (error) return new Response("Claim failed", { status: 500 });
  let sent = 0,
    failed = 0,
    skipped = Number(sweep.data ?? 0);
  for (const job of (data ?? []) as Job[]) {
    const retry = async (reason: string) => {
      const result = await db.rpc("ds_finish_notification_email", {
        p_recipient_id: job.recipient_id,
        p_attempt: job.attempt,
        p_provider_id: null,
        p_error: reason,
      });
      if (result.error || result.data !== true) {
        console.error("Notification attempt could not be finalized");
      }
    };
    const check = await db.rpc("ds_validate_notification_email", {
      p_recipient_id: job.recipient_id,
      p_attempt: job.attempt,
      p_email: job.email,
    });
    if (check.error) {
      await retry("Recipient validation failed");
      failed++;
      continue;
    }
    if (check.data !== true) {
      skipped++;
      continue;
    }
    const context = await db.rpc("ds_get_notification_email_context", {
      p_recipient_id: job.recipient_id,
      p_attempt: job.attempt,
      p_email: job.email,
    });
    if (context.error) {
      await retry("Email context lookup failed");
      failed++;
      continue;
    }
    if (!context.data) {
      await retry("Email context no longer available");
      failed++;
      continue;
    }
    const finalCheck = await db.rpc("ds_validate_notification_email", {
      p_recipient_id: job.recipient_id,
      p_attempt: job.attempt,
      p_email: job.email,
    });
    if (finalCheck.error) {
      await retry("Final recipient validation failed");
      failed++;
      continue;
    }
    if (finalCheck.data !== true) {
      skipped++;
      continue;
    }
    let providerId: string | null = null;
    let failure: string | null = null;
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resend}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `ds-notification/${job.recipient_id}`,
        },
        body: JSON.stringify({
          from,
          to: [job.email],
          ...notificationTemplate(site, context.data as EmailContext),
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        const permanent = [400, 422].includes(response.status);
        throw new Error(
          `${permanent ? "Permanent: " : ""}Provider HTTP ${response.status}`,
        );
      }
      const result = await response.json();
      if (typeof result.id !== "string" || !result.id)
        throw new Error("Missing provider ID");
      providerId = result.id;
    } catch (e) {
      failure = e instanceof Error ? e.message.slice(0, 200) : "Send failed";
    }
    const finished = await db.rpc("ds_finish_notification_email", {
      p_recipient_id: job.recipient_id,
      p_attempt: job.attempt,
      p_provider_id: providerId,
      p_error: failure,
    });
    if (finished.error || finished.data !== true || !providerId) failed++;
    else sent++;
  }
  return Response.json({ sent, failed, skipped });
});
