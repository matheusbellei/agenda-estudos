// Gera css/temas-estampas.css: os desenhos pequenos dos temas (dentro dos blocos, nas tags e no alto das listas).
// Uso: node scripts/gerar-estampas.mjs
// Cada desenho é uma máscara: só a forma fica guardada aqui, e a cor vem do lugar onde ele aparece (css/temas.css).
import { writeFileSync } from 'node:fs';

// ---- Em pixel: '#' cheio, '+' médio, '.' vazio. Cada ponto vale 2 px na tela.
const PIXEL = {
  castelo: { estampa: `
...................#####......................
...................######.....................
...................#####......................
...................#..........................
...................#..........................
.....#..........###.###.###..............#....
....###.........###.###.###.............###...
...#####........###########............#####..
..#######........#########............#######.
.#########.......###.#.###...........#########
..+++++++........###.#.###............+++++++.
..+++.+++........#########............+++.+++.
..+++.+++.++..++.#########.++..++..++.+++.+++.
..+++++++.++..++.####.####.++..++..++.+++++++.
..+++++++.++++++.###...###.++++++++++.+++++++.
..+++++++.++++++.###...###.++++++++++.+++++++.
..+++++++.++++++.###...###.++++++++++.+++++++.`, 'estampa-p': `
............####...........
............#####..........
............#..............
.........##.##.##..........
.........########..........
..........######...........
++..++..+.##..##.++..++..++
++..++..+.##..##.++..++..++
+++++++++.##..##.++++++++++
+++++++++.##..##.++++++++++`, selo: `
################
################
################
################
################
################
################
################
################
.##############.
.##############.
..############..
...##########...
....########....
.....######.....
.......##.......`, alto: `
..####..
..####..
..####..
########
########` },
  reino: { estampa: `
................##...........
..............##++#..........
.............##++#...........
............##+++#...........
...........##+++++###........
......#...##+++++++++#.......
.....##...##++++++++#........
..####....##+++++++++##......
.##.###..##+++++++++++#......
#######..##++++++++##........
##..####.##+++++#+#......#...
..#..#########+#........###..
......############.....#####.
......#############......#...
.......##################....
........##...##..######......
.......##...##...............`, 'estampa-p': `
.........##.......
.......##+#.......
......#++##.......
.##..##+++#.......
####.##++#........
#.######+.....#...
...########..###..
....########..#...
.....##..#####....
....##...#........`, selo: `
......####......
....########....
...##########...
..############..
..############..
.##############.
.##############.
.##############.
################
################
################
################
.##############.
.##############.
...##########...
.....######.....`, alto: `
...##...
..####..
..####..
.######.
########
########` },
  biblioteca: { estampa: `
...........#..........................
..........###...........++++..........
...........#............####..........
...#....................++++..####....
......####..............++++..++++.++.
.....######......###....++++..++++.##.
.....#+####......+++.##.++++..++++.++.
.....######......+++.##.++++..++++.++.
......####.......+++.##.++++..####.++.
.......##........+++.##.++++..++++.++.
.....######......+++.##.++++..++++.++.
...++++++++++....+++.##.++++..++++.++.
...##########....+++.##.++++..++++.++.
.#############...+++.##.####..++++.##.
.+++++++++++++...###.##.++++..####.++.
.#############...+++.##.++++..++++.++.`, 'estampa-p': `
..............####......
.#............++++......
###......###..++++.###..
.#.......+++..++++.+++..
.....##..+++..++++.+++..
.....##..+++..++++.+++..
.....##..+++..++++.+++..
.....##..+++..++++.+++..
.....##..###..####.+++..
.....##..+++..++++.###..`, selo: `
.##.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
###.############
.##.############
................`, alto: `
...####.........................
...####.....###........####.....
...####.##..###.....##.####.....
###########.###.###.##.####.###.
###########.###.###.##.####.###.
###########.###.###.##.####.###.
###########.###.###.##.####.###.
###########.###.###.##.####.###.` },
};
// As cores dos livros no alto das listas (largura em pontos, cor), na mesma ordem do desenho acima.
const LIVROS = [[3, '#4C7F78'], [4, '#3D5F98'], [4, '#B08A4A'], [4, '#8A4A6E'], [4, '#5B7B9A'], [3, '#A5613E'], [5, '#6A55A0'], [5, '#7A8A50']];
const FORCA = { '#': 1, '+': 0.62 };

const cabecalho = (l, a, extra = '') => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${l} ${a}'${extra}>`;
const uri = (svg) => `url("data:image/svg+xml,${svg.replace(/[\n\t]+/g, ' ').replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;

function doPixel(texto) {
  const linhas = texto.trim().split('\n'); const largura = linhas[0].length;
  // Traços iguais em linhas seguidas viram um retângulo só: o arquivo fica bem menor.
  const formas = {}; let abertos = new Map();
  const fechar = ({ c, x, y, n, h }) => { formas[c] = `${formas[c] || ''}M${x} ${y}h${n}v${h}h-${n}z`; };
  [...linhas, ''].forEach((linha, y) => {
    if (y < linhas.length && linha.length !== largura) throw new Error(`linha ${y} com ${linha.length} pontos, e não ${largura}: ${linha}`);
    const agora = new Map();
    for (const m of linha.matchAll(/([#+])\1*/g)) {
      const chave = `${m[1]} ${m.index} ${m[0].length}`; const antes = abertos.get(chave);
      agora.set(chave, antes ? { ...antes, h: antes.h + 1 } : { c: m[1], x: m.index, y, n: m[0].length, h: 1 });
    }
    for (const [chave, r] of abertos) if (!agora.has(chave)) fechar(r);
    abertos = agora;
  });
  const corpo = Object.entries(formas).map(([c, d]) => `<path d='${d}'${FORCA[c] < 1 ? ` opacity='${FORCA[c]}'` : ''}/>`).join('');
  return { svg: `${cabecalho(largura, linhas.length, " shape-rendering='crispEdges'")}${corpo}</svg>`, l: largura * 2, a: linhas.length * 2 };
}

// ---- Azulejos: os quatro desenhos do topo, em uma cor só, numa peça de 48 que se repete.
const quatro = [[0, 0], [48, 0], [0, 48], [48, 48]];
const losango = (x, y, r) => `M${x} ${y - r}l${r} ${r}l-${r} ${r}l-${r} -${r}z`;
function estrela(R, r) {
  let d = '';
  for (let k = 0; k < 16; k++) { const a = (Math.PI * k) / 8; const q = k % 2 ? r : R; d += `${k ? 'L' : 'M'}${(24 + q * Math.cos(a)).toFixed(1)} ${(24 + q * Math.sin(a)).toFixed(1)}`; }
  return `${d}z`;
}
const escama = (x, y) => `M${x - 24} ${y}a24 24 0 0 0 48 0a24 24 0 0 1 -24 -24a24 24 0 0 1 -24 24zM${x - 14} ${y + 1}h28a14 14 0 0 1 -28 0zM${x - 6} ${y + 1}h12a6 6 0 0 1 -12 0z`;
const petalas = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => `M${24 + 3 * a} ${24 + 3 * b}q${18 * a} 0 ${17 * a} ${17 * b}q${-17 * a} ${b} ${-17 * a} ${-17 * b}z`).join('');
const PECAS = {
  petala: [[petalas, 1], ['M24 3l5 7l-5 7l-5 -7zM24 45l5 -7l-5 -7l-5 7zM3 24l7 5l7 -5l-7 -5zM45 24l-7 5l-7 -5l7 -5z', 0.55], [quatro.map(([x, y]) => losango(x, y, 5)).join(''), 0.8]],
  estrela: [[`${estrela(22.5, 17.2)}${estrela(13, 9.9)}`, 0.7], [estrela(5.5, 4.2), 1], [quatro.map(([x, y]) => `${losango(x, y, 9)}${losango(x, y, 4)}`).join(''), 1]],
  escama: [[escama(24, 24), 1], [quatro.map(([x, y]) => escama(x, y)).join(''), 0.55]],
};
const doAzulejo = (desenho) => ({ svg: `${cabecalho(48, 48, " fill-rule='evenodd'")}${PECAS[desenho].map(([d, o]) => `<path d='${d}'${o < 1 ? ` opacity='${o}'` : ''}/>`).join('')}</svg>`, l: 28, a: 28 });
function doLadrilho() {
  let s = '';
  const p = (d, o) => { s += `<path d='${d}'${o < 1 ? ` opacity='${o}'` : ''}/>`; };
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const X = i * 24; const Y = j * 24; const k = ((i % 2) + 2 * (j % 2) + 2 * ((i >> 1) + (j >> 1))) % 4;
    if (k === 0) p(`M${X} ${Y}h24a24 24 0 0 1 -24 24z`, 1);
    else if (k === 1) p(`M${X} ${Y}h24v24h-24zM${X} ${Y + 24}h24a12 12 0 0 0 -24 0z`, 0.5);
    else if (k === 2) p(`M${X + 24} ${Y + 24}h-24a24 24 0 0 1 24 -24z`, 0.75);
    else p(`M${X} ${Y}h24v24h-24zM${X + 4} ${Y + 12}a8 8 0 0 0 16 0a8 8 0 0 0 -16 0z`, 1);
  }
  return { svg: `${cabecalho(96, 96)}${s}</svg>`, l: 56, a: 56 };
}

// ---- Formas: sol atrás dos morros. Sumi-ê: galho de ameixeira em tinta, com as flores na cor da tag.
const FORMAS = `${cabecalho(96, 40)}<circle cx='60' cy='21' r='16' opacity='.55'/><path d='M8 40C24 22 38 32 54 27C70 22 80 13 96 17V40z' opacity='.5'/><path d='M34 40C48 29 62 37 76 33C86 30 91 31 96 27V40z'/></svg>`;
function flor(x, y, s) {
  let o = '';
  for (let i = 0; i < 5; i++) { const a = ((-90 + 72 * i) * Math.PI) / 180; o += `M${(x + s * 0.72 * Math.cos(a) - s * 0.55).toFixed(1)} ${(y + s * 0.72 * Math.sin(a)).toFixed(1)}a${(s * 0.55).toFixed(1)} ${(s * 0.55).toFixed(1)} 0 1 0 ${(s * 1.1).toFixed(1)} 0a${(s * 0.55).toFixed(1)} ${(s * 0.55).toFixed(1)} 0 1 0 -${(s * 1.1).toFixed(1)} 0z`; }
  return o;
}
const FLORES = [[13, 31, 6.6], [57, 35, 6.2], [36, 9, 6.2], [73, 13, 5.2], [87, 34, 4]]; // x, y e tamanho
const GALHO = `${cabecalho(96, 44)}<path d='M96 4C84 7 78 13 68 15C56 17 48 22 38 24C28 26 20 26 10 32C20 30 30 30 39 28C50 26 58 21 69 20C80 18 88 14 96 13zM69 17C66 25 62 28 57 35C64 31 69 26 73 18zM48 23C45 16 40 13 35 8C38 16 41 21 45 26zM82 11C82 20 85 25 86 33C90 25 88 18 88 9z' opacity='.4'/><path d='${FLORES.map((f) => flor(...f)).join('')}'/></svg>`;
// A máscara tem uma cor só: estas manchas pintam a cor da tag em volta de cada flor, e o resto fica na cor da tinta.
const manchas = FLORES.map(([x, y, s]) => `radial-gradient(${((s * 145) / 96).toFixed(1)}% ${((s * 145) / 44).toFixed(1)}% at ${((x * 100) / 96).toFixed(1)}% ${((y * 100) / 44).toFixed(1)}%, var(--cor, var(--sol)) 99%, transparent)`).join(', ');
const PINCEL = `${cabecalho(300, 8, " preserveAspectRatio='none'")}<path d='M0 3.4C20 .6 60 1.6 110 1.2C170 .7 230 .4 300 2.2L292 3.4L298 4.6C240 5.4 180 5 120 6C70 6.8 30 7.6 4 6.4L10 5z'/></svg>`;

const saida = [];
const bloco = (seletor, vars) => saida.push(`${seletor} { ${Object.entries(vars).map(([k, v]) => `--${k}: ${v};`).join(' ')} }`);
const tamanho = ({ l, a }) => `${l}px ${a}px`;
for (const [tema, d] of Object.entries(PIXEL)) {
  const v = {};
  for (const [nome, texto] of Object.entries(d)) { const f = doPixel(texto); v[nome] = uri(f.svg); v[`${nome}-t`] = tamanho(f); }
  if (tema === 'biblioteca') { let x = 0; v['alto-cor'] = `repeating-linear-gradient(90deg, ${LIVROS.map(([n, cor]) => `${cor} ${x * 2}px ${(x += n) * 2}px`).join(', ')})`; }
  bloco(`[data-visual="${tema}"]`, v);
}
for (const desenho of ['petala', 'estrela', 'escama', 'ladrilho']) { const f = desenho === 'ladrilho' ? doLadrilho() : doAzulejo(desenho); bloco(`[data-desenho="${desenho}"]`, { estampa: uri(f.svg), 'estampa-t': tamanho(f) }); }
bloco('[data-visual="formas"]', { estampa: uri(FORMAS), 'estampa-t': '96px 40px', 'estampa-p-t': '53px 22px' });
bloco('[data-visual="sumi"]', { estampa: uri(GALHO), 'estampa-t': '96px 44px', 'estampa-p-t': '52px 24px', alto: uri(PINCEL) });
bloco('[data-visual="sumi"] :is(.bloco, .tag-bloco, .baralho-item)', { flores: manchas });
const arquivo = new URL('../css/temas-estampas.css', import.meta.url);
writeFileSync(arquivo, `/* Desenhos pequenos dos temas, como máscaras (só a forma). Arquivo gerado por scripts/gerar-estampas.mjs: mude lá, não aqui. */\n${saida.join('\n')}\n`);
console.log('css/temas-estampas.css', saida.join('\n').length, 'letras');
