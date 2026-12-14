// Tela Quadro: colunas (listas) com cards arrastáveis, filtro por categoria e Arquivo.
import { registrarTela } from './casca.js';
import { emOrdem, filhasDe, nomeCompleto } from '../regras/tags.js';
import { alternarSelecao, estadoDaCaixa, unidadesDoFiltro, cardPassa, contagemPorTag } from '../regras/filtroquadro.js';
import { normalizar } from '../regras/busca.js';
import { chipCategoria } from './ajustes.js';
import { progresso } from '../regras/fila.js';
import { agoraNoFuso } from '../regras/lembretes.js';
import { registrarTextoNaoSalvo, pedirDescarte } from './folhas.js';
import { isoDe, MESES } from '../regras/datas.js';
import { arquivoAgrupado } from '../regras/arquivo.js';

export function criar(tag, atributos = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'class') el.className = v;
    else if (k === 'texto') el.textContent = v;
    else el.setAttribute(k, v);
  }
  el.append(...filhos);
  return el;
}

const porPosicao = (a, b) => a.position - b.position;

// Itens sempre entregues ordenados por position (a ordem dos grupos vem da primeira aparição).
export const itensOrdenados = (estado) => [...estado.dados.items].sort(porPosicao);

// Média das vizinhas; no fim, última + 1024; no começo, primeira - 1024.
export function posicaoEntre(anterior, seguinte) {
  if (anterior == null && seguinte == null) return 1024;
  if (seguinte == null) return anterior + 1024;
  if (anterior == null) return seguinte - 1024;
  return (anterior + seguinte) / 2;
}

export function posicaoNoFim(linhas) {
  return linhas.length ? Math.max(...linhas.map((l) => l.position)) + 1024 : 1024;
}

// Troca a posição de duas linhas vizinhas; em caso de empate renumera todas na ordem atual antes.
export async function trocarPosicoes(estado, tabela, ordenadas, a, b) {
  let pa = a.position;
  let pb = b.position;
  if (pa === pb) {
    for (let i = 0; i < ordenadas.length; i++) {
      if (ordenadas[i].position !== (i + 1) * 1024) await estado.alterar(tabela, ordenadas[i].id, { position: (i + 1) * 1024 });
    }
    pa = (ordenadas.indexOf(a) + 1) * 1024;
    pb = (ordenadas.indexOf(b) + 1) * 1024;
  }
  await estado.alterar(tabela, a.id, { position: pb });
  await estado.alterar(tabela, b.id, { position: pa });
}

// Move para uma lista (e posição). A conclusão do card é marcada no próprio card, não pela lista.
export async function moverCard(estado, card, listaId, posicao, extra = {}) {
  const patch = { ...extra, list_id: listaId, position: posicao };
  return estado.alterar('cards', card.id, patch);
}

export const cardsDaLista = (estado, listaId) => estado.dados.cards
  .filter((c) => c.list_id === listaId && !c.archived && !c.is_fixed)
  .sort(porPosicao);

// Excluir card (tela do card, menu ⋯ e Arquivo): a mesma pergunta e o mesmo efeito em todo lugar.
export const PERGUNTA_EXCLUIR_CARD = 'Excluir este card? Os blocos já passados continuam no calendário; os agendados daqui para frente serão apagados.';
export async function excluirCard(estado, cardId) {
  const hoje = isoDe(new Date());
  const itens = estado.dados.items.filter((i) => i.card_id === cardId).map((i) => i.id);
  for (const b of estado.dados.blocks.filter((x) => x.card_id === cardId && x.status === 'planned' && x.date >= hoje)) {
    await estado.excluir('blocks', b.id);
  }
  await estado.excluir('cards', cardId);
  // Rascunhos de anotação do card e dos itens dele (guardados neste aparelho pela tela do card) vão junto.
  try {
    const prefixos = [`rascunho:cards:${cardId}`, ...itens.map((i) => `rascunho:items:${i}`)];
    for (const k of Object.keys(localStorage)) if (prefixos.some((p) => k === p || k.startsWith(`${p}:`))) localStorage.removeItem(k);
  } catch { /* sem armazenamento: nada a apagar */ }
}

// Arquivar guarda quando foi (grupos do Arquivo); restaurar apaga a data.
export function arquivarCard(estado, cardId) {
  return estado.alterar('cards', cardId, { archived: true, archived_at: new Date().toISOString() });
}

// Tira do Arquivo; se a lista dele sumiu, o card vai para a primeira lista.
export async function restaurarCard(estado, card) {
  const volta = { archived: false, archived_at: null };
  if (card.list_id && estado.dados.lists.some((l) => l.id === card.list_id)) {
    await estado.alterar('cards', card.id, volta);
    return;
  }
  const primeira = [...estado.dados.lists].sort(porPosicao)[0];
  if (!primeira) throw new Error('Crie uma lista antes de restaurar o card.');
  await moverCard(estado, card, primeira.id, posicaoNoFim(cardsDaLista(estado, primeira.id)), volta);
}

export function iniciarQuadro({ estado, abrirCard }) {
  const secao = document.querySelector('#tela-quadro');
  // Filtro por tags: caixinhas na barra lateral; "qualquer uma" ou "todas".
  let selecionados = new Set();
  const modo = 'qualquer'; // com várias tags marcadas, o card entra se tiver qualquer uma delas
  let buscaTag = '';
  let buscaCard = '';
  let barraRecolhida = false;
  let painelAberto = false; // no celular a barra vira um painel que sobe de baixo
  // Grupos de tags começam recolhidos; só os que a pessoa abre ficam abertos (enquanto a tela estiver aberta).
  const gruposAbertos = new Set();
  let arquivoAberto = false;
  let aviso = '';
  let novoCardEm = null;
  let novoCardTexto = '';
  let novaListaTexto = '';
  registrarTextoNaoSalvo(() => Boolean(novoCardTexto.trim() || novaListaTexto.trim()));
  let arrastando = false;
  let redesenharDepois = false;
  let bloquearClique = false;

  const topo = criar('div', { class: 'quadro-topo' });
  const barra = criar('aside', { class: 'quadro-tags', id: 'quadro-tags', 'aria-label': 'Filtrar por tags' });
  const fundoPainel = criar('div', { class: 'quadro-tags-fundo', hidden: '' });
  const avisoEl = criar('div', { class: 'erro', id: 'quadro-aviso', role: 'alert' });
  const colunas = criar('div', { class: 'quadro-colunas' });
  // Arquivo como no Trello: painel pela direita, por cima do quadro.
  const arquivo = criar('aside', { class: 'arquivo-painel', id: 'quadro-arquivo', role: 'dialog', 'aria-label': 'Itens arquivados', hidden: '' });
  let buscaArquivo = '';
  const camada = criar('div', { class: 'menu-camada', hidden: '' });
  const principal = criar('div', { class: 'quadro-principal' }, topo, avisoEl, colunas);
  const layout = criar('div', { class: 'quadro-layout' }, barra, principal);
  secao.replaceChildren(layout, fundoPainel, arquivo, camada);
  fundoPainel.addEventListener('click', () => { painelAberto = false; desenhar(); });

  // ---- ações, sempre com o aviso de erro
  async function tentar(acao) {
    aviso = '';
    try { await acao(); } catch (err) { aviso = err.message || 'Não foi possível salvar.'; }
    avisoEl.textContent = aviso;
  }

  const listasOrdenadas = () => [...estado.dados.lists].sort(porPosicao);

  // ---- folha de menu (listas e cards)
  function fecharMenu() { camada.hidden = true; camada.replaceChildren(); }
  function abrirMenu(classe, titulo, botoes) {
    const folha = criar('div', { class: `menu-folha ${classe}`, role: 'menu' }, criar('h3', { texto: titulo }));
    botoes.forEach((b) => {
      const btn = criar('button', { type: 'button', class: `btn menu-item${b.classe ? ` ${b.classe}` : ''}${b.perigo ? ' perigo' : ''}`, 'data-acao': b.acao, texto: b.texto, ...(b.lista ? { 'data-lista': b.lista } : {}) });
      if (b.desativado) btn.disabled = true;
      btn.addEventListener('click', b.fn);
      folha.append(btn);
    });
    const fundo = criar('div', { class: 'menu-fundo' });
    fundo.addEventListener('click', fecharMenu);
    camada.replaceChildren(fundo, folha);
    camada.hidden = false;
  }

  async function marcarUnica(campo, lista) {
    if (lista[campo]) { await estado.alterar('lists', lista.id, { [campo]: false }); return; }
    // O banco só aceita uma lista com cada marca: desmarca a anterior antes.
    const anterior = estado.dados.lists.find((l) => l[campo] && l.id !== lista.id);
    if (anterior) await estado.alterar('lists', anterior.id, { [campo]: false });
    await estado.alterar('lists', lista.id, { [campo]: true });
  }

  async function excluirLista(lista) {
    const ativos = estado.dados.cards.filter((c) => c.list_id === lista.id && !c.archived);
    if (ativos.length) { aviso = 'Mova ou arquive os cards desta lista antes de excluir.'; avisoEl.textContent = aviso; return; }
    for (const c of estado.dados.cards.filter((x) => x.list_id === lista.id)) await estado.alterar('cards', c.id, { list_id: null });
    await estado.excluir('lists', lista.id);
  }

  function menuDaLista(lista) {
    const todas = listasOrdenadas();
    const i = todas.findIndex((l) => l.id === lista.id);
    const acao = (fn) => () => { fecharMenu(); tentar(fn); };
    abrirMenu('menu-lista', lista.name, [
      { acao: 'subir', texto: 'Mover para a esquerda', desativado: i === 0, fn: acao(() => trocarPosicoes(estado, 'lists', todas, lista, todas[i - 1])) },
      { acao: 'descer', texto: 'Mover para a direita', desativado: i === todas.length - 1, fn: acao(() => trocarPosicoes(estado, 'lists', todas, lista, todas[i + 1])) },
      { acao: 'andamento', texto: lista.is_active ? 'Desmarcar como lista de andamento' : 'Marcar como lista de andamento', fn: acao(() => marcarUnica('is_active', lista)) },
      { acao: 'excluir', texto: 'Excluir lista', perigo: true, fn: acao(() => excluirLista(lista)) },
    ]);
  }

  function menuDoCard(card) {
    const acao = (fn) => () => { fecharMenu(); tentar(fn); };
    const principal = () => abrirMenu('menu-card', card.title, [
      { acao: 'mover', texto: 'Mover para…', fn: escolherLista },
      { acao: 'arquivar', texto: 'Arquivar', fn: acao(() => arquivarCard(estado, card.id)) },
      { acao: 'excluir', texto: 'Excluir', perigo: true, fn: () => {
        fecharMenu();
        if (window.confirm(PERGUNTA_EXCLUIR_CARD)) tentar(() => excluirCard(estado, card.id));
      } },
    ]);
    function escolherLista() {
      abrirMenu('menu-card', 'Mover para…', [
        ...listasOrdenadas().map((l) => ({
          acao: 'destino', classe: 'mover-opcao', lista: l.id, texto: l.name + (l.id === card.list_id ? ' (atual)' : ''), desativado: l.id === card.list_id,
          fn: acao(() => moverCard(estado, card, l.id, posicaoNoFim(cardsDaLista(estado, l.id).filter((c) => c.id !== card.id)))),
        })),
        { acao: 'voltar', texto: 'Voltar', fn: principal },
      ]);
    }
    principal();
  }

  // ---- arrastar
  // Rolagem automática enquanto se arrasta (card ou lista): começa a 15% da borda e acelera quanto mais perto dela;
  // para os lados rola o quadro, para cima e para baixo rola a página.
  function iniciarRolagemAutomatica(lerPonto) {
    const ZONA = 0.15; const MAX = 30;
    const passo = (pos, tam) => {
      const zona = tam * ZONA;
      if (pos < zona) return -MAX * Math.min(1, (zona - pos) / zona) ** 2;
      if (pos > tam - zona) return MAX * Math.min(1, (pos - (tam - zona)) / zona) ** 2;
      return 0;
    };
    const id = setInterval(() => {
      const { x, y } = lerPonto();
      const dx = passo(x, window.innerWidth);
      const dy = passo(y, window.innerHeight);
      if (dx) colunas.scrollLeft += dx;
      if (dy) window.scrollBy(0, dy);
    }, 16);
    return () => clearInterval(id);
  }

  document.addEventListener('touchmove', (e) => { if (arrastando) e.preventDefault(); }, { passive: false });

  function comecarArrasto(el, card, x, y) {
    arrastando = true;
    const caixa = el.getBoundingClientRect();
    const dx = x - caixa.left;
    const dy = y - caixa.top;
    const fantasma = el.cloneNode(true);
    fantasma.classList.add('fantasma');
    Object.assign(fantasma.style, { width: `${caixa.width}px`, left: `${caixa.left}px`, top: `${caixa.top}px` });
    document.body.append(fantasma);
    el.classList.add('arrastando');
    const marcador = criar('div', { class: 'marcador-soltar' });
    const idDe = (n) => (n?.classList.contains('cartao-card') ? n.dataset.card : null);
    const origem = { anterior: idDe(el.previousElementSibling), seguinte: idDe(el.nextElementSibling), lista: card.list_id };
    let ultimo = { x, y };
    const pararRolagem = iniciarRolagemAutomatica(() => ultimo);

    function mover(px, py) {
      ultimo = { x: px, y: py };
      fantasma.style.left = `${px - dx}px`;
      fantasma.style.top = `${py - dy}px`;
      const coluna = document.elementFromPoint(px, py)?.closest('.coluna');
      const corpo = coluna?.querySelector('.coluna-cards');
      if (!corpo) return;
      const outros = [...corpo.querySelectorAll('.cartao-card')].filter((c) => c !== el);
      const depois = outros.find((c) => { const r = c.getBoundingClientRect(); return py < r.top + r.height / 2; });
      if (depois) corpo.insertBefore(marcador, depois); else corpo.append(marcador);
    }

    function terminar(soltou) {
      pararRolagem();
      fantasma.remove();
      el.classList.remove('arrastando');
      const corpo = marcador.parentElement;
      const vizinho = (lado) => {
        let n = marcador[lado];
        while (n && (n === el || !n.classList.contains('cartao-card'))) n = n[lado];
        return n ? estado.dados.cards.find((c) => c.id === n.dataset.card) : null;
      };
      const anterior = vizinho('previousElementSibling');
      const seguinte = vizinho('nextElementSibling');
      const listaId = corpo?.closest('.coluna')?.dataset.lista;
      marcador.remove();
      arrastando = false;
      bloquearClique = true;
      setTimeout(() => { bloquearClique = false; }, 0);
      const mudou = soltou && listaId && !(listaId === origem.lista
        && (anterior?.id ?? null) === origem.anterior && (seguinte?.id ?? null) === origem.seguinte);
      if (mudou) {
        tentar(() => moverCard(estado, card, listaId, posicaoEntre(anterior?.position, seguinte?.position)));
      } else if (redesenharDepois) { redesenharDepois = false; desenhar(); }
    }
    return { mover, terminar };
  }

  function ligarArrasto(el, card) {
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input, select, textarea')) return;
      const x0 = e.clientX;
      const y0 = e.clientY;
      let ult = { x: x0, y: y0 };
      let arrasto = null;
      let timer = null;
      const limpar = () => {
        clearTimeout(timer);
        document.removeEventListener('pointermove', aoMover);
        document.removeEventListener('pointerup', aoSoltar);
        document.removeEventListener('pointercancel', aoCancelar);
      };
      const iniciar = () => { arrasto = comecarArrasto(el, card, ult.x, ult.y); };
      function aoMover(ev) {
        ult = { x: ev.clientX, y: ev.clientY };
        if (!arrasto) {
          const d = Math.hypot(ult.x - x0, ult.y - y0);
          if (ev.pointerType === 'mouse') { if (d > 6) iniciar(); } else if (d > 10) { limpar(); return; } // no toque, mexer antes dos 300 ms é rolagem
          if (!arrasto) return;
        }
        arrasto.mover(ult.x, ult.y);
      }
      function aoSoltar() { limpar(); if (arrasto) arrasto.terminar(true); }
      function aoCancelar() { limpar(); if (arrasto) arrasto.terminar(false); }
      document.addEventListener('pointermove', aoMover);
      document.addEventListener('pointerup', aoSoltar);
      document.addEventListener('pointercancel', aoCancelar);
      if (e.pointerType !== 'mouse') timer = setTimeout(iniciar, 300);
    });
  }

  // ---- desenho
  const categoriasDoCard = (id) => estado.dados.card_categories.filter((cc) => cc.card_id === id)
    .map((cc) => estado.dados.categories.find((c) => c.id === cc.category_id)).filter(Boolean);

  function cartaoDoCard(card, itens) {
    const chips = categoriasDoCard(card.id).map((k) => chipCategoria(k, nomeCompleto(estado.dados.categories, k)));
    const menu = criar('button', { type: 'button', class: 'btn-icone cartao-menu', 'aria-label': 'Opções do card', texto: '⋯' });
    menu.addEventListener('click', (e) => { e.stopPropagation(); menuDoCard(card); });
    const { feitos, total } = progresso(card.id, itens);
    const meta = [];
    if (total) {
      meta.push(criar('span', { class: 'cartao-progresso', texto: `${feitos} de ${total}` }));
      const barra = criar('span', { class: 'barra-mini' }, criar('span'));
      barra.firstChild.style.width = `${Math.round((feitos / total) * 100)}%`;
      meta.push(barra);
    }
    if (card.due_date) {
      const atrasado = !card.completed_at && card.due_date < isoDe(new Date());
      meta.push(criar('span', { class: `quadro-vence${atrasado ? ' atrasado' : ''}`, title: 'Vencimento', texto: `${card.due_date.slice(8)}/${card.due_date.slice(5, 7)}` }));
    }
    if (card.notes && card.notes.trim()) meta.push(criar('span', { class: 'cartao-nota', title: 'Tem anotações', 'aria-label': 'Tem anotações', texto: '≡' }));
    // Como no Trello: o círculo aparece ao passar o mouse e fica verde quando o card está concluído.
    const feito = !!card.completed_at;
    const check = criar('button', { type: 'button', class: `cartao-check${feito ? ' feito' : ''}`, 'aria-pressed': String(feito), 'aria-label': feito ? 'Reabrir card' : 'Marcar card como concluído', title: feito ? 'Reabrir' : 'Marcar como concluído' },
      criar('i', { class: feito ? 'ti ti-circle-check-filled' : 'ti ti-circle', 'aria-hidden': 'true' }));
    check.addEventListener('click', (e) => { e.stopPropagation(); tentar(() => estado.alterar('cards', card.id, { completed_at: feito ? null : new Date().toISOString() })); });
    check.addEventListener('keydown', (e) => e.stopPropagation());
    const el = criar('div', { class: 'cartao-card', 'data-card': card.id, role: 'button', tabindex: '0' },
      menu,
      ...(chips.length ? [criar('div', { class: 'cartao-topo' }, criar('div', { class: 'cartao-chips' }, ...chips))] : []),
      criar('div', { class: 'cartao-titulo-linha' }, check, criar('div', { class: 'cartao-titulo', texto: card.title })),
      ...(meta.length ? [criar('div', { class: 'cartao-meta' }, ...meta)] : []));
    el.addEventListener('click', () => { if (!bloquearClique) abrirCard(card.id); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) abrirCard(card.id); });
    ligarArrasto(el, card);
    return el;
  }

  function formNovoCard(lista) {
    const campo = criar('input', { type: 'text', placeholder: 'Título do card', 'aria-label': 'Título do card', autocomplete: 'off', value: novoCardTexto });
    const criarCard = async () => {
      const titulo = campo.value.trim();
      if (!titulo) return;
      const noFim = posicaoNoFim(estado.dados.cards.filter((c) => c.list_id === lista.id));
      novoCardEm = null; novoCardTexto = '';
      await tentar(() => estado.criar('cards', {
        title: titulo, list_id: lista.id, position: noFim,
      }));
      if (aviso) desenhar();
    };
    const cancelar = () => { novoCardEm = null; novoCardTexto = ''; desenhar(); };
    campo.addEventListener('input', () => { novoCardTexto = campo.value; });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); criarCard(); return; }
      if (e.key !== 'Escape') return;
      // Esc com título digitado pergunta antes de jogar fora.
      if (campo.value.trim()) pedirDescarte(campo.parentElement, cancelar); else cancelar();
    });
    const ok = criar('button', { type: 'button', class: 'btn btn-principal', texto: 'Adicionar' });
    ok.addEventListener('click', criarCard);
    const x = criar('button', { type: 'button', class: 'btn', texto: 'Cancelar' });
    x.addEventListener('click', cancelar);
    return { el: criar('div', { class: 'coluna-novo-card' }, campo, criar('div', { class: 'linha-botoes' }, ok, x)), campo };
  }

  // Arrastar uma lista pelo cabeçalho: no mouse, mexer mais de 6 px; no toque, segurar 300 ms (como nos cards).
  function ligarArrastoLista(topo, lista, colunaEl) {
    topo.addEventListener('contextmenu', (e) => e.preventDefault());
    topo.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const x0 = e.clientX; const y0 = e.clientY;
      let ult = { x: x0, y: y0 }; let arrasto = null; let timer = null;
      const limpar = () => {
        clearTimeout(timer);
        document.removeEventListener('pointermove', aoMover);
        document.removeEventListener('pointerup', aoSoltar);
        document.removeEventListener('pointercancel', aoCancelar);
      };
      const iniciar = () => { document.activeElement?.blur?.(); arrasto = comecarArrastoLista(colunaEl, lista, ult.x, ult.y); };
      function aoMover(ev) {
        ult = { x: ev.clientX, y: ev.clientY };
        if (!arrasto) {
          const d = Math.hypot(ult.x - x0, ult.y - y0);
          if (ev.pointerType === 'mouse') { if (d > 6) iniciar(); } else if (d > 10) { limpar(); return; }
          if (!arrasto) return;
        }
        arrasto.mover(ult.x, ult.y);
      }
      function aoSoltar() { limpar(); if (arrasto) arrasto.terminar(true); }
      function aoCancelar() { limpar(); if (arrasto) arrasto.terminar(false); }
      document.addEventListener('pointermove', aoMover);
      document.addEventListener('pointerup', aoSoltar);
      document.addEventListener('pointercancel', aoCancelar);
      if (e.pointerType !== 'mouse') timer = setTimeout(iniciar, 300);
    });
  }

  function comecarArrastoLista(el, lista, x, y) {
    arrastando = true;
    const caixa = el.getBoundingClientRect();
    const dx = x - caixa.left; const dy = y - caixa.top;
    const fantasma = el.cloneNode(true);
    fantasma.classList.add('fantasma-lista');
    Object.assign(fantasma.style, { width: `${caixa.width}px`, left: `${caixa.left}px`, top: `${caixa.top}px` });
    document.body.append(fantasma);
    el.classList.add('coluna-arrastando');
    const marcador = criar('div', { class: 'marcador-soltar-lista' });
    const ordem = listasOrdenadas();
    const origem = ordem.findIndex((l) => l.id === lista.id);
    let ultimo = { x, y };
    const pararRolagem = iniciarRolagemAutomatica(() => ultimo);
    function mover(px, py) {
      ultimo = { x: px, y: py };
      fantasma.style.left = `${px - dx}px`;
      fantasma.style.top = `${py - dy}px`;
      const outras = [...colunas.querySelectorAll(':scope > .coluna[data-lista]')].filter((c) => c !== el);
      const depois = outras.find((c) => { const r = c.getBoundingClientRect(); return px < r.left + r.width / 2; });
      if (depois) colunas.insertBefore(marcador, depois); else colunas.insertBefore(marcador, colunas.querySelector(':scope > .coluna-nova')); // antes de "+ Nova lista"
    }
    function terminar(soltou) {
      pararRolagem();
      fantasma.remove();
      el.classList.remove('coluna-arrastando');
      const viz = (lado) => { let n = marcador[lado]; while (n && (n === el || !n.dataset?.lista)) n = n[lado]; return n ? ordem.find((l) => l.id === n.dataset.lista) : null; };
      const anterior = viz('previousElementSibling'); const seguinte = viz('nextElementSibling');
      const noMarcador = marcador.parentElement;
      marcador.remove();
      arrastando = false;
      bloquearClique = true; setTimeout(() => { bloquearClique = false; }, 0);
      const outras = ordem.filter((l) => l.id !== lista.id);
      const novoIndice = outras.findIndex((l) => l.id === seguinte?.id);
      const destino = novoIndice === -1 ? outras.length : novoIndice;
      if (soltou && noMarcador && destino !== origem) {
        tentar(() => estado.alterar('lists', lista.id, { position: posicaoEntre(anterior?.position, seguinte?.position) }));
      } else if (redesenharDepois) { redesenharDepois = false; desenhar(); }
    }
    return { mover, terminar };
  }

  function coluna(lista, itens, un = [], filtrando = false) {
    const nome = criar('input', { class: 'coluna-nome', type: 'text', value: lista.name, 'aria-label': 'Nome da lista' });
    const renomear = () => {
      const novo = nome.value.trim();
      if (!novo) { nome.value = lista.name; return; }
      if (novo !== lista.name) tentar(() => estado.alterar('lists', lista.id, { name: novo }));
    };
    nome.addEventListener('change', renomear);
    nome.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nome.blur(); } });
    const menu = criar('button', { type: 'button', class: 'btn-icone coluna-menu', 'aria-label': 'Opções da lista', texto: '⋯' });
    menu.addEventListener('click', () => menuDaLista(lista));
    const marcas = [lista.is_active && 'em andamento'].filter(Boolean);

    const todosDaLista = cardsDaLista(estado, lista.id);
    const visiveis = todosDaLista.filter((c) => passa(c, un));
    const corpo = criar('div', { class: 'coluna-cards' }, ...visiveis.map((c) => cartaoDoCard(c, itens)));

    const add = criar('button', { type: 'button', class: 'btn coluna-add', 'aria-label': 'Adicionar card', texto: '+ Adicionar card' });
    add.addEventListener('click', () => { novoCardEm = lista.id; novoCardTexto = ''; desenhar(); });
    let rodape = add;
    let focar = null;
    if (novoCardEm === lista.id) { const f = formNovoCard(lista); rodape = f.el; focar = f.campo; }

    const el = criar('div', { class: 'coluna', 'data-lista': lista.id },
      criar('div', { class: 'coluna-topo' }, nome, ...(filtrando ? [criar('span', { class: 'coluna-contagem', texto: `${visiveis.length} de ${todosDaLista.length}` })] : []), menu),
      ...(marcas.length ? [criar('div', { class: 'coluna-marca suave', texto: marcas.join(' · ') })] : []),
      corpo, rodape);
    ligarArrastoLista(el.querySelector('.coluna-topo'), lista, el);
    return { el, focar };
  }

  function formNovaLista() {
    const campo = criar('input', { id: 'quadro-nova-lista-nome', type: 'text', placeholder: 'Nome da lista', autocomplete: 'off', value: novaListaTexto, 'aria-label': 'Nome da nova lista' });
    campo.addEventListener('input', () => { novaListaTexto = campo.value; });
    const botao = criar('button', { type: 'submit', class: 'btn btn-principal', id: 'quadro-criar-lista', texto: 'Criar lista' });
    const form = criar('form', { class: 'nova-lista', novalidate: '' }, campo, botao);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nome = campo.value.trim();
      if (!nome) { aviso = 'Dê um nome à lista.'; avisoEl.textContent = aviso; return; }
      novaListaTexto = '';
      await tentar(() => estado.criar('lists', { name: nome, position: posicaoNoFim(estado.dados.lists) }));
    });
    return form;
  }

  const idsDoCardNoQuadro = (id) => estado.dados.card_categories.filter((cc) => cc.card_id === id).map((cc) => cc.category_id);
  const unidades = () => unidadesDoFiltro(estado.dados.categories, selecionados);
  const passa = (card, un) => cardPassa(un, idsDoCardNoQuadro(card.id), modo)
    && (!buscaCard.trim() || normalizar(card.title).includes(normalizar(buscaCard.trim())));

  function desenharBarra() {
    const cats = estado.dados.categories;
    // Tag que não existe mais sai da seleção.
    for (const id of [...selecionados]) if (!cats.some((c) => c.id === id)) selecionados.delete(id);
    const cont = contagemPorTag(cats, estado.dados.cards, estado.dados.card_categories);
    const total = estado.dados.cards.filter((c) => !c.archived && !c.is_fixed).length;
    const foco = document.activeElement?.id === 'quadro-tags-busca';
    const pos = foco ? document.activeElement.selectionStart : null;
    const busca = criar('input', { id: 'quadro-tags-busca', type: 'search', placeholder: 'Buscar tag', 'aria-label': 'Buscar tag', autocomplete: 'off' });
    busca.value = buscaTag;
    busca.addEventListener('input', () => { buscaTag = busca.value; desenharBarra(); });
    const recolher = criar('button', { type: 'button', class: 'btn-icone tags-alternar', id: 'quadro-tags-recolher', 'aria-label': 'Fechar barra de tags', title: 'Fechar barra de tags', texto: '«' });
    recolher.addEventListener('click', () => { barraRecolhida = true; painelAberto = false; desenhar(); });
    // Recolher tudo / abrir tudo: só ícone.
    const comFilhas = emOrdem(cats).filter((c) => !c.parent_id && filhasDe(cats, c.id).length).map((c) => c.id);
    const algumAberto = comFilhas.some((id) => gruposAbertos.has(id));
    const tudo = criar('button', { type: 'button', class: 'btn-icone', id: 'quadro-tags-tudo', 'aria-label': algumAberto ? 'Recolher todos os grupos' : 'Abrir todos os grupos',
      title: algumAberto ? 'Recolher todos os grupos' : 'Abrir todos os grupos' }, criar('i', { class: `ti ${algumAberto ? 'ti-chevrons-up' : 'ti-chevrons-down'}`, 'aria-hidden': 'true' }));
    tudo.disabled = !comFilhas.length;
    tudo.addEventListener('click', () => {
      if (algumAberto) gruposAbertos.clear(); else comFilhas.forEach((id) => gruposAbertos.add(id));
      desenharBarra();
    });
    const q = normalizar(buscaTag.trim());
    const casa = (c) => !q || normalizar(c.name).includes(q);
    const linhas = [];
    const maes = emOrdem(cats).filter((c) => !c.parent_id);
    const caixa = (c, nivel) => {
      const est = estadoDaCaixa(cats, selecionados, c.id);
      const cb = criar('button', { type: 'button', class: `fq-caixa ${est}`, role: 'checkbox', 'aria-checked': est === 'on' ? 'true' : est === 'parcial' ? 'mixed' : 'false',
        'aria-label': nomeCompleto(cats, c), 'data-tag': c.id });
      cb.textContent = est === 'on' ? '✓' : est === 'parcial' ? '–' : '';
      cb.addEventListener('click', () => { selecionados = alternarSelecao(cats, selecionados, c.id); desenhar(); });
      return cb;
    };
    for (const m of maes) {
      const filhas = filhasDe(cats, m.id);
      const filhasVisiveis = filhas.filter(casa);
      if (q && !casa(m) && !filhasVisiveis.length) continue;
      const fechado = !q && !gruposAbertos.has(m.id);
      const seta = criar('button', { type: 'button', class: 'fq-seta', 'aria-label': `${fechado ? 'Abrir' : 'Recolher'} ${m.name}`, 'aria-expanded': String(!fechado), texto: filhas.length ? (fechado ? '›' : '⌄') : '' });
      if (filhas.length) seta.addEventListener('click', () => { if (fechado) gruposAbertos.add(m.id); else gruposAbertos.delete(m.id); desenharBarra(); });
      else seta.disabled = true;
      const linha = (c, nivel, nome) => criar('div', { class: `fq-linha nivel-${nivel}${selecionados.has(c.id) ? ' marcada' : ''}`, 'data-tag-linha': c.id },
        nivel === 0 ? seta : criar('span', { class: 'fq-seta' }), caixa(c, nivel),
        criar('span', { class: 'fq-ponto', style: `background:${/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : 'transparent'}` }),
        criar('span', { class: 'fq-nome', texto: nome }), criar('span', { class: 'fq-contagem', texto: String(cont.get(c.id) || 0) }));
      linhas.push(linha(m, 0, m.name));
      if (!fechado) for (const f of (q && !casa(m) ? filhasVisiveis : filhas)) linhas.push(linha(f, 1, f.name));
    }
    // Fechada (computador): a barra vira uma faixa estreita com o botão de abrir no mesmo canto onde estava o de fechar.
    const fechada = barraRecolhida && !painelAberto;
    barra.classList.toggle('recolhida', fechada);
    barra.classList.toggle('aberta', painelAberto);
    fundoPainel.hidden = !painelAberto;
    if (fechada) {
      const reabrir = criar('button', { type: 'button', class: 'btn-icone tags-alternar', id: 'quadro-tags-reabrir', 'aria-label': 'Abrir barra de tags', title: 'Abrir barra de tags', texto: '»' });
      reabrir.addEventListener('click', () => { barraRecolhida = false; desenhar(); });
      barra.replaceChildren(criar('div', { class: 'tags-cabeca' }, reabrir));
      return;
    }
    barra.replaceChildren(
      criar('div', { class: 'tags-cabeca' }, criar('h2', { texto: 'Tags' }), criar('div', { class: 'tags-cabeca-acoes' }, tudo, recolher)),
      busca,
      criar('div', { class: 'fq-linha fq-todos' }, criar('span', { class: 'fq-nome', texto: 'Todos os cards' }), criar('span', { class: 'fq-contagem', texto: String(total) })),
      criar('div', { class: 'tags-arvore' }, ...(linhas.length ? linhas : [criar('p', { class: 'suave', texto: 'Nenhuma tag encontrada.' })])));
    if (foco) { const b = barra.querySelector('#quadro-tags-busca'); b.focus(); b.setSelectionRange(pos, pos); }
  }

  function desenharTopo() {
    const un = unidades();
    const chips = un.map((u) => {
      const x = criar('button', { type: 'button', class: 'filtro-ativo-x', 'aria-label': `Remover filtro ${u.nome}`, texto: '×' });
      x.addEventListener('click', () => {
        for (const id of u.ids) selecionados.delete(id);
        desenhar();
      });
      const el = criar('span', { class: 'filtro-ativo', 'data-filtro': u.id }, criar('span', { texto: u.nome }), x);
      if (/^#[0-9a-f]{6}$/i.test(u.cor || '')) el.style.setProperty('--cor', u.cor);
      return el;
    });
    const limpar = criar('button', { type: 'button', class: 'btn btn-texto', id: 'quadro-limpar-filtros', texto: 'Limpar filtros' });
    limpar.addEventListener('click', () => { selecionados = new Set(); desenhar(); });
    const abrirTags = criar('button', { type: 'button', class: 'btn', id: 'quadro-tags-abrir', 'aria-label': 'Filtrar por tags', texto: un.length ? `Tags (${un.length})` : 'Tags' });
    abrirTags.addEventListener('click', () => { barraRecolhida = false; painelAberto = true; desenhar(); });
    const arquivados = estado.dados.cards.filter((c) => c.archived && !c.is_fixed).length;
    const busca = criar('input', { id: 'quadro-busca-cards', type: 'search', placeholder: 'Buscar cards', 'aria-label': 'Buscar cards', autocomplete: 'off' });
    busca.value = buscaCard;
    const foco = document.activeElement?.id === 'quadro-busca-cards';
    busca.addEventListener('input', () => { buscaCard = busca.value; desenhar(); });
    const btn = criar('button', { type: 'button', class: 'btn', id: 'quadro-arquivo-btn', 'aria-expanded': String(arquivoAberto), texto: `Arquivo (${arquivados})` });
    btn.addEventListener('click', () => {
      arquivoAberto = !arquivoAberto;
      desenhar();
      if (arquivoAberto) document.querySelector('#arquivo-busca')?.focus();
    });
    topo.replaceChildren(
      criar('div', { class: 'filtro-ativos' }, ...(un.length ? [criar('span', { class: 'suave', texto: 'Filtrando por' }), ...chips, limpar] : [])),
      abrirTags, busca, btn);
    if (foco) { const b = topo.querySelector('#quadro-busca-cards'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  }

  const dataCurta = (iso) => { const d = new Date(iso); return `${d.getDate()} de ${MESES[d.getMonth()].slice(0, 3)}.`; };
  const fecharArquivo = () => { arquivoAberto = false; buscaArquivo = ''; desenhar(); document.querySelector('#quadro-arquivo-btn')?.focus(); };
  document.addEventListener('keydown', (e) => {
    // Com o card aberto por cima, o Esc é dele.
    if (e.key !== 'Escape' || !arquivoAberto || document.querySelector('#folha-card')?.hidden === false) return;
    fecharArquivo();
  });

  function itemDoArquivo(c, itens) {
    const chips = categoriasDoCard(c.id).map((k) => chipCategoria(k, nomeCompleto(estado.dados.categories, k)));
    const { feitos, total } = progresso(c.id, itens);
    const selos = [];
    if (c.completed_at) selos.push(criar('span', { class: 'arquivo-selo concluido' }, criar('i', { class: 'ti ti-circle-check', 'aria-hidden': 'true' }), ` Concluído em ${dataCurta(c.completed_at)}`));
    if (total) selos.push(criar('span', { class: 'arquivo-selo', title: 'Itens feitos' }, criar('i', { class: 'ti ti-checkbox', 'aria-hidden': 'true' }), ` ${feitos}/${total}`));
    selos.push(criar('span', { class: 'arquivo-selo' }, criar('i', { class: 'ti ti-archive', 'aria-hidden': 'true' }), ' Arquivado'));
    const titulo = criar('button', { type: 'button', class: 'arquivado-titulo', texto: c.title });
    titulo.addEventListener('click', () => abrirCard(c.id));
    // Depois de restaurar ou excluir o painel é redesenhado: o foco volta para a busca.
    const focarBusca = () => document.querySelector('#arquivo-busca')?.focus();
    const restaurar = criar('button', { type: 'button', class: 'arquivo-acao', 'data-acao': 'restaurar', 'aria-label': `Restaurar ${c.title}`, texto: 'Restaurar' });
    restaurar.addEventListener('click', async () => { await tentar(() => restaurarCard(estado, c)); focarBusca(); });
    const excluir = criar('button', { type: 'button', class: 'arquivo-acao', 'data-acao': 'excluir', 'aria-label': `Excluir ${c.title}`, texto: 'Excluir' });
    excluir.addEventListener('click', async () => { if (window.confirm(PERGUNTA_EXCLUIR_CARD)) { await tentar(() => excluirCard(estado, c.id)); focarBusca(); } });
    return criar('div', { class: 'arquivado', 'data-card': c.id },
      criar('div', { class: 'arquivado-cartao' },
        ...(chips.length ? [criar('div', { class: 'cartao-chips' }, ...chips)] : []),
        titulo, criar('div', { class: 'arquivo-selos' }, ...selos)),
      criar('div', { class: 'arquivo-acoes' }, restaurar, criar('span', { 'aria-hidden': 'true', texto: '•' }), excluir));
  }

  function desenharArquivo(itens) {
    arquivo.hidden = !arquivoAberto;
    if (!arquivoAberto) { arquivo.replaceChildren(); return; }
    const focoNaBusca = document.activeElement?.id === 'arquivo-busca';
    const posicao = focoNaBusca ? document.activeElement.selectionStart : null;
    const cards = estado.dados.cards.filter((c) => c.archived && !c.is_fixed);
    const grupos = arquivoAgrupado(cards, { busca: buscaArquivo, agoraMs: Date.now() });
    const fechar = criar('button', { type: 'button', class: 'btn-icone', id: 'arquivo-fechar', 'aria-label': 'Fechar' }, criar('i', { class: 'ti ti-x', 'aria-hidden': 'true' }));
    fechar.addEventListener('click', fecharArquivo);
    const busca = criar('input', { type: 'search', id: 'arquivo-busca', placeholder: 'Pesquisar', 'aria-label': 'Pesquisar nos arquivados', autocomplete: 'off' });
    busca.value = buscaArquivo;
    busca.addEventListener('input', () => { buscaArquivo = busca.value; desenharArquivo(itens); });
    const vazio = cards.length ? 'Nenhum card arquivado encontrado.' : 'Nenhum card arquivado.';
    arquivo.replaceChildren(
      criar('header', { class: 'arquivo-topo' }, criar('h2', { texto: 'Itens arquivados' }), fechar),
      busca,
      criar('div', { class: 'arquivo-lista' }, ...(grupos.length
        ? grupos.map((g) => criar('section', { class: 'arquivo-grupo' }, criar('h3', { texto: g.titulo }), ...g.cards.map((c) => itemDoArquivo(c, itens))))
        : [criar('p', { class: 'suave', texto: vazio })])));
    if (focoNaBusca) { busca.focus(); busca.setSelectionRange(posicao, posicao); }
  }


  function desenhar() {
    if (arrastando) { redesenharDepois = true; return; }
    const itens = itensOrdenados(estado);
    desenharBarra();
    desenharTopo();
    const un = unidades();
    const filtrando = un.length > 0 || buscaCard.trim() !== '';
    let listas = listasOrdenadas();
    // Com filtro, só aparecem as listas com card que combine (a de conclusão fica, para receber cards).
    if (filtrando) listas = listas.filter((l) => l.is_done || cardsDaLista(estado, l.id).some((c) => passa(c, un)));
    let focar = null;
    if (!listas.length) {
      colunas.replaceChildren(criar('div', { class: 'convite-quadro cartao' },
        criar('h2', { texto: 'Seu quadro está vazio' }),
        criar('p', { class: 'suave', texto: 'Crie a primeira lista para começar a organizar seus estudos.' }),
        formNovaLista()));
    } else {
      const feitas = listas.map((l) => coluna(l, itens, un, filtrando));
      focar = feitas.find((f) => f.focar)?.focar;
      colunas.replaceChildren(...feitas.map((f) => f.el), criar('div', { class: 'coluna coluna-nova' }, formNovaLista()));
    }
    desenharArquivo(itens);
    if (focar) focar.focus();
  }

  registrarTela('quadro', { mostrar: desenhar });
  estado.aoMudar(() => { if (!secao.hidden) desenhar(); });
}
