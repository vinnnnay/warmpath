#!/usr/bin/env node
/**
 * Local/serverless test-send bridge using Nodemailer + Ethereal/Mailpit.
 * Enforces ASSIGNMENT_MODE=true so no non-self recipient can ever be emailed.
 */
import http from "node:http";
import nodemailer from "nodemailer";

const PORT = Number(process.env.TEST_SEND_PORT || 4001);
const ASSIGNMENT_MODE = (process.env.ASSIGNMENT_MODE ?? "true").toLowerCase() !== "false";
const TEST_USER_EMAIL = (process.env.TEST_USER_EMAIL || "").trim().toLowerCase();

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    return sendJson(res, 200, { ok: true });
  }
  if (req.method !== "POST" || req.url !== "/api/test-send") {
    return sendJson(res, 404, { error: "Not found" });
  }

  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON body" });
  }

  const to = String(body.to || "").trim();
  const subject = String(body.subject || "").trim();
  const text = String(body.text || "").trim();

  if (!to || !subject || !text) {
    return sendJson(res, 400, { error: "Missing required fields: to, subject, text" });
  }

  if (ASSIGNMENT_MODE) {
    if (!TEST_USER_EMAIL) {
      return sendJson(res, 403, {
        error: "ASSIGNMENT_MODE=true requires TEST_USER_EMAIL to be set in environment variables.",
      });
    }
    if (to.toLowerCase() !== TEST_USER_EMAIL) {
      return sendJson(res, 403, {
        error: `Blocked by ASSIGNMENT_MODE=true: recipient (${to}) does not match TEST_USER_EMAIL.`,
      });
    }
  }

  try {
    let transporter;
    let usingEthereal = false;
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT || 587) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
    } else if (process.env.SMTP_HOST === "localhost" || process.env.SMTP_HOST === "127.0.0.1") {
      // Local Mailpit / MailHog without auth
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 1025),
        secure: false,
      });
    } else {
      const testAccount = await nodemailer.createTestAccount();
      usingEthereal = true;
      transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    }

    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || "Warmpath Test <noreply@warmpath.local>",
      to,
      subject: `[Warmpath Test] ${subject}`,
      text,
    });

    const previewUrl = usingEthereal ? nodemailer.getTestMessageUrl(info) : null;
    return sendJson(res, 200, {
      ok: true,
      messageId: info.messageId,
      previewUrl,
      assignmentMode: ASSIGNMENT_MODE,
    });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : "Failed to send test email" });
  }
});

server.listen(PORT, () => {
  console.log(`Warmpath test-send server listening on http://localhost:${PORT}/api/test-send`);
  console.log(`ASSIGNMENT_MODE=${ASSIGNMENT_MODE}, TEST_USER_EMAIL=${TEST_USER_EMAIL || "(unset)"}`);
});
