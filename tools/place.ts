/** A position in degrees, WGS84. */
export type Place = { readonly lat: number; readonly lon: number }

/** Metres between two positions, on a sphere: close enough for pins a few dozen metres apart. */
export const metres = (a: Place, b: Place): number => {
  const radians = Math.PI / 180
  const dLat = (b.lat - a.lat) * radians
  const dLon = (b.lon - a.lon) * radians
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * Math.sin(dLon / 2) ** 2
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h))
}
