// @ts-check
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, NormalBlending, PerspectiveCamera, PlaneGeometry, Points, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from 'three';
import { CARTA, ENTREGA, MOMENTOS, PASSO, RETORNO, ancoras, arranjos } from './palco.js';

/** @typedef {import('./palco.js').Momento} Momento */

const FUNDO = '#08090d';
/** Câmera de cada momento: de onde olha e para onde. */
const CAMERA = /** @type {Record<Momento, { de: number[], para: number[] }>} */ ({
  campo: { de: [-10.5, 9.4, 17.5], para: [0.4, 0.6, 0.2] },
  vigia: { de: [-9.5, 8.4, 18.5], para: [0.2, 2.2, 0] },
  onde: { de: [-5.6, 5.6, 16.6], para: [0, 1.5, 0] },
  porque: { de: [-6.4, 5.8, 13.4], para: [0, 2.2, 0] },
  provas: { de: [-13.2, 5.6, 12.4], para: [0.2, 1.7, 0] },
  acao: { de: [-3.6, 4.6, 15.2], para: [-0.2, 2, 0] },
  ficou: { de: [-2.2, 4.2, 14.4], para: [0.2, 2, 0] },
  retorno: { de: [-10.5, 5.4, 18.5], para: [0.4, 1.6, 0] },
});

const MOVE = /* glsl */`
  attribute vec3 posA, posB, tamA, tamB;
  attribute vec4 extra; // calorA, calorB, atraso do bloco, semana
  uniform float uT, uTempo, uFoco, uVarre;
  varying float vCalor, vFoco, vVarre;
  void mover(out vec3 onde, out vec3 tam) {
    float t = clamp((uT - extra.z * 0.45) / 0.55, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    onde = mix(posA, posB, t);
    tam = mix(tamA, tamB, t);
    // no meio do caminho o bloco sobe e encolhe, e assenta no lugar novo
    float voo = sin(t * 3.14159);
    onde.y += voo * (0.5 + 2.4 * extra.z) * step(0.001, distance(posA, posB));
    tam *= 1.0 - 0.25 * voo;
    vCalor = mix(extra.x, extra.y, t);
    float dist = abs(extra.w - uFoco);
    vFoco = uFoco < 0.0 ? 1.0 : (1.0 - smoothstep(0.4, 1.4, dist));
    vVarre = uVarre < 0.0 ? 0.0 : exp(-pow((extra.w - uVarre) * 0.55, 2.0));
  }`;

/** Do frio ao fora da faixa: ardósia, iodo, âmbar, quase branco. */
const COR = /* glsl */`
  vec3 rampa(float c) {
    vec3 a = vec3(0.15, 0.18, 0.25), b = vec3(0.3, 0.17, 0.12), m = vec3(0.72, 0.36, 0.07), f = vec3(0.95, 0.62, 0.16), g = vec3(1.0, 0.82, 0.5);
    if (c < 0.3) return mix(a, b, c / 0.3);
    if (c < 0.62) return mix(b, m, (c - 0.3) / 0.32);
    if (c < 0.88) return mix(m, f, (c - 0.62) / 0.26);
    return mix(f, g, (c - 0.88) / 0.12);
  }
  float acaso(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`;

const vertice = /* glsl */`
  ${MOVE}
  varying vec3 vMundo, vNormal2, vLado, vTam;
  uniform float uEspelho;
  void main() {
    vec3 o, t; mover(o, t);
    vec3 p = position * t + o;
    vMundo = p; vNormal2 = normal; vTam = t; vLado = position;
    if (uEspelho > 0.5) p.y = -p.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const fragmento = /* glsl */`
  precision highp float;
  ${COR}
  uniform float uEspelho, uTemFoco, uFolga;
  uniform vec3 uCamera, uFundo;
  varying vec3 vMundo, vNormal2, vLado, vTam;
  varying float vCalor, vFoco, vVarre;
  void main() {
    if (vTam.y < 0.002) discard;
    vec3 n = normalize(vNormal2);
    vec3 cor = rampa(clamp(vCalor, 0.0, 1.0));
    float topo = step(0.5, n.y);
    // estratos: camadas finas na lateral, com espessura e tom irregulares, como um testemunho de sondagem
    float onda = 0.5 * sin(vMundo.x * 0.9 + vMundo.z * 1.3) + 0.22 * sin(vMundo.x * 2.7 - vMundo.z * 2.1);
    float faixa = vMundo.y * 6.0 + onda;
    float camada = floor(faixa), dentro = fract(faixa);
    float tom = mix(0.72, 1.14, acaso(vec3(camada, 3.0, 7.0)));
    float fino = 0.94 + 0.1 * sin((vMundo.y + onda * 0.12) * 95.0);
    cor *= mix(tom * fino * mix(0.7, 1.0, smoothstep(0.0, 0.1, dentro)), 1.06, topo);
    // grão da superfície
    cor *= 0.9 + 0.2 * acaso(floor(vMundo * 62.0));
    // luz principal, contraluz fria e escurecimento perto do chão
    float chave = max(0.0, dot(n, normalize(vec3(-0.55, 0.85, 0.5))));
    float contra = pow(max(0.0, dot(n, normalize(vec3(0.8, 0.25, -0.55)))), 1.5);
    float base = mix(0.4, 1.0, smoothstep(0.0, 1.1, vMundo.y));
    vec3 luz = vec3(0.36, 0.4, 0.52) + vec3(1.0, 0.92, 0.82) * chave;
    vec3 final = cor * luz * base + vec3(0.12, 0.2, 0.34) * contra * 0.7;
    // aresta polida
    vec3 d = min(vLado + vec3(0.5, 0.0, 0.5), vec3(0.5, 1.0, 0.5) - vLado) * vTam;
    float a = n.y > 0.5 ? min(d.x, d.z) : (abs(n.x) > 0.5 ? min(d.y, d.z) : min(d.x, d.y));
    final += (cor * 0.9 + vec3(0.05, 0.06, 0.08)) * (1.0 - smoothstep(0.0, 0.016, a)) * 0.5;
    // o que saiu da faixa emite luz, mais forte no alto
    float quente = smoothstep(0.32, 1.0, vCalor);
    float alto = clamp(vMundo.y / 4.5, 0.0, 1.0);
    final += rampa(min(1.0, vCalor + 0.06)) * quente * mix(0.06, 0.42, max(vLado.y * vLado.y * 0.7, alto));
    final += vec3(0.5, 0.62, 0.85) * vVarre * (0.1 + 0.35 * topo);
    if (uTemFoco > 0.0) final = mix(final, final * mix(0.38, 1.12, vFoco) + vec3(0.16, 0.18, 0.22) * vFoco * topo, uTemFoco);
    float longe = distance(vMundo, uCamera);
    float nevoa = 1.0 - exp(-pow(max(0.0, longe - 12.0 - uFolga) * 0.052, 1.7));
    final = mix(final, uFundo, clamp(nevoa, 0.0, 1.0));
    float alfa = 1.0;
    if (uEspelho > 0.5) alfa = 0.34 * exp(-vMundo.y * 0.85);
    gl_FragColor = vec4(final, alfa);
  }`;

/** Em tela larga o texto fica à esquerda: quanto a câmera se afasta e quanto a cena anda para a direita em cada momento. */
const AO_LADO_DO_TEXTO = /** @type {Record<Momento, [number, number]>} */ ({
  campo: [1, 0.34], vigia: [1.42, 0.52], onde: [1.22, 0.42], porque: [1.34, 0.44], provas: [1.34, 0.5], acao: [1.2, 0.44], ficou: [1.24, 0.52], retorno: [1.4, 0.54],
});
/** O mesmo em tela em pé, onde o texto fica embaixo. */
const ACIMA_DO_TEXTO = /** @type {Record<Momento, [number, number]>} */ ({
  campo: [1, 0], vigia: [1.6, 0.3], onde: [1.4, 0.5], porque: [1.8, 0.16], provas: [1.75, 0.16], acao: [1.5, 0.3], ficou: [1.55, 0.3], retorno: [1.65, 0.2],
});

/** @param {{ tela: HTMLCanvasElement, dados: import('./palco.js').DadosDaCena, parada?: boolean }} opcoes */
export function criarCena({ tela, dados, parada = false }) {
  const lugares = arranjos(dados), S = dados.dias.length, U = dados.uf.length, N = S * U;
  const gl = new WebGLRenderer({ canvas: tela, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setClearColor(0x000000, 0);
  const cena = new Scene(), camera = new PerspectiveCamera(34, 1, 0.1, 80);
  const u = { uT: { value: 0 }, uTempo: { value: 0 }, uFoco: { value: -1 }, uTemFoco: { value: 0 }, uFolga: { value: 0 }, uVarre: { value: -1 }, uCamera: { value: new Vector3() }, uFundo: { value: new Color(FUNDO) } };

  const caixa = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const corpo = new InstancedBufferGeometry();
  corpo.index = caixa.index;
  corpo.setAttribute('position', caixa.getAttribute('position'));
  corpo.setAttribute('normal', caixa.getAttribute('normal'));
  corpo.instanceCount = N;
  const brilho = new BufferGeometry();
  const dadosDe = { posA: new Float32Array(N * 3), posB: new Float32Array(N * 3), tamA: new Float32Array(N * 3), tamB: new Float32Array(N * 3), extra: new Float32Array(N * 4) };
  /** @type {[InstancedBufferAttribute, BufferAttribute][]} */
  const atributos = [];
  for (const [nome, vetor] of Object.entries(dadosDe)) {
    const i = new InstancedBufferAttribute(vetor, nome === 'extra' ? 4 : 3), p = new BufferAttribute(vetor, nome === 'extra' ? 4 : 3);
    corpo.setAttribute(nome, i); brilho.setAttribute(nome, p);
    atributos.push([i, p]);
  }
  brilho.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3));

  /** @param {boolean} espelho */
  const pedra = (espelho) => new ShaderMaterial({ vertexShader: vertice, fragmentShader: fragmento, uniforms: { ...u, uEspelho: { value: espelho ? 1 : 0 } }, transparent: espelho, side: espelho ? DoubleSide : FrontSide, depthWrite: true });
  const reflexo = new Mesh(corpo, pedra(true)), blocos = new Mesh(corpo, pedra(false));
  reflexo.frustumCulled = blocos.frustumCulled = false;
  reflexo.renderOrder = 0; blocos.renderOrder = 2;

  const chao = new Mesh(new PlaneGeometry(70, 50).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uCamera: u.uCamera },
    vertexShader: 'varying vec3 vMundo; void main() { vMundo = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      precision highp float; varying vec3 vMundo; uniform vec3 uCamera;
      float linha(float v) { float d = abs(fract(v - 0.5) - 0.5) / fwidth(v); return 1.0 - min(d, 1.0); }
      void main() {
        float r = length(vMundo.xz * vec2(0.72, 1.0));
        float some = 1.0 - smoothstep(7.0, 17.0, r);
        float malha = max(linha(vMundo.x / 1.44), linha(vMundo.z / 1.44)) * 0.16;
        vec3 cor = vec3(0.03, 0.036, 0.052) + vec3(0.42, 0.5, 0.66) * malha + vec3(0.2, 0.1, 0.02) * exp(-r * r * 0.02) * 0.5;
        gl_FragColor = vec4(cor, some * 0.72);
      }`,
  }));
  chao.renderOrder = 1;

  const faiscas = new Points(brilho, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...u, uAltura: { value: 800 } },
    vertexShader: /* glsl */`
      ${MOVE} uniform float uAltura; varying float vForca;
      void main() {
        vec3 o, t; mover(o, t);
        vec4 v = viewMatrix * vec4(o + vec3(0.0, t.y, 0.0), 1.0);
        float quente = smoothstep(0.45, 1.0, vCalor);
        vForca = quente * (0.8 + 0.2 * sin(uTempo * 1.7 + extra.z * 40.0)) * step(0.02, t.x);
        gl_Position = projectionMatrix * v;
        gl_PointSize = vForca > 0.01 ? uAltura * (0.5 + 1.5 * quente * max(t.x, 0.3)) / -v.z : 0.0;
      }`,
    fragmentShader: /* glsl */`
      precision mediump float; varying float vForca, vFoco; uniform float uTemFoco;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = pow(max(0.0, 1.0 - d), 2.6) * vForca * 0.13 * mix(1.0, 0.25 + 0.9 * vFoco, uTemFoco);
        if (a < 0.002) discard;
        gl_FragColor = vec4(vec3(1.0, 0.56, 0.16) * a, a);
      }`,
  }));
  faiscas.frustumCulled = false; faiscas.renderOrder = 4;

  // vidro: a faixa do normal nas cartas, o prazo na ação e o limite no retorno
  /** @param {number[]} cor @param {number} forca */
  const vidro = (cor, forca) => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: NormalBlending, uniforms: { uCor: { value: new Color(...cor) }, uForca: { value: forca }, uVisivel: { value: 0 }, uTam: { value: new Vector3(1, 1, 1) } },
    vertexShader: 'varying vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      precision highp float; varying vec3 vL; uniform vec3 uCor, uTam; uniform float uForca, uVisivel;
      void main() {
        vec3 d = (0.5 - abs(vL)) * uTam;
        float menor = min(min(max(d.x, d.y), max(d.y, d.z)), max(d.x, d.z));
        float borda = 1.0 - smoothstep(0.0, 0.03, menor);
        gl_FragColor = vec4(uCor, (uForca + borda * 0.5) * uVisivel);
      }`,
  });
  /** @param {ShaderMaterial} m @param {number[]} tam @param {number[]} em */
  const placa = (m, tam, em) => {
    const p = new Mesh(new BoxGeometry(1, 1, 1), m);
    p.scale.set(tam[0], tam[1], tam[2]); p.position.set(em[0], em[1], em[2]); p.renderOrder = 3;
    m.uniforms.uTam.value.copy(p.scale);
    return p;
  };
  const faixas = new Group();
  const vFaixa = vidro([0.55, 0.68, 0.95], 0.07);
  dados.cartas.forEach((_, m) => faixas.add(placa(vFaixa, [S * PASSO + 0.3, 6 * CARTA.escala, 0.62], [0, CARTA.y(m), CARTA.z(m)])));
  const vPrazo = vidro([1, 0.92, 0.75], 0.1), prazo = placa(vPrazo, [0.05, 4.4, 3.4], [ENTREGA.x(dados.prazo.agora + 0.5), 2.2, 0]);
  const vLimite = vidro([0.6, 0.74, 1], 0.1), limite = placa(vLimite, [S * PASSO + 0.4, dados.regua.superior * RETORNO.escala, 2.4], [0, (dados.regua.superior * RETORNO.escala) / 2, 0]);
  cena.add(reflexo, chao, blocos, faixas, prazo, limite, faiscas);

  let par = -1, avanco = 0, foco = -1, desvioX = 0, desvioY = 0, larg = 1, alt = 1, mexeX = 0, mexeY = 0, alvoX = 0, alvoY = 0, telaL = 1, telaA = 1;
  /** Troca o par de momentos entre os quais os blocos andam. @param {number} i */
  function carregar(i) {
    if (i === par) return;
    par = i;
    const a = lugares[MOMENTOS[i]], b = lugares[MOMENTOS[Math.min(i + 1, MOMENTOS.length - 1)]];
    dadosDe.posA.set(a.pos); dadosDe.posB.set(b.pos); dadosDe.tamA.set(a.tam); dadosDe.tamB.set(b.tam);
    for (let k = 0; k < N; k++) {
      const semana = Math.floor(k / U);
      dadosDe.extra.set([a.calor[k], b.calor[k], ((semana / S) * 0.7 + ((k * 7919) % 97) / 97 * 0.3), semana], k * 4);
    }
    for (const [x, y] of atributos) { x.needsUpdate = true; y.needsUpdate = true; }
  }

  const de = new Vector3(), para = new Vector3(), tmp = new Vector3();
  const suave = /** @param {number} t */ (t) => t * t * (3 - 2 * t);
  /** Quanto um momento está presente agora, de 0 a 1. @param {Momento} m */
  const presenca = (m) => Math.max(0, 1 - Math.abs(avanco - MOMENTOS.indexOf(m)) * 2);

  function desenhar(/** @type {number} */ tempo) {
    const i = Math.min(MOMENTOS.length - 1, Math.floor(avanco)), t = avanco - i;
    carregar(i);
    u.uT.value = t;
    u.uTempo.value = tempo;
    const noCampo = Math.max(0, 1 - avanco * 3);
    u.uFoco.value = foco; u.uTemFoco.value = foco >= 0 ? noCampo : 0;
    u.uVarre.value = parada || noCampo <= 0 ? -1 : ((tempo * 9) % (S + 26)) - 8;
    const a = CAMERA[MOMENTOS[i]], b = CAMERA[MOMENTOS[Math.min(i + 1, MOMENTOS.length - 1)]], s = suave(t);
    de.fromArray(a.de).lerp(tmp.fromArray(b.de), s);
    para.fromArray(a.para).lerp(tmp.fromArray(b.para), s);
    mexeX += (alvoX - mexeX) * 0.05; mexeY += (alvoY - mexeY) * 0.05;
    // tela em pé: a câmera se afasta até a largura da cena caber
    const recuo = Math.max(1, 1.55 / (larg / alt) * 0.86);
    const quadro = desvioX > 0 ? AO_LADO_DO_TEXTO : ACIMA_DO_TEXTO, [longeA, ladoA] = quadro[MOMENTOS[i]], [longeB, ladoB] = quadro[MOMENTOS[Math.min(i + 1, MOMENTOS.length - 1)]];
    camera.setViewOffset(telaL, telaA, (-(ladoA + (ladoB - ladoA) * s) / 2) * telaL, (-desvioY / 2) * telaA, telaL, telaA);
    tmp.copy(de).sub(para).multiplyScalar((recuo > 1 ? 1 + (recuo - 1) * 0.62 : 1) * (longeA + (longeB - longeA) * s));
    // a névoa conta a partir da câmera original, para a cena não escurecer quando ela se afasta
    u.uFolga.value = Math.max(0, tmp.length() - de.distanceTo(para));
    const giro = mexeX * 0.09 + (parada ? 0 : Math.sin(tempo * 0.16) * 0.035);
    camera.position.set(tmp.x * Math.cos(giro) - tmp.z * Math.sin(giro), tmp.y + mexeY * 0.8, tmp.x * Math.sin(giro) + tmp.z * Math.cos(giro)).add(para);
    camera.lookAt(para);
    camera.updateMatrixWorld();
    u.uCamera.value.copy(camera.position);
    vFaixa.uniforms.uVisivel.value = presenca('vigia');
    vPrazo.uniforms.uVisivel.value = Math.min(1, presenca('acao') + presenca('ficou'));
    const deslize = Math.max(0, Math.min(1, avanco - MOMENTOS.indexOf('acao')));
    prazo.position.x = ENTREGA.x(dados.prazo.agora + 0.5 + (dados.prazo.sugerido - dados.prazo.agora) * suave(deslize));
    vLimite.uniforms.uVisivel.value = presenca('retorno');
    faixas.visible = vFaixa.uniforms.uVisivel.value > 0; prazo.visible = vPrazo.uniforms.uVisivel.value > 0; limite.visible = vLimite.uniforms.uVisivel.value > 0;
    gl.render(cena, camera);
  }

  return {
    desenhar,
    /** @param {number} p de 0 (campo) a 7 (retorno) */
    ir(p) { avanco = Math.max(0, Math.min(MOMENTOS.length - 1, p)); },
    /** @param {number} semana posição na linha do tempo, ou -1 */
    focar(semana) { foco = semana; },
    /** @param {number} x @param {number} y de -1 a 1 */
    olhar(x, y) { alvoX = x; alvoY = y; },
    /** @param {number} w @param {number} h @param {number} dpr @param {number} dx parte da largura que o texto ocupa à esquerda; 0 em tela em pé @param {number} dy para baixo, em partes da altura */
    medir(w, h, dpr, dx = 0, dy = 0) {
      larg = w * (1 - Math.abs(dx)); alt = h * (1 - Math.abs(dy)); desvioX = dx; desvioY = dy; telaL = w; telaA = h;
      gl.setPixelRatio(dpr);
      gl.setSize(w, h, false);
      camera.aspect = w / h;
      /** @type {ShaderMaterial} */ (faiscas.material).uniforms.uAltura.value = h * dpr * 0.9;
    },
    /** Rótulos do momento mais próximo, em pixels. */
    rotulos() {
      const m = MOMENTOS[Math.round(avanco)], forca = presenca(m);
      return { momento: m, forca, lista: ancoras(dados)[m].map((a) => {
        tmp.fromArray(a.em).project(camera);
        return { id: a.id, lado: a.lado, x: (tmp.x + 1) / 2, y: (1 - tmp.y) / 2, visivel: tmp.z < 1 };
      }) };
    },
    fechar() { gl.dispose(); },
  };
}
