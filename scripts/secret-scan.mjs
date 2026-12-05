#!/usr/bin/env node
/**
 * Lightweight pre-commit secret scan.
 * Fails if any tracked or staged file contains potential API keys, SMTP passwords, or private tokens.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(["node_modules", ".git", ".next", "out", "__pycache__", ".venv"]);
const IGNORE_FILES = new Set(["package-lock.json", "secret-scan.mjs", ".env.example"]);

const PATTERNS = [
  { name: "OpenAI/Sk key", regex: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { name: "GitHub token", regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "Private Key Block", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: "Hardcoded SMTP_PASS", regex: /^SMTP_PASS=(?!\s*$)[^\n#]+/gm },
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (!IGNORE_FILES.has(entry.name) && !entry.name.endsWith(".bin")) {
      const ext = path.extname(entry.name);
      if ([".ts", ".tsx", ".js", ".mjs", ".py", ".json", ".md", ".env", ".txt"].includes(ext) || entry.name.startsWith(".env")) {
        const content = fs.readFileSync(full, "utf8");
        for (const p of PATTERNS) {
          const matches = content.match(p.regex);
          if (matches) {
            findings.push({ file: path.relative(ROOT, full), pattern: p.name });
          }
        }
      }
    }
  }
}

walk(ROOT);

if (findings.length > 0) {
  console.error("Secret scan failed! Potential secrets detected:");
  for (const f of findings) {
    console.error(` - ${f.file}: ${f.pattern}`);
  }
  process.exit(1);
}

console.log("Secret scan passed: 0 secrets found.");
