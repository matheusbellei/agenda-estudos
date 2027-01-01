// Blocos do calendário: elemento visual, gravação e (mais abaixo) a folha de criar/editar.
import { chipCategoria } from './ajustes.js';
import { ehCurto, LIMITE_TITULO, oQueAconteceu } from '../regras/calendario.js';
import { criarEscolha } from './escolha.js';
import { OPCOES_LEMBRETE, textoDoLembrete } from './notificacoes.js';
import { emOrdem, categoriaParaBloco } from '../regras/tags.js';
import { criarTagPeloBloco } from './tags.js';
import { horaTexto, minutosDe } from '../regras/datas.js';
import { NAO_VOU_REPOR, comMensagem, compensadosPor, etiquetaDoBloco, quemCompensou, semMensagem, temMensagem } from '../regras/pendencias.js';
import { colunasComCards, arvoreParaEscolher } from '../regras/vinculos.js';
import { abrirSeletor } from './vincular.js';
import { cartaoCompensa, cartaoPendencia, quandoFoi } from './pendencias.js';
import { registrarTextoNaoSalvo, pedirDescarte } from './folhas.js';
import { melhorarData, melhorarHora } from './data-bonita.js';
import { hojeDoApp } from './hoje-do-app.js';

let estado = null;
let abrirCardFn = () => {};
let escolherBlocoFn = () => {};
let camada = null;
// Da folha aberta: se há texto digitado não salvo, e como fechar pelo fundo ou pelo Esc (perguntando antes).
let temTextoAberto = () => false;
let fecharPeloFundo = () => {};

function criar(tag, atributos = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'class') el.className = v;
    else if (k === 'texto') el.textContent = v;
    else el.setAttribute(k, v);
  }
  el.append(...filhos);
  return el;
}

export function iniciarBloco({ estado: e, abrirCard, escolherBloco }) {
  estado = e;
  abrirCardFn = abrirCard || abrirCardFn;
  escolherBlocoFn = escolherBloco || escolherBlocoFn;
  camada = criar('div', { id: 'folha-bloco', class: 'menu-camada', hidden: '' });
  document.body.append(camada);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !camada.hidden) fecharPeloFundo(); });
  registrarTextoNaoSalvo(() => !camada.hidden && temTextoAberto());
}

function fecharBloco() {
  camada.hidden = true;
  camada.replaceChildren();
  document.body.classList.remove('sem-rolagem');
}

// Escolhe texto escuro ou claro pelo brilho da cor de fundo (fórmula de luminância relativa simplificada).
function textoSobre(hex) {
  const n = parseInt(hex.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#2A1A10' : '#FFFFFF';
}
const HEX = /^#[0-9a-f]{6}$/i;
const MARCAS = { done: '✓', missed: '✕', compensated: '↻' };
const CLASSES = { planned: 'bloco-planejado', done: 'bloco-cumprido', missed: 'bloco-nao-feito', compensated: 'bloco-compensado' };

// Planejado usa a cor da categoria, só se for #RRGGBB; senão o estilo "sem categoria".
export function elementoBloco(bloco, { compacto = false } = {}) {
  const status = bloco.status || 'planned';
  const categoria = estado?.dados.categories.find((c) => c.id === bloco.category_id);
  const cor = categoria && HEX.test(categoria.color) ? categoria.color : null;
  const classes = ['bloco', CLASSES[status] || CLASSES.planned];
  if (compacto) classes.push('bloco-compacto');
  if (status === 'planned' && !cor) classes.push('bloco-sem-categoria');
  const el = criar('div', { class: classes.join(' '), 'data-bloco': bloco.id, 'data-status': status, role: 'button', tabindex: '0' });
  // Bloco planejado com categoria: preenchido com a cor da subtag; o texto fica claro ou escuro conforme o brilho dela.
  if (cor) { el.style.setProperty('--cor', cor); el.style.setProperty('--texto-cat', textoSobre(cor)); if (status === 'planned') el.classList.add('bloco-cat'); }
  const duracao = bloco.end_min - bloco.start_min;
  // Na Semana: bloco longo mostra o intervalo; o de até 1h, só o início, na mesma linha do título.
  const intervalo = `${horaTexto(bloco.start_min)}–${horaTexto(bloco.end_min)}`;
  const hora = compacto && duracao <= 60 ? horaTexto(bloco.start_min) : intervalo;
  const nome = bloco.title || (bloco.kind === 'study' ? 'Estudo' : 'Compromisso');
  // Bloco curto (até 30 min): uma linha só, com horário e título; se não couber, corta com "…" e o título inteiro aparece ao passar o mouse.
  if (compacto && ehCurto(bloco)) el.classList.add('bloco-curto');
  else if (compacto && duracao <= 60) el.classList.add('bloco-uma-hora');
  if (compacto) el.title = nome;
  // Estudo no lugar de um não feito: etiqueta própria. O não feito que tem estudo dentro vira só a casca, com o título riscado.
  const pai = bloco.no_lugar_de ? estado?.dados.blocks.find((x) => x.id === bloco.no_lugar_de && !x.cancelled) : null;
  const ehEstudoNoLugar = Boolean(pai && pai.status === 'missed' && pai.date === bloco.date);
  if (ehEstudoNoLugar) el.classList.add('bloco-estudo-no-lugar');
  if (status === 'missed' && estado?.dados.blocks.some((x) => x.no_lugar_de === bloco.id && !x.cancelled && x.date === bloco.date)) el.classList.add('bloco-substituido');
  const blocos = estado?.dados.blocks || [];
  const marca = quemCompensou(bloco, blocos) ? '✓' : MARCAS[status];
  el.append(
    ...(marca ? [criar('span', { class: 'bloco-marca', 'aria-hidden': 'true', texto: marca })] : []),
    criar('span', { class: 'bloco-cabeca' },
      criar('span', { class: 'bloco-hora', texto: hora }),
      criar('span', { class: 'bloco-titulo', texto: nome })),
  );
  if (ehEstudoNoLugar) el.append(criar('span', { class: 'bloco-etiqueta-no-lugar', texto: 'Estudo no lugar' }));
  // Compensação: o que falta, onde foi compensado ou o que este bloco compensa. Só cabe a partir de uma hora.
  const etiqueta = compacto && duracao >= 60 ? etiquetaDoBloco(bloco, blocos) : '';
  if (etiqueta) el.append(criar('span', { class: 'bloco-etiqueta', texto: etiqueta }));
  // "O que aconteceu?" (não feito): texto abaixo do título no Hoje, só um ícone de nota na Semana.
  const nota = status === 'missed' ? oQueAconteceu(bloco) : '';
  if (nota && nota !== etiqueta) {
    if (compacto) el.append(criar('span', { class: 'bloco-nota', title: nota, 'aria-label': 'Tem anotação do que aconteceu', texto: '✎' }));
    else el.append(criar('span', { class: 'bloco-no-lugar', texto: nota }), criar('span', { class: 'bloco-nota', title: nota, 'aria-label': 'Tem anotação do que aconteceu', texto: '✎' }));
  }
  return el;
}

// Único caminho para mudar um bloco. O tipo acompanha o card: com card é estudo, sem card é compromisso.
export async function gravarBloco(est, bloco, patch) {
  const tipo = 'card_id' in patch ? { kind: patch.card_id ? 'study' : 'commitment' } : {};
  return est.alterar('blocks', bloco.id, { ...patch, ...tipo });
}

// Mudar de estado solta o vínculo com o bloco que compensou este: marcar "Compensado" de novo começa pendente.
const soltarVinculo = (bloco) => (bloco.compensado_em ? { compensado_em: null } : {});

// Muda o estado do bloco. Só o próprio bloco muda: card, itens e baralho vinculados nunca são tocados.
export async function mudarEstado(est, bloco, novo, { instead_note = '' } = {}) {
  // O texto de "o que aconteceu" nunca é apagado por mudança de estado: só é regravado em "não feito"
  // com um texto novo (num campo só: o antigo "por que não fez" passa a fazer parte dele).
  const gravado = await gravarBloco(est, bloco, { ...soltarVinculo(bloco),
    ...(novo === 'missed' && instead_note.trim() ? { status: novo, instead_note: instead_note.trim(), motivo: '' } : { status: novo }) });
  return { bloco: gravado };
}

export { criar };

// ---- folha de criar e editar

const semAcento = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// type="time" não representa 24:00: no fim, 23:59 e 00:00 valem "até a meia-noite".
function lerHora(texto, ehFim = false) {
  if (!/^\d{2}:\d{2}$/.test(texto)) return null;
  const min = minutosDe(texto);
  return ehFim && (min === 1439 || min === 0) ? 1440 : min;
}
const textoHora = (min) => (min >= 1440 ? '23:59' : horaTexto(min));

function campo(rotulo, input, extra = {}) {
  return criar('label', { class: 'campo', ...extra }, criar('span', { texto: rotulo }), input);
}

export function abrirBloco(arg) {
  const novo = Boolean(arg.novo);
  let cardId = arg.card_id || null;
  let baralhoId = arg.baralho_id || null;
  let ocupado = false;
  let tituloAuto = '';
  // "Estudei no lugar?": bloco novo, já cumprido, ligado ao bloco não feito.
  const noLugarDe = novo && arg.no_lugar_de ? estado.dados.blocks.find((b) => b.id === arg.no_lugar_de) || null : null;

  // Sem limite de letras para escrever: na agenda, o que não couber é cortado com "…" e o título inteiro aparece ao tocar/passar o mouse.
  const titulo = criar('input', { id: 'bloco-titulo', type: 'text', autocomplete: 'off', maxlength: String(LIMITE_TITULO) });
  titulo.value = arg.title || '';
  const campoTitulo = campo('Título', titulo);
  // Categoria em dois passos, como no controle financeiro: a tag e, se quiser, uma subtag dela.
  // As duas listas terminam com a opção de criar, que abre a janela da tela Tags por cima do bloco.
  const NOVA = '__nova__';
  const catPorId = (id) => estado.dados.categories.find((c) => c.id === id) || null;
  const inicial = catPorId(arg.category_id);
  let escolhaTag = inicial ? inicial.parent_id || inicial.id : '';
  let escolhaSub = inicial?.parent_id ? inicial.id : '';
  const nada = (texto) => criar('span', { class: 'escolha-nada', texto });
  const criarOpcao = nada;
  const tagEscolha = criarEscolha({
    id: 'bloco-tag', rotulo: 'Tag', chave: 'cat',
    opcoes: () => {
      const maes = emOrdem(estado.dados.categories, { incluir: new Set([escolhaTag].filter(Boolean)) }).filter((c) => !c.parent_id);
      return [{ id: '', conteudo: nada('Sem tag'), selecionada: !escolhaTag },
        ...maes.map((c) => ({ id: c.id, conteudo: chipCategoria(c), selecionada: c.id === escolhaTag })),
        { id: NOVA, conteudo: criarOpcao('+ Nova tag…'), selecionada: false }];
    },
    resumo: () => { const c = catPorId(escolhaTag); return c ? chipCategoria(c) : 'Sem tag'; },
    aoEscolher: (v) => {
      if (v !== NOVA) { escolhaTag = v; escolhaSub = ''; atualizarEscolhas(); return; }
      criarTagPeloBloco({ aoCriar: (c) => definirCategoria(c.id), aoCancelar: atualizarEscolhas });
    },
  });
  const subFilhas = () => estado.dados.categories.filter((c) => c.parent_id === escolhaTag && (!c.archived || c.id === escolhaSub))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const subEscolha = criarEscolha({
    id: 'bloco-subtag', rotulo: 'Subtag', chave: 'cat',
    opcoes: () => [{ id: '', conteudo: nada('Sem subtag'), selecionada: !escolhaSub },
      ...subFilhas().map((c) => ({ id: c.id, conteudo: chipCategoria(c), selecionada: c.id === escolhaSub })),
      { id: NOVA, conteudo: criarOpcao('+ Nova subtag…'), selecionada: false }],
    resumo: () => { const c = catPorId(escolhaSub); return c ? chipCategoria(c) : 'Sem subtag'; },
    aoEscolher: (v) => {
      if (v !== NOVA) { escolhaSub = v; atualizarEscolhas(); return; }
      criarTagPeloBloco({ mae: catPorId(escolhaTag), aoCriar: (c) => definirCategoria(c.id), aoCancelar: atualizarEscolhas });
    },
  });
  const campoTag = tagEscolha.el;
  const campoSub = subEscolha.el;
  function atualizarEscolhas() {
    if (!escolhaTag) escolhaSub = '';
    campoSub.hidden = !escolhaTag;
    tagEscolha.atualizar(); subEscolha.atualizar();
    // O valor atual fica no botão, para leitura (e testes).
    campoTag.querySelector('#bloco-tag').dataset.valor = escolhaTag;
    campoSub.querySelector('#bloco-subtag').dataset.valor = escolhaSub;
  }
  function definirCategoria(id) {
    const c = catPorId(id);
    escolhaTag = c ? c.parent_id || c.id : '';
    escolhaSub = c?.parent_id ? c.id : '';
    atualizarEscolhas();
  }
  const categoriaValor = () => escolhaSub || escolhaTag || null;
  atualizarEscolhas();
  const data = criar('input', { id: 'bloco-data', type: 'date', value: arg.date });
  const inicio = criar('input', { id: 'bloco-inicio', type: 'time', value: textoHora(arg.start_min) });
  const fim = criar('input', { id: 'bloco-fim', type: 'time', value: textoHora(arg.end_min) });


  // Vínculos, só para organização (nada acontece no card nem no baralho ao cumprir o bloco):
  // card (busca pelo título ou por coluna do Quadro) e baralho ou grupo de flashcards.
  const busca = criar('input', { id: 'bloco-card-busca', type: 'search', placeholder: 'Buscar card pelo título', autocomplete: 'off' });
  const opcoes = criar('div', { id: 'bloco-card-opcoes', class: 'card-opcoes' });
  const escolhido = criar('div', { id: 'bloco-card-escolhido', class: 'card-escolhido' });
  const porColuna = criar('button', { type: 'button', class: 'btn', id: 'bloco-card-colunas', texto: 'Escolher por coluna' });
  porColuna.addEventListener('click', () => abrirSeletor({
    titulo: 'Escolher card', raiz: colunasComCards(estado.dados), vazio: 'Nenhum card no Quadro.',
    aoEscolher: (id) => { const c = estado.dados.cards.find((x) => x.id === id); if (c) escolherCard(c); },
  }));
  // Card que nasce junto com o bloco: o bloco novo sem card sempre pergunta ("Criar card para este bloco",
  // desmarcado), sugerindo a lista ativa. Sem listas no Quadro, não oferece.
  const listas = [...estado.dados.lists].sort((a, b) => a.position - b.position);
  const listaPadrao = listas.find((l) => l.is_active) || listas[0] || null;
  const modoCard = listaPadrao ? 'perguntar' : 'nunca';
  const criarCard = criar('input', { id: 'bloco-criar-card', type: 'checkbox' });
  const novoCardTitulo = criar('input', { id: 'bloco-novo-card-titulo', type: 'text', maxlength: '200', autocomplete: 'off' });
  let novoCardListaId = listaPadrao ? listaPadrao.id : '';
  const novoCardLista = criarEscolha({
    id: 'bloco-novo-card-lista', rotulo: 'Lista', chave: 'lista',
    opcoes: () => listas.map((l) => ({ id: l.id, conteudo: criar('span', { texto: l.name }), selecionada: l.id === novoCardListaId })),
    resumo: () => listas.find((l) => l.id === novoCardListaId)?.name || 'Escolher lista',
    aoEscolher: (id) => { if (id) novoCardListaId = id; novoCardLista.atualizar(); },
  });
  let novoCardTituloEditado = false;
  novoCardTitulo.addEventListener('input', () => { novoCardTituloEditado = true; });
  const detalhesNovoCard = criar('div', { class: 'bloco-novo-card-campos' }, campo('Título do card', novoCardTitulo), criar('div', { class: 'campo' }, novoCardLista.el));
  const caixaNovoCard = criar('div', { class: 'bloco-novo-card' },
    criar('label', { class: 'repetir' }, criarCard, criar('span', { texto: 'Criar card para este bloco' })), detalhesNovoCard);
  function atualizarNovoCard() {
    caixaNovoCard.hidden = !(novo && !cardId && !baralhoId && modoCard === 'perguntar');
    detalhesNovoCard.hidden = !criarCard.checked;
    if (!novoCardTituloEditado) novoCardTitulo.value = titulo.value.trim();
  }
  criarCard.addEventListener('change', atualizarNovoCard);
  titulo.addEventListener('input', atualizarNovoCard);

  const tirar = criar('button', { type: 'button', class: 'btn', id: 'bloco-card-tirar', texto: 'Tirar card' });
  tirar.addEventListener('click', () => { cardId = null; mostrarEscolhido(); atualizarNovoCard(); });
  const caixaEstudo = criar('div', { class: 'bloco-estudo' }, campo('Card (opcional)', busca), opcoes, porColuna, escolhido, caixaNovoCard);

  const baralhoPorId = (id) => estado.dados.baralhos.find((b) => b.id === id) || null;
  const baralhoEscolhido = criar('div', { id: 'bloco-baralho-escolhido', class: 'vinculo-escolhido' });
  const escolherBaralho = criar('button', { type: 'button', class: 'btn', id: 'bloco-baralho-escolher', texto: 'Vincular baralho de flashcards' });
  escolherBaralho.addEventListener('click', () => abrirSeletor({
    titulo: 'Escolher baralho ou grupo', raiz: arvoreParaEscolher(estado.dados.baralhos), vazio: 'Nenhum baralho criado ainda.',
    aoEscolher: (id) => { baralhoId = id; mostrarBaralho(); sugerirTitulo(); atualizarNovoCard(); },
  }));
  const caixaBaralho = criar('div', { class: 'bloco-estudo' }, criar('span', { class: 'suave', texto: 'Baralho ou grupo de flashcards (opcional)' }), baralhoEscolhido, escolherBaralho);
  function mostrarBaralho() {
    const b = baralhoPorId(baralhoId);
    baralhoEscolhido.replaceChildren();
    baralhoEscolhido.hidden = !b;
    escolherBaralho.hidden = Boolean(b);
    if (!b) return;
    const tirarB = criar('button', { type: 'button', class: 'btn', id: 'bloco-baralho-tirar', texto: 'Tirar' });
    tirarB.addEventListener('click', () => { baralhoId = null; mostrarBaralho(); atualizarNovoCard(); });
    baralhoEscolhido.append(criar('span', { class: 'nome', texto: `${b.e_grupo ? 'Grupo' : 'Baralho'}: ${b.nome}` }), tirarB);
  }

  function mostrarEscolhido() {
    const card = estado.dados.cards.find((c) => c.id === cardId);
    escolhido.replaceChildren();
    escolhido.hidden = !card;
    porColuna.hidden = Boolean(card);
    if (!card) return;
    const abrir = criar('button', { type: 'button', class: 'btn', id: 'bloco-card-abrir', texto: 'Abrir card' });
    abrir.addEventListener('click', () => { fecharBloco(); abrirCardFn(card.id); });
    escolhido.append(criar('span', { class: 'card-escolhido-nome', texto: card.title }), abrir, tirar);
  }

  // O título que o bloco leva quando o usuário não escreveu outro: o do card ou, sem card, o do baralho.
  function sugestao() {
    const card = estado.dados.cards.find((c) => c.id === cardId);
    return card ? card.title : baralhoPorId(baralhoId)?.nome || '';
  }
  function sugerirTitulo() {
    const nova = sugestao();
    if (nova && (!titulo.value.trim() || titulo.value === tituloAuto)) { titulo.value = nova.slice(0, LIMITE_TITULO); tituloAuto = titulo.value; }
  }

  function escolherCard(card) {
    // Tag vazia: vem a do card (a subtag, se houver). Tag já escolhida nunca é trocada; tag arquivada não vem.
    if (!categoriaValor()) {
      const ids = estado.dados.card_categories.filter((x) => x.card_id === card.id).map((x) => x.category_id);
      const id = categoriaParaBloco(estado.dados.categories, ids);
      if (id && estado.dados.categories.some((c) => c.id === id && !c.archived)) definirCategoria(id);
    }
    cardId = card.id;
    busca.value = '';
    opcoes.replaceChildren();
    mostrarEscolhido();
    sugerirTitulo();
    atualizarNovoCard();
  }

  busca.addEventListener('input', () => {
    const q = semAcento(busca.value.trim());
    const achados = q ? estado.dados.cards.filter((c) => !c.archived && semAcento(c.title).includes(q))
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')).slice(0, 8) : [];
    opcoes.replaceChildren(...achados.map((c) => {
      const b = criar('button', { type: 'button', class: 'btn card-opcao', 'data-card': c.id });
      b.textContent = c.title;
      b.addEventListener('click', () => escolherCard(c));
      return b;
    }));
  });

  // Lembrete: vazio = o padrão das Configurações → Notificações; senão minutos antes (−1 nenhum, 0 na hora).
  const lembrete = criar('select', { id: 'bloco-lembrete' },
    criar('option', { value: '', texto: `Padrão (${textoDoLembrete(estado.ajustes().notif_antes_min).toLowerCase()})` }),
    ...OPCOES_LEMBRETE.map(([v, t]) => criar('option', { value: String(v), texto: t })));
  {
    const proprio = arg.lembrete_min ?? null;
    lembrete.value = proprio === null || proprio === undefined ? '' : String(proprio);
  }
  // Cumprido / não feito / compensado: só em bloco que já existe. É uma escolha da folha: só vale ao tocar em Salvar.
  const estadoAntes = arg.status || 'planned';
  let estadoEscolhido = estadoAntes;
  const botaoEstado = (id, texto, valor) => criar('button', { type: 'button', class: `btn estado-btn estado-${valor}`, id, 'aria-pressed': String(estadoAntes === valor), texto });
  const btnCumprido = botaoEstado('bloco-cumprido', 'Cumprido', 'done');
  const btnNaoFeito = botaoEstado('bloco-nao-feito', 'Não feito', 'missed');
  // Compensado: vai ser feito em outro momento. Fica pendente até dizer qual bloco compensou ou que não vai repor.
  const btnCompensado = botaoEstado('bloco-compensado', 'Compensado', 'compensated');
  // Não feito: um campo só, opcional.
  const textoAntes = oQueAconteceu(arg);
  const noLugar = criar('textarea', { id: 'bloco-no-lugar', rows: '3', placeholder: 'Opcional. Ex.: cansado, li um capítulo no lugar' });
  noLugar.value = textoAntes;
  // Estudo feito no lugar: abre um bloco novo no mesmo horário (com card e flashcards, como qualquer bloco).
  const estudosNoLugar = novo ? [] : estado.dados.blocks.filter((b) => b.no_lugar_de === arg.id && !b.cancelled);
  const btnEstudoNoLugar = criar('button', { type: 'button', class: 'btn bloco-estudo-no-lugar-btn', id: 'bloco-estudei-no-lugar' },
    criar('i', { class: 'ti ti-book', 'aria-hidden': 'true' }), estudosNoLugar.length ? ' Estudei mais alguma coisa no lugar?' : ' Estudei no lugar?');
  const listaEstudos = criar('div', { class: 'bloco-estudos-no-lugar' }, ...estudosNoLugar.map((b) => {
    const item = criar('button', { type: 'button', class: 'bloco-estudo-no-lugar-item', 'data-bloco': b.id },
      criar('span', { class: 'bloco-estudo-check', 'aria-hidden': 'true', texto: '✓' }),
      criar('span', { texto: `${b.title || 'Estudo'} · ${horaTexto(b.start_min)}–${horaTexto(b.end_min)}` }));
    item.addEventListener('click', () => { fecharBloco(); abrirBloco(b); });
    return item;
  }));
  const caixaNoLugar = criar('div', { class: 'bloco-no-lugar-caixa', id: 'bloco-no-lugar-caixa' },
    campo('O que aconteceu?', noLugar), listaEstudos, btnEstudoNoLugar);
  const caixaPendencia = criar('div', { id: 'bloco-pendencia' });
  const areaEstado = criar('div', { class: 'bloco-area-estado' },
    criar('div', { class: 'bloco-estado', role: 'group', 'aria-label': 'Estado do bloco' }, btnCumprido, btnNaoFeito, btnCompensado), caixaPendencia, caixaNoLugar);
  areaEstado.hidden = novo;
  function mostrarEstado() {
    // De volta a compensado, a pendência reabre: a mensagem "Não vou repor" sai do texto.
    if (estadoEscolhido === 'compensated') noLugar.value = semMensagem(noLugar.value);
    for (const [b, v] of [[btnCumprido, 'done'], [btnNaoFeito, 'missed'], [btnCompensado, 'compensated']]) b.setAttribute('aria-pressed', String(estadoEscolhido === v));
    caixaNoLugar.hidden = estadoEscolhido !== 'missed' || noLugar.value.trim() === NAO_VOU_REPOR;
    mostrarPendencia();
  }
  // Vai para outro bloco a partir desta folha; com algo digitado, pergunta antes.
  function abrirOutro(b) {
    const ir = () => { fecharBloco(); abrirBloco(b); };
    if (temTextoAberto()) pedirDescarte(painel, ir); else ir();
  }
  // Tarefas que este bloco deixa de compensar. Como o estado, só vale ao tocar em Salvar.
  const tiradas = new Set();
  function tirarOuDevolver(b) {
    if (!tiradas.delete(b.id)) tiradas.add(b.id);
    mostrarPendencia();
    caixaPendencia.querySelector(`[data-tirar="${b.id}"]`).focus(); // o cartão foi trocado: quem usa o teclado continua nele
  }
  // Se este bloco compensa tarefas, mostra quais. Se é compensado, o que falta ou quem o compensou.
  // "Não vou repor" é o não feito com a mensagem no texto. Como os botões de estado, só vale ao tocar em Salvar.
  function mostrarPendencia() {
    const naoVai = estadoEscolhido === 'missed' && temMensagem(noLugar.value);
    const quem = quemCompensou(arg, estado.dados.blocks);
    const compensa = compensadosPor({ ...arg, status: estadoEscolhido }, estado.dados.blocks);
    caixaPendencia.hidden = estadoEscolhido !== 'compensated' && !naoVai && !compensa.length;
    if (compensa.length) { caixaPendencia.replaceChildren(cartaoCompensa(compensa, tiradas, { aoAbrir: abrirOutro, aoTirar: tirarOuDevolver })); return; }
    caixaPendencia.replaceChildren(cartaoPendencia(naoVai ? 'nao' : quem ? 'ok' : 'falta', {
      titulo: naoVai ? '' : quem ? quem.title || 'Bloco' : 'Falta compensar',
      detalhe: quem ? quandoFoi(quem) : '',
      aoNaoRepor: () => { noLugar.value = comMensagem(noLugar.value); responder('missed'); },
      aoDesfazer: () => responder('compensated'),
      aoAbrir: () => abrirOutro(quem),
      aoEscolher: escolherQuemCompensou,
    }));
  }
  function responder(novo) {
    estadoEscolhido = novo;
    mostrarEstado();
    caixaPendencia.querySelector('button').focus(); // o cartão foi trocado: quem usa o teclado continua nele
  }
  // Tocar no estado que já está escolhido desfaz: volta a planejado.
  btnCumprido.addEventListener('click', () => { estadoEscolhido = estadoEscolhido === 'done' ? 'planned' : 'done'; mostrarEstado(); });
  btnNaoFeito.addEventListener('click', () => { estadoEscolhido = estadoEscolhido === 'missed' ? 'planned' : 'missed'; mostrarEstado(); });
  btnCompensado.addEventListener('click', () => { estadoEscolhido = estadoEscolhido === 'compensated' ? 'planned' : 'compensated'; mostrarEstado(); });
  mostrarEstado();

  const campoData = campo('Data', melhorarData(data, { hoje: () => hojeDoApp(estado) }));
  const erro = criar('div', { id: 'bloco-erro', class: 'erro', role: 'alert' });
  const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'bloco-salvar', texto: 'Salvar' });
  const cancelar = criar('button', { type: 'button', class: 'btn', id: 'bloco-cancelar', texto: 'Cancelar' });
  const excluir = criar('button', { type: 'button', class: 'btn perigo', id: 'bloco-excluir', texto: 'Excluir' });
  excluir.hidden = novo;
  const botoes = criar('div', { class: 'linha-botoes' }, salvar, cancelar, excluir);
  const escopo = criar('div', { id: 'bloco-escopo', class: 'bloco-escopo', hidden: '' });

  function validar() {
    const ini = lerHora(inicio.value);
    const fm = lerHora(fim.value, true);
    if (ini == null || fm == null) return 'Informe o início e o fim.';
    if (fm <= ini) return 'O fim precisa ser depois do início.';
    if (!titulo.value.trim() && !cardId && !baralhoId) return 'Dê um título ao bloco.';
    if (!data.value) return 'Informe a data.';
    return '';
  }

  // Roda a gravação; se falhar, a folha continua aberta com o texto digitado e o motivo.
  async function executar(acao) {
    if (ocupado) return;
    ocupado = true;
    erro.textContent = '';
    salvar.disabled = true;
    try {
      await acao();
      fecharBloco();
    } catch (err) {
      erro.textContent = err.message || 'Não foi possível salvar.';
      mostrarEscopo(false);
    } finally {
      ocupado = false;
      salvar.disabled = false;
    }
  }

  function mostrarEscopo(ligado) {
    escopo.hidden = !ligado;
    botoes.hidden = ligado;
    areaEstado.hidden = ligado || novo;
  }

  function perguntar(pergunta, escolhas, aoEscolher, { semVoltar = false } = {}) {
    escopo.replaceChildren(criar('p', { texto: pergunta }),
      ...escolhas.map(([v, t, perigo]) => {
        const b = criar('button', { type: 'button', class: `btn menu-item${perigo ? ' perigo' : ''}`, 'data-escopo': v, texto: t });
        b.addEventListener('click', () => executar(() => aoEscolher(v)));
        return b;
      }));
    const voltar = criar('button', { type: 'button', class: 'btn', 'data-escopo-voltar': '', texto: 'Voltar' });
    voltar.addEventListener('click', () => mostrarEscopo(false));
    if (!semVoltar) escopo.append(voltar);
    mostrarEscopo(true);
  }

  // O que mudou no estado (e nos textos do "não feito") desde que a folha abriu. Só isso vai no Salvar do estado.
  const notaMudou = () => estadoEscolhido === 'missed' && noLugar.value.trim() !== textoAntes;
  const estadoMudou = () => estadoEscolhido !== estadoAntes || notaMudou();
  const patchEstado = () => {
    if (!estadoMudou()) return {};
    return {
      ...(estadoEscolhido !== estadoAntes ? { status: estadoEscolhido } : {}),
      ...(estadoEscolhido === 'missed' || (estadoEscolhido === 'compensated' && temMensagem(textoAntes)) ? { instead_note: noLugar.value.trim(), motivo: '' } : {}),
      ...soltarVinculo(arg),
    };
  };
  // Data, horário, tag, lembrete e vínculos, para saber se algo mudou desde que a folha abriu.
  const outrosCampos = () => JSON.stringify([data.value, inicio.value, fim.value, categoriaValor(), lembrete.value, cardId, baralhoId]);
  const camposAntes = outrosCampos();
  // Pergunta antes de descartar o que não foi salvo: o título digitado (o sugerido pelo card não conta), o estado e os outros campos.
  temTextoAberto = () => (titulo.value.trim() !== (arg.title || '').trim() && titulo.value !== tituloAuto) || estadoMudou() || tiradas.size > 0 || outrosCampos() !== camposAntes;

  const valores = () => {
    const card = estado.dados.cards.find((c) => c.id === cardId);
    return {
      title: titulo.value.trim() || card?.title || baralhoPorId(baralhoId)?.nome || '',
      category_id: categoriaValor(),
      lembrete_min: lembrete.value === '' ? null : Number(lembrete.value),
      start_min: lerHora(inicio.value),
      end_min: lerHora(fim.value, true),
    };
  };

  // Com card é estudo (conta no progresso do card); sem card é compromisso. O baralho é só vínculo.
  const doCard = () => ({ card_id: cardId, baralho_id: baralhoId, item_id: null, kind: cardId ? 'study' : 'commitment' });
  const gravarExistente = async () => {
    const gravado = await estado.alterar('blocks', arg.id, { ...valores(), date: data.value, ...doCard(), ...patchEstado() });
    // Só solta a que ainda aponta para este bloco: outro aparelho pode ter trocado quem a compensou.
    for (const b of estado.dados.blocks.filter((x) => tiradas.has(x.id) && x.compensado_em === arg.id)) await gravarBloco(estado, b, { compensado_em: null });
    return gravado;
  };

  // Grava o que estiver na folha, como o Salvar, e vai ao calendário escolher o bloco que compensou este.
  function escolherQuemCompensou() {
    erro.textContent = validar();
    if (!erro.textContent) executar(async () => escolherBlocoFn(temTextoAberto() ? await gravarExistente() : arg));
  }

  salvar.addEventListener('click', () => {
    const problema = validar();
    if (problema) { erro.textContent = problema; return; }
    erro.textContent = '';
    const v = valores();
    const querCard = novo && !cardId && !baralhoId && Boolean(listaPadrao) && modoCard === 'perguntar' && criarCard.checked;
    // Cria o card antes do bloco. Se o bloco falhar depois, tentar de novo usa o card já criado.
    async function garantirCard() {
      if (!querCard || cardId) return;
      const listaId = modoCard === 'perguntar' ? novoCardListaId : listaPadrao.id;
      const lista = listas.find((l) => l.id === listaId);
      const irmaos = estado.dados.cards.filter((c) => c.list_id === listaId);
      const card = await estado.criar('cards', {
        title: (modoCard === 'perguntar' && novoCardTitulo.value.trim()) || v.title,
        list_id: listaId,
        position: irmaos.length ? Math.max(...irmaos.map((c) => c.position)) + 1024 : 1024,
      });
      cardId = card.id;
      if (v.category_id) await estado.definirCategorias(card.id, [v.category_id]);
      mostrarEscolhido();
      atualizarNovoCard();
    }
    if (novo) {
      executar(async () => {
        await garantirCard();
        const { kind, ...vinculos } = doCard();
        return estado.criar('blocks', { ...v, date: data.value, kind, ...vinculos, fixed_date: arg.fixed_date || null,
          ...(noLugarDe ? { status: 'done', no_lugar_de: noLugarDe.id } : {}) });
      });
      return;
    }
    executar(gravarExistente);
  });

  excluir.addEventListener('click', () => {
    if (arg.status === 'done' || arg.status === 'missed') {
      perguntar('Este compromisso já foi marcado. Excluir mesmo assim?', [['confirmar', 'Excluir', true]], () => estado.excluir('blocks', arg.id));
    } else executar(() => estado.excluir('blocks', arg.id));
  });
  cancelar.addEventListener('click', () => fecharBloco());

  btnEstudoNoLugar.addEventListener('click', () => executar(async () => {
    // Grava o "não feito" (e o texto) antes de abrir o estudo no lugar.
    const gravado = await gravarBloco(estado, arg, { status: 'missed', instead_note: noLugar.value.trim(), motivo: '' });
    const base = gravado || arg;
    setTimeout(() => abrirBloco({ novo: true, no_lugar_de: base.id, date: base.date, start_min: base.start_min, end_min: base.end_min }), 0);
  }));

  const fundo = criar('div', { class: 'menu-fundo' });
  fecharPeloFundo = () => { if (temTextoAberto()) pedirDescarte(painel, () => fecharBloco()); else fecharBloco(); };
  fundo.addEventListener('click', () => fecharPeloFundo());
  const painel = criar('form', { class: 'menu-folha bloco-painel', novalidate: '' },
    criar('h3', { texto: noLugarDe ? 'Estudo no lugar' : novo ? 'Novo bloco' : 'Editar bloco' }),
    ...(noLugarDe ? [criar('p', { class: 'suave bloco-no-lugar-de-aviso', id: 'bloco-no-lugar-de', texto: `No lugar de ${noLugarDe.title || 'bloco'} · ${horaTexto(noLugarDe.start_min)}–${horaTexto(noLugarDe.end_min)} (fica como cumprido)` })] : []),
    areaEstado,
    campoTitulo, caixaEstudo, caixaBaralho, campoTag, campoSub, campoData,
    criar('div', { class: 'linha-campos' }, campo('Início', melhorarHora(inicio)), campo('Fim', melhorarHora(fim))),
    ...(noLugarDe ? [] : [campo('Lembrete', lembrete)]), // estudo no lugar já foi feito: sem lembrete
    erro, botoes, escopo);
  painel.addEventListener('submit', (e) => e.preventDefault());
  camada.replaceChildren(fundo, painel);
  camada.hidden = false;
  document.body.classList.add('sem-rolagem');
  mostrarEscolhido();
  mostrarBaralho();
  if (arg.title && arg.title === sugestao()) tituloAuto = arg.title;
  else if (novo) sugerirTitulo();
  atualizarNovoCard();
  // Bloco novo já abre no título; um que já existe abre sem teclado (para ler, marcar ou mexer em outro campo).
  if (novo) titulo.focus();
}

// Blocos com menos de 4 h são só cabeça: qualquer toque abre (um estudo de 2 h é tocado para marcar cumprido).
const CORPO_MIN = 240;

// Cabeça (hora, título e a etiqueta, se houver) abre o bloco; tocar no corpo, abaixo da cabeça, chama `aoCorpo(evento)` — usado para
// criar ou agendar algo naquele horário por cima de um compromisso longo. Enter sempre abre.
export function ligarCabecaECorpo(el, bloco, { aoAbrir = () => abrirBloco(bloco), aoCorpo }) {
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const cabeca = el.querySelector('.bloco-etiqueta') || el.querySelector('.bloco-cabeca');
    const noCorpo = bloco.end_min - bloco.start_min >= CORPO_MIN && cabeca && e.clientY > cabeca.getBoundingClientRect().bottom
      && !e.target.closest('.bloco-alca');
    if (noCorpo) aoCorpo(e, bloco); else aoAbrir();
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) aoAbrir(); });
}

// Clique (e Enter) no bloco inteiro: abre a folha de edição ou chama `aoAbrir`.
export function ligarAbertura(el, bloco, aoAbrir = () => abrirBloco(bloco)) {
  el.addEventListener('click', (e) => { e.stopPropagation(); aoAbrir(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === el) aoAbrir(); });
}
