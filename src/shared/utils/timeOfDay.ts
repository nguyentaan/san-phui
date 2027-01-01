import type { TimeOfDay } from '../types/game'

export const TIME_OF_DAY_KEY = 'san-phui-time-of-day'

/** The explicit preview URL takes precedence; invalid or absent values fall back to the stored choice. */
export function resolveTimeOfDay(search: string, stored: string | null): TimeOfDay {
  const query = new URLSearchParams(search).get('time')
  if (query === 'day' || query === 'night') return query
  return stored === 'day' ? 'day' : 'night'
}

export function readTimeOfDay(): TimeOfDay {
  let stored: string | null = null
  try { stored = localStorage.getItem(TIME_OF_DAY_KEY) } catch { /* browser storage may be unavailable */ }
  return resolveTimeOfDay(typeof location === 'undefined' ? '' : location.search, stored)
}

export function writeTimeOfDay(value: TimeOfDay) {
  try { localStorage.setItem(TIME_OF_DAY_KEY, value) } catch { /* choice lasts until reload */ }
}
