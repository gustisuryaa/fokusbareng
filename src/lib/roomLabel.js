// Penanda room "#XXXX": 4 karakter terakhir roomId, huruf kapital. Hanya tampilan.
export function roomTag(roomId) {
  return `#${String(roomId).slice(-4).toUpperCase()}`
}
