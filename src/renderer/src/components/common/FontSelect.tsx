import {
  BUNDLED_FONTS,
  GENERIC_FONTS,
  fontStack,
  loadSystemFonts,
  useSystemFonts
} from '@renderer/utils/fonts'

type FontSelectProps = {
  value: string
  onChange: (font: string) => void
  title?: string
}

/** Picks a font: Pomegranate's own, CSS's generic families, then every font on the system */
export default function FontSelect({ value, onChange, title }: FontSelectProps) {
  const systemFonts = useSystemFonts().filter((font) => !BUNDLED_FONTS.includes(font))
  const known = [...BUNDLED_FONTS, ...GENERIC_FONTS, ...systemFonts]
  // A saved font that isn't installed here still shows as chosen
  const missing = value !== '' && !known.includes(value)
  return (
    <select
      value={value}
      onChange={({ target }) => onChange(target.value)}
      className="bg-stone-900 border border-stone-700 text-xs px-1 py-0.5 cursor-pointer min-w-0"
      title={title}
      // Chromium may only list the system's fonts during a click, so ask again on one
      onPointerDown={() => void loadSystemFonts()}
      style={{ fontFamily: fontStack(value) }}
    >
      <optgroup label="Pomegranate">
        {BUNDLED_FONTS.map((font) => (
          <option key={font} value={font}>
            {font.replace('Monaspace ', 'monaspace ').toLowerCase()}
          </option>
        ))}
      </optgroup>
      <optgroup label="Generic">
        {GENERIC_FONTS.map((font) => (
          <option key={font} value={font}>
            {font}
          </option>
        ))}
      </optgroup>
      {systemFonts.length > 0 && (
        <optgroup label="System">
          {systemFonts.map((font) => (
            <option key={font} value={font}>
              {font}
            </option>
          ))}
        </optgroup>
      )}
      {missing && <option value={value}>{value} (not installed)</option>}
    </select>
  )
}
