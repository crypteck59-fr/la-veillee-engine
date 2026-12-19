/**
 * Secret scanner: looks for keys, tokens, private keys, personal e-mail addresses,
 * local paths and private IP addresses in tracked files AND in the whole git history.
 *   npm run check:secrets      (exit code 1 if something is found)
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const SELF = "scripts/check-secrets.js";
const RULES = [
  ["private key", /-----BEGIN (RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/],
  ["OpenAI / Anthropic style key", /\bsk-(ant-|proj-)?[A-Za-z0-9_-]{20,}/],
  ["GitHub token", /\b(ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Slack token", /\bxox[abpors]-[A-Za-z0-9-]{10,}/],
  ["Stripe key", /\b(sk|rk)_live_[A-Za-z0-9]{16,}/],
  ["ElevenLabs / generic API key assignment", /(api[_-]?key|secret|password|token)["']?\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i],
  ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["e-mail address", /\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com|anthropic\.com|example\.(com|org)\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/],
  ["Windows user path", /[A-Za-z]:\\\\?Users\\\\?[A-Za-z0-9._-]+/],
  ["private IP address", /\b(192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/],
];
// Values that look like secrets but are known test fixtures.
const ALLOW = [/test-secret-0123456789abcdef/, /e2e-secret-0123456789abcdef/, /dev-token-for-tests/, /a-very-long-secret-for-tests/, /another-secret-of-enough-length/];

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const findings = [];
const scan = (where, text) => {
  text.split(/\r?\n/).forEach((line, i) => {
    if (ALLOW.some((a) => a.test(line))) return;
    for (const [name, re] of RULES) if (re.test(line)) findings.push(`${where}:${i + 1}  [${name}]  ${line.trim().slice(0, 140)}`);
  });
};

const files = git("ls-files", "--cached", "--others", "--exclude-standard").split("\n").filter(Boolean);
for (const f of files) {
  if (f === SELF || /\.(png|jpe?g|webp|ico|glb|woff2?)$/i.test(f) || f === "package-lock.json") continue;
  if (/(^|\/)\.env$/.test(f)) { findings.push(`${f}  [.env file must never be committed]`); continue; }
  try { scan(f, readFileSync(f, "utf8")); } catch { /* deleted or unreadable */ }
}
let commits = 0;
try {
  commits = Number(git("rev-list", "--all", "--count").trim());
  const history = git("log", "--all", "-p", "--no-color", "--format=commit %H%nAuthor: %an <%ae>", "--", ".", `:!${SELF}`, ":!package-lock.json", ":!*.png");
  scan("git history", history);
} catch { /* no git history yet */ }

const unique = [...new Set(findings)];
if (unique.length) {
  console.log(`✖ ${unique.length} possible secret(s) or personal data found:\n` + unique.join("\n"));
  process.exit(1);
}
console.log(`✔ No secrets found in ${files.length} files and ${commits} commits of history.`);
