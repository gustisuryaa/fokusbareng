// Jarak sudut terluar kotak angka ke batas dalam stroke SVG, dalam piksel CSS.
export function inspectTimer({ box, cx, cy, radius, width, height, clipped, lines }) {
  const x = Math.max(Math.abs(box.left - cx), Math.abs(box.right - cx))
  const y = Math.max(Math.abs(box.top - cy), Math.abs(box.bottom - cy))
  const gap = radius - Math.hypot(x, y)
  const visible = box.left >= 0 && box.top >= 0 && box.right <= width && box.bottom <= height
  const pass = gap > 0 && visible && lines === 1 && !clipped && box.right > box.left && box.bottom > box.top
  return { pass, gap: Number(gap.toFixed(2)) }
}
