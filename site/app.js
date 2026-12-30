// @ts-check
import { conferirTexto } from '../motor/conferencia.js';
import { COPIA, HTML, IDIOMAS } from './copia.js';
import { criarFluxo, miniatura } from './fluxo.js';
import { maisPerto } from './toque.js';
import { ligarPlanilha } from './planilha.js';
import { dia, num, pct, preencher, segundos, valorDe, valores } from './numeros.js';

/** @typedef {import('./copia.js').Idioma} Idioma */
/** @typedef {import('./copia.js').Chave} Chave */

const $ = /** @param {string} s */ (s) => /** @type {HTMLElement} */ (document.querySelector(s));
const D = JSON.parse($('#dados').textContent ?? '');
/** Tela em pé: a cena fica em cima e o texto embaixo. A mesma regra está em estilo.css. */
const EM_PE = matchMedia('(max-width: 539px), (max-width: 899px) and (orientation: portrait)');
const CALMO = matchMedia('(prefers-reduced-motion: reduce)');

function idiomaInicial() {
  const pedido = new URLSearchParams(location.search).get('lang');
  let guardado = null;
  try { guardado = localStorage.getItem('vg-lang'); } catch { /* armazenamento bloqueado */ }
  return IDIOMAS.find((i) => i === pedido) ?? IDIOMAS.find((i) => i === guardado) ?? 'pt';
}
/** @type {Idioma} */
let lang = idiomaInicial();
let numeros = valores(D, lang);
const k3 = () => IDIOMAS.indexOf(lang);
/** @param {Chave} k @param {Record<string, string>} [mais] */
const t = (k, mais) => preencher(COPIA[k][k3()], mais ? { ...numeros, ...mais } : numeros);
/** Nome em três línguas, como o motor guarda. @param {string[]} nomes */
const n3 = (nomes) => nomes[k3()];
/** @param {string} x */
const limpo = (x) => x.replace(/[&<>"]/g, (c) => /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const barra = /** @param {number | null} v @param {string} [classe] */ (v, classe = '') => (v === null ? `<span class="sem">${t('semLugar')}</span>` : `<span class="valor"><i class="${classe}" style="--v:${v}"></i><b>${pct(v, lang)}</b></span>`);

function aplicarTextos() {
  numeros = valores(D, lang);
  document.documentElement.lang = HTML[lang];
  document.title = t('titulo');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('descricao'));
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(/** @type {Chave} */ (el.getAttribute('data-t')), { x: el.getAttribute('data-x') ?? '' }); });
  document.querySelectorAll('[data-aria]').forEach((el) => el.setAttribute('aria-label', t(/** @type {Chave} */ (el.getAttribute('data-aria')))));
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)));
}

// ---------------------------------------------------------------- casos e laudos
/** @type {any} */
let historia = null;
/** @type {{ c: number, l: number }} */
const lido = { c: 0, l: 0 };

function desenharRegua() {
  if (!historia) return;
  const nomes = Object.entries(historia.metricas), laudoEm = new Map();
  historia.casos.forEach((/** @type {any} */ c, /** @type {number} */ ci) => c.laudos.forEach((/** @type {any} */ l, /** @type {number} */ li) => laudoEm.set(`${l.m}-${l.s}`, [ci, li])));
  $('#regua').innerHTML = nomes.map(([m, nome], k) => `<span class="fila" style="grid-row:${k + 1}">${n3(/** @type {any} */ (nome))}</span>${historia.semanas.map((/** @type {any} */ s, /** @type {number} */ w) => {
    const onde = laudoEm.get(`${m}-${s.s}`), em = `grid-row:${k + 1};grid-column:${w + 2}`;
    if (!onde) return `<i style="${em}"></i>`;
    const l = historia.casos[onde[0]].laudos[onde[1]], este = onde[0] === lido.c && onde[1] === lido.l;
    return `<button type="button" data-c="${onde[0]}" data-l="${onde[1]}" class="${l.firmeza}" tabindex="${este ? 0 : -1}" aria-pressed="${este}" style="${em}" aria-label="${limpo(`${n3(/** @type {any} */ (nome))}, ${dia(l.dia, lang)}: ${l.titulo[lang]}`)}" title="${limpo(`${dia(l.dia, lang)}: ${l.titulo[lang]}`)}"></button>`;
  }).join('')}`).join('');
}

function desenharLaudo() {
  if (!historia) return;
  const c = historia.casos[lido.c], l = c.laudos[lido.l], abertos = [...document.querySelectorAll('#laudo details')].map((d) => /** @type {HTMLDetailsElement} */ (d).open);
  $('#laudo').innerHTML = `
    <div class="laudo-topo"><p>${limpo(n3(historia.metricas[l.m]))}<br>${t('semanaDe', { x: dia(l.dia, lang) })}</p>
      <div class="vira"><button type="button" data-vira="-1" aria-label="${t('anterior')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-vira="1" aria-label="${t('proximo')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div></div>
    <h2>${limpo(l.titulo[lang])}</h2>
    <p class="leitura"><b>${valorDe(l.m, l.v, lang)}</b> <span>${{ pt: 'esperado', en: 'expected', es: 'esperado' }[lang]} ${valorDe(l.m, l.e, lang)}</span><em class="${l.firmeza}">${t(l.firmeza)}</em></p>
    <p class="fazer"><strong>${t('acao')}</strong>${limpo(l.fazer[lang])}</p>
    <p class="dono">${n3(historia.areas[l.area])}, ${t(l.prazo > 1 ? 'dias' : 'dia', { x: String(l.prazo) })}</p>
    <details><summary>${t('evidencias', { x: num(l.evidencias[lang].length, lang) })}</summary><ol>${l.evidencias[lang].map((/** @type {string} */ e) => `<li>${limpo(e)}</li>`).join('')}</ol></details>
    <details><summary>${t('contra', { x: num(l.provas.length, lang) })}</summary><ul class="provas">${l.provas.map((/** @type {[string, string]} */ [id, r]) => `<li class="${r}"><span>${t(/** @type {Chave} */ (`t${id}`))}</span> ${t(/** @type {Chave} */ (r === 'ressalva' ? 'comRessalva' : r))}</li>`).join('')}</ul></details>`;
  document.querySelectorAll('#laudo details').forEach((d, k) => { /** @type {HTMLDetailsElement} */ (d).open = abertos[k] ?? false; });
  document.querySelectorAll('#regua button').forEach((b) => {
    const este = b.getAttribute('data-c') === String(lido.c) && b.getAttribute('data-l') === String(lido.l);
    b.setAttribute('aria-pressed', String(este)); b.setAttribute('tabindex', este ? '0' : '-1');
  });
  cena?.focar(l.s - D.cena.de);
}

/** @param {number} c @param {number} [l] */
function abrirCaso(c, l) {
  lido.c = (c + historia.casos.length) % historia.casos.length;
  lido.l = l ?? historia.casos[lido.c].principal;
  desenharLaudo();
}
$('#laudo').addEventListener('click', (e) => {
  const passo = e.target instanceof Element ? e.target.closest('[data-vira]')?.getAttribute('data-vira') : null;
  if (!passo) return;
  abrirCaso(lido.c + Number(passo));
  /** @type {HTMLElement | null} */ (document.querySelector(`[data-vira="${passo}"]`))?.focus({ preventScroll: true });
});
$('#regua').addEventListener('click', (e) => {
  const b = maisPerto($('#regua'), e);
  if (b) abrirCaso(Number(b.dataset.c), Number(b.dataset.l));
});
$('#regua').addEventListener('keydown', (e) => {
  const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!passo || !historia) return;
  e.preventDefault();
  const todos = /** @type {HTMLElement[]} */ ([...document.querySelectorAll('#regua button')]), k = todos.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  const b = todos[(k + passo + todos.length) % todos.length];
  abrirCaso(Number(b.dataset.c), Number(b.dataset.l)); b.focus({ preventScroll: true });
});

// ---------------------------------------------------------------- cena 3D
/** @type {ReturnType<typeof import('./cena/cena.js').criarCena> | null} */
let cena = null;
async function ligarCena() {
  const percurso = $('#percurso'), tela = /** @type {HTMLCanvasElement} */ ($('#cena')), rotulos = $('#rotulos');
  try {
    const { criarCena } = await import('./cena/cena.js');
    cena = criarCena({ tela, dados: D.cena, parada: CALMO.matches });
  } catch (e) { document.documentElement.classList.add('sem-cena'); console.warn('sem WebGL, o site segue sem a cena', e); return; }
  const centros = /** @type {HTMLElement[]} */ ([$('.abertura'), ...document.querySelectorAll('.passo')]);
  let visivel = true, agendado = 0, larguras = /** @type {number[]} */ ([]);
  const medir = () => {
    const w = tela.clientWidth, h = tela.clientHeight, estreita = EM_PE.matches;
    cena?.medir(w, h, Math.min(devicePixelRatio, estreita ? 1.5 : 1.75), estreita ? 0 : 0.34, estreita ? (h < 620 ? -0.24 : -0.34) : h < 540 ? 0.2 : 0);
  };
  const progresso = () => {
    const meio = innerHeight / 2, em = centros.map((s) => { const r = s.getBoundingClientRect(); return r.top + r.height / 2; });
    if (em[0] >= meio) return 0;
    const k = em.findIndex((y) => y > meio);
    if (k < 0) return centros.length - 1;
    // cada momento descansa perto do próprio texto e só anda no meio do caminho
    const f = (meio - em[k - 1]) / (em[k] - em[k - 1]);
    return k - 1 + Math.max(0, Math.min(1, (f - 0.22) / 0.56));
  };
  const rotular = () => {
    const { momento, forca, lista } = /** @type {NonNullable<typeof cena>} */ (cena).rotulos();
    const chave = `${momento}-${lang}`;
    if (rotulos.dataset.chave !== chave) { rotulos.dataset.chave = chave; rotulos.innerHTML = lista.map((a) => `<span class="${a.lado}">${rotulo(momento, a.id)}</span>`).join(''); larguras = [...rotulos.children].map((x) => /** @type {HTMLElement} */ (x).offsetWidth); }
    rotulos.style.opacity = String(Math.max(0, forca * 2.4 - 1.4));
    // o rótulo não sai da tela, e quem bateria em outro já escrito dá a vez
    const w = tela.clientWidth, h = tela.clientHeight, postos = /** @type {[number, number, number][]} */ ([]);
    lista.forEach((a, k) => {
      const e = /** @type {HTMLElement} */ (rotulos.children[k]), l = larguras[k], y = a.y * h, meio = a.lado === 'cima' ? l / 2 : 0;
      const esq = Math.max(10, Math.min(w - l - 10, a.x * w - meio)), bate = postos.some(([x0, x1, y0]) => esq < x1 + 6 && esq + l > x0 - 6 && Math.abs(y - y0) < 17);
      if (!bate) postos.push([esq, esq + l, y]);
      e.style.opacity = bate ? '0' : '1';
      e.style.transform = `translate(${(esq + meio).toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  };
  const quadro = /** @param {number} ms */ (ms) => {
    agendado = 0;
    if (!cena || !visivel || document.hidden) return;
    cena.ir(CALMO.matches ? Math.round(progresso()) : progresso());
    cena.desenhar(ms / 1000);
    rotular();
    if (!CALMO.matches) agendar();
  };
  const agendar = () => { if (!agendado) agendado = requestAnimationFrame(quadro); };
  new ResizeObserver(() => { medir(); agendar(); }).observe(tela);
  new IntersectionObserver(([x]) => { visivel = x.isIntersecting; if (visivel) agendar(); }).observe(percurso);
  document.addEventListener('visibilitychange', agendar);
  addEventListener('scroll', agendar, { passive: true });
  if (matchMedia('(pointer: fine)').matches && !CALMO.matches) addEventListener('pointermove', (e) => cena?.olhar((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
  // em pé, o texto para onde cabe inteiro
  const alturas = new ResizeObserver((v) => requestAnimationFrame(() => v.forEach(({ target }) => /** @type {HTMLElement} */ (target).style.setProperty('--alto', `${/** @type {HTMLElement} */ (target).offsetHeight}px`))));
  document.querySelectorAll('.passo-texto').forEach((x) => alturas.observe(x));
  medir(); desenharLaudo(); agendar();
  document.documentElement.classList.add('com-cena');
}

/** @param {string} momento @param {string} id */
function rotulo(momento, id) {
  if (momento === 'vigia') return n3(D.metricas[id]);
  if (momento === 'onde') return `<b>${id}</b>`;
  if (momento === 'porque') return `<b>${pct(D.cena.fatores.find((/** @type {any} */ f) => f.nome === id).parte, lang)}</b> ${t(/** @type {Chave} */ (`f${id}`))}`;
  if (momento === 'provas') return t(/** @type {Chave} */ (`t${id}`));
  if (id === 'agora') return t('rAgora', { x: numeros.prazoAgora });
  if (id === 'sugerido') return t('rNovo', { x: numeros.prazoNovo });
  return t('rLimite', { x: pct(D.cena.regua.superior, lang, 1) });
}

// ---------------------------------------------------------------- negócio e evidência
function desenharMedidas() {
  const areas = Object.entries(D.areas).sort((a, b) => b[1].n - a[1].n), maior = areas[0][1].n;
  $('#areas').innerHTML = `<table class="barras"><thead class="so-leitor"><tr><th>${t('areaCol')}</th><th>${t('pedidosCol')}</th></tr></thead><tbody>${areas.map(([, a]) => `<tr><th scope="row">${n3(a.nome)}</th><td><span class="valor"><i class="calmo" style="--v:${a.n / maior}"></i><b>${num(a.n, lang)}</b></span></td></tr>`).join('')}</tbody></table>`;
  const g = D.prova.geral;
  $('#provas-medidas').innerHTML = /** @type {[number, Chave][]} */ ([[g.causa, 'e2'], [g.viu, 'e1'], [g.semCulpado, 'e4'], [g.naoAfirma, 'e3']]).map(([v, k]) => `<div><dt>${t(k)}</dt><dd>${pct(v, lang)}</dd></div>`).join('');
  const metodos = /** @type {[Chave, number][]} */ ([['mContra', g.onde], ['mAdt', g.adtributor], ['mCon', g.maiorContribuicao], ['mVar', g.maiorVariacao]]);
  $('#metodos').innerHTML = `<table class="barras"><tbody>${metodos.map(([k, v]) => `<tr><th scope="row">${t(k)}</th><td>${barra(v, k === 'mContra' ? '' : 'calmo')}</td></tr>`).join('')}</tbody></table>`;
  $('#tipos').innerHTML = `<table class="tipos"><thead><tr><td></td><th scope="col">${t('colViu')}</th><th scope="col">${t('colCausa')}</th><th scope="col">${t('colOnde')}</th></tr></thead><tbody>${Object.entries(D.prova.tipos).map(([k, m]) => `<tr><th scope="row">${t(/** @type {Chave} */ (`x${k}`))}</th>${[m.viu, m.causa, m.onde].map((v) => `<td>${barra(v, 'calmo')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const ia = D.n8n.ia;
  $('#ia-numeros').innerHTML = /** @type {[string, Chave][]} */ ([[`${num(ia.primeira, lang)} / ${num(ia.textos, lang)}`, 'iaR1'], [num(ia.segunda, lang), 'iaR2'], [num(ia.reserva, lang), 'iaR3'], [segundos(ia.msPorTexto / 1000, lang), 'iaR4']]).map(([v, k]) => `<div><dt>${t(k)}</dt><dd>${v}</dd></div>`).join('');
}

// ---------------------------------------------------------------- fluxos
const fluxo = criarFluxo({ tela: $('#tela-fluxo'), aberto: $('#no-aberto'), fluxos: D.fluxos, tempos: D.n8n.nos, t, idioma: () => lang });
let camada = 1, larguraDoFluxo = 0;
// girar o aparelho troca o desenho deitado pelo desenho em pé
new ResizeObserver(([x]) => { const l = Math.round(x.contentRect.width); if (larguraDoFluxo && l !== larguraDoFluxo) requestAnimationFrame(() => fluxo.desenhar()); larguraDoFluxo = l; }).observe($('#tela-fluxo'));
function desenharPilha() {
  $('#pilha').innerHTML = `<div class="iso" aria-hidden="true">${D.fluxos.map((/** @type {any} */ f, /** @type {number} */ k) => `<div class="camada" data-k="${k}" style="--k:${D.fluxos.length - 1 - k}">${miniatura(f)}</div>`).join('')}</div><div class="nomes">${D.fluxos.map((/** @type {any} */ f, /** @type {number} */ k) => `<button type="button" data-k="${k}">${limpo(f.nome.replace(' · ', ' '))}</button>`).join('')}</div>`;
  escolherCamada(camada);
}
/** @param {number} k */
function escolherCamada(k) {
  camada = k;
  const f = D.fluxos[k];
  document.querySelectorAll('#pilha [data-k]').forEach((x) => { const este = x.getAttribute('data-k') === String(k); x.classList.toggle('escolhida', este); if (x.tagName === 'BUTTON') x.setAttribute('aria-pressed', String(este)); });
  $('#fluxo-nome').textContent = f.nome.replace(' · ', ' ');
  $('#fluxo-nota').textContent = t(/** @type {Chave} */ (`f${f.nome[0]}`));
  $('#baixar').setAttribute('href', `fluxos/${f.arquivo}`);
  fluxo.desenhar(f);
  $('#rodar').hidden = !fluxo.temExecucao();
  $('#flu-tempo').textContent = fluxo.temExecucao() ? t('fluTempo', { x: dia(D.n8n.semanaDosNos[f.arquivo] ?? D.n8n.semanaDosNos.padrao, lang) }) : '';
}
$('#pilha').addEventListener('click', (e) => { const x = e.target instanceof Element ? e.target.closest('[data-k]') : null; if (x) escolherCamada(Number(x.getAttribute('data-k'))); });
$('#pilha').addEventListener('pointerover', (e) => { const k = e.target instanceof Element ? e.target.closest('[data-k]')?.getAttribute('data-k') : null; document.querySelectorAll('.camada').forEach((x) => x.classList.toggle('perto', x.getAttribute('data-k') === k)); });
$('#pilha').addEventListener('pointerleave', () => document.querySelectorAll('.camada').forEach((x) => x.classList.remove('perto')));
$('#rodar').addEventListener('click', () => fluxo.rodar());

// ---------------------------------------------------------------- conferência da IA
const PROVA_IA = [{ id: 'E1', texto: D.evidenciaDoPrazo }];
const FRASES = /** @type {[Chave, string][]} */ ([['iaB', 'O prazo prometido encurtou 81%.'], ['iaA', 'O prazo prometido caiu de 17,8 para 11,6 dias, o que responde por 81% da mudança.'], ['iaD', 'O prazo prometido foi de 11,6 para 17,8 dias.'], ['iaC', 'O prazo prometido caiu para 9 dias.']]);
const frase = /** @type {HTMLTextAreaElement} */ ($('#frase'));
frase.value = FRASES[0][1];
function conferir() {
  const saida = $('#veredito'), texto = frase.value.trim();
  if (!texto) { saida.className = 'veredito'; saida.textContent = t('iaVazia'); return; }
  const parte = { texto, fatos: ['E1'] }, cheio = { texto: 'ok', fatos: ['E1'] };
  const r = conferirTexto({ o_que_mudou: cheio, por_que: parte, o_que_fazer: cheio }, PROVA_IA), erro = r.semProva[0];
  saida.className = `veredito ${erro ? 'nao' : 'sim'}`;
  saida.textContent = erro ? t(erro.motivo === 'sentido' ? 'iaSentido' : erro.motivo === 'nome' ? 'iaNome' : 'iaNumero', { x: erro.trecho }) : t('iaSim');
  document.querySelectorAll('#prontas button').forEach((b, k) => b.setAttribute('aria-pressed', String(FRASES[k][1] === frase.value)));
}
function desenharConferencia() {
  $('#ia-evidencia').textContent = D.evidenciaDoPrazo;
  $('#prontas').innerHTML = FRASES.map(([k], j) => `<button type="button" data-j="${j}">${t(k)}</button>`).join('');
  conferir();
}
frase.addEventListener('input', conferir);
$('#prontas').addEventListener('click', (e) => { const j = e.target instanceof Element ? e.target.closest('button')?.dataset.j : null; if (j) { frase.value = FRASES[Number(j)][1]; conferir(); } });

// ---------------------------------------------------------------- laboratório
const problema = /** @type {HTMLSelectElement} */ ($('#t-problema')), lugar = /** @type {HTMLSelectElement} */ ($('#t-lugar'));
/** @type {any} */
let ultimo = null;
function desenharFormulario() {
  const antes = problema.value || 'promessa', l = lugar.value;
  problema.innerHTML = Object.keys(D.laboratorio).map((k) => `<option value="${k}">${t(/** @type {Chave} */ (`x${k}`))}</option>`).join('');
  problema.value = antes;
  desenharLugares(l);
  const f = /** @type {HTMLInputElement | null} */ (document.querySelector('#t-forca input:checked'))?.value ?? '2';
  $('#t-forca').innerHTML = /** @type {Chave[]} */ (['tFraca', 'tMedia', 'tForte']).map((k, j) => `<label><input type="radio" name="forca" value="${j}" ${String(j) === f ? 'checked' : ''}><span>${t(k)}</span></label>`).join('');
}
function desenharLugares(/** @type {string} */ antes = '') {
  const { lugares } = D.laboratorio[problema.value];
  lugar.innerHTML = lugares.length ? lugares.map((/** @type {any} */ x, /** @type {number} */ k) => `<option value="${k}">${limpo(x.nome ? x.nome[lang] : t('tPais'))}</option>`).join('') : `<option value="-1">${t('tPais')}</option>`;
  if ([...lugar.options].some((o) => o.value === antes)) lugar.value = antes;
  lugar.disabled = lugar.options.length < 2;
}
problema.addEventListener('change', () => { desenharLugares(); if (!ultimo) desenharAchado(); });

/** @type {Promise<any> | null} */
let motor = null;
const ligarMotor = () => (motor ??= import('./laboratorio.js').then((m) => m.abrirLaboratorio(new URL('dados/', location.href))).catch((e) => { motor = null; throw e; }));

$('#plantio').addEventListener('submit', async (e) => {
  e.preventDefault();
  const alvo = $('#achado'), ficha = D.laboratorio[problema.value], escolha = ficha.lugares[Number(lugar.value)] ?? null;
  const forca = Number(/** @type {HTMLInputElement} */ (document.querySelector('#t-forca input:checked')).value);
  alvo.setAttribute('aria-busy', 'true'); alvo.innerHTML = `<p class="espera">${t(motor ? 'tInvestigando' : 'tCarregando')}</p>`;
  try {
    const lab = await ligarMotor();
    alvo.innerHTML = `<p class="espera">${t('tInvestigando')}</p>`;
    await new Promise((r) => { setTimeout(r, 30); });
    ultimo = { nome: problema.value, escolha, r: lab.plantar({ nome: problema.value, leitura: ficha.leitura, filtros: escolha?.filtros ?? [], forca: ficha.forcas[forca] }) };
    desenharAchado();
  } catch (erro) { console.error(erro); alvo.innerHTML = `<p class="espera">${t('tErro')}</p>`; }
  alvo.removeAttribute('aria-busy');
});

function desenharAchado() {
  const alvo = $('#achado');
  if (!ultimo) { alvo.innerHTML = `<p class="espera">${t('tDica', { x: dia(D.laboratorio[problema.value].dia, lang) })}</p>`; return; }
  const { nome, escolha, r } = ultimo, l = r.textos?.[lang], ficha = D.laboratorio[nome];
  const v = !r.viu ? null : r.firmeza === 'inconclusiva' ? 'tNaoAfirma' : r.causa ? (r.lugar ? 'tAcertou' : 'tSoCausa') : 'tErrou';
  alvo.innerHTML = `
    <div class="plantado"><h3>${t('tPlantado')}</h3><dl><div><dt>${t('tCausa')}</dt><dd>${t(/** @type {Chave} */ (`x${nome}`))}</dd></div><div><dt>${t('tOnde')}</dt><dd>${limpo(escolha?.nome ? escolha.nome[lang] : t('tPais'))}</dd></div><div><dt>${t('tAfetados')}</dt><dd>${num(r.afetados, lang)}</dd></div><div><dt>${t('tIndicador')}</dt><dd>${n3(D.metricas[ficha.metrica])}</dd></div></dl></div>
    <div class="encontrado ${v === 'tAcertou' ? 'certo' : ''}"><h3>${t('tAchado')}</h3>${r.viu ? `<p class="sentenca">${t(/** @type {Chave} */ (v))}</p><h4>${limpo(l.titulo)}</h4><p class="fazer"><strong>${t('acao')}</strong>${limpo(l.fazer)}</p><details><summary>${t('evidencias', { x: num(l.evidencias.length, lang) })}</summary><ol>${l.evidencias.map((/** @type {string} */ x) => `<li>${limpo(x)}</li>`).join('')}</ol></details>` : `<p class="sentenca">${t('tNaoViu', { v: valorDe(ficha.metrica, r.leitura.valor, lang), i: valorDe(ficha.metrica, r.leitura.inferior, lang), u: valorDe(ficha.metrica, r.leitura.superior, lang) })}</p>`}</div>`;
}

// ---------------------------------------------------------------- a planilha da pessoa
const planilha = ligarPlanilha({ $, t, idioma: () => lang, limpo });

// ---------------------------------------------------------------- menu do celular
const abreMenu = $('#abre-menu'), menu = /** @param {boolean} sim */ (sim) => { document.documentElement.classList.toggle('menu-aberto', sim); abreMenu.setAttribute('aria-expanded', String(sim)); };
abreMenu.addEventListener('click', () => menu(abreMenu.getAttribute('aria-expanded') !== 'true'));
$('#menu').addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('a')) menu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && abreMenu.getAttribute('aria-expanded') === 'true') { menu(false); abreMenu.focus(); } });
document.addEventListener('pointerdown', (e) => { if (e.target instanceof Element && !e.target.closest('.barra')) menu(false); });

// ---------------------------------------------------------------- início
function desenharTudo() { aplicarTextos(); desenharRegua(); desenharLaudo(); desenharMedidas(); desenharPilha(); desenharConferencia(); desenharFormulario(); desenharAchado(); planilha.desenhar(); }
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
  lang = /** @type {Idioma} */ (b.getAttribute('data-lang'));
  try { localStorage.setItem('vg-lang', lang); } catch { /* armazenamento bloqueado */ }
  const u = new URL(location.href); u.searchParams.set('lang', lang); history.replaceState(null, '', u);
  desenharTudo();
}));

// grão da película, sorteado uma vez e repetido
const grao = document.createElement('canvas'); grao.width = grao.height = 160;
const lapis = grao.getContext('2d');
if (lapis) {
  const img = lapis.createImageData(160, 160);
  for (let k = 0; k < img.data.length; k += 4) { const v = Math.random() * 255; img.data.set([v, v, v, 34], k); }
  lapis.putImageData(img, 0, 0);
  document.documentElement.style.setProperty('--grao', `url(${grao.toDataURL()})`);
}

desenharTudo();
fetch('dados/historia.json').then((r) => { if (!r.ok) throw new Error(`historia.json: ${r.status}`); return r.json(); }).then((h) => { historia = h; desenharRegua(); abrirCaso(h.casos.length - 1); }).catch((e) => { console.error(e); $('.mesa').hidden = true; });
ligarCena();
