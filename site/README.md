# Pomegranate's website

The site Pomegranate is released from, in the style of art.ellelm.com and dev.ellelm.com: the same
Next.js and Tailwind set-up, Cormorant type and palette, with the pomegranate flower opening the
corner menu.

- `/` the flower, with About, Screens, Download and Docs around it
- `/about` what Pomegranate is and does
- `/screens` screenshots, in art.ellelm.com's gallery
- `/download` the newest GitHub release's builds for macOS, Windows and Linux, read from the
  GitHub API at most once an hour, so publishing a release puts it here by itself. Until there's a
  release it says the first one is on its way, and how to build from source.
- `/docs` the app's built-in docs, searchable. `scripts/export-docs.mjs` exports them from
  `src/renderer/src/docs` before every `pnpm dev` and `pnpm build`, so they always match the app.

```bash
cd site
pnpm install
pnpm dev        # http://localhost:3000
pnpm build
```

## Deploying

On Vercel, import this repository with **Root Directory** set to `site`, and keep "Include files
outside the root directory" on, since the docs are built from the app's source. Then add the
domain, for example `pomegranate.ellelm.com`.

## Releasing builds

The download page lists the assets of the newest release that isn't a draft or prerelease:
`.dmg`/`.zip` for macOS, `.exe` for Windows, `.AppImage`/`.deb`/`.snap` for Linux, which is what
`electron-builder.yml` makes. Upload them to a GitHub release and the page picks them up within the
hour.
