// @ts-check
import { segundos } from './numeros.js';

/** @typedef {import('./copia.js').Idioma} Idioma */
/** @typedef {{ nome: string, tipo: string, x: number, y: number, dentro: { tipo: string, texto: string, linhas?: number } | null }} No */
/** @typedef {{ arquivo: string, nome: string, nos: No[], liga: [string, string, number][] }} Fluxo */

/** Um sinal por família de nó, desenhado em 24 por 24. */
const SINAL = /** @type {Record<string, string>} */ ({
  code: 'M9 7l-5 5 5 5M15 7l5 5-5 5', postgres: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  if: 'M4 12h6M10 12c4 0 3-6 7-6h3M10 12c4 0 3 6 7 6h3', httpRequest: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  executeWorkflow: 'M4 5h9v6H4zM11 14h9v6h-9zM8 11v6h3', executeWorkflowTrigger: 'M4 12h13M12 7l5 5-5 5M20 5v14', webhook: 'M4 12h13M12 7l5 5-5 5M20 5v14',
  scheduleTrigger: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2', wait: 'M9 5v14M15 5v14', merge: 'M4 6h4c4 0 3 6 7 6h5M4 18h4c4 0 3-6 7-6', splitInBatches: 'M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4', errorTrigger: 'M12 4l9 16H3zM12 10v5M12 17.5v.5',
});
const ESCALA = { x: 0.56, apertada: 0.332, y: 0.6, lado: 46, topo: 26, esq: 42 };

/** Aperta a distância entre os nós para o fluxo caber na largura, até o limite em que o nome ainda se lê. @param {Fluxo} f @param {number} [largura] */
function medidas(f, largura = 0) {
  const xs = f.nos.map((n) => n.x), minX = Math.min(...xs), vao = Math.max(1, Math.max(...xs) - minX);
  const x = largura ? Math.max(ESCALA.apertada, Math.min(ESCALA.x, (largura - 2 * ESCALA.esq - ESCALA.lado) / vao)) : ESCALA.x;
  const minY = Math.min(...f.nos.map((n) => n.y));
  const em = new Map(f.nos.map((n) => [n.nome, { x: (n.x - minX) * x + ESCALA.esq, y: (n.y - minY) * ESCALA.y + ESCALA.topo }]));
  const w = Math.max(...[...em.values()].map((p) => p.x)) + ESCALA.lado + ESCALA.esq, h = Math.max(...[...em.values()].map((p) => p.y)) + ESCALA.lado + 72;
  return { em, w, h, nome: Math.min(118, 230 * x - 5) };
}

/** @param {{ x: number, y: number }} a @param {{ x: number, y: number }} b */
function curva(a, b) {
  const L = ESCALA.lado, x1 = a.x + L, y1 = a.y + L / 2, x2 = b.x, y2 = b.y + L / 2;
  // ligação que volta passa por baixo dos nós
  if (x2 < x1) { const y = Math.max(y1, y2) + 58; return `M${x1} ${y1}C${x1 + 40} ${y1} ${x1 + 40} ${y} ${(x1 + x2) / 2} ${y}S${x2 - 40} ${y2} ${x2} ${y2}`; }
  const m = Math.max(24, (x2 - x1) / 2);
  return `M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}`;
}

/** Em pé, cada nó ganha uma linha, na ordem do fluxo, e os ramos viram colunas. @param {Fluxo} f @param {number} largura */
function medidasEmPe(f, largura) {
  const ys = [...new Set(f.nos.map((n) => n.y))].sort((a, b) => a - b), ramo = Math.min(40, (largura * 0.2) / Math.max(1, ys.length - 1));
  const ordem = [...f.nos].sort((a, b) => a.x - b.x || a.y - b.y);
  const em = new Map(ordem.map((n, k) => [n.nome, { x: 24 + ys.indexOf(n.y) * ramo, y: 8 + k * 66 }]));
  return { em, w: largura, h: ordem.length * 66 + 4, nome: 0 };
}
/** @param {{ x: number, y: number }} a @param {{ x: number, y: number }} b */
function curvaEmPe(a, b) {
  const L = ESCALA.lado, x1 = a.x + L / 2, y1 = a.y + L, x2 = b.x + L / 2, y2 = b.y;
  if (y2 < y1) return `M${a.x} ${a.y + L / 2}C10 ${a.y + L / 2} 10 ${a.y + L / 2} 10 ${a.y - 10}V${b.y + L}C10 ${b.y + L / 2} 10 ${b.y + L / 2} ${b.x} ${b.y + L / 2}`;
  const m = Math.min(20, (y2 - y1) / 2);
  return `M${x1} ${y1}C${x1} ${y1 + m} ${x2} ${y1} ${x2} ${y1 + m}V${y2}`;
}

const svg = /** @param {string} dentro @param {string} atributos */ (dentro, atributos) => `<svg ${atributos}>${dentro}</svg>`;
const protege = /** @param {string} t */ (t) => t.replace(/[&<>"]/g, (c) => /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Miniatura para a pilha de camadas. @param {Fluxo} f */
export function miniatura(f) {
  const { em, w, h } = medidas(f), L = ESCALA.lado;
  return svg(`${f.liga.map(([a, b]) => `<path d="${curva(/** @type {any} */ (em.get(a)), /** @type {any} */ (em.get(b)))}"/>`).join('')}${f.nos.map((n) => { const p = /** @type {any} */ (em.get(n.nome)); return `<rect x="${p.x}" y="${p.y}" width="${L}" height="${L}" rx="9"/>`; }).join('')}`, `viewBox="0 0 ${w} ${h - 40}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"`);
}

/**
 * @param {{ tela: HTMLElement, aberto: HTMLElement, fluxos: Fluxo[], tempos: Record<string, { no: string, inicio: number, ms: number, vezes: number }[]>, t: (k: import('./copia.js').Chave) => string, idioma: () => Idioma }} o
 */
export function criarFluxo({ tela, aberto, fluxos, tempos, t, idioma }) {
  let atual = fluxos[0], escolhido = '', relogio = 0;

  /** @param {Fluxo} f */
  function desenhar(f = atual) {
    atual = f; clearTimeout(relogio);
    // abre já no primeiro nó que tem regra, para a pessoa ver o que há dentro
    if (!f.nos.some((n) => n.nome === escolhido)) escolhido = (f.nos.find((n) => n.dentro && n.tipo === 'code') ?? f.nos.find((n) => n.dentro))?.nome ?? '';
    // onde deitado só caberia arrastando de lado, o fluxo desce
    const emPe = tela.clientWidth < 560 || (innerWidth <= 1080 && medidas(f, tela.clientWidth).w > tela.clientWidth + 1), { em, w, h, nome } = emPe ? medidasEmPe(f, tela.clientWidth) : medidas(f, tela.clientWidth), liga = emPe ? curvaEmPe : curva, medido = new Map((tempos[f.arquivo] ?? []).map((x) => [x.no, x]));
    tela.innerHTML = `<div class="desenho ${emPe ? 'em-pe' : ''}" style="width:${w}px;height:${h}px;--nome:${nome}px">${svg(f.liga.map(([a, b]) => `<path data-de="${protege(a)}" data-para="${protege(b)}" d="${liga(/** @type {any} */ (em.get(a)), /** @type {any} */ (em.get(b)))}"/>`).join(''), `width="${w}" height="${h}" aria-hidden="true"`)}${f.nos.map((n) => {
      const p = /** @type {any} */ (em.get(n.nome)), m = medido.get(n.nome);
      return `<button type="button" class="no" data-no="${protege(n.nome)}" aria-pressed="${n.nome === escolhido}" style="left:${p.x}px;top:${p.y}px;--x:${p.x}px"><i>${svg(`<path d="${SINAL[n.tipo] ?? SINAL.code}"/>`, 'viewBox="0 0 24 24" aria-hidden="true"')}</i><span>${protege(n.nome)}</span>${m ? `<small>${tempo(m.ms)}</small>` : ''}</button>`;
    }).join('')}</div>`;
    detalhar();
  }
  const tempo = /** @param {number} ms */ (ms) => (ms >= 1000 ? segundos(ms / 1000, idioma()) : `${Math.max(1, Math.round(ms))} ms`);

  function detalhar() {
    const n = atual.nos.find((x) => x.nome === escolhido);
    tela.querySelectorAll('.no').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-no') === escolhido)));
    if (!n) { aberto.innerHTML = `<p>${t('noAbrir')}</p>`; return; }
    aberto.innerHTML = `<h4>${protege(n.nome)}</h4>${n.dentro ? `<pre tabindex="0"><code>${protege(n.dentro.texto)}</code></pre>` : `<p>${t('semCodigo')}</p>`}`;
  }

  tela.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('.no') : null;
    if (!b) return;
    escolhido = b.getAttribute('data-no') ?? '';
    detalhar();
    // no celular a regra pode ficar fora da tela: leva a pessoa até ela
    if (innerWidth <= 1080 && aberto.getBoundingClientRect().top > innerHeight - 90) aberto.scrollIntoView({ block: 'center' });
  });

  /** Acende os nós na ordem em que rodaram de verdade, com o tempo encurtado. */
  function rodar() {
    clearTimeout(relogio);
    const ordem = [...(tempos[atual.arquivo] ?? [])].sort((a, b) => a.inicio - b.inicio);
    tela.querySelectorAll('.feito, .vivo').forEach((x) => x.classList.remove('feito', 'vivo'));
    let k = 0;
    const passo = () => {
      tela.querySelectorAll('.vivo').forEach((x) => { x.classList.remove('vivo'); x.classList.add('feito'); });
      const m = ordem[k++];
      if (!m) return;
      const b = /** @type {HTMLElement | null} */ (tela.querySelector(`.no[data-no="${CSS.escape(m.no)}"]`));
      b?.classList.add('vivo');
      const antes = new Set(ordem.slice(0, k).map((x) => x.no));
      tela.querySelectorAll('path[data-para]').forEach((x) => { if (x.getAttribute('data-para') === m.no && antes.has(x.getAttribute('data-de') ?? '')) x.classList.add('feito'); });
      if (b && tela.querySelector('.em-pe')) b.scrollIntoView({ block: 'nearest' });
      else if (b) tela.scrollTo({ left: b.offsetLeft - tela.clientWidth / 2, behavior: 'smooth' });
      relogio = window.setTimeout(passo, 220 + Math.min(1300, Math.sqrt(m.ms) * 9));
    };
    passo();
  }
  return { desenhar, rodar, temExecucao: () => (tempos[atual.arquivo] ?? []).length > 0 };
}
