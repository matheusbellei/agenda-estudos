// Editor das anotações: Toast UI Editor no modo visual, ou uma caixa de texto com o Markdown cru.
// Regra central: enquanto o usuário não mexe, `markdown()` devolve exatamente o texto recebido;
// a normalização que a biblioteca faz ao carregar nunca volta para o banco.

import { temHtmlCru } from './regras/markdown.js';
import { altSemColchetes } from './regras/anexos.js';

const AVISO_HTML = 'Esta anotação tem HTML. Ela abre em modo texto para nada se perder.';
const BARRA = [['heading', 'bold', 'italic'], ['ul', 'ol'], ['link', 'image']];
const GESTOS = ['keydown', 'paste', 'drop', 'cut', 'pointerdown'];

// Sem `markdown`, diz se a biblioteca está disponível; com ele, se aquela anotação abre no modo visual.
// O editor visual apaga HTML cru ao gerar o Markdown, então anotação com HTML abre em modo texto.
export function modoVisual(markdown = '') {
  return !window.__EDITOR_SIMPLES__ && !!(window.toastui && window.toastui.Editor) && !temHtmlCru(markdown);
}

// Opções: `barra` (grupos de botões do Toast UI), `rotulo` (nome acessível), `id` (da caixa de texto do modo simples),
// `alturaMin` (modo visual).
// `destruir()` deixa o texto parado no lugar, para a folha que fecha sair inteira (js/animacoes.js); quem for usar a caixa de novo a esvazia.
export function criarEditor(el, { markdown = '', aoMudar = () => {}, aoColarImagem, barra = BARRA, rotulo = 'Anotações', id, alturaMin = '160px' } = {}) {
  if (modoVisual(markdown)) return editorVisual(el, markdown, aoMudar, aoColarImagem, { barra, alturaMin, rotulo });
  const avisar = modoVisual() && temHtmlCru(markdown);
  return editorSimples(el, markdown, aoMudar, avisar ? AVISO_HTML : '', { rotulo, id });
}

function editorSimples(el, markdown, aoMudar, aviso, { rotulo = 'Anotações', id } = {}) {
  let original = markdown || '';
  const area = document.createElement('textarea');
  area.className = 'editor-simples';
  area.rows = 5;
  area.setAttribute('aria-label', rotulo);
  if (id) area.id = id;
  area.value = original;
  area.addEventListener('input', () => aoMudar(area.value));
  el.replaceChildren(...(aviso ? [Object.assign(document.createElement('p'), { className: 'suave aviso-html', textContent: aviso })] : []), area);
  return {
    markdown: () => area.value,
    alterado: () => area.value !== original,
    definir(md) { original = md || ''; area.value = original; },
    destruir() {},
  };
}

// O Toast UI 3.2.3 apaga quebras de linha forçadas ("  " ou "\\" no fim da linha) ao gerar o Markdown,
// colando as palavras ("duro  \nfim" vira "durofim"). Fora de blocos de código, viram quebras simples.
function semQuebrasForcadas(md) {
  let emCodigo = false;
  return md.split('\n').map((linha) => {
    if (/^\s*(```|~~~)/.test(linha)) emCodigo = !emCodigo;
    return emCodigo ? linha : linha.replace(/( {2,}|\\)$/, '');
  }).join('\n');
}

function editorVisual(el, markdown, aoMudar, aoColarImagem, { barra = BARRA, alturaMin = '160px', rotulo = 'Anotações' } = {}) {
  let original = markdown || '';
  let base = '';      // como a biblioteca escreve `original`: só serve para saber se o usuário mudou algo
  let mexeu = false;  // houve gesto do usuário dentro do editor desde o último `definir`
  let vivo = true;
  const caixa = document.createElement('div');
  el.replaceChildren(caixa);

  const ed = new window.toastui.Editor({
    el: caixa,
    initialValue: semQuebrasForcadas(original),
    initialEditType: 'wysiwyg',
    hideModeSwitch: true,
    usageStatistics: false,
    autofocus: false,
    language: 'pt-BR',
    height: 'auto',
    minHeight: alturaMin,
    toolbarItems: barra,
    hooks: {
      addImageBlobHook(arquivo, inserir) {
        if (!aoColarImagem) return;
        mexeu = true;
        aoColarImagem(arquivo).then((url) => { if (vivo && url) inserir(url, altSemColchetes(arquivo.name)); }, () => {});
      },
    },
  });
  base = ed.getMarkdown();
  // Nome acessível da área de edição (a do modo visual).
  caixa.querySelector('.toastui-editor-ww-container .ProseMirror')?.setAttribute('aria-label', rotulo);

  // A biblioteca não tira a lista ao tocar de novo no botão de lista (ele fica aceso e nada acontece).
  // Aqui, com o botão aceso, a lista onde está o cursor volta a ser texto normal (e o Ctrl+Z desfaz).
  const tirarLista = () => {
    const v = ed.wwEditor?.view;
    if (!v) return false;
    const { state } = v;
    const { $from } = state.selection;
    for (let d = $from.depth; d > 0; d -= 1) {
      const no = $from.node(d);
      if (no.type.name !== 'bulletList' && no.type.name !== 'orderedList') continue;
      const conteudo = [];
      no.forEach((item) => item.forEach((filho) => conteudo.push(filho)));
      v.dispatch(state.tr.replaceWith($from.before(d), $from.after(d), conteudo).scrollIntoView());
      v.focus();
      return true;
    }
    return false;
  };
  caixa.querySelector('.toastui-editor-toolbar')?.addEventListener('click', (e) => {
    const botao = e.target.closest('.bullet-list, .ordered-list');
    if (!botao || !botao.classList.contains('active')) return;
    if (tirarLista()) { e.stopPropagation(); e.preventDefault(); }
  }, true);

  const marcar = () => { mexeu = true; };
  GESTOS.forEach((g) => el.addEventListener(g, marcar, true));
  // A biblioteca não fecha os balões (link, imagem, título) com Esc; aqui Esc fecha só o balão.
  const escBalao = (e) => {
    if (e.key !== 'Escape' || ![...el.querySelectorAll('.toastui-editor-popup')].some((p) => p.offsetParent)) return;
    e.stopPropagation();
    ed.eventEmitter.emit('closePopup');
  };
  el.addEventListener('keydown', escBalao);
  const alterado = () => mexeu && ed.getMarkdown() !== base;
  ed.on('change', () => {
    // Mudança sem gesto (ajuste interno da biblioteca) só atualiza a referência.
    if (!mexeu) { base = ed.getMarkdown(); return; }
    aoMudar(alterado() ? ed.getMarkdown() : original);
  });

  return {
    markdown: () => (alterado() ? ed.getMarkdown() : original),
    alterado,
    definir(md) {
      original = md || '';
      mexeu = false;
      ed.setMarkdown(semQuebrasForcadas(original), false);
      base = ed.getMarkdown();
    },
    destruir() {
      vivo = false;
      GESTOS.forEach((g) => el.removeEventListener(g, marcar, true));
      el.removeEventListener('keydown', escBalao);
      const parado = caixa.cloneNode(true);
      ed.destroy();
      el.replaceChildren(parado);
    },
  };
}
