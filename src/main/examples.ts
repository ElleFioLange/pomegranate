import { app } from 'electron'
import { join, sep } from 'path'

/**
 * The example patches that ship with Pomegranate: `resources/examples` in the repo. Add .js patches
 * (and any images or videos they load by name) there; example configs go in `resources/configs`. In a built app the
 * folder is unpacked from the asar, so it's a plain folder, but it belongs to the app: saving a
 * patch from it asks where instead.
 */
export function examplesFolder(): string {
  return join(app.getAppPath(), 'resources', 'examples').replace(
    `app.asar${sep}`,
    `app.asar.unpacked${sep}`
  )
}

/**
 * The example Poiesis configs that ship with Pomegranate: `resources/configs` in the repo, with
 * default.mjs, the config a new Poiesis layer starts with. The config browser's examples.
 */
export function configExamplesFolder(): string {
  return join(app.getAppPath(), 'resources', 'configs').replace(
    `app.asar${sep}`,
    `app.asar.unpacked${sep}`
  )
}

/** Whether saving into the examples writes the repo's copy (dev) rather than the app's own */
export const examplesWritable = (): boolean => !app.isPackaged

/** A file in the app's resources folder (unpacked from the asar in a built app) */
export function resourceFile(name: string): string {
  return join(app.getAppPath(), 'resources', name).replace(
    `app.asar${sep}`,
    `app.asar.unpacked${sep}`
  )
}
