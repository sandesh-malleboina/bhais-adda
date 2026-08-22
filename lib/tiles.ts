import type { ResolvedTheme } from './theme'

/**
 * CARTO's Positron and Dark Matter as plain raster tiles: no key, no account,
 * and a real dark basemap rather than an inverted light one. Shared so every
 * map in the app agrees — the pin picker used to serve light OSM tiles while
 * the main map was dark, which looked like a bug because it was one.
 *
 * {r} asks for @2x on retina screens. Attribution must credit CARTO alongside
 * OpenStreetMap.
 */
export const TILES: Record<ResolvedTheme, string> = {
  light: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
  dark: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
}

export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, ' +
  '&copy; <a href="https://carto.com/attributions">CARTO</a>'

export const TILE_OPTIONS = { maxZoom: 19, subdomains: 'abcd', attribution: TILE_ATTRIBUTION }
