// @ts-check
import { data, diaDe } from './base.js';
import { sorteador } from './sorteio.js';

/**
 * Funil de marketing simulado, por dia, canal e aparelho. Serve de exemplo no site e de prova com
 * gabarito para o motor que lê planilha: aqui o problema é plantado, então a resposta é conhecida.
 */
export const CANAIS = ['Busca paga', 'Busca orgânica', 'Redes sociais', 'E-mail', 'Direto'];
export const APARELHOS = ['Celular', 'Computador'];
const TAMANHO = [900, 1100, 1400, 300, 700], CONVERSAO = [0.034, 0.028, 0.012, 0.05, 0.037], TICKET = [182, 176, 148, 195, 210], CLIQUE = [1.9, 0, 0.8, 0, 0];

/** @typedef {{ nome: 'sessoes'|'conversao'|'ticket'|'custo', canal: number | null, aparelho: number | null, forca: number }} Defeito forca: quanto o fator é multiplicado */

/** @param {{ semente?: number, inicio?: string, semanas?: number, defeito?: Defeito | null }} [opcoes] */
export function simularFunil({ semente = 7, inicio = '2026-06-29', semanas = 24, defeito = null } = {}) {
  const r = sorteador(semente), normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const cerca = /** @param {number} m */ (m) => Math.max(0, Math.round(m + Math.sqrt(m) * normal())), zero = diaDe(inicio);
  const linhas = [['data', 'canal', 'aparelho', 'sessoes', 'pedidos', 'receita', 'investimento']];
  const DIA = [1.05, 1.04, 1, 0.98, 0.95, 0.94, 1.04];
  for (let s = 0; s < semanas; s++) {
    const onda = CANAIS.map(() => 1 + 0.05 * normal());
    for (let d = 0; d < 7; d++) CANAIS.forEach((canal, c) => APARELHOS.forEach((aparelho, a) => {
      const pega = defeito && s === semanas - 1 && (defeito.canal ?? c) === c && (defeito.aparelho ?? a) === a;
      const f = /** @param {Defeito['nome']} n */ (n) => (pega && defeito.nome === n ? defeito.forca : 1);
      const sessoes = cerca(TAMANHO[c] * (a ? 0.36 : 0.64) * DIA[d] * onda[c] * (1 + 0.004 * s) * f('sessoes'));
      const pedidos = cerca(sessoes * CONVERSAO[c] * (a ? 1.45 : 0.75) * (1 + 0.03 * normal()) * f('conversao'));
      const receita = pedidos * TICKET[c] * (a ? 1.12 : 0.94) * f('ticket') * (1 + (0.45 * normal()) / Math.sqrt(Math.max(1, pedidos)));
      const investimento = sessoes * CLIQUE[c] * (1 + 0.04 * normal()) * f('custo');
      linhas.push([data(zero + s * 7 + d), canal, aparelho, String(sessoes), String(pedidos), Math.max(0, receita).toFixed(2), investimento.toFixed(2)]);
    }));
  }
  return linhas;
}
