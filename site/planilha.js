// @ts-check
/** A parte do site em que a pessoa traz a própria planilha. Tudo roda no navegador dela. */
import { Recusa, inicioDo, investigar, leiturasDo, preparar } from '../motor/livre.js';
import { MAX_LINHAS, etapasDe, lerTexto, sugerir, tabelar } from '../motor/planilha.js';
import { dia, num } from './numeros.js';
import { maisPerto } from './toque.js';
import { escrever } from './parecer-livre.js';

const LIMITE = 40 * 1024 * 1024;

/** @param {{ $: (s: string) => HTMLElement, t: (k: import('./copia.js').Chave, mais?: Record<string, string>) => string, idioma: () => import('./copia.js').Idioma, limpo: (x: string) => string }} o */
export function ligarPlanilha({ $, t, idioma, limpo }) {
  /** @type {import('../motor/planilha.js').Tabela | null} */
  let tabela = null;
  /** @type {import('../motor/livre.js').Escolha} */
  let escolha = { tipo: 'soma', data: -1, valor: -1, divisor: -1, dims: [], etapas: [], melhor: 'sobe', brasil: true };
  /** @type {import('../motor/livre.js').Pronto | null} */
  let pronto = null;
  /** @type {ReturnType<typeof investigar> | null} */
  let exame = null;
  let arquivo = '', simulada = false, semana = -1;
  let recado = /** @type {{ k: any, x?: Record<string, string> } | null} */ (null);
  const entrada = /** @type {HTMLInputElement} */ ($('#s-arquivo')), colar = /** @type {HTMLTextAreaElement} */ ($('#s-colar')), solta = $('#s-solta'), form = $('#s-form'), saida = $('#s-saida');

  /** @param {() => Promise<import('../motor/planilha.js').Tabela>} ler @param {string} nome @param {Partial<typeof escolha>} [ja] @param {boolean} [ehSimulada] @param {boolean} [mostrar] */
  async function abrir(ler, nome, ja = {}, ehSimulada = false, mostrar = true) {
    recado = { k: 'sLendo' }; exame = null; pronto = null; tabela = null; arquivo = nome; simulada = ehSimulada; desenhar();
    await new Promise((r) => { setTimeout(r, 30); });
    try {
      const x = await ler();
      if (x.linhas < 2 || x.colunas.length < 1) throw new Recusa('vazio');
      tabela = x;
      const s = sugerir(x);
      escolha = { tipo: s.valor >= 0 ? 'soma' : 'contagem', data: s.data, valor: s.valor, divisor: numericas().find((k) => k !== s.valor) ?? -1, dims: s.dims, etapas: s.etapas, melhor: 'sobe', brasil: true, ...ja };
      recado = null;
      calcular(true);
      // no celular o parecer fica abaixo das colunas
      if (mostrar && matchMedia('(max-width: 1080px)').matches) saida.scrollIntoView({ block: 'start' });
    } catch (e) { console.warn(e); recado = e instanceof Recusa ? daRecusa(e) : { k: 'sErroLer' }; desenhar(); }
  }
  const numericas = () => (tabela?.colunas ?? []).map((c, k) => (c.tipo === 'numero' ? k : -1)).filter((k) => k >= 0);
  /** @param {Recusa} e */
  const daRecusa = (e) => ({ k: /** @type {any} */ ({ semData: 'sSemData', poucoPeriodo: e.numeros.mes ? 'sPoucoMes' : 'sPouco', poucoVolume: 'sPoucoVolume', negativo: 'sNegativo', vazio: 'sVazio' })[e.motivo], x: { x: String(e.numeros.tem ?? '') } });

  /** @param {boolean} [ultima] volta para o período mais novo */
  function calcular(ultima = false) {
    if (!tabela) return;
    exame = null; pronto = null; recado = null;
    try {
      pronto = preparar(tabela, escolha);
      const l = pronto.leituras;
      if (ultima || !l.some((x) => x.semana === semana)) semana = l[l.length - 1].semana;
      exame = investigar(pronto, semana);
    } catch (e) { if (!(e instanceof Recusa)) console.error(e); recado = e instanceof Recusa ? daRecusa(e) : { k: 'tErro' }; }
    desenhar();
  }

  const opcoes = /** @param {number[]} l @param {number} v */ (l, v) => l.map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${limpo(tabela?.colunas[k].nome ?? '')}</option>`).join('');
  function desenharFormulario() {
    form.hidden = !tabela;
    if (!tabela) return;
    const c = tabela.colunas, todas = c.map((_, k) => k), ns = numericas(), datas = todas.filter((k) => c[k].tipo === 'data'), e = escolha;
    const grupos = todas.filter((k) => k !== e.data && k !== e.valor && c[k].distintos >= 2 && c[k].distintos <= 300 && (c[k].tipo === 'texto' || (c[k].tipo === 'numero' && c[k].inteiro && c[k].distintos <= 30 && !e.etapas.includes(k))));
    const etapas = e.tipo === 'soma' ? ns.filter((k) => k !== e.valor && !c[k].negativo) : [];
    const caixa = /** @param {string} nome @param {number[]} l @param {number[]} marcadas */ (nome, l, marcadas) => `<div class="caixas">${l.map((k) => `<label><input type="checkbox" name="${nome}" value="${k}" ${marcadas.includes(k) ? 'checked' : ''}><span>${limpo(c[k].nome)}</span></label>`).join('')}</div>`;
    const tipos = /** @type {[typeof e.tipo, import('./copia.js').Chave][]} */ ([['soma', 'sSoma'], ['razao', 'sRazao'], ['media', 'sMedia'], ['contagem', 'sContagem']]);
    form.innerHTML = `
      <p class="s-nome">${limpo(arquivo)} <small>${t('sLinhas', { x: num(tabela.linhas, idioma()) })}</small></p>
      <label><span>${t('sConta')}</span><select name="tipo">${tipos.filter(([k]) => k === 'contagem' || (k === 'razao' ? ns.length > 1 : ns.length > 0)).map(([k, x]) => `<option value="${k}" ${k === e.tipo ? 'selected' : ''}>${t(x)}</option>`).join('')}</select></label>
      ${e.tipo === 'contagem' ? '' : `<label><span>${t('sColuna')}</span><select name="valor">${opcoes(ns, e.valor)}</select></label>`}
      ${e.tipo === 'razao' ? `<label><span>${t('sDivisor')}</span><select name="divisor">${opcoes(ns, e.divisor)}</select></label>` : ''}
      ${datas.length ? `<label><span>${t('sData')}</span><select name="data">${opcoes(datas, e.data)}</select></label>` : ''}
      <label><span>${t('sBom')}</span><select name="melhor"><option value="sobe" ${e.melhor === 'sobe' ? 'selected' : ''}>${t('sSobe')}</option><option value="desce" ${e.melhor === 'desce' ? 'selected' : ''}>${t('sDesce')}</option></select></label>
      ${grupos.length ? `<fieldset><legend>${t('sGrupos')}</legend>${caixa('dims', grupos, e.dims)}</fieldset>` : ''}
      ${etapas.length ? `<fieldset><legend>${t('sEtapas')}</legend>${caixa('etapas', etapas, e.etapas)}</fieldset>` : ''}
      <label class="uma"><input type="checkbox" name="brasil" ${e.brasil ? 'checked' : ''}><span>${t('sBrasil')}</span></label>`;
  }

  /** Série com a faixa normal. @param {import('../motor/carta.js').Leitura[]} l @param {string} nome @param {boolean} toca cada período abre ao toque */
  function grafico(l, nome, toca) {
    const p = /** @type {import('../motor/livre.js').Pronto} */ (pronto), W = 720, H = 220, m = 12, u = p.unidade;
    const alto = Math.max(...l.map((x) => Math.max(x.valor, Math.min(x.superior, x.esperado * 3)))) * 1.06, baixo = Math.min(...l.map((x) => Math.min(x.valor, x.inferior))) * 0.94;
    const x = /** @param {number} s */ (s) => m + (p.leituras.length < 2 ? 0.5 : (s - p.leituras[0].semana) / (p.periodos - 1 - p.leituras[0].semana)) * (W - 2 * m), y = /** @param {number} v */ (v) => H - 14 - ((Math.min(v, alto) - baixo) / (alto - baixo || 1)) * (H - 28);
    const risco = /** @param {typeof l} q @param {'valor'|'esperado'|'superior'|'inferior'} c */ (q, c) => q.map((k) => `${x(k.semana).toFixed(1)} ${y(k[c]).toFixed(1)}`).join('L');
    const mostrar = /** @param {number} v */ (v) => (p.percentual ? `${num(v * 100, idioma(), 1)}%` : num(v * u, idioma(), v * u >= 100 ? 0 : 2));
    return `<figure><figcaption>${limpo(nome)}</figcaption><div class="serie ${toca ? '' : 'menorzinha'}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="faixa-normal" d="M${risco(l, 'superior')}L${risco([...l].reverse(), 'inferior')}Z"/><path class="esperado" d="M${risco(l, 'esperado')}"/><path class="linha" d="M${risco(l, 'valor')}"/></svg>
      ${l.map((k) => { const cara = `class="${k.fora ? 'fora' : ''} ${k.semana === semana ? 'este' : ''}" style="left:${(x(k.semana) / W) * 100}%;top:${(y(k.valor) / H) * 100}%" title="${dia(inicioDo(p, k.semana), idioma())}: ${mostrar(k.valor)}" aria-hidden="true"`; return toca ? `<button type="button" tabindex="-1" data-s="${k.semana}" ${cara}></button>` : `<i ${cara}></i>`; }).join('')}</div></figure>`;
  }

  function desenharSaida() {
    if (!tabela || !pronto || !exame) {
      saida.innerHTML = `<p class="espera">${t(recado?.k ?? 'sEspera', recado?.x)}</p>`;
      return;
    }
    const r = escrever(pronto, tabela, exame, idioma()), i = idioma();
    const doGrupo = r.lugar && exame.achado ? leiturasDo(pronto, exame.achado.onde.filtros) : [];
    const avisos = [...pronto.avisos.map((a) => t(/** @type {any} */ ({ incompleto: 'sAvisoFim', semData: 'sAvisoData', cortado: 'sAvisoCorte' })[a.id], { x: num(a.n, i) })), ...(tabela.linhas >= MAX_LINHAS ? [t('sAvisoCorte', { x: num(MAX_LINHAS, i) })] : []), ...(tabela.dataDuvidosa ? [t('sAvisoDma')] : [])];
    saida.innerHTML = `
      <div class="s-topo"><label><span>${t(pronto.passo === 'mes' ? 'sMes' : 'sSemana')}</span><select id="s-semana">${[...pronto.leituras].reverse().map((l) => `<option value="${l.semana}" ${l.semana === semana ? 'selected' : ''}>${dia(inicioDo(/** @type {any} */ (pronto), l.semana), i)}${l.fora ? `, ${t('sFora')}` : ''}</option>`).join('')}</select></label>${simulada ? `<p class="menor">${t('sSimulada')}</p>` : ''}</div>
      <div class="series">${grafico(pronto.leituras, t('sTotal'), true)}${doGrupo.length > 1 ? grafico(doGrupo, r.lugar, false) : ''}<p class="legenda">${t('sLegenda')}</p></div>
      <div class="s-parecer" tabindex="-1"><p class="s-firmeza ${r.firmeza}">${t(r.firmeza === 'normal' ? 'sNormal' : /** @type {any} */ (r.firmeza))}</p><h3>${limpo(r.titulo)}</h3><p class="fazer"><strong>${t('acao')}</strong>${limpo(r.fazer)}</p></div>
      <div class="s-detalhes"><div><h4>${t('sEvidencias')}</h4><ul>${r.evidencias.map((x) => `<li>${limpo(x)}</li>`).join('')}</ul></div>
      ${r.provas.length ? `<div><h4>${t('contra', { x: num(r.provas.length, i) })}</h4><ul class="provas">${r.provas.map((p) => `<li class="${p.resultado}"><span>${t(/** @type {any} */ (`t${p.id}`))}</span> ${t(/** @type {any} */ (p.resultado === 'ressalva' ? 'comRessalva' : p.resultado))}</li>`).join('')}</ul></div>` : ''}</div>
      ${avisos.length ? `<p class="menor">${avisos.map(limpo).join(' ')}</p>` : ''}
      <p class="s-levar"><button type="button" class="acao" data-levar="copiar">${t('sCopiar')}</button><button type="button" class="acao" data-levar="baixar">${t('sBaixar')}</button><span role="status" id="s-aviso"></span></p>`;
  }
  function desenhar() { desenharFormulario(); desenharSaida(); }

  function emTexto() {
    if (!tabela || !pronto || !exame) return '';
    const r = escrever(pronto, tabela, exame, idioma());
    return `# ${r.titulo}\n\n${t(r.firmeza === 'normal' ? 'sNormal' : /** @type {any} */ (r.firmeza))}. ${arquivo}.${simulada ? ` ${t('sSimulada')}` : ''}\n\n## ${t('acao')}\n\n${r.fazer}\n\n## ${t('sEvidencias')}\n\n${r.evidencias.map((x) => `- ${x}`).join('\n')}\n${r.provas.length ? `\n## ${t('contra', { x: String(r.provas.length) })}\n\n${r.provas.map((p) => `- ${t(/** @type {any} */ (`t${p.id}`))}: ${t(/** @type {any} */ (p.resultado === 'ressalva' ? 'comRessalva' : p.resultado))}`).join('\n')}\n` : ''}`;
  }

  /** @param {File} f */
  function abrirArquivo(f) {
    if (f.size > LIMITE) { recado = { k: 'sGrande' }; tabela = null; desenhar(); return; }
    abrir(async () => {
      const b = await f.arrayBuffer(), u = new Uint8Array(b);
      if (u[0] === 0x50 && u[1] === 0x4b) return tabelar(await (await import('./xlsx.js')).lerXlsx(b));
      if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('xls antigo');
      // Excel em português salva CSV em Windows-1252, e exportação de anúncio costuma vir em UTF-16
      if ((u[0] === 0xff && u[1] === 0xfe) || (u[0] === 0xfe && u[1] === 0xff)) return lerTexto(new TextDecoder(u[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(b));
      try { return lerTexto(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch { return lerTexto(new TextDecoder('windows-1252').decode(b)); }
    }, f.name);
  }
  entrada.addEventListener('change', () => { const f = entrada.files?.[0]; if (f) abrirArquivo(f); entrada.value = ''; });
  for (const n of ['dragenter', 'dragover']) solta.addEventListener(n, (e) => { e.preventDefault(); solta.classList.add('perto'); });
  for (const n of ['dragleave', 'drop']) solta.addEventListener(n, () => solta.classList.remove('perto'));
  solta.addEventListener('drop', (e) => { e.preventDefault(); const f = /** @type {DragEvent} */ (e).dataTransfer?.files[0]; if (f) abrirArquivo(f); });
  $('#s-ler').addEventListener('click', () => { if (colar.value.trim()) abrir(async () => lerTexto(colar.value), t('sColada')); else colar.focus(); });
  /** @param {string | undefined} x @param {boolean} [mostrar] */
  function exemplo(x, mostrar) {
    const pegar = (/** @type {string} */ n) => async () => { const r = await fetch(`dados/${n}`); if (!r.ok) throw new Error(n); return lerTexto(await r.text()); };
    if (x === 'funil') abrir(pegar('exemplo-funil.csv'), 'exemplo-funil.csv', {}, true, mostrar);
    else if (x === 'entregas') abrir(pegar('exemplo-entregas.csv'), 'exemplo-entregas.csv', { tipo: 'razao', valor: 3, divisor: 2, dims: [1], etapas: [], melhor: 'desce' }, false, mostrar);
  }
  $('#s-exemplos').addEventListener('click', (e) => { if (e.target instanceof Element) exemplo(e.target.closest('button')?.dataset.exemplo); });
  // quem chega à seção já encontra um caso aberto para mexer
  const chegada = new IntersectionObserver((v) => { if (!v.some((x) => x.isIntersecting)) return; chegada.disconnect(); if (!tabela && !recado) exemplo('funil', false); }, { rootMargin: '300px' });
  chegada.observe($('#seus-dados'));
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('change', (e) => {
    const x = /** @type {HTMLInputElement | HTMLSelectElement} */ (e.target), marcadas = /** @param {string} n */ (n) => [...form.querySelectorAll(`input[name="${n}"]:checked`)].map((c) => Number(/** @type {HTMLInputElement} */ (c).value));
    const foco = x.name, valor = x.value;
    if (foco === 'tipo') escolha.tipo = /** @type {any} */ (valor);
    else if (foco === 'valor' || foco === 'divisor' || foco === 'data') escolha[foco] = Number(valor);
    else if (foco === 'melhor') escolha.melhor = /** @type {any} */ (valor);
    else if (foco === 'brasil') escolha.brasil = /** @type {HTMLInputElement} */ (x).checked;
    else if (foco === 'dims') escolha.dims = marcadas('dims');
    else if (foco === 'etapas' && tabela) { const c = tabela.colunas, soma = /** @param {number} k */ (k) => c[k].valores.reduce((/** @type {number} */ s, /** @type {number | null} */ v) => s + (v ?? 0), 0); const m = marcadas('etapas'); const funil = etapasDe(tabela, escolha.valor); escolha.etapas = m.sort((a, b) => (funil.includes(a) && funil.includes(b) ? funil.indexOf(a) - funil.indexOf(b) : soma(b) - soma(a))); }
    if ((foco === 'tipo' || foco === 'valor') && tabela) { escolha.etapas = escolha.tipo === 'soma' ? etapasDe(tabela, escolha.valor) : []; escolha.dims = escolha.dims.filter((k) => k !== escolha.valor); if (escolha.valor < 0) escolha.valor = numericas()[0]; if (escolha.divisor < 0 || escolha.divisor === escolha.valor) escolha.divisor = numericas().find((k) => k !== escolha.valor) ?? -1; }
    if (foco === 'data') escolha.dims = escolha.dims.filter((k) => k !== escolha.data);
    calcular();
    /** @type {HTMLElement | null} */ (form.querySelector(x.type === 'checkbox' && foco !== 'brasil' ? `[name="${foco}"][value="${valor}"]` : `[name="${foco}"]`))?.focus({ preventScroll: true });
  });
  const trocar = /** @param {number} s @param {boolean} foco */ (s, foco) => { if (!pronto) return; semana = s; exame = investigar(pronto, s); desenharSaida(); if (foco) $('#s-semana').focus({ preventScroll: true }); };
  saida.addEventListener('change', (e) => { const x = /** @type {HTMLSelectElement} */ (e.target); if (x.id === 's-semana') trocar(Number(x.value), true); });
  saida.addEventListener('click', async (e) => {
    const grafico1 = e.target instanceof Element ? /** @type {HTMLElement | null} */ (e.target.closest('.serie:not(.menorzinha)')) : null;
    const b = grafico1 ? maisPerto(grafico1, e, true) : e.target instanceof Element ? e.target.closest('button') : null;
    if (b?.dataset.s) trocar(Number(b.dataset.s), false);
    else if (b?.dataset.levar === 'copiar') { let k = /** @type {import('./copia.js').Chave} */ ('sCopiado'); try { await navigator.clipboard.writeText(emTexto()); } catch { k = 'sNaoCopiou'; } $('#s-aviso').textContent = t(k); }
    else if (b?.dataset.levar === 'baixar') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([emTexto()], { type: 'text/markdown' })); a.download = 'parecer-contraprova.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  });
  return { desenhar };
}
