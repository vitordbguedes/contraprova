// @ts-check
import { ateODia, lerBase, primeiroDia, ultimoDia } from '../motor/base.js';
import { reler } from '../motor/carta.js';
import { HISTORICO, laudar } from '../motor/casos.js';
import { METRICAS, linhasPorSemana, serieSemanal } from '../motor/catalogo.js';
import { vigiar } from '../motor/contraprovas.js';
import { PROBLEMAS, gabarito, plantar } from '../motor/plantar.js';
import { evidencias, fazer, titulo } from '../motor/texto.js';

/** Abre os 99.441 pedidos no navegador e deixa o motor pronto para receber problemas. @param {URL} pasta */
export async function abrirLaboratorio(pasta) {
  const pegar = /** @param {string} nome */ async (nome) => { const r = await fetch(new URL(nome, pasta)); if (!r.ok) throw new Error(`${nome}: ${r.status}`); return r; };
  const [dicionario, gz] = await Promise.all([pegar('dicionario.json').then((r) => r.json()), pegar('pedidos.bin.gz').then((r) => r.arrayBuffer())]);
  // alguns servidores já entregam o arquivo descompactado
  const compactado = new Uint8Array(gz)[0] === 0x1f && new Uint8Array(gz)[1] === 0x8b;
  const aberto = compactado ? await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : gz;
  const base = lerBase(aberto, dicionario.linhas);

  return {
    /** @param {{ nome: import('../motor/plantar.js').NomeProblema, leitura: import('../motor/carta.js').Leitura, filtros: import('../motor/onde.js').Filtro[], forca: number }} pedido */
    plantar({ nome, leitura: normal, filtros, forca }) {
      const { semana } = normal, metrica = METRICAS[PROBLEMAS[nome].metrica];
      const sabido = ateODia(base, ultimoDia(semana), primeiroDia(Math.max(0, semana - HISTORICO)));
      const { base: plantada, afetados } = plantar(sabido, { nome, semana, filtros, forca, semente: 7 });
      const leitura = reler(metrica, serieSemanal(plantada, metrica, semana), normal);
      if (!leitura) throw new Error('semana sem leitura');
      const achado = vigiar(plantada, metrica, leitura);
      const laudo = achado && laudar(plantada, { metrica: metrica.nome, leitura, achado });
      if (!laudo) return { viu: false, afetados: afetados.length, leitura };
      const por = linhasPorSemana(plantada, metrica);
      const certo = gabarito(plantada, { nome, filtros }, nome === 'queda' ? leitura.referencia.flatMap((s) => por.get(s) ?? []) : por.get(semana) ?? []);
      return {
        viu: true, afetados: afetados.length, leitura, firmeza: laudo.parecer.firmeza,
        // falha de registro não tem lugar: o que importa é não mandar ninguém consertar a operação
        causa: certo.causa(laudo.parecer), lugar: PROBLEMAS[nome].causa === 'registro' || certo.onde(laudo.parecer, laudo.onde),
        textos: Object.fromEntries(/** @type {const} */ (['pt', 'en', 'es']).map((i) => [i, { titulo: titulo(laudo, dicionario, i), fazer: fazer(laudo, dicionario, i), evidencias: evidencias(laudo, dicionario, i).map((e) => e.texto) }])),
      };
    },
  };
}
