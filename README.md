# glimpse-everything

The [Glimpse](https://github.com/hazat/glimpse) skill, packaged as a plugin for **[Claude Code](https://docs.anthropic.com/en/docs/claude-code)** and **[Codex CLI](https://github.com/openai/codex)**.

Glimpse opens a native WebView window from Node in under 50ms. The agent can show HTML, collect input through dialogs and forms, render Markdown or charts, or float a status widget, and get the user's response back as JSON.

pi already supports Glimpse directly (`pi install npm:glimpseui`), so this repo does not ship a pi package.

## Install

### Claude Code

```bash
/plugin marketplace add danmactough/glimpse-everything
/plugin install glimpse@glimpse-everything
```

Claude uses the skill on its own when a task calls for UI. To invoke it directly: `/glimpse:glimpse`.

### Codex CLI

```bash
codex plugin marketplace add danmactough/glimpse-everything
```

Then enable the plugin in Codex. Codex uses the skill on its own when a task calls for UI. To invoke it directly: `$glimpse`.

### Requirements

- Node.js 22+ and npm on `PATH`
- macOS: Xcode Command Line Tools (`xcode-select --install`) to build the native window helper
- Linux: Rust plus GTK4/WebKitGTK dev packages for the native helper, or any Chromium-based browser as a fallback
- Windows: .NET 8 SDK

## How it reuses Glimpse

Nothing from Glimpse is copied by hand.

- **Code:** `plugin/package.json` pins `glimpseui`. The first time the skill runs, `plugin/bin/glimpse-path.sh` runs `npm install` inside the installed plugin, builds the native helper if the host skipped install scripts, and prints the package path. The agent imports `glimpse.mjs` from that path.
- **Skill:** `plugin/skills/glimpse/SKILL.md` is generated from the `SKILL.md` inside the pinned `glimpseui` package by `scripts/sync-skill.mjs`. The only change is the paragraph that tells the agent where `glimpse.mjs` lives, because upstream assumes the skill sits inside the npm package.

## Updating to a new Glimpse release

1. Change the `glimpseui` version in `plugin/package.json`
2. Run `npm install`
3. Run `npm run sync-skill`
4. Run `npm version <patch|minor|major>` to bump every manifest

`npm run check-skill` exits non-zero if the committed skill does not match the installed `glimpseui`.
