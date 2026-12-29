// @ts-check
/**
 * Os arranjos da cena. São sempre os mesmos 1.593 blocos, um por estado e semana, e cada
 * pergunta do fluxo os arruma de outro jeito. Toda altura, cor e contagem sai dos dados.
 *
 * @typedef {ReturnType<typeof import('../dados.mjs').dadosDaCena>} DadosDaCena
 * @typedef {{ pos: Float32Array, tam: Float32Array, calor: Float32Array }} Arranjo
 * @typedef {{ id: string, em: [number, number, number], lado?: string }} Ancora
 */

export const PASSO = 0.36;
/** Os momentos da cena, na ordem do scroll. `ficou` é o prazo depois da ação. */
export const MOMENTOS = /** @type {const} */ (['campo', 'vigia', 'onde', 'porque', 'provas', 'acao', 'ficou', 'retorno']);
/** @typedef {typeof MOMENTOS[number]} Momento */

/** Número sorteado fixo por bloco, para o arranjo sair igual em toda visita. @param {number} k */
const sorte = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** @param {DadosDaCena} d @returns {Record<Momento, Arranjo>} */
export function arranjos(d) {
  const S = d.dias.length, U = d.uf.length, N = S * U;
  const novo = () => ({ pos: new Float32Array(N * 3), tam: new Float32Array(N * 3), calor: new Float32Array(N) });
  /** @param {Arranjo} a @param {number} k @param {number[]} p @param {number[]} t @param {number} c */
  const por = (a, k, p, t, c) => { a.pos.set(p, k * 3); a.tam.set(t, k * 3); a.calor[k] = c; };
  /** Bloco que não entra neste momento: some no chão, onde estava. @param {Arranjo} a @param {number} k */
  const some = (a, k) => por(a, k, [(sorte(k) - 0.5) * 22, -0.02, (sorte(k + 9e3) - 0.5) * 9], [0.001, 0.001, 0.001], 0);
  const x = /** @param {number} s */ (s) => (s - (S - 1) / 2) * PASSO;
  const B = PASSO * 0.84;

  const campo = novo(), vigia = novo(), onde = novo(), porque = novo(), provas = novo(), acao = novo(), ficou = novo(), retorno = novo();

  // campo: a parte das entregas atrasadas, por semana e estado
  for (let s = 0; s < S; s++) for (let u = 0; u < U; u++) {
    const k = s * U + u, t = d.taxa[u][s];
    por(campo, k, [x(s), 0, ((U - 1) / 2 - u) * PASSO], [B, t === null ? 0.03 : 0.05 + Math.min(t, 0.5) * 8.5, B], t === null ? 0 : Math.min(0.96, t / 0.42));
  }

  // vigia: seis indicadores, 59 semanas, em desvios do normal. A placa de vidro vai de -3 a +3
  for (let s = 0; s < S; s++) for (let u = 0; u < U; u++) {
    const k = s * U + u;
    if (u >= d.cartas.length) { some(vigia, k); continue; }
    const z = Math.max(-9, Math.min(11, d.cartas[u][s])), h = Math.max(0.04, Math.abs(z) * CARTA.escala), y = CARTA.y(u);
    por(vigia, k, [x(s), z >= 0 ? y : y - h, CARTA.z(u)], [B * 0.8, h, B * 0.8], d.fora[u][s] ? 0.84 : 0.05);
  }

  // onde: quanto cada estado soma no atraso do país. Na frente a semana do caso, atrás o histórico
  for (let s = 0; s < S; s++) for (let u = 0; u < U; u++) {
    const k = s * U + u, h = 0.03 + d.estratos[s][u] * ONDE.escala, hoje = s === S - 1;
    por(onde, k, [ONDE.x(u), 0, hoje ? ONDE.frente : ONDE.frente - 1 - (S - 1 - s) * 0.17],
      hoje ? [0.46, h, 0.46] : [0.36, h * 0.6, 0.13], hoje && d.apontados.includes(u) ? 0.86 : hoje ? 0.16 : 0.04);
  }

  // por quê: os blocos divididos na proporção de cada fator
  let feitos = 0;
  d.fatores.forEach((f, j) => {
    const quantos = j === d.fatores.length - 1 ? N - feitos : Math.round(N * f.parte);
    for (let q = 0; q < quantos; q++) {
      const camada = Math.floor(q / 64), c = q % 64;
      por(porque, feitos + q, [TORRE.x(j) + ((c % 8) - 3.5) * 0.3, camada * 0.3, (Math.floor(c / 8) - 3.5) * 0.3], [0.285, 0.285, 0.285], j === 0 ? 0.5 + 0.38 * (camada / 20) + 0.08 * sorte(q) : 0.08);
    }
    feitos += quantos;
  });

  // provas: oito paredes com um vão no meio, e a explicação passa pelo vão
  let k = 0;
  d.provas.forEach(([, resultado], p) => {
    for (let c = 0; c < 196; c++) {
      const col = c % 14, lin = Math.floor(c / 14);
      if (col >= 6 && col <= 7 && lin >= 6 && lin <= 7) continue;
      const borda = col === 5 || col === 8 || lin === 5 || lin === 8;
      const perto = borda && col >= 5 && col <= 8 && lin >= 5 && lin <= 8;
      por(provas, k++, [PAREDE.x(p), lin * 0.3, (col - 6.5) * 0.3], [0.16, 0.27, 0.27], perto ? 0.9 : resultado === 'derrubou' ? 0.4 + 0.2 * sorte(c) : 0.07);
    }
  });
  for (let q = 0; k < N; k++, q++) por(provas, k, [PAREDE.x(0) - 1.6 + (q / 56) * (PAREDE.x(7) - PAREDE.x(0) + 3.2), 2.02, 0], [0.3, 0.13, 0.13], 1);

  // ação: cada bloco é uma entrega do grupo apontado, empilhada pelos dias que levou
  /** @type {Map<number, number>} */
  const pilha = new Map();
  for (let i = 0; i < N; i++) {
    if (i >= d.entregas.length) { some(acao, i); some(ficou, i); continue; }
    const [dias, atrasou] = d.entregas[i], dia = Math.min(dias, ENTREGA.max), q = pilha.get(dia) ?? 0;
    pilha.set(dia, q + 1);
    const p = [ENTREGA.x(dia), Math.floor(q / 9) * 0.3, ((q % 9) - 4) * 0.3], t = [0.27, 0.27, 0.27];
    por(acao, i, p, t, atrasou ? 1 : 0.07);
    por(ficou, i, p, t, dias > d.prazo.sugerido ? 1 : 0.07);
  }

  // retorno: a coluna é o atraso do país na semana, com uma camada por estado
  for (let s = 0; s < S; s++) {
    let y = 0;
    const total = d.estratos[s].reduce((a, b) => a + b, 0);
    for (let u = 0; u < U; u++) {
      const h = d.estratos[s][u] * RETORNO.escala;
      por(retorno, s * U + u, [x(s), y, 0], [B, Math.max(0.001, h - 0.012), 1.7], total > d.regua.superior ? 0.5 + 0.4 * sorte(u) : 0.05 + 0.08 * sorte(u));
      y += h;
    }
  }
  return { campo, vigia, onde, porque, provas, acao, ficou, retorno };
}

export const CARTA = { escala: 0.2, y: /** @param {number} m */ (m) => 1.2 + m * 0.62, z: /** @param {number} m */ (m) => 3.6 - m * 1.45 };
export const ONDE = { escala: 62, frente: 4.2, x: /** @param {number} u */ (u) => (u - 10.5) * 0.62 };
export const TORRE = { x: /** @param {number} j */ (j) => (j - 1) * 4.2 };
export const PAREDE = { x: /** @param {number} p */ (p) => (p - 3.5) * 2.3 };
export const ENTREGA = { max: 36, x: /** @param {number} dia */ (dia) => (dia - 15) * 0.46 };
export const RETORNO = { escala: 26 };

/** Onde os rótulos se prendem, em cada momento. @param {DadosDaCena} d @returns {Record<Momento, Ancora[]>} */
export function ancoras(d) {
  const S = d.dias.length, x = /** @param {number} s */ (s) => (s - (S - 1) / 2) * PASSO, hoje = d.estratos[S - 1];
  return {
    campo: [],
    vigia: d.metricas.map((m, k) => ({ id: m, em: [x(0) - 0.2, CARTA.y(k) + 3 * CARTA.escala, CARTA.z(k)], lado: 'sobre' })),
    onde: [0, 4, 1, 6].map((u) => ({ id: d.uf[u], em: [ONDE.x(u), hoje[u] * ONDE.escala + 0.25, ONDE.frente], lado: 'cima' })),
    porque: d.fatores.map((f, j) => ({ id: f.nome, em: [TORRE.x(j), Math.ceil((d.fatores[j].parte * 1593) / 64) * 0.3 + 0.3, 0], lado: 'cima' })),
    provas: d.provas.map(([id], p) => ({ id, em: [PAREDE.x(p), 4.35, 0], lado: 'cima' })),
    acao: [{ id: 'agora', em: [ENTREGA.x(d.prazo.agora + 0.5), 4.7, 0], lado: 'cima' }],
    ficou: [{ id: 'sugerido', em: [ENTREGA.x(d.prazo.sugerido + 0.5), 4.7, 0], lado: 'cima' }],
    retorno: [{ id: 'limite', em: [x(0) - 0.4, d.regua.superior * RETORNO.escala, 0], lado: 'sobre' }],
  };
}
