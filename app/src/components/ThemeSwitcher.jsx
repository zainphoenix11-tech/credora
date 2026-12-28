import { useRef } from 'react'
import { ImagePlus, Layers, Moon, Sun, X } from 'lucide-react'
import { GLASS_WALLPAPERS, isGlassMode } from '../utils/theme'

const BASE_MODES = [
  { id: 'light', label: 'Light', title: 'Light theme', Icon: Sun },
  { id: 'dark', label: 'Dark', title: 'Dark theme', Icon: Moon },
]

const GLASS_MODES = [
  { id: 'glass', label: 'Glass', title: 'Standard Glass (cyan / violet)', dotClass: 'cyan' },
  { id: 'glass-red', label: 'Crimson', title: 'Crimson Glass (ruby / ember red)', dotClass: 'red' },
  { id: 'glass-gold', label: 'Auric', title: 'Auric Glass (amber / champagne gold)', dotClass: 'gold' },
]

export default function ThemeSwitcher({
  settings,
  onChangeMode,
  onChangePreset,
  onUploadWallpaper,
  onClearWallpaper,
  showWallpaperControls = false,
}) {
  const fileInputRef = useRef(null)
  const inGlass = isGlassMode(settings.mode)

  const handleFilePick = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) return
    // Guard localStorage quota (~2 MB max image)
    if (file.size > 2 * 1024 * 1024) {
      onUploadWallpaper(null, 'Image must be under 2 MB — keeping animated gradient.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadWallpaper(reader.result, null)
      }
    }
    reader.onerror = () => {
      onUploadWallpaper(null, 'Could not read image file — keeping animated gradient.')
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="theme-switcher-wrap" role="group" aria-label="Color theme">
      <div className="theme-switcher theme-switcher-base">
        {BASE_MODES.map(({ id, label, title, Icon }) => {
          const active = settings.mode === id
          return (
            <button
              key={id}
              type="button"
              className={`theme-btn ${active ? 'active' : ''}`}
              aria-pressed={active}
              title={title}
              onClick={() => onChangeMode(id)}
            >
              <Icon size={13} aria-hidden="true" />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      <div className="theme-switcher theme-switcher-glass" aria-label="Glass theme variants">
        {GLASS_MODES.map(({ id, label, title, dotClass }) => {
          const active = settings.mode === id
          return (
            <button
              key={id}
              type="button"
              className={`theme-btn theme-glass-btn ${dotClass} ${active ? 'active' : ''}`}
              aria-pressed={active}
              title={title}
              onClick={() => onChangeMode(id)}
            >
              <span className={`theme-dot ${dotClass}`} aria-hidden="true" />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      {showWallpaperControls && inGlass ? (
        <div className="wallpaper-picker" aria-label="Glass backdrop options">
          <div className="wallpaper-picker-head">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Layers size={12} aria-hidden="true" />
              {settings.mode === 'glass' ? 'Backdrop' : 'Ambient Photo'}
            </span>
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
          {settings.mode === 'glass' ? (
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
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
