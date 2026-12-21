import fs from "node:fs";
import path from "node:path";
import { scrubSecrets } from "../events.ts";
import type { AutopilotConfig } from "../types.ts";

/**
 * Run notifications for anyone using the skill, no personal setup needed:
 * 1. always printed to the terminal and appended to <run>/notifications.log
 * 2. optionally POSTed as JSON {text, project, event_type} to a webhook
 *    (notify.webhook_url in autopilot.yaml or AUTOPILOT_WEBHOOK_URL env): works with
 *    Slack/Discord/Teams incoming webhooks or any WhatsApp/SMS gateway the team runs.
 * Messages never contain secrets or phone numbers.
 */
export function dispatchNotification(
  runDir: string,
  config: AutopilotConfig,
  event: Record<string, unknown>,
): string | null {
  const notifyOn = config.notify?.notify_on ?? ["human_wait", "bug", "stuck", "release_ready"];
  const evType = String(event.type ?? "");
  if (!notifyOn.includes(evType as "human_wait" | "bug" | "stuck" | "release_ready")) {
    return null;
  }
  if (evType === "bug") {
    const sev = String(event.sev ?? "").toLowerCase();
    if (sev !== "critical" && sev !== "high") return null;
  }

  let message = "";
  if (evType === "human_wait" && event.what === "requirements") {
    const missing = Array.isArray(event.missing) ? (event.missing as string[]).join(", ") : "";
    message = `[${config.project}] Need these before the build continues: ${missing}. Put them in ${event.env_file ?? ".env"} (never in chat or messages), then create the file ${event.done_file ?? "REQUIREMENTS_DONE"} in the run folder. Anything still missing will be mocked.`;
  } else if (evType === "human_wait") {
    message = `[${config.project}] Plan ready (${event.tasks ?? "?"} tasks). Approve on the live board?`;
  } else if (evType === "bug") {
    message = `[${config.project}] ${String(event.sev ?? "").toUpperCase()} bug ${event.id}: ${event.title ?? ""} -> routed to ${event.owner}`;
  } else if (evType === "stuck") {
    message = `[${config.project}] Item ${event.id ?? ""} failed ${event.loops ?? 3} loops and needs human review.`;
  } else if (evType === "release_ready") {
    message = `[${config.project}] QA verdict: ${event.verdict ?? "READY"}. Owner decision sheet & report ready for release approval.`;
  }

  if (!message) return null;

  const scrubbed = scrubSecrets(message).replace(/\+?\d[\d\s\-]{8,}\d/g, "[NUMBER_REDACTED]");
  const line = `${new Date().toISOString()} [${evType}] ${scrubbed}`;
  const logPath = path.join(runDir, "notifications.log");
  fs.appendFileSync(logPath, line + "\n", "utf-8");
  console.log(`[autopilot] ${scrubbed}`);

  const webhook = config.notify?.webhook_url || process.env.AUTOPILOT_WEBHOOK_URL || "";
  if (webhook.startsWith("https://")) {
    fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: scrubbed, content: scrubbed, project: config.project, event_type: evType }),
    }).catch((err) => {
      fs.appendFileSync(logPath, `${new Date().toISOString()} [webhook_error] ${String(err).slice(0, 200)}\n`, "utf-8");
    });
  }
  return logPath;
}

