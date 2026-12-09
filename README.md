# Pomegranate

Hi! Here's a repo walkthrough I made for anyone who looks at this between now (monday at 3am) and saturday when I (hopefully) have it cleaned up and not ridiculously messy and broken
https://youtu.be/XcjRbLw4HAY

A poetic livecode VJ application: a Hydra-only live video mixer, built as an Electron app with
React and TypeScript. Homepage: https://pom.ellelm.com

- **Hydra layers**: run any number of [Hydra](https://hydra.ojack.xyz) patches, each with its own
  editor, output monitors (o0–o7), patch preview (Cmd+Enter) and speed control.
- **Mixer**: alpha, blend mode, order and on/off for each layer's graphics and editor text, presets,
  and crossfades into the performance window (Cmd+Shift+P).
- **Preview mode** (Cmd+Alt+P): rehearse a second mix, then cut (Cmd+Enter) or fade
  (Cmd+Shift+Enter) it to live.
- **Poiesis**: a poem typed line by line whose words run as keywords from a JavaScript config
  (`.mjs`), changing the program on its way out. The default config is
  `resources/configs/default.mjs`.
- **Beat clock** with tap tempo (Cmd+T), downbeat (Cmd+D) and auto beat matching from the
  microphone; Hydra arrays follow it.
- **Recording** of the performance window, sessions (`.pom`), built-in docs (Cmd+Shift+D).

With no folder picked, the file browser lists the example patches in `resources/examples`.

Poiesis is optional and on by default. Run or build with `VITE_POMEGRANATE_POIESIS=false` to leave
it out, e.g. `VITE_POMEGRANATE_POIESIS=false pnpm dev`.

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Project Setup

### Install

Uses pnpm 12. Its settings (allowed build scripts and the hydra-synth patch in
`patches/`) live in `pnpm-workspace.yaml`.

```bash
$ pnpm install
```

### Development

```bash
$ pnpm dev
```

### Build

```bash
# For windows
$ pnpm build:win

# For macOS
$ pnpm build:mac

# For Linux
$ pnpm build:linux
```

Targets (`electron-builder.yml`): a dmg on macOS (arm64 and x64; `build:mac` packages the local
Electron, so only the host arch), an NSIS installer on Windows (x64), and AppImage and deb on Linux
(x64 and arm64). The icon is `build/icon.png`. Builds aren't notarized and don't auto-update.
