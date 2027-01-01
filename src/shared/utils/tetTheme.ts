/** Seasonal visual-only theme. The dates use Vietnam time (UTC+7), not the device's timezone. */
export const TET_DINH_MUI_START = Date.UTC(2026, 11, 31, 17)
export const TET_DINH_MUI_END = Date.UTC(2027, 1, 21, 17)

export function isTetTheme(search: string, now = Date.now()) {
  const value = new URLSearchParams(search).get('tet')
  if (value === '0' || value === 'false') return false
  if (value === '1' || value === 'true') return true
  return now >= TET_DINH_MUI_START && now < TET_DINH_MUI_END
}

export const tetTheme = isTetTheme(typeof location === 'undefined' ? '' : location.search)
