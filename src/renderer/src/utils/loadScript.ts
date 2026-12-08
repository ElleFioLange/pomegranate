import { resolveFileUrl } from './fileUrl'

/**
 * Loads a script by URL, or by file name from Pomegranate's file server. `before` runs right
 * before the script does: evalPatch uses it to point Hydra extensions at the patch's own Hydra
 * (sources/hydra/extensions.ts). The script is fetched and run at once in the global scope, so
 * nothing else can run between `before` and the script (a script tag runs later, when another
 * layer may have taken over), its mistakes reject the promise, and it can run again on the next
 * Run. A script the page may not fetch (no CORS) loads with a script tag instead.
 */
export default async function loadScript(url: string, before?: () => void): Promise<void> {
  const src = resolveFileUrl(url)
  let code: string | null = null
  try {
    const response = await fetch(src)
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
    code = await response.text()
  } catch {
    code = null
  }
  before?.()
  if (code !== null) {
    // Indirect eval: the global scope, as a script tag would run it
    ;(0, eval)(`${code}\n//# sourceURL=${src}`)
    return
  }
  await new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = resolve
    script.onerror = () => reject(new Error(`Couldn't load ${url}`))
    document.head.appendChild(script)
  })
}
