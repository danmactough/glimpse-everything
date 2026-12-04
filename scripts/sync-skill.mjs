#!/usr/bin/env node
// Regenerates plugin/skills/glimpse/SKILL.md from the SKILL.md that ships
// inside the installed glimpseui package, so the skill text always matches
// the glimpseui version the plugin installs at runtime.
//
// Plugin hosts install plugins straight from git, so the skill has to be a
// committed file; it cannot be read out of node_modules at load time. The only
// change from upstream is the "**Import:**" paragraph: upstream tells the agent
// to resolve paths relative to the skill file, which only works when the skill
// lives inside the glimpseui package (as it does under pi). Here the package
// lives in the plugin's node_modules and is installed lazily, so the paragraph
// points the agent at bin/glimpse-path.sh instead.
//
// Usage:
//   node scripts/sync-skill.mjs          write the skill
//   node scripts/sync-skill.mjs --check  exit 1 if the committed skill is stale
import child_process from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN_DIR = path.join(REPO_ROOT, "plugin");
const OUT_FILE = path.join(PLUGIN_DIR, "skills", "glimpse", "SKILL.md");
const PATCH_FILE = path.join(REPO_ROOT, "skill-md.patch");

const check = process.argv.includes("--check");

function fail(message) {
	process.stderr.write(`sync-skill: ${message}\n`);
	process.exit(1);
}

function applyPatch(input) {
	const tmpDir = fs.mkdtempSync(path.join(tmpdir(), "ge-"));
    const TMP_FILE = path.join(tmpDir, "SKILL.md");
	fs.writeFileSync(TMP_FILE, input, "utf8");
	const result = child_process.spawnSync("patch", ["-i", PATCH_FILE, TMP_FILE], {
		cwd: tmpDir,
		encoding: "utf8",
		stdio: "pipe"
	});
	if (result.status !== 0) {
		fail(`failed to apply patch:\n${result.stderr}`);
	}
	const output = fs.readFileSync(TMP_FILE, "utf8");
	return output;
}

const pluginPkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "package.json"), "utf8"));
const wantedVersion = pluginPkg.dependencies.glimpseui;

let glimpseDir;
try {
	const require = createRequire(path.join(PLUGIN_DIR, "package.json"));
	glimpseDir = path.resolve(path.dirname(require.resolve("glimpseui")), "..");
} catch {
	fail("glimpseui is not installed. Run `npm install` at the repo root first.");
}

const installedVersion = JSON.parse(fs.readFileSync(path.join(glimpseDir, "package.json"), "utf8")).version;
if (installedVersion !== wantedVersion) {
	fail(`installed glimpseui is ${installedVersion} but plugin/package.json pins ${wantedVersion}. Run \`npm install\` at the repo root.`);
}

const upstream = fs.readFileSync(path.join(glimpseDir, "skills", "glimpse", "SKILL.md"), "utf8");

const IMPORT_PARAGRAPH = /^\*\*Import:\*\*.*$/m;
if (!IMPORT_PARAGRAPH.test(upstream)) {
	fail("could not find the `**Import:**` paragraph in the upstream SKILL.md. Upstream changed; update the replacement in scripts/sync-skill.mjs.");
}

// Desktop app detection values were read from the apps themselves:
// CLAUDE_CODE_ENTRYPOINT from a Claude desktop session's environment, and the
// originator values from the ChatGPT.app bundle, which sets
// CODEX_INTERNAL_ORIGINATOR_OVERRIDE for the Codex agent it runs.
const REPLACEMENT = `**Desktop apps:** Check whether you are running inside a desktop app that can show HTML, charts, and forms inline in the conversation:

- Claude desktop app: \`CLAUDE_CODE_ENTRYPOINT\` is \`claude-desktop\`.
- Codex in the ChatGPT desktop app: \`CODEX_INTERNAL_ORIGINATOR_OVERRIDE\` is \`Codex Desktop\` or \`codex_work_desktop\`. Its inline display is the bundled \`visualize\` skill.

\`\`\`bash
echo "claude=\${CLAUDE_CODE_ENTRYPOINT:-} codex=\${CODEX_INTERNAL_ORIGINATOR_OVERRIDE:-}"
\`\`\`

In a desktop app, prefer the app's inline display. Use Glimpse there only when you need something inline display cannot do: a running script that blocks until the user answers, a window that stays visible outside the app (floating, status item, follow-cursor), or a UI for a script that runs without the agent. In a terminal (any other value, or both variables unset), use Glimpse as described below.

**Setup (glimpse-everything plugin):** \`glimpseui\` is installed into this plugin on first use. Before writing any Glimpse script, run this once per session. It installs \`glimpseui\` if needed, builds its native helper, and prints the absolute path of the installed package on stdout. That printed path is \`<RESOLVED_PATH>\` everywhere below.

\`\`\`bash
bash "\${CLAUDE_PLUGIN_ROOT:-\${CODEX_PLUGIN_ROOT:-}}/bin/glimpse-path.sh"
\`\`\`

If neither \`CLAUDE_PLUGIN_ROOT\` nor \`CODEX_PLUGIN_ROOT\` is set, run \`../../bin/glimpse-path.sh\` resolved relative to this skill file's directory instead. The first run can take a while (npm install plus a native build); progress goes to stderr. If it exits non-zero, show the user its stderr, which names the missing build tool.

**Import:** Always use the absolute path to \`glimpse.mjs\` within the installed package — the bare \`'glimpseui'\` specifier fails when scripts run from \`/tmp\` or anywhere without \`node_modules\`.`;

const frontmatterEnd = upstream.indexOf("\n---\n", 4);
if (!upstream.startsWith("---\n") || frontmatterEnd === -1) {
	fail("upstream SKILL.md has no YAML frontmatter.");
}
const frontmatter = upstream.slice(0, frontmatterEnd + 5);
const body = upstream.slice(frontmatterEnd + 5).replace(IMPORT_PARAGRAPH, () => REPLACEMENT);

const banner = `<!-- Generated by scripts/sync-skill.mjs from glimpseui@${installedVersion} skills/glimpse/SKILL.md. Do not edit by hand; run \`npm run sync-skill\`. -->\n`;
const output = applyPatch(`${frontmatter}${banner}${body}`);

if (check) {
	const current = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, "utf8") : "";
	if (current !== output) {
		fail("plugin/skills/glimpse/SKILL.md is out of date. Run `npm run sync-skill`.");
	}
	process.stdout.write("sync-skill: up to date\n");
} else {
	fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
	fs.writeFileSync(OUT_FILE, output);
	process.stdout.write(`sync-skill: wrote ${path.relative(REPO_ROOT, OUT_FILE)} from glimpseui@${installedVersion}\n`);
}
