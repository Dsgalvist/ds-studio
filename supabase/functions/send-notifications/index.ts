import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@7";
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

  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  if (req.method !== "POST") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "POST" },
    });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const site = Deno.env.get("SITE_URL");

  const smtpHost = Deno.env.get("SMTP_HOST");
  const smtpPort = Number(Deno.env.get("SMTP_PORT"));
  const smtpUser = Deno.env.get("SMTP_USER");
  const smtpPassword = Deno.env.get("SMTP_PASSWORD");

  if (
    !url ||
    !key ||
    !site ||
    !smtpHost ||
    smtpPort !== 465 ||
    !smtpUser ||
    !smtpPassword
  ) {
    return new Response("Missing or invalid configuration", {
      status: 503,
    });
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: true,
    auth: {
      user: smtpUser,
      pass: smtpPassword,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: {
      rejectUnauthorized: true,
    },
  });

  const db = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const sweep = await db.rpc("ds_skip_ineligible_notification_emails");

  if (sweep.error) {
    return new Response("Eligibility sweep failed", {
      status: 500,
    });
  }

  const { data, error } = await db.rpc("ds_claim_notification_emails", {
    p_limit: 10,
  });

  if (error) {
    return new Response("Claim failed", {
      status: 500,
    });
  }

  let sent = 0;
  let failed = 0;
  let skipped = Number(sweep.data ?? 0);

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
      const template = notificationTemplate(site, context.data as EmailContext);

      const messageId = `<ds-notification-${job.recipient_id}@gmail.com>`;

      const result = await transporter.sendMail({
        from: {
          name: "D/S Studio",
          address: smtpUser,
        },
        to: {
          name: "",
          address: job.email,
        },
        subject: template.subject,
        text: template.text,
        html: template.html,
        messageId,
        disableFileAccess: true,
        disableUrlAccess: true,
        headers: {
          "X-DS-Notification-ID": job.recipient_id,
        },
      });

      if (!Array.isArray(result.accepted) || result.accepted.length === 0) {
        throw new Error("SMTP recipient not accepted");
      }

      providerId =
        typeof result.messageId === "string" && result.messageId
          ? result.messageId
          : messageId;
    } catch (error) {
      const err = error as {
        code?: string;
        responseCode?: number;
        command?: string;
      };

      const code =
        typeof err.code === "string" && /^[A-Z0-9_]+$/.test(err.code)
          ? err.code
          : "UNKNOWN";

      const responseCode =
        typeof err.responseCode === "number" ? err.responseCode : null;

      const permanent =
        err.command === "RCPT TO" &&
        responseCode !== null &&
        [550, 551, 553].includes(responseCode);

      failure = (
        `${permanent ? "Permanent: " : ""}` +
        `SMTP ${code}` +
        `${responseCode !== null ? ` (${responseCode})` : ""}`
      ).slice(0, 200);
    }

    const finished = await db.rpc("ds_finish_notification_email", {
      p_recipient_id: job.recipient_id,
      p_attempt: job.attempt,
      p_provider_id: providerId,
      p_error: failure,
    });

    if (finished.error || finished.data !== true || !providerId) {
      failed++;
    } else {
      sent++;
    }
  }

  return Response.json({
    sent,
    failed,
    skipped,
  });
});
