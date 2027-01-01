// Aparência escolhida neste aparelho.
// - Claro, Escuro ou Automático (segue o celular/computador): localStorage "agenda-tema".
// - Tema (Café, o original, ou um dos da lista), com a cor e, nos Azulejos, o desenho: localStorage "agenda-visual".
// - Animações: localStorage "agenda-animacoes".
// O <head> do index.html aplica os dois antes de pintar; aqui eles são trocados e acompanhados.
import { TEMAS, DESENHOS } from './temas-lista.js';
import { azulejos } from './enfeites.js';

const CHAVE = 'agenda-tema';
const CHAVE_VISUAL = 'agenda-visual';
const CHAVE_ANIMACOES = 'agenda-animacoes';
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
  pintarBarra();
}

// A barra do celular (hora e bateria) continua a cor que está no alto da tela: a do desenho na Agenda e na entrada dos temas
// (--barra-do-celular, em css/temas.css), a do cabeçalho nas outras. Chamada a cada troca de tela.
export function pintarBarra() {
  const estilo = getComputedStyle(raiz);
  const cor = (estilo.getPropertyValue('--barra-do-celular') || estilo.getPropertyValue('--barra')).trim();
  if (!cor) return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cor);
  // A Agenda é a primeira tela: a cor dela fica guardada para o <head> já abrir o app com ela, e não com o marrom do Café.
  if (document.querySelector('#tela-semana:not([hidden])')) try { localStorage.setItem(`agenda-barra-${raiz.dataset.tema || 'claro'}`, cor); } catch { /* sem armazenamento */ }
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

// Quanto o app se mexe: "tudo" (uso e cenas), "uso" (só o que ajuda a usar) ou "nada", como no controle financeiro.
// Sem escolha guardada, quem pede menos movimento no aparelho começa em "nada". No <html>, data-anima falta quando é "nada".
const menosMovimento = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
export function animacoesAtuais() {
  let nivel = null;
  try { nivel = localStorage.getItem(CHAVE_ANIMACOES); } catch { /* sem armazenamento */ }
  return ['tudo', 'uso', 'nada'].includes(nivel) ? nivel : menosMovimento() ? 'nada' : 'tudo';
}
function animar() { const nivel = animacoesAtuais(); if (nivel === 'nada') delete raiz.dataset.anima; else raiz.dataset.anima = nivel; }
export function aplicarAnimacoes(nivel) {
  try { localStorage.setItem(CHAVE_ANIMACOES, nivel); } catch { /* sem armazenamento */ }
  animar();
}

pintar();
animar();
// No Automático, o app muda junto quando o aparelho troca de tema.
try {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (temaAtual() === 'auto') pintar(); });
  window.matchMedia('(max-height: 619px)').addEventListener('change', pintarBarra); // janela baixa: o desenho do topo some
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', animar);
} catch { /* navegador sem matchMedia */ }
