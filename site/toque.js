// @ts-check
/** Alvo pequeno demais para o dedo: o toque vale para o botão mais perto, até 32 px. @param {HTMLElement} area @param {Event} e @param {boolean} [soLado] ignora a altura */
export function maisPerto(area, e, soLado = false) {
  const certo = e.target instanceof Element ? e.target.closest('button') : null;
  if (certo) return certo;
  const { clientX: x, clientY: y } = /** @type {MouseEvent} */ (e);
  let melhor = /** @type {HTMLButtonElement | null} */ (null), perto = 32;
  for (const b of area.querySelectorAll('button')) {
    const r = b.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), soLado ? 0 : Math.max(r.top - y, 0, y - r.bottom));
    if (d < perto) { perto = d; melhor = b; }
  }
  return melhor;
}
