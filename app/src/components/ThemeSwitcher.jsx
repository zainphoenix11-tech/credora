import { useRef } from 'react'
import { ImagePlus, Layers, Moon, Sun, X } from 'lucide-react'
import { GLASS_WALLPAPERS } from '../utils/theme'

const MODE_OPTIONS = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
  { id: 'glass', label: 'Glass', Icon: Layers },
]

export default function ThemeSwitcher({
  settings,
  onChangeMode,
  onChangePreset,
  onUploadWallpaper,
  onClearWallpaper,
  compact = false,
  showWallpaperControls = false,
}) {
  const fileInputRef = useRef(null)

  const handleFilePick = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) return
    // Guard localStorage quota (~2 MB max image)
    if (file.size > 2 * 1024 * 1024) {
      onUploadWallpaper(null, 'Image must be under 2 MB — keeping gradient preset.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadWallpaper(reader.result, null)
      }
    }
    reader.onerror = () => {
      onUploadWallpaper(null, 'Could not read image file — keeping gradient preset.')
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className={`theme-switcher-wrap ${compact ? 'compact' : ''}`}>
      <div className="theme-switcher" role="group" aria-label="Color theme">
        {MODE_OPTIONS.map(({ id, label, Icon }) => {
          const active = settings.mode === id
          return (
            <button
              key={id}
              type="button"
              className={`theme-btn ${active ? 'active' : ''}`}
              aria-pressed={active}
              title={`Switch to ${label} theme`}
              onClick={() => onChangeMode(id)}
            >
              <Icon size={13} aria-hidden="true" />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      {showWallpaperControls && settings.mode === 'glass' ? (
        <div className="wallpaper-picker" aria-label="Glass wallpaper presets">
          <div className="wallpaper-picker-head">
            <span>Backdrop</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                className="wallpaper-upload-btn"
                title="Choose local wallpaper image (max 2 MB)"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={12} aria-hidden="true" />
                <span>Photo</span>
              </button>
              {settings.customWallpaper ? (
                <button
                  type="button"
                  className="wallpaper-upload-btn"
                  title="Remove custom wallpaper"
                  aria-label="Remove custom wallpaper"
                  onClick={onClearWallpaper}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleFilePick}
            />
          </div>
          <div className="wallpaper-swatches">
            {GLASS_WALLPAPERS.map((preset) => {
              const active =
                !settings.customWallpaper && settings.glassPreset === preset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`wallpaper-swatch ${active ? 'active' : ''}`}
                  style={{ background: preset.swatch }}
                  title={preset.label}
                  aria-label={`Use ${preset.label} backdrop`}
                  aria-pressed={active}
                  onClick={() => onChangePreset(preset.id)}
                />
              )
            })}
          </div>
        </div>
      ) : null}
    </div>
  )
}
