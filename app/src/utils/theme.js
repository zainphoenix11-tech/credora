/**
 * Theme preference persistence for Credora.
 * Stored separately under `credora_theme_v1` so ledger data (`credora_v1`)
 * is never touched when switching themes or wallpapers.
 */

export const THEME_STORAGE_KEY = 'credora_theme_v1'

export const THEME_MODES = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'glass', label: 'Glass' },
]

export const GLASS_WALLPAPERS = [
  {
    id: 'violet-slate',
    label: 'Violet Slate',
    swatch: 'linear-gradient(135deg, #2e1f47 0%, #1c2238 55%, #0f1320 100%)',
  },
  {
    id: 'midnight-blue',
    label: 'Midnight Blue',
    swatch: 'linear-gradient(135deg, #172a57 0%, #131c33 55%, #0b0f1c 100%)',
  },
  {
    id: 'smoky-graphite',
    label: 'Smoky Graphite',
    swatch: 'linear-gradient(135deg, #323642 0%, #1d2029 55%, #111319 100%)',
  },
  {
    id: 'aurora-dusk',
    label: 'Aurora Dusk',
    swatch: 'linear-gradient(135deg, #153a45 0%, #272047 55%, #101321 100%)',
  },
]

const VALID_MODES = new Set(THEME_MODES.map((m) => m.id))
const VALID_PRESETS = new Set(GLASS_WALLPAPERS.map((p) => p.id))

export const DEFAULT_THEME_SETTINGS = {
  mode: 'light',
  glassPreset: 'violet-slate',
  customWallpaper: '',
}

export function loadThemeSettings() {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (!raw) return DEFAULT_THEME_SETTINGS
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return DEFAULT_THEME_SETTINGS
    return {
      mode: VALID_MODES.has(parsed.mode) ? parsed.mode : 'light',
      glassPreset: VALID_PRESETS.has(parsed.glassPreset)
        ? parsed.glassPreset
        : 'violet-slate',
      customWallpaper:
        typeof parsed.customWallpaper === 'string' &&
        parsed.customWallpaper.startsWith('data:image/')
          ? parsed.customWallpaper
          : '',
    }
  } catch {
    return DEFAULT_THEME_SETTINGS
  }
}

export function saveThemeSettings(settings) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    // Fallback without customWallpaper if quota is exceeded
    try {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        JSON.stringify({
          mode: settings.mode,
          glassPreset: settings.glassPreset,
          customWallpaper: '',
        }),
      )
      return false
    } catch {
      return false
    }
  }
}

export function applyThemeToDocument(settings) {
  const root = document.documentElement
  const mode = VALID_MODES.has(settings?.mode) ? settings.mode : 'light'
  const preset = VALID_PRESETS.has(settings?.glassPreset)
    ? settings.glassPreset
    : 'violet-slate'

  root.dataset.theme = mode
  root.dataset.glassPreset = preset
  if (mode === 'glass' && settings?.customWallpaper) {
    root.style.setProperty('--glass-custom-bg', `url("${settings.customWallpaper}")`)
    root.dataset.glassCustom = 'true'
  } else {
    root.style.removeProperty('--glass-custom-bg')
    delete root.dataset.glassCustom
  }
}
