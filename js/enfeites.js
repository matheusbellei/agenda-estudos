// Desenhos dos temas em vetor (Azulejos, Formas e Sumi-ê). As cores vêm das variáveis do tema (css/temas-cores.css).
// Os temas em pixel usam imagens da pasta temas/, aplicadas pelo css/temas.css.
const n1 = (v) => v.toFixed(1);
let serie = 0; // cada desenho repetido precisa do próprio id na página

// ---- Azulejos: módulo de 48 px; cada desenho devolve cinco camadas de cor e o rejunte.
function camadas(desenho) {
  const L = ['', '', '', '', '', ''];
  const estrela = (x, y, R, r) => {
    let d = '';
    for (let k = 0; k < 16; k++) { const a = (Math.PI * k) / 8; const q = k % 2 ? r : R; d += `${k ? 'L' : 'M'}${n1(x + q * Math.cos(a))} ${n1(y + q * Math.sin(a))}`; }
    return `${d}z`;
  };
  for (let i = -1; i < 3; i++) for (let j = -1; j < 3; j++) {
    const x = i * 48; const y = j * 48; const m = x + 24; const n = y + 24;
    if (desenho === 'estrela') {
      L[0] += estrela(m, n, 22.5, 17.2); L[1] += estrela(m, n, 13, 9.9);
      L[4] += `${estrela(m, n, 5.5, 4.2)}M${x} ${y - 9}l9 9l-9 9l-9 -9z`; L[2] += `M${x} ${y - 4}l4 4l-4 4l-4 -4z`;
    } else if (desenho === 'escama') {
      for (const r of [0, 1]) {
        const cx = x + r * 24; const cy = y + r * 24;
        L[r] += `M${cx - 24} ${cy}A24 24 0 0 0 ${cx + 24} ${cy}A24 24 0 0 1 ${cx} ${cy - 24}A24 24 0 0 1 ${cx - 24} ${cy}z`;
        L[r ? 2 : 3] += `M${cx - 14} ${cy + 1}A14 14 0 0 0 ${cx + 14} ${cy + 1}z`; L[4] += `M${cx - 6} ${cy + 1}A6 6 0 0 0 ${cx + 6} ${cy + 1}z`;
      }
    } else {
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) L[0] += `M${m + 3 * a} ${n + 3 * b}Q${m + 21 * a} ${n + 3 * b} ${m + 20 * a} ${n + 20 * b}Q${m + 3 * a} ${n + 21 * b} ${m + 3 * a} ${n + 3 * b}z`;
      L[1] += `M${m} ${y + 3}l5 7l-5 7l-5 -7zM${m} ${y + 45}l5 -7l-5 -7l-5 7zM${x + 3} ${n}l7 5l7 -5l-7 -5zM${x + 45} ${n}l-7 5l-7 -5l7 -5z`;
      L[4] += `M${x} ${y - 5}l5 5l-5 5l-5 -5z`;
    }
    if (desenho !== 'escama') L[5] += `M${x} ${y}h48v48`;
  }
  return L;
}

const CORES_DAS_CAMADAS = ['petala', 'miolo', 'petala', 'miolo', 'extra'];
const guardados = {};
export function azulejos(desenho) {
  const id = `azulejo-${serie++}`;
  // No Ladrilho o giro das peças só se repete a cada quatro módulos.
  const lado = desenho === 'ladrilho' ? 192 : 48;
  if (desenho !== 'ladrilho') guardados[desenho] ||= camadas(desenho).map((d, k) => (k < 5 ? `<path d="${d}" fill="var(--${CORES_DAS_CAMADAS[k]})"/>` : `<path d="${d}" fill="none" stroke="var(--linha)"/>`)).join('');
  const peca = desenho === 'ladrilho' ? [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => `<g transform="translate(${i * 48} ${j * 48})">${ladrilho(i, j)}</g>`)).join('') : guardados[desenho];
  return `<svg class="azulejos" width="100%" height="100%" aria-hidden="true"><defs><pattern id="${id}" width="${lado}" height="${lado}" patternUnits="userSpaceOnUse">${peca}</pattern></defs><rect width="100%" height="100%" fill="url(#${id})"/></svg>`;
}
// As mesmas peças, uma a uma, para a onda que passa virando cada azulejo (js/animacoes.js). O verso leva as cores trocadas.
export function azulejosSoltos(desenho, largura, altura) {
  const id = `solto-${serie++}`;
  const lado = desenho === 'ladrilho' ? 4 : 1; // quantas peças diferentes, em cada direção
  const um = (n) => Array.from({ length: n }, (_, k) => k);
  const moldes = um(lado).flatMap((i) => um(lado).map((j) => `<g id="${id}-${i}-${j}"><rect width="48" height="48" fill="var(--heroi)"/>${lado > 1 ? ladrilho(i, j) : guardados[desenho]}</g>`)).join('');
  const colunas = Math.ceil(largura / 48); const passo = Math.min(90, 1600 / colunas); // a onda atravessa a parede em até 1,6 s
  const pecas = um(colunas).flatMap((i) => um(Math.ceil(altura / 48)).map((j) => { const molde = `<use href="#${id}-${i % lado}-${j % lado}"`; return `<svg x="${i * 48}" y="${j * 48}" width="48" height="48"><g class="peca" style="--d:${Math.round(i * passo + j * 110)}ms">${molde}/>${molde} class="verso"/></g></svg>`; })).join('');
  return `<svg width="100%" height="100%" aria-hidden="true"><defs>${moldes}</defs>${pecas}</svg>`;
}
function ladrilho(i, j) {
  let s = '';
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
    const X = a * 24; const Y = b * 24; const k = (a + 2 * b + i + j) % 4;
    const p = (cor, d) => { s += `<path d="${d}" fill="var(--${cor})"/>`; };
    if (k === 0) { p('petala', `M${X} ${Y}h24a24 24 0 0 1 -24 24z`); p('miolo', `M${X} ${Y}h11a11 11 0 0 1 -11 11z`); }
    else if (k === 1) { p('miolo', `M${X} ${Y}h24v24h-24z`); p('petala', `M${X} ${Y + 24}a12 12 0 0 1 24 0z`); }
    else if (k === 2) p('extra', `M${X + 24} ${Y + 24}h-24a24 24 0 0 1 24 -24z`);
    else { p('petala', `M${X} ${Y}h24v24h-24z`); p('extra', `M${X + 4} ${Y + 12}a8 8 0 0 1 16 0a8 8 0 0 1 -16 0z`); }
  }
  return `${s}<path d="M0 0h48v48" fill="none" stroke="var(--linha)"/>`;
}

// ---- Formas: sol, morros e um ramo cujas folhas se enchem conforme o dia é cumprido.
function folha(x, y, graus, s, cheia) {
  const a = (graus * Math.PI) / 180;
  const P = (u, v) => `${n1(x + s * (u * Math.cos(a) - v * Math.sin(a)))} ${n1(y + s * (u * Math.sin(a) + v * Math.cos(a)))}`;
  return `<path d="M${P(0, 0)}C${P(5, -10)} ${P(20, -11)} ${P(29, 0)}C${P(20, 11)} ${P(5, 10)} ${P(0, 0)}z" fill="${cheia ? 'var(--tinta)' : 'none'}" stroke="var(--tinta)" stroke-width="1.6"/><path d="M${P(0, 0)}L${P(22, 0)}" stroke="var(--${cheia ? 'papel' : 'tinta'})"/>`;
}
// Folha ou flor num grupo só dela: `nova` é a que acabou de se encher (css/animacoes.css a faz brotar do próprio pé).
const parte = (x, y, i, nova, desenho) => `<g class="parte${nova ? ' nova' : ''}" style="--i:${i};transform-origin:${n1(x)}px ${n1(y)}px">${desenho}</g>`;
function ramo(n, cheias, [[x0, y0], [x1, y1], [x2, y2]], s, tinha = cheias) {
  let o = `<path d="M${x0} ${y0}Q${x1} ${y1} ${x2} ${y2}" fill="none" stroke="var(--tinta)" stroke-width="2.2" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const t = 0.12 + (0.88 * i) / (n - 1);
    const x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * x1 + t * t * x2; const y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t * t * y2;
    const g = (Math.atan2(2 * (1 - t) * (y1 - y0) + 2 * t * (y2 - y1), 2 * (1 - t) * (x1 - x0) + 2 * t * (x2 - x1)) * 180) / Math.PI;
    o += parte(x, y, i, i >= tinha && i < cheias, folha(x, y, i === n - 1 ? g : g + (i % 2 ? 52 : -52), s * (1.05 - 0.3 * t), i < cheias));
  }
  return o;
}
const RAMO = [[206, 150], [262, 118], [352, 34]];
const morrosLargos = '<svg class="arte-larga" viewBox="0 0 1200 148" preserveAspectRatio="none" aria-hidden="true"><path d="M0 148V124C130 96 260 132 420 116C560 102 660 132 800 112C930 94 1060 116 1200 92V148z" fill="var(--morro-b)"/><path d="M0 148V140C180 122 360 144 560 132C760 120 960 142 1200 122V148z" fill="var(--morro-a)"/></svg>';

// ---- Sumi-ê: montanhas em aguada e um galho de ameixeira cujas flores se abrem conforme o dia é cumprido.
function serra(y, amp, base, x0, x1, fases, passo = 9) {
  const pts = [];
  for (let x = x0; x <= x1 + 2 * passo; x += passo) { // passa da borda: com um passo só, a serra da frente acabava antes dela
    const ent = Math.min(1, (x - x0) / 90);
    pts.push([x, base - (base - y + amp * fases.reduce((s, [f, g, a]) => s + a * Math.sin(f * x + g), 0)) * ent]);
  }
  let d = `M${x0} ${base}`;
  for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1]; const [c, e] = pts[i]; d += `Q${n1(a)} ${n1(b)} ${n1((a + c) / 2)} ${n1((b + e) / 2)}`; }
  return `${d}V${base}z`;
}
function flor(x, y, s, aberta) {
  if (!aberta) return `<circle cx="${x}" cy="${y}" r="${n1(s * 0.62)}" fill="var(--papel)" stroke="var(--sol)" stroke-width="1.5"/>`;
  let o = '';
  for (let i = 0; i < 5; i++) { const a = ((-90 + 72 * i) * Math.PI) / 180; o += `<circle cx="${n1(x + s * 0.72 * Math.cos(a))}" cy="${n1(y + s * 0.72 * Math.sin(a))}" r="${n1(s * 0.56)}" fill="var(--sol)"/>`; }
  return `${o}<circle cx="${x}" cy="${y}" r="${n1(s * 0.26)}" fill="var(--papel)"/>`;
}
const GALHO = '<path d="M392 20C366 26 352 40 328 42C300 45 284 58 262 60C246 62 236 70 222 72C238 74 250 68 264 65C286 62 302 52 330 48C352 46 368 36 392 32z" fill="var(--tinta)"/><path d="M330 45C322 58 318 66 306 78C320 70 328 60 336 46zM352 40C352 58 360 68 362 84C366 68 360 56 360 38zM286 57C280 48 270 44 262 36C268 48 276 54 280 60z" fill="var(--tinta)"/>';
const FLORES = [[224, 71], [246, 64], [263, 37], [276, 62], [302, 80], [312, 50], [336, 62], [361, 84], [352, 34]];
const montanhas = (x0, x1) => `<g fill="var(--tinta)"><path d="${serra(92, 9, 148, x0, x1, [[0.016, 1.4, 1], [0.05, 3.8, 0.45], [0.17, 0.4, 0.14]])}" opacity=".13"/><path d="${serra(110, 8, 148, x0 + 30, x1, [[0.014, 5.8, 1], [0.045, 4.2, 0.45], [0.14, 2, 0.14]])}" opacity=".22"/><path d="${serra(128, 6, 148, x0 + 70, x1, [[0.023, 4.4, 1], [0.062, 5.6, 0.45], [0.15, 0.2, 0.14]])}" opacity=".5"/></g>`;
const selo = (x, y, texto, s) => `<path d="M${x + 1} ${y}L${x + s - 2} ${y + 1}Q${x + s + 1} ${y + s / 2} ${x + s} ${y + s - 1}L${x + 2} ${y + s}Q${x - 1} ${y + s / 2} ${x + 1} ${y}z" fill="var(--sol)"/><text x="${x + s / 2}" y="${n1(y + s * 0.79)}" text-anchor="middle" fill="#FFF9F0" font-family="'Shippori Mincho', serif" font-weight="700" font-size="${Math.round(s * 0.76)}">${texto}</text>`;
// Sorteio com semente: o pincel sai igual toda vez.
function sorteio(semente) { let s = semente; return (a, b) => { s = (s * 16807) % 2147483647; return a + (b - a) * (s / 2147483647); }; }
function enso() {
  const q = sorteio(4242); let d = '';
  for (let i = 0; i < 26; i++) {
    const ini = -62 + q(-3, 3) + Math.abs(i - 13) * 0.6; const fim = ini + (i < 17 ? 330 : q(182, 325)) - Math.abs(i - 13) * 1.2;
    const R = 132 + (i - 13) * 0.95; const r = R + q(-0.6, 0.6); const p = (g) => `${n1(179 + R * Math.cos((g * Math.PI) / 180))} ${n1(160 + R * Math.sin((g * Math.PI) / 180))}`;
    d += `M${p(ini)}A${n1(r)} ${n1(r * 0.98)} 0 1 1 ${p(fim)}`;
  }
  return `<path class="enso" d="${d}" fill="none" stroke="var(--tinta)" stroke-width="1.35" stroke-linecap="round" opacity=".82"/>`;
}
const DIAS_KANJI = ['日', '月', '火', '水', '木', '金', '土']; // domingo a sábado

// Faixa do topo (Agenda e entrada). `feito` = parte do dia já cumprida, de 0 a 1; `antes` = quanto era no desenho anterior.
// Cada camada que se mexe (sol, morros, ramo, galho) é um <svg> inteiro: assim o navegador a move sem repintar as outras.
const canto = (classe, desenho) => `<svg class="arte-canto ${classe}" viewBox="0 0 390 148" aria-hidden="true">${desenho}</svg>`;
export function desenhoDoTopo(tema, desenho, { feito = 1, antes = feito, diaDaSemana = 0 } = {}) {
  const cheias = Math.round(9 * feito); const tinha = Math.round(9 * antes);
  if (tema === 'azulejo') return azulejos(desenho);
  if (tema === 'formas') {
    return `${morrosLargos}${canto('sol', '<circle cx="304" cy="70" r="54" fill="var(--sol)"/>')}${canto('so-celular morro', '<path d="M150 148C176 104 214 118 246 108C292 92 318 122 348 98C364 85 378 82 390 84V148z" fill="var(--morro-b)"/>')}`
      + `${canto('so-celular morro', '<path d="M196 148C232 122 268 140 306 130C340 121 362 128 390 118V148z" fill="var(--morro-a)"/>')}${canto('ramo', ramo(9, cheias, RAMO, 0.92, tinha))}`;
  }
  if (tema === 'sumi') {
    const petalas = [0, 1, 2, 3, 4].map((i) => `<i class="petala" style="--i:${i}"></i>`).join('');
    return `<svg class="arte-larga" viewBox="0 0 1200 148" preserveAspectRatio="none" aria-hidden="true">${montanhas(260, 1200)}</svg>${canto('so-celular morro', montanhas(120, 390))}`
      + `${canto('ramo', GALHO + FLORES.map(([x, y], i) => parte(x, y, i, i >= tinha && i < cheias, flor(x, y, 8.5, i < cheias))).join(''))}<svg class="arte-selo" viewBox="0 0 26 26" aria-hidden="true">${selo(2, 2, DIAS_KANJI[diaDaSemana], 22)}</svg>${petalas}`;
  }
  return '';
}

// Cartão do flashcard: a pergunta fica dentro do desenho. Cada um vem em duas alturas; o css/temas.css mostra a baixa em telas curtas.
export function desenhoDoCartao(tema, desenho) {
  if (tema === 'azulejo') return azulejos(desenho);
  if (tema === 'formas') {
    const r = ramo(9, 9, RAMO, 0.92);
    const sol = (cy, raio) => `<circle class="sol" cx="179" cy="${cy}" r="${raio}" style="fill: color-mix(in srgb, var(--sol) 36%, var(--perg-fundo))"/>`;
    return `<svg class="arte-alta" viewBox="0 0 358 326" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${sol(156, 136)}<path d="M-200 326V280C-100 250 -60 290 0 276C46 244 92 268 150 262C214 254 270 286 358 246C420 230 480 262 560 240V326z" fill="var(--morro-b)"/><path d="M-200 326V296C-120 286 -60 312 0 304C70 282 150 306 220 296C280 288 320 300 358 286C430 272 500 296 560 280V326z" fill="var(--morro-a)"/><g transform="translate(312 304) rotate(-47) scale(.95) translate(-206 -150)">${r}</g><g transform="translate(44 310) scale(-.62 .62) rotate(-45) translate(-206 -150)">${r}</g></svg>`
      + `<svg class="arte-baixa" viewBox="0 0 358 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${sol(132, 124)}<path d="M-200 200V170C-100 150 -60 176 0 168C46 148 92 164 150 160C214 155 270 176 358 148C420 138 480 158 560 146V200z" fill="var(--morro-b)"/><path d="M-200 200V182C-120 176 -60 192 0 187C70 174 150 189 220 183C280 178 320 186 358 176C430 168 500 182 560 172V200z" fill="var(--morro-a)"/><g transform="translate(308 192) rotate(-50) scale(.66) translate(-206 -150)">${r}</g><g transform="translate(44 194) scale(-.5 .5) rotate(-48) translate(-206 -150)">${r}</g></svg>`;
  }
  if (tema === 'sumi') return `<svg class="arte-alta" viewBox="0 0 358 326" aria-hidden="true">${enso()}${selo(300, 276, '学', 34)}</svg><svg class="arte-baixa" viewBox="0 0 358 200" aria-hidden="true"><g transform="translate(179 100) scale(1.22 .7) translate(-179 -160)">${enso()}</g>${selo(326, 170, '学', 24)}</svg>`;
  return '';
}
