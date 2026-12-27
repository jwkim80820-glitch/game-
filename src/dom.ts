// HUD text is refreshed many times a second: touch the DOM only when it changes,
// so unchanged text costs no re-parse, layout or repaint.
export function text(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value
}
const written = new WeakMap<Element, { source: string; result: string }>()
export function markup(node: Element, source: string) {
  const last = written.get(node)
  // innerHTML reads back normalised, and other code may have written the node since.
  if (last?.source === source && node.innerHTML === last.result) return
  node.innerHTML = source
  written.set(node, { source, result: node.innerHTML })
}
