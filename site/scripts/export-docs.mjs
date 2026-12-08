// Exports the app's built-in docs (src/renderer/src/docs) to JSON for the website, so the
// site's docs page always says exactly what the app's docs panel says.
//
// The docs modules import CodeMirror (through Hydra's autocomplete) and read navigator.platform,
// neither of which exists in Node. CodeMirror is stubbed out and the docs are built twice, once
// as macOS and once as Windows/Linux, so the shortcuts read right on either.

import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..");
const renderer = join(site, "..", "src", "renderer", "src");
const require = createRequire(import.meta.url);

// Aliased imports name a file without its extension
const withExtension = (base) =>
  [".ts", ".tsx", ".js", "/index.ts"].map((ext) => base + ext).find(existsSync) ?? base;

// Every import of these resolves to a callable proxy that returns itself
const STUBBED = /^@codemirror\/|^@lezer\/|^prettier/;

// The names the app imports from a stubbed module, read from its source
let sources;
async function importedNames(module) {
  sources ??= await Promise.all(
    (await readdir(renderer, { recursive: true }))
      .filter((file) => /\.(ts|tsx|js)$/.test(file))
      .map((file) => readFile(join(renderer, file), "utf8")),
  );
  const names = new Set();
  const pattern = new RegExp(
    `import\\s+(?:type\\s+)?\\{([^}]*)\\}\\s+from\\s+['"]${module.replace(/[/.]/g, "\\$&")}['"]`,
    "g",
  );
  for (const source of sources)
    for (const match of source.matchAll(pattern))
      for (const part of match[1].split(","))
        if (part.trim()) names.add(part.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]);
  return names;
}

const stubs = {
  name: "stubs",
  setup(b) {
    b.onResolve({ filter: /^@renderer\// }, (args) => ({
      path: withExtension(join(renderer, args.path.slice("@renderer/".length))),
    }));
    b.onResolve({ filter: STUBBED }, (args) => ({ path: args.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, async (args) => {
      const names = await importedNames(args.path);
      return {
        contents: [
          "const p = new Proxy(function () {}, { get: () => p, apply: () => p, construct: () => p });",
          ...[...names].map((name) => `export const ${name} = p;`),
          "export default p;",
        ].join("\n"),
        loader: "js",
      };
    });
    // hydra-synth comes from the site's own node_modules
    b.onResolve({ filter: /^hydra-synth\// }, (args) => ({
      path: require.resolve(args.path, { paths: [site] }),
    }));
  },
};

const entry = `
import { POMEGRANATE_DOCS } from "@renderer/docs/pomegranateDocs";
import { HYDRA_DOCS } from "@renderer/docs/hydraDocs";
import { formatShortcut } from "@renderer/utils/shortcuts";
const withKeys = (entries) =>
  entries.map((e) => ({ ...e, keys: e.keys ? e.keys.map(formatShortcut) : undefined }));
export default { pomegranate: withKeys(POMEGRANATE_DOCS), hydra: withKeys(HYDRA_DOCS) };
`;

const result = await build({
  stdin: { contents: entry, resolveDir: renderer, loader: "js" },
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  plugins: [stubs],
  resolveExtensions: [".ts", ".tsx", ".js", ".mjs"],
  logLevel: "error",
});

const code = result.outputFiles[0].text;

function run(platform) {
  const module = { exports: {} };
  const navigator = { platform };
  new Function("module", "exports", "require", "navigator", code)(
    module,
    module.exports,
    require,
    navigator,
  );
  return module.exports.default;
}

const out = join(site, "content");
await mkdir(out, { recursive: true });
const docs = { mac: run("MacIntel"), other: run("Win32") };
await writeFile(join(out, "docs.json"), JSON.stringify(docs));

const count = (d) => d.pomegranate.length + d.hydra.length;
console.log(`docs: ${count(docs.mac)} entries exported to content/docs.json`);
