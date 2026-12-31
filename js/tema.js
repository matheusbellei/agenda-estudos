// Aparência escolhida neste aparelho.
// - Claro, Escuro ou Automático (segue o celular/computador): localStorage "agenda-tema".
// - Tema (Café, o original, ou um dos da lista), com a cor e, nos Azulejos, o desenho: localStorage "agenda-visual".
// O <head> do index.html aplica os dois antes de pintar; aqui eles são trocados e acompanhados.
import { TEMAS, DESENHOS } from './temas-lista.js';
import { azulejos } from './enfeites.js';

const CHAVE = 'agenda-tema';
const CHAVE_VISUAL = 'agenda-visual';
const raiz = document.documentElement;
const escuroNoAparelho = () => { try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return false; } };

// Sem escolha guardada: Claro (o tema que o app sempre teve).
export function temaAtual() {
  try {
    const t = localStorage.getItem(CHAVE);
    return t === 'escuro' || t === 'auto' ? t : 'claro';
  } catch { return 'claro'; }
}

// Aceita só tema, cor e desenho que existem; o que faltar fica com o primeiro da lista.
function conferir(v) {
  const tema = TEMAS.find((t) => t.id === v?.tema);
  if (!tema) return { tema: 'cafe', cor: '', desenho: '' };
  const cor = (tema.cores.find(([id]) => id === v.cor) || tema.cores[0])[0];
  const desenho = tema.id === 'azulejo' ? (DESENHOS.find(([id]) => id === v.desenho) || DESENHOS[0])[0] : '';
  return { tema: tema.id, cor, desenho };
}

// Sem armazenamento, a escolha vale só nesta abertura.
let semGuardar = null;
export function visualAtual() {
  try { return conferir(semGuardar || JSON.parse(localStorage.getItem(CHAVE_VISUAL) || 'null')); } catch { return conferir(semGuardar); }
}

function pintar() {
  const t = temaAtual();
  const efetivo = t === 'auto' ? (escuroNoAparelho() ? 'escuro' : 'claro') : t;
  if (efetivo === 'escuro') raiz.dataset.tema = 'escuro'; else delete raiz.dataset.tema;
  const v = visualAtual();
  for (const [atributo, valor] of [['visual', v.cor && v.tema], ['cor', v.cor], ['desenho', v.desenho]]) {
    if (valor) raiz.dataset[atributo] = valor; else delete raiz.dataset[atributo];
  }
  const enfeite = document.querySelector('#cabecalho-enfeite');
  if (enfeite) enfeite.innerHTML = v.tema === 'azulejo' ? azulejos(v.desenho) : '';
  // Temas em pixel: o cartão do flashcard já fica baixado, para não abrir a primeira pergunta sem o desenho.
  if (['castelo', 'reino', 'biblioteca'].includes(v.tema)) new Image().src = `temas/${v.tema}-${v.cor}-cartao.png`;
  // A barra do celular acompanha a cor do cabeçalho.
  const barra = getComputedStyle(raiz).getPropertyValue('--barra').trim();
  if (barra) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', barra);
}

export function aplicarTema(tema) {
  const t = tema === 'escuro' || tema === 'auto' ? tema : 'claro';
  try { localStorage.setItem(CHAVE, t); } catch { /* sem armazenamento */ }
  pintar();
}

export function aplicarVisual(escolha) {
  const v = conferir(escolha);
  try { localStorage.setItem(CHAVE_VISUAL, JSON.stringify(v)); semGuardar = null; } catch { semGuardar = v; }
  pintar();
  document.dispatchEvent(new CustomEvent('visual-mudou'));
}

pintar();
// No Automático, o app muda junto quando o aparelho troca de tema.
try {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (temaAtual() === 'auto') pintar(); });
} catch { /* navegador sem matchMedia */ }
