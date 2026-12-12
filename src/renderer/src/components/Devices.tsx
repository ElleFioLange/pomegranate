import Header from './common/Header'
import { DeviceOption, useDevicesStore } from '@renderer/stores/useDevicesStore'

type DeviceSelectProps = {
  label: string
  devices: DeviceOption[]
  value: string | null
  onChange: (deviceId: string | null) => void
}

function DeviceSelect({ label, devices, value, onChange }: DeviceSelectProps) {
  const missing = value !== null && !devices.some(({ deviceId }) => deviceId === value)
  return (
    <label className="grid grid-cols-[80px_minmax(0,1fr)] gap-2 items-center">
      <span>{label}</span>
      <select
        value={value ?? ''}
        onChange={({ target }) => onChange(target.value || null)}
        className="bg-stone-900 border border-stone-700 text-xs px-1 py-0.5 cursor-pointer truncate"
        title={`The ${label} patches use`}
      >
        <option value="">system default</option>
        {devices.map(({ deviceId, label }) => (
          <option key={deviceId} value={deviceId}>
            {label}
          </option>
        ))}
        {missing && <option value={value}>not connected</option>}
      </select>
    </label>
  )
}

/**
 * The microphone and camera patches use. Changing either re-runs every layer's last evaluated
 * patch on the new device (sources/hydra/devices.ts); Poiesis switches its audio capture.
 */
export default function Devices() {
  const { microphones, cameras, microphone, camera, setMicrophone, setCamera } = useDevicesStore()

  return (
    <div className="flex flex-col h-full">
      <Header title="DEVICES" panel="devices" />
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 text-xs flex flex-col gap-2 font-neon">
        <DeviceSelect
          label="microphone"
          devices={microphones}
          value={microphone}
          onChange={setMicrophone}
        />
        <DeviceSelect label="camera" devices={cameras} value={camera} onChange={setCamera} />
      </div>
    </div>
  )
}
