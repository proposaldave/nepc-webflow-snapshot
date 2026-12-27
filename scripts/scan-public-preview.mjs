import { readdirSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const skippedDirectories = new Set([".git", "release", "node_modules"]);
const blockedPatterns = [
  /\uFFFD/,
  /\d\?AM|\d\?PM/,
  /<p>\?<\/p>/,
  /C:\\Users\\/i,
  /CLAUDE COWORK/i,
  /[\\/]\\.codex[\\/]/i,
  /OPENAI_API_KEY/i,
  /WEBFLOW_TOKEN/i,
  /GITHUB_TOKEN/i,
  /NETLIFY_AUTH_TOKEN/i,
  /BEGIN (RSA|OPENSSH|PRIVATE) KEY/i,
  /password\s*[:=]/i,
  /secret\s*[:=]/i,
  /Give n Take|Give 'n Take|GnT\b|v2\.gnt\.ai/i,
  /CourtSheet_Data|full_canon_context|GOD_PROMPT|TASKS\.md/i,
  /68306d72872ce01f396771ad_New to pickleball_ We got you/i,
  /6818aa4a402149c27255e411/i,
  /68372bd59a4a63297268e428/i,
];
const allowedBinary = /\.(png|jpe?g|webp|gif|svg|pdf|ico|woff2?|ttf|otf|zip|bundle)$/i;
const allowedText = /\.(html|css|js|mjs|json|md|txt|xml|svg)$/i;

// Check filenames as well as page contents. Older images can be reached directly.
const retiredMedia = /685818eb164b231f0a089711|685a79934e59785b45a307a9|69e7fd670276d194c03b043a|lIo6eMbE4ik|PLnedwRqoUmWDS51P3s0B33ZSZdNbBE0On/i;
const retiredProfile = /(?:^|[^a-z])ryan{2}(?![a-z])|foster[\s+_.-]*da[\s+_.-]*silv(?:a|er)\b/i;
const retiredForms = /FivNcudI|hNozA9QC|Rt1fmsyy/i;
const hasRetiredReference = text => retiredMedia.test(text) || retiredProfile.test(text) || retiredForms.test(text);
const retiredImages = new Set([
  "53a0f5723d0071573404090b508fc32b937d055045c0db383266572cde406a01",
  "a27e179de7d78cdc0a80a825a7429f748043cb90af9621b205d89c0f8bc5d67e",
  "9d6b407c1eb7e41dfe04826c6a26ef8333627711c236b8426fd7e40ca51d144f",
  "fcc0b36958d123e60126f9b0968163aa2488a4b391d6fc9cb3a5eca6ff71eb18",
  "14bb9bc7876f9d0bde1ac0982814bbc728829e9b04c5158e15591f8d6d714e8a",
]);

function walk(path = "") {
  const full = join(root, path);
  if (!statSync(full).isDirectory()) return [full];
  return readdirSync(full).flatMap((name) => {
    if (skippedDirectories.has(name)) return [];
    // Local emulator databases are ignored development state, not site files.
    if (path === "" && name === ".wrangler") return [];
    const child = join(full, name);
    return statSync(child).isDirectory() ? walk(join(path, name)) : [child];
  });
}

const files = walk();
const findings = [];

for (const file of files) {
  const rel = relative(root, file);
  if (rel === join("scripts", "scan-public-preview.mjs")) continue;
  if (hasRetiredReference(rel)) findings.push(rel + ": retired filename");
  if (allowedBinary.test(file) && !allowedText.test(file)) {
    if (/\.(?:webp|jpe?g|png)$/i.test(file)) {
      const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
      if (retiredImages.has(digest)) findings.push(`${rel}: retired photo or artwork`);
    }
    continue;
  }
  const text = readFileSync(file, "utf8");
  if (hasRetiredReference(text)) findings.push(`${rel}: retired profile, media or form reference`);
  if (/[\\/]assets[\\/]/.test(rel) && /\.(js|css)$/i.test(file) && !/[\\/]nepc-[^\\/]+$/i.test(rel)) continue;
  for (const pattern of blockedPatterns) {
    if (pattern.test(text)) {
      findings.push(`${rel}: ${pattern}`);
    }
  }
}

if (findings.length) {
  console.error("Public preview scan failed:");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log(`Public preview scan passed (${files.length} files checked).`);
