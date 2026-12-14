// Card aberto numa folha sobre a tela: título, categorias, lista, anotações, itens, anexos e ações.
import { criar, itensOrdenados, moverCard, posicaoNoFim, trocarPosicoes, cardsDaLista, restaurarCard, arquivarCard, excluirCard, PERGUNTA_EXCLUIR_CARD } from './quadro.js';
import { emOrdem, nomeCompleto, categoriaDoCard, trocarTag, escolherSubtag } from '../regras/tags.js';
import { criarEscolha, fecharEscolhaAberta } from './escolha.js';
import { chipCategoria } from './ajustes.js';
import { progresso } from '../regras/fila.js';
import { abrirFormularioFlash, itemDeFlash } from './flashcards.js';
import { estudar } from './flash-sessao.js';
import { irPara as irParaTela } from './casca.js';
import { paraHoje } from '../regras/flash.js';
import { hojeDoApp } from './hoje-do-app.js';
import { caminhosNoMarkdown, comEnderecos, semEnderecos, nomeParaCaminho } from '../regras/anexos.js';
import { criarEditor, modoVisual } from '../editor.js';
import { registrarTextoNaoSalvo } from './folhas.js';
import { criarRascunho } from './card-rascunho.js';
import { criarChipData } from './data-bonita.js';
import { diaDoInstante, instanteDoDia } from '../regras/datas.js';

const DIAS = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [7, 'Dom']];
const LIMITE_ANEXO = 10 * 1024 * 1024;
const CONFLITO = 'Esta anotação foi alterada em outro aparelho. Cancele e abra o card de novo para ver a versão mais recente.';
const DESCARTAR = 'Descartar as alterações deste card?';
const enderecoValido = (texto) => {
  try { return ['http:', 'https:'].includes(new URL(texto).protocol); } catch { return false; }
};

let abrirImpl = () => {};
export function abrirCard(id, opcoes) { return abrirImpl(id, opcoes); }

export function iniciarCard({ estado: real, store }) {
  // `estado` é a cópia de trabalho do card aberto (nada vai ao banco até Salvar); `real` é o estado de verdade.
  let estado = real;
  const folha = criar('div', { id: 'folha-card', class: 'folha-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Card', hidden: '' });
  // Fundo escurecido atrás da janela (computador); tocar nele fecha o card, com a pergunta de descartar de sempre.
  const fundo = criar('div', { id: 'card-fundo', class: 'card-fundo', hidden: '' });
  document.body.append(fundo, folha);
  fundo.addEventListener('click', () => fechar());
  new MutationObserver(() => { fundo.hidden = folha.hidden; }).observe(folha, { attributes: true, attributeFilter: ['hidden'] });

  let cardId = null;
  let nodos = null; // referências do que foi montado para o card aberto
  let notasCard = null;        // editor das anotações gerais
  let notasItem = null;        // { id, reg }: só um editor de item montado por vez

  const card = () => estado.dados.cards.find((c) => c.id === cardId);
  const itensDoCard = () => itensOrdenados(estado).filter((i) => i.card_id === cardId);
  const erro = (msg) => { if (nodos) nodos.erro.textContent = msg || ''; };
  async function tentar(acao) {
    erro('');
    try { await acao(); return true; } catch (err) { erro(err.message || 'Não foi possível salvar.'); return false; }
  }

  // ---- anotações: um editor por anotação; o texto só vai para a cópia de trabalho ao coletar
  const linhaDe = (reg) => estado.dados[reg.tabela].find((x) => x.id === reg.id);
  const textoDe = (reg) => semEnderecos(reg.editor.markdown(), reg.mapa);
  const urlDeArquivo = (caminho) => {
    const f = estado.arquivos?.get(caminho);
    return f ? URL.createObjectURL(f) : store.signedUrl(caminho);
  };

  function montarNotas(container, tabela, id) {
    const texto = estado.dados[tabela].find((x) => x.id === id)?.notes || '';
    const reg = { tabela, id, editor: null, mapa: {}, vivo: true, base: texto };
    const criarJa = (mapa) => {
      if (!reg.vivo) return;
      reg.mapa = mapa;
      const corpo = criar('div', { class: 'notas-editor' });
      container.replaceChildren(corpo);
      reg.editor = criarEditor(corpo, {
        markdown: comEnderecos(texto, mapa),
        aoMudar: () => estado.marcarSujo?.(),
        aoColarImagem: (arquivo) => colarImagem(reg, arquivo),
      });
      reg.inicial = textoDe(reg); // o editor pode normalizar o texto: só conta como mudança o que sair disto
    };
    // No modo visual as imagens anexadas precisam de URL temporária para aparecer.
    const caminhos = modoVisual(texto) ? [...new Set(caminhosNoMarkdown(texto))] : [];
    if (!caminhos.length) criarJa({});
    else {
      Promise.all(caminhos.map((c) => Promise.resolve(urlDeArquivo(c)).then((u) => [c, u], () => null)))
        .then((pares) => criarJa(Object.fromEntries(pares.filter(Boolean))));
    }
    reg.destruir = () => { reg.vivo = false; reg.editor?.destruir(); container.replaceChildren(); };
    return reg;
  }

  // Passa o que está nos editores e no título para a cópia de trabalho (só o que mudou).
  async function coletar() {
    if (!nodos) return;
    const novo = nodos.titulo.value.trim();
    if (novo && novo !== card().title) await estado.alterar('cards', cardId, { title: novo });
    for (const reg of [notasCard, notasItem?.reg]) {
      if (!reg?.editor) continue;
      const texto = textoDe(reg);
      const linha = linhaDe(reg);
      if (linha && texto !== reg.inicial) { await estado.alterar(reg.tabela, reg.id, { notes: texto }); reg.inicial = texto; }
    }
  }
  const textoMudou = () => [notasCard, notasItem?.reg].some((reg) => reg?.editor && textoDe(reg) !== reg.inicial);
  const sujo = () => !!nodos && (estado.sujo || textoMudou() || nodos.titulo.value.trim() !== (card()?.title ?? ''));
  registrarTextoNaoSalvo(() => !folha.hidden && sujo());

  // Antes de gravar, confere no banco se a anotação ainda é a que foi aberta: se outro aparelho a mudou, não sobrescreve.
  async function conferirConflitos() {
    for (const reg of [notasCard, notasItem?.reg]) {
      if (!reg?.editor) continue;
      const texto = textoDe(reg);
      if (texto === reg.inicial) continue;
      const atual = await store.get(reg.tabela, reg.id);
      if (atual && atual.notes !== reg.base && atual.notes !== texto) throw new Error(CONFLITO);
    }
  }

  function fecharNotasItem() {
    if (!notasItem) return;
    const { reg, id } = notasItem;
    const novoTexto = reg.editor && linhaDe(reg) && textoDe(reg) !== reg.inicial ? textoDe(reg) : null;
    if (novoTexto !== null) estado.alterar('items', id, { notes: novoTexto });
    reg.destruir();
    const l = linhas.get(id);
    if (l && novoTexto !== null) l.marcar(novoTexto);
    if (l) { l.el.classList.remove('aberto'); l.expandir.setAttribute('aria-expanded', 'false'); }
    notasItem = null;
  }

  function ocultar() {
    fecharEscolhaAberta();
    notasCard?.destruir();
    notasCard = null;
    if (notasItem) { notasItem.reg.destruir(); notasItem = null; }
    folha.hidden = true;
    folha.replaceChildren();
    document.body.classList.remove('sem-rolagem');
    cardId = null;
    nodos = null;
    estado = real;
  }
  // Fechar sem salvar pergunta antes se há alteração.
  async function fechar() {
    if (sujo() && !window.confirm(DESCARTAR)) return false;
    ocultar();
    return true;
  }
  async function cancelar() { ocultar(); }
  async function salvarTudo() {
    if (!nodos) return;
    nodos.salvarBtn.disabled = true;
    try {
      if (!(await tentar(async () => {
        await conferirConflitos();
        await coletar();
        await estado.salvar(store);
      }))) return;
      ocultar();
    } finally { if (nodos) nodos.salvarBtn.disabled = false; }
  }

  // ---- anexos
  // O arquivo só sobe ao tocar em Salvar: aqui só se escolhe o caminho e se guarda o arquivo na cópia.
  function prepararArquivo(arquivo, idDoCard) {
    if (arquivo.size > LIMITE_ANEXO) throw new Error('O arquivo passa do limite de 10 MB.');
    const caminho = `${store.currentUser().id}/${idDoCard}/${crypto.randomUUID()}-${nomeParaCaminho(arquivo.name)}`;
    estado.arquivos.set(caminho, arquivo);
    return caminho;
  }
  async function colarImagem(reg, arquivo) {
    erro('');
    try {
      const idDoCard = reg.tabela === 'cards' ? reg.id : linhaDe(reg).card_id;
      const caminho = prepararArquivo(arquivo, idDoCard);
      await estado.criar('attachments', { card_id: idDoCard, item_id: reg.tabela === 'items' ? reg.id : null, kind: 'file', name: arquivo.name || 'arquivo', path: caminho });
      const url = URL.createObjectURL(arquivo);
      reg.mapa[caminho] = url;
      return url;
    } catch (err) {
      erro(err.message || 'Não foi possível anexar a imagem.');
      throw err;
    }
  }
  async function abrirArquivo(caminho) {
    const janela = window.open('about:blank', '_blank');
    if (janela) janela.opener = null;
    try {
      const url = await urlDeArquivo(caminho);
      if (janela) janela.location.href = url; else window.location.href = url;
    } catch (err) {
      janela?.close();
      erro(err.message || 'Não foi possível abrir o arquivo.');
    }
  }

  function linhaAnexo(a) {
    const excluirBtn = criar('button', { type: 'button', class: 'btn-icone', 'data-acao': 'excluir', 'aria-label': 'Excluir anexo', title: 'Excluir anexo', texto: '×' });
    excluirBtn.addEventListener('click', () => {
      if (!window.confirm('Excluir este anexo?')) return;
      tentar(() => estado.excluir('attachments', a.id));
    });
    let nome;
    const extras = [];
    if (a.kind === 'link' && enderecoValido(a.url)) {
      nome = criar('a', { class: 'anexo-nome', href: a.url, target: '_blank', rel: 'noopener noreferrer', texto: a.name });
    } else if (a.kind === 'file' && a.path) {
      nome = criar('button', { type: 'button', class: 'anexo-nome', texto: a.name });
      nome.addEventListener('click', () => abrirArquivo(a.path));
    } else {
      nome = criar('span', { class: 'anexo-nome', texto: a.name });
    }
    if (a.kind === 'pending') {
      const entrada = criar('input', { type: 'file', hidden: '', 'aria-label': `Anexar ${a.name}` });
      const anexar = criar('button', { type: 'button', class: 'btn', 'data-acao': 'reanexar', texto: 'Anexar' });
      anexar.addEventListener('click', () => entrada.click());
      entrada.addEventListener('change', () => {
        const arquivo = entrada.files[0];
        if (!arquivo) return;
        tentar(async () => {
          const caminho = prepararArquivo(arquivo, cardId);
          await estado.alterar('attachments', a.id, { kind: 'file', path: caminho, url: null, name: arquivo.name });
        }).finally(() => { entrada.value = ''; });
      });
      extras.push(criar('p', { class: 'anexo-aviso', texto: 'Arquivo do Trello: anexe de novo' }), anexar, entrada);
    }
    // Link: o lápis troca a linha por um formulário com nome e endereço.
    const editarBtn = a.kind === 'link'
      ? criar('button', { type: 'button', class: 'btn-icone', 'data-acao': 'editar', 'aria-label': 'Editar link', title: 'Editar link' }, criar('i', { class: 'ti ti-pencil', 'aria-hidden': 'true' }))
      : null;
    const el = criar('div', { class: `anexo anexo-${a.kind}`, 'data-anexo': a.id },
      criar('div', { class: 'anexo-linha' }, criar('span', { class: 'anexo-tipo', 'aria-hidden': 'true', texto: a.kind === 'link' ? '🔗' : '📎' }), nome, ...(editarBtn ? [editarBtn] : []), excluirBtn),
      ...(extras.length ? [criar('div', { class: 'anexo-pendente' }, ...extras)] : []));
    editarBtn?.addEventListener('click', () => {
      const n = criar('input', { type: 'text', class: 'anexo-editar-nome', 'aria-label': 'Nome do link', placeholder: 'Nome (opcional)', autocomplete: 'off' });
      const u = criar('input', { type: 'url', class: 'anexo-editar-url', 'aria-label': 'Endereço do link', placeholder: 'https://…', autocomplete: 'off', inputmode: 'url' });
      n.value = a.name === a.url ? '' : a.name; u.value = a.url || '';
      const salvarL = criar('button', { type: 'submit', class: 'btn btn-principal anexo-editar-salvar', texto: 'Salvar link' });
      const cancelarL = criar('button', { type: 'button', class: 'btn anexo-editar-cancelar', texto: 'Cancelar' });
      const form = criar('form', { class: 'anexo-editar', novalidate: '' }, n, u, criar('div', { class: 'linha-botoes' }, salvarL, cancelarL));
      const original = [...el.childNodes];
      el.replaceChildren(form);
      n.focus();
      cancelarL.addEventListener('click', () => el.replaceChildren(...original));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const url = u.value.trim();
        if (!enderecoValido(url)) { erro('Use um endereço que comece com http:// ou https://.'); return; }
        await tentar(() => estado.alterar('attachments', a.id, { name: n.value.trim() || url, url }));
      });
    });
    return el;
  }

  function desenharAnexos() {
    const anexos = estado.dados.attachments.filter((a) => a.card_id === cardId)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const assinatura = anexos.map((a) => `${a.id}|${a.kind}|${a.name}|${a.path}|${a.url}`).join(';');
    if (nodos.assinaturaAnexos === assinatura) return;
    nodos.assinaturaAnexos = assinatura;
    nodos.anexos.replaceChildren(...(anexos.length ? anexos.map(linhaAnexo) : [criar('p', { class: 'suave', texto: 'Nenhum anexo.' })]));
  }

  // ---- itens
  const linhas = new Map();
  const grupos = new Map();

  // Abrir as anotações de um item fecha as do item que estava aberto (o texto dele vai para a cópia de trabalho).
  function expandir(itemId, abrir) {
    const l = linhas.get(itemId);
    if (!l) return;
    const aberto = abrir ?? notasItem?.id !== itemId;
    if (notasItem && (!aberto || notasItem.id !== itemId)) fecharNotasItem();
    if (!aberto || notasItem) return;
    l.el.classList.add('aberto');
    l.expandir.setAttribute('aria-expanded', 'true');
    notasItem = { id: itemId, reg: montarNotas(l.notas, 'items', itemId) };
  }

  function criarLinha(id) {
    const atual = () => estado.dados.items.find((i) => i.id === id);
    const feito = criar('input', { type: 'checkbox', class: 'item-feito', 'aria-label': 'Feito' });
    const titulo = criar('input', { type: 'text', class: 'item-titulo', 'aria-label': 'Título do item', autocomplete: 'off' });
    const btn = (acao, texto, rotulo) => criar('button', { type: 'button', class: 'btn-icone item-acao', 'data-acao': acao, 'aria-label': rotulo, title: rotulo, texto });
    const expandirBtn = btn('expandir', '▾', 'Anotações do item');
    expandirBtn.setAttribute('aria-expanded', 'false');
    // Item com texto nas anotações: a seta fica marcada, para dar para ver sem abrir.
    const marcar = (texto) => {
      const comTexto = !!(texto ?? atual()?.notes)?.trim();
      expandirBtn.classList.toggle('tem-notas', comTexto);
      expandirBtn.title = comTexto ? 'Anotações do item (tem texto)' : 'Anotações do item';
      sinal.hidden = !comTexto;
    };
    // Sinal fixo de que o item tem anotação: ícone de nota ao lado do título, visível sem abrir.
    const sinal = criar('i', { class: 'ti ti-notes item-sinal-nota', title: 'Tem anotações', 'aria-label': 'Tem anotações', role: 'img', hidden: '' });
    const subir = btn('subir', '↑', 'Subir item');
    const descer = btn('descer', '↓', 'Descer item');
    const excluir = btn('excluir', '×', 'Excluir item');
    const notas = criar('div', { class: 'item-notas' });
    // Dia em que o item foi concluído: aparece só marcado e dá para corrigir (estudou ontem e marcou hoje).
    const concluidoEm = criarChipData({
      rotulo: 'Concluído', icone: 'ti-circle-check', classe: 'feito', hoje: () => hojeDoApp(estado),
      aoMudar: (dia) => tentar(() => estado.alterar('items', id, { done_at: instanteDoDia(dia) })),
    });
    const rodape = criar('div', { class: 'item-rodape', hidden: '' }, concluidoEm.el);
    const el = criar('div', { class: 'item', 'data-item': id },
      criar('div', { class: 'item-linha' }, feito, titulo, sinal, expandirBtn, subir, descer, excluir),
      rodape,
      criar('div', { class: 'item-detalhe' }, notas));
    const mostrarData = (item) => {
      rodape.hidden = !item.done;
      if (item.done) concluidoEm.definir(diaDoInstante(item.done_at) || hojeDoApp(estado));
    };

    feito.addEventListener('change', () => tentar(() => estado.alterar('items', id, {
      done: feito.checked, done_at: feito.checked ? new Date().toISOString() : null,
    })));
    const renomear = () => {
      const novo = titulo.value.trim();
      if (!novo) { titulo.value = atual().title; return; }
      if (novo !== atual().title) tentar(() => estado.alterar('items', id, { title: novo }));
    };
    titulo.addEventListener('change', renomear);
    titulo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); titulo.blur(); } });
    expandirBtn.addEventListener('click', () => expandir(id));
    const mover = (delta) => tentar(async () => {
      const todos = itensDoCard();
      const item = todos.find((i) => i.id === id);
      const vizinhos = todos.filter((i) => i.group_name === item.group_name);
      const outro = vizinhos[vizinhos.indexOf(item) + delta];
      if (outro) await trocarPosicoes(estado, 'items', todos, item, outro);
    });
    subir.addEventListener('click', () => mover(-1));
    descer.addEventListener('click', () => mover(1));
    excluir.addEventListener('click', () => {
      if (!window.confirm('Excluir este item?')) return;
      if (notasItem?.id === id) { notasItem.reg.destruir(); notasItem = null; }
      tentar(() => estado.excluir('items', id));
    });
    return { el, feito, titulo, notas, expandir: expandirBtn, marcar, mostrarData };
  }

  function criarGrupo(nome) {
    const lista = criar('div', { class: 'grupo-itens' });
    const campo = criar('input', { type: 'text', placeholder: 'Novo item', 'aria-label': 'Novo item', autocomplete: 'off' });
    const form = criar('form', { class: 'novo-item', novalidate: '' }, campo, criar('button', { type: 'submit', class: 'btn', texto: 'Adicionar' }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const titulo = campo.value.trim();
      if (!titulo) return;
      tentar(() => estado.criar('items', { card_id: cardId, group_name: nome, title: titulo, position: posicaoNoFim(itensDoCard()) }))
        .then((ok) => { if (ok && campo.value.trim() === titulo) campo.value = ''; });
    });
    const el = criar('div', { class: 'grupo', 'data-grupo': nome },
      ...(nome ? [criar('h3', { class: 'grupo-nome', texto: nome })] : []), lista, form);
    return { el, lista };
  }

  const mesmaOrdem = (pai, filhos) => pai.children.length === filhos.length && filhos.every((f, i) => pai.children[i] === f);
  const ordenarFilhos = (pai, filhos) => { if (!mesmaOrdem(pai, filhos)) pai.replaceChildren(...filhos); };

  // Reaproveita os elementos para não tirar o foco de quem está digitando num item.
  function desenharItens() {
    const itens = itensDoCard();
    const nomes = [...new Set(itens.map((i) => i.group_name))];
    if (!nomes.length) nomes.push('');
    const vivos = new Set(itens.map((i) => i.id));
    for (const [id, l] of linhas) if (!vivos.has(id)) { linhas.delete(id); l.el.remove(); }
    for (const [nome, g] of grupos) if (!nomes.includes(nome)) { grupos.delete(nome); g.el.remove(); }
    for (const nome of nomes) {
      if (!grupos.has(nome)) grupos.set(nome, criarGrupo(nome));
      const filhos = itens.filter((i) => i.group_name === nome).map((item) => {
        if (!linhas.has(item.id)) linhas.set(item.id, criarLinha(item.id));
        const l = linhas.get(item.id);
        l.feito.checked = item.done;
        l.marcar();
        l.mostrarData(item);
        if (document.activeElement !== l.titulo) l.titulo.value = item.title;
        return l.el;
      });
      ordenarFilhos(grupos.get(nome).lista, filhos);
    }
    ordenarFilhos(nodos.itens, nomes.map((n) => grupos.get(n).el));
  }

  // ---- categorias, lista e fixa
  // Uma tag por card e, se quiser, subtags dela (listas clicáveis; ver regras/tags.js).
  const idsDoCard = () => estado.dados.card_categories.filter((cc) => cc.card_id === cardId).map((cc) => cc.category_id);
  // Uma gravação de cada vez, e cada uma calcula a partir do estado mais novo: toques rápidos não se anulam.
  let filaCategorias = Promise.resolve();
  const gravarCategorias = (calcular) => {
    const id = cardId;
    filaCategorias = filaCategorias.then(() => tentar(() => {
      const atuais = estado.dados.card_categories.filter((cc) => cc.card_id === id).map((cc) => cc.category_id);
      const novas = calcular(atuais);
      return novas ? estado.definirCategorias(id, novas) : undefined;
    })).catch(() => {});
  };

  function opcoesDeTag() {
    const ids = idsDoCard();
    const { tagId } = categoriaDoCard(estado.dados.categories, ids);
    const tags = emOrdem(estado.dados.categories, { incluir: new Set(tagId ? [tagId] : []) }).filter((k) => !k.parent_id);
    return [{ id: '', conteudo: criar('span', { class: 'escolha-nada', texto: 'Sem tag' }), selecionada: !tagId },
      ...tags.map((k) => ({ id: k.id, conteudo: chipCategoria(k), selecionada: k.id === tagId }))];
  }

  function subtagsDaTag() {
    const { tagId, subId } = categoriaDoCard(estado.dados.categories, idsDoCard());
    if (!tagId) return { subs: [], subId: null };
    const subs = emOrdem(estado.dados.categories, { incluir: new Set(subId ? [subId] : []) }).filter((k) => k.parent_id === tagId);
    return { subs, subId };
  }

  function criarEscolhasDeCategoria() {
    const tag = criarEscolha({
      id: 'card-tag', rotulo: 'Tag', chave: 'cat',
      opcoes: opcoesDeTag,
      resumo: () => {
        const { tagId } = categoriaDoCard(estado.dados.categories, idsDoCard());
        const k = estado.dados.categories.find((x) => x.id === tagId);
        return k ? chipCategoria(k) : 'Escolher tag';
      },
      // A mesma tag de novo não muda nada (nem num card antigo com outras famílias).
      aoEscolher: (id) => gravarCategorias((atuais) =>
        ((id || null) === categoriaDoCard(estado.dados.categories, atuais).tagId ? null : trocarTag(id || null))),
    });
    const sub = criarEscolha({
      id: 'card-subtags', rotulo: 'Subtag', chave: 'cat',
      opcoes: () => {
        const { subs, subId } = subtagsDaTag();
        return [{ id: '', conteudo: criar('span', { class: 'escolha-nada', texto: 'Nenhuma' }), selecionada: !subId },
          ...subs.map((k) => ({ id: k.id, conteudo: chipCategoria(k), selecionada: k.id === subId }))];
      },
      resumo: () => {
        const { subs, subId } = subtagsDaTag();
        const k = subs.find((x) => x.id === subId);
        return k ? chipCategoria(k) : 'Nenhuma';
      },
      // A mesma subtag de novo não muda nada.
      aoEscolher: (id) => gravarCategorias((atuais) =>
        ((id || null) === categoriaDoCard(estado.dados.categories, atuais).subId ? null : escolherSubtag(estado.dados.categories, atuais, id || null))),
    });
    return { tag, sub };
  }

  function desenharCategorias() {
    const { outras } = categoriaDoCard(estado.dados.categories, idsDoCard());
    nodos.escolhaTag.atualizar();
    nodos.escolhaSub.atualizar();
    const semSub = !subtagsDaTag().subs.length;
    if (semSub) nodos.escolhaSub.fechar();
    nodos.escolhaSub.el.hidden = semSub;
    const nomes = outras.map((id) => estado.dados.categories.find((k) => k.id === id)).filter(Boolean)
      .map((k) => nomeCompleto(estado.dados.categories, k));
    nodos.tagOutras.hidden = !nomes.length;
    nodos.tagOutras.textContent = nomes.length ? `Também neste card: ${nomes.join(', ')}` : '';
  }

  const opcoesDeLista = (select) => select.replaceChildren(...[...estado.dados.lists].sort((a, b) => a.position - b.position)
    .map((l) => criar('option', { value: l.id, texto: l.name })));

  // Lista do card: o mesmo suspenso da agenda. `listaAtual` é o que o card mostra agora.
  let listaAtual = '';
  function desenharLista(c) {
    listaAtual = c.list_id || '';
    nodos.lista.atualizar();
  }

  function desenharFixa(c) {
    const el = nodos.fixa;
    if (c.is_fixed) {
      const nomes = DIAS.filter(([n]) => c.fixed_days.includes(n)).map(([, t]) => t);
      const select = criar('select', { id: 'card-voltar-lista', 'aria-label': 'Lista de destino' });
      opcoesDeLista(select);
      const voltar = criar('button', { type: 'button', class: 'btn', id: 'card-voltar', texto: 'Voltar ao quadro' });
      voltar.disabled = !estado.dados.lists.length;
      voltar.addEventListener('click', () => tentar(() => {
        const listaId = select.value;
        return moverCard(estado, c, listaId, posicaoNoFim(cardsDaLista(estado, listaId)), { is_fixed: false, fixed_days: [] });
      }));
      el.replaceChildren(
        criar('p', { class: 'suave', texto: nomes.length ? `Card fixo: ${nomes.join(', ')}` : 'Card fixo, sem dia da semana' }),
        criar('label', { class: 'campo' }, criar('span', { texto: 'Voltar para a lista' }), select), voltar);
      return;
    }
    el.replaceChildren(); // sem botão para tornar fixo: a agenda é montada na própria agenda
  }

  // Flashcards deste card: estudados só aqui (os baralhos do menu são outra coisa).
  function desenharFlash(c) {
    const fs = estado.dados.flashcards.filter((f) => f.card_id === c.id).sort((x, y) => String(y.criado_em).localeCompare(String(x.criado_em)));
    const hoje = paraHoje(estado.dados, hojeDoApp(estado), estado.ajustes()).porCard.get(c.id) || { novos: 0, revisar: 0 };
    const n = hoje.novos + hoje.revisar;
    nodos.flashEstudar.textContent = `Estudar (${n})`;
    nodos.flashEstudar.disabled = !n;
    // Só aparece quando o card já tem flashcard.
    nodos.flashEstudar.hidden = !fs.length;
    nodos.flashResumo.textContent = fs.length ? `${fs.length} ${fs.length === 1 ? 'flashcard' : 'flashcards'}` : 'Crie perguntas e respostas sobre este card para estudar com repetição espaçada.';
    // Flashcards não fazem parte da cópia de trabalho do card: editar e excluir vão direto ao estado de verdade.
    nodos.flashLista.replaceChildren(...fs.map((f) => itemDeFlash(real, f)));
  }

  function atualizar() {
    const c = card();
    if (!c) { ocultar(); return; }
    if (document.activeElement !== nodos.titulo) nodos.titulo.value = c.title;
    const diaConcluido = diaDoInstante(c.completed_at);
    nodos.vencimento.definir(c.due_date, { atrasado: !diaConcluido && c.due_date && c.due_date < hojeDoApp(estado) });
    nodos.linhaConcluido.hidden = !diaConcluido;
    if (diaConcluido) nodos.concluido.definir(diaConcluido);
    const { feitos, total } = progresso(c.id, itensDoCard());
    nodos.progressoCaixa.hidden = !total;
    nodos.progresso.textContent = `${feitos} de ${total}`;
    nodos.barra.style.width = total ? `${Math.round((feitos / total) * 100)}%` : '0%';
    desenharCategorias();
    desenharLista(c);
    // O bloco de "fixa" só é refeito quando muda o que ele mostra (não ao digitar em outro lugar).
    const chaveFixa = `${c.is_fixed}|${c.fixed_days}|${estado.dados.lists.map((l) => l.id + l.name)}`;
    if (nodos.chaveFixa !== chaveFixa) { nodos.chaveFixa = chaveFixa; desenharFixa(c); }
    nodos.arquivar.textContent = c.archived ? 'Desarquivar' : 'Arquivar';
    desenharFlash(c);
    desenharItens();
    desenharAnexos();
  }

  function montar(c) {
    linhas.clear(); grupos.clear();
    const fecharBtn = criar('button', { type: 'button', class: 'btn-icone', id: 'card-fechar', 'aria-label': 'Fechar', title: 'Fechar', texto: '←' });
    const titulo = criar('input', { type: 'text', id: 'card-titulo', 'aria-label': 'Título do card', autocomplete: 'off' });
    const barra = criar('span');
    const progresso = criar('span', { id: 'card-progresso' });
    const progressoCaixa = criar('div', { class: 'card-progresso' }, progresso, criar('span', { class: 'barra-mini' }, barra));
    const { tag: escolhaTag, sub: escolhaSub } = criarEscolhasDeCategoria();
    const tagOutras = criar('p', { class: 'suave', id: 'card-tag-outras', hidden: '' });
    const lista = criarEscolha({
      id: 'card-lista', rotulo: 'Lista', chave: 'lista',
      opcoes: () => {
        const ls = [...estado.dados.lists].sort((a, b) => a.position - b.position);
        return [...(listaAtual ? [] : [{ id: '', conteudo: criar('span', { class: 'escolha-nada', texto: 'Sem lista' }), selecionada: true }]),
          ...ls.map((l) => ({ id: l.id, conteudo: criar('span', { texto: l.name }), selecionada: l.id === listaAtual }))];
      },
      resumo: () => estado.dados.lists.find((l) => l.id === listaAtual)?.name || 'Sem lista',
      aoEscolher: (id) => {
        if (!id || id === listaAtual) return;
        tentar(() => moverCard(estado, card(), id, posicaoNoFim(cardsDaLista(estado, id).filter((x) => x.id !== cardId))));
      },
    });
    const blocoLista = criar('div', { class: 'campo' }, lista.el);
    const fixa = criar('div', { id: 'card-estado-fixa' });
    const notas = criar('div', { id: 'card-notas' });
    const itens = criar('div', { id: 'card-itens' });
    const novoGrupoBtn = criar('button', { type: 'button', class: 'btn', id: 'card-novo-grupo', texto: 'Novo grupo' });
    const grupoNome = criar('input', { id: 'novo-grupo-nome', type: 'text', placeholder: 'Nome do grupo', 'aria-label': 'Nome do grupo', autocomplete: 'off' });
    const grupoItem = criar('input', { id: 'novo-grupo-item', type: 'text', placeholder: 'Primeiro item', 'aria-label': 'Primeiro item do grupo', autocomplete: 'off' });
    const grupoForm = criar('form', { id: 'novo-grupo-form', class: 'novo-grupo', novalidate: '', hidden: '' }, grupoNome, grupoItem,
      criar('button', { type: 'submit', class: 'btn btn-principal', id: 'novo-grupo-criar', texto: 'Criar grupo' }));
    const arquivar = criar('button', { type: 'button', class: 'btn', id: 'card-arquivar' });
    const excluir = criar('button', { type: 'button', class: 'btn perigo', id: 'card-excluir', texto: 'Excluir' });
    const erroEl = criar('div', { class: 'erro', id: 'card-erro', role: 'alert' });
    const cancelarBtn = criar('button', { type: 'button', class: 'btn', id: 'card-cancelar', texto: 'Cancelar' });
    const salvarBtn = criar('button', { type: 'button', class: 'btn btn-principal', id: 'card-salvar', texto: 'Salvar' });
    const vencimento = criarChipData({
      id: 'card-vencimento', idLimpar: 'card-vencimento-limpar', rotulo: 'Vencimento', icone: 'ti-calendar-event',
      vazio: 'Sem data', limpar: true, hoje: () => hojeDoApp(estado),
      aoMudar: (dia) => tentar(() => estado.alterar('cards', cardId, { due_date: dia })),
    });
    // Conclusão do card (marcada pelo check do Quadro): aparece só quando concluído, e a data pode ser corrigida.
    const concluido = criarChipData({
      id: 'card-concluido', rotulo: 'Concluído', icone: 'ti-circle-check', classe: 'feito', hoje: () => hojeDoApp(estado),
      aoMudar: (dia) => tentar(() => estado.alterar('cards', cardId, { completed_at: instanteDoDia(dia) })),
    });
    const linhaConcluido = criar('div', { class: 'card-data', id: 'card-concluido-linha', hidden: '' }, criar('span', { class: 'card-data-rotulo', texto: 'Concluído' }), concluido.el);
    const anexos = criar('div', { id: 'card-anexos' });
    const flashEstudar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'card-flash-estudar' });
    // Ao sair da sessão, volta para este card (por cima do Quadro).
    flashEstudar.addEventListener('click', async () => {
      const id = cardId; // fechar() limpa o card aberto
      if (!(await fechar())) return;
      estudar({ cardId: id }, () => { irParaTela('quadro'); abrirCard(id); });
    });
    const flashAdicionar = criar('button', { type: 'button', class: 'btn', id: 'card-flash-adicionar' }, criar('i', { class: 'ti ti-plus', 'aria-hidden': 'true' }), ' Adicionar');
    flashAdicionar.addEventListener('click', () => abrirFormularioFlash(real, { cardId }));
    const flashLista = criar('div', { class: 'flash-lista' });
    const flashResumo = criar('p', { class: 'suave' });
    const linkAbrir = criar('button', { type: 'button', class: 'btn', id: 'anexo-link-abrir', texto: 'Adicionar link' });
    const linkNome = criar('input', { id: 'anexo-link-nome', type: 'text', placeholder: 'Nome (opcional)', 'aria-label': 'Nome do link', autocomplete: 'off' });
    const linkUrl = criar('input', { id: 'anexo-link-url', type: 'url', placeholder: 'https://…', 'aria-label': 'Endereço do link', autocomplete: 'off', inputmode: 'url' });
    const linkForm = criar('form', { id: 'anexo-link-form', class: 'novo-grupo', novalidate: '', hidden: '' }, linkNome, linkUrl,
      criar('button', { type: 'submit', class: 'btn btn-principal', id: 'anexo-link-salvar', texto: 'Salvar link' }));

    folha.replaceChildren(
      criar('header', { class: 'card-cabecalho' },
        criar('div', { class: 'card-cabecalho-linha' }, fecharBtn, titulo), progressoCaixa),
      criar('div', { class: 'card-corpo' },
        criar('section', { class: 'card-categoria' }, criar('h3', { texto: 'Categoria' }),
          criar('div', { class: 'card-escolhas' }, escolhaTag.el, escolhaSub.el), tagOutras),
        criar('section', {}, blocoLista),
        criar('section', { class: 'card-datas' }, criar('h3', { texto: 'Datas' }),
          criar('div', { class: 'card-data' }, criar('span', { class: 'card-data-rotulo', texto: 'Vencimento' }), vencimento.el),
          linhaConcluido),
        criar('section', { id: 'card-na-agenda', class: 'card-na-agenda' }, fixa),
        criar('section', {}, criar('h3', { texto: 'Anotações' }), notas),
        criar('section', {}, criar('h3', { texto: 'Itens' }), itens, criar('div', { class: 'linha-botoes' }, novoGrupoBtn), grupoForm),
        criar('section', { id: 'card-flash' }, criar('h3', { texto: 'Flashcards' }), flashResumo,
          criar('div', { class: 'linha-botoes' }, flashEstudar, flashAdicionar), flashLista),
        criar('section', {}, criar('h3', { texto: 'Anexos' }), anexos,
          criar('div', { class: 'linha-botoes' }, linkAbrir), linkForm),
        erroEl,
        criar('div', { class: 'card-barra-salvar' }, salvarBtn, cancelarBtn, arquivar, excluir)));
    nodos = { titulo, progresso, progressoCaixa, barra, escolhaTag, escolhaSub, tagOutras, lista, blocoLista, fixa, notas, itens, arquivar, erro: erroEl, anexos, flashEstudar, flashLista, flashResumo, salvarBtn, vencimento, concluido, linhaConcluido };

    fecharBtn.addEventListener('click', fechar);
    cancelarBtn.addEventListener('click', cancelar);
    salvarBtn.addEventListener('click', salvarTudo);
    const renomear = () => {
      const novo = titulo.value.trim();
      if (!novo) { titulo.value = card().title; return; }
      if (novo !== card().title) tentar(() => estado.alterar('cards', cardId, { title: novo }));
    };
    titulo.addEventListener('change', renomear);
    titulo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); titulo.blur(); } });
    notasCard = montarNotas(notas, 'cards', c.id);
    linkAbrir.addEventListener('click', () => { linkForm.hidden = !linkForm.hidden; if (!linkForm.hidden) linkUrl.focus(); });
    linkForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = linkUrl.value.trim();
      if (!enderecoValido(url)) { erro('Use um endereço que comece com http:// ou https://.'); return; }
      const nome = linkNome.value.trim() || url;
      if (await tentar(() => estado.criar('attachments', { card_id: cardId, kind: 'link', name: nome, url }))) {
        linkNome.value = ''; linkUrl.value = ''; linkForm.hidden = true;
      }
    });
    novoGrupoBtn.addEventListener('click', () => { grupoForm.hidden = !grupoForm.hidden; if (!grupoForm.hidden) grupoNome.focus(); });
    grupoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const nome = grupoNome.value.trim();
      const titulo1 = grupoItem.value.trim();
      if (!nome || !titulo1) { erro('Informe o nome do grupo e o primeiro item.'); return; }
      tentar(() => estado.criar('items', { card_id: cardId, group_name: nome, title: titulo1, position: posicaoNoFim(itensDoCard()) }))
        .then((ok) => {
          // Só limpa se o usuário não mexeu nos campos enquanto gravava.
          if (ok && grupoNome.value.trim() === nome && grupoItem.value.trim() === titulo1) {
            grupoNome.value = ''; grupoItem.value = ''; grupoForm.hidden = true;
          }
        });
    });
    // Arquivar e excluir valem na hora (são do card inteiro); o que estava por salvar se perde.
    arquivar.addEventListener('click', async () => {
      const atual = real.dados.cards.find((x) => x.id === cardId);
      if (atual.archived) { await tentar(() => restaurarCard(real, atual)); return; }
      if (sujo() && !window.confirm(DESCARTAR)) return;
      if (await tentar(() => arquivarCard(real, cardId))) ocultar();
    });
    excluir.addEventListener('click', async () => {
      if (!window.confirm(PERGUNTA_EXCLUIR_CARD)) return;
      const id = cardId;
      if (await tentar(() => excluirCard(real, id))) ocultar();
    });
  }

  abrirImpl = async function abrir(id, opcoes = {}) {
    if (!real.dados.cards.some((c) => c.id === id)) return;
    if (!folha.hidden && !(await fechar())) return;
    cardId = id;
    estado = criarRascunho(real, id);
    estado.aoMudar(() => { if (cardId && !folha.hidden) atualizar(); });
    // Visível antes de montar: o editor visual mede a largura da barra ao ser criado.
    folha.hidden = false;
    montar(card());
    atualizar();
    document.body.classList.add('sem-rolagem');
    folha.scrollTop = 0;
    if (opcoes.itemId && linhas.has(opcoes.itemId)) {
      expandir(opcoes.itemId, true);
      linhas.get(opcoes.itemId).el.scrollIntoView({ block: 'center' });
    }
  };

  document.addEventListener('keydown', (e) => {
    // Com a folha do bloco aberta por cima (botão "Marcar sessão"), o Esc é só dela.
    if (e.key !== 'Escape' || folha.hidden || document.querySelector('#folha-bloco')?.hidden === false) return;
    // Esc num título em edição confirma o título (o `change` grava) em vez de fechar o card.
    if (e.target.matches?.('#card-titulo, .item-titulo')) { e.target.blur(); return; }
    fechar();
  });
  real.aoMudar(() => {
    if (!cardId || folha.hidden) return;
    if (!real.dados.cards.some((c) => c.id === cardId)) { ocultar(); return; }
    estado.sincronizar?.();
    atualizar();
  });
}
