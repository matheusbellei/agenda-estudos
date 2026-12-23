// Organizar dos Flashcards (mesma folha do Organizar da Agenda): Modelos de grupo — o esqueleto de um grupo, com os
// subgrupos e baralhos escolhidos e, se quiser, os flashcards — para criar grupos novos a partir dele; e Duplicar.
import { criar } from './bloco.js';
import { abrirJanela } from './janela.js';
import { criarSeletorGrupo } from './seletor-grupo.js';
import { nomeRepetidoNoGrupo } from '../regras/flash.js';
import {
  arvoreDoGrupo, marcarTudo, estadoDoNo, alternar, montarEstrutura, flashcardsEscolhidos, planoDeCriacao, nomeLivre, infoDoNo, descricaoDoModelo,
} from '../regras/modelos-flash.js';

const LOTE = 500; // flashcards por gravação
const NOME_REPETIDO = 'Já existe um baralho ou grupo com esse nome neste grupo.';
const mesmoNome = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
const rotulo = (texto) => criar('p', { class: 'org-rotulo', texto });
const grupo = (...filhos) => criar('div', { class: 'org-grupo' }, ...filhos);
// Migração ainda não rodada no Supabase: diz o que fazer, em vez da mensagem do banco.
const explicar = (err, padrao) => (/schema cache|does not exist/i.test(err?.message || '')
  ? 'Os modelos de grupo ainda não estão no banco: rode a migração no Supabase.' : err?.message || padrao);

// Campo de nome com sugestão: a sugestão muda junto com as escolhas enquanto a pessoa não digitar outro nome.
function campoNome(id, rotuloCampo) {
  const input = criar('input', { id, type: 'text', maxlength: '60', autocomplete: 'off', 'aria-label': rotuloCampo });
  let sugerido = '';
  return {
    input,
    sugerir(nome) { if (!input.value.trim() || input.value === sugerido) input.value = nome; sugerido = nome; },
  };
}

// "Incluir os flashcards (N)": começa desmarcado (o modelo é o esqueleto); sem flashcards, fica apagado.
function caixaFlashcards(id) {
  const input = criar('input', { type: 'checkbox', id });
  const texto = criar('span');
  return {
    el: criar('label', { class: 'campo-check', for: id }, input, texto),
    contar(n) { texto.textContent = `Incluir os flashcards (${n})`; input.disabled = !n; if (!n) input.checked = false; },
    levar: () => input.checked && !input.disabled,
  };
}

// "O que levar": árvore com caixinhas, toda marcada e fechada ao trocar de grupo; a seta abre o que tem dentro.
// Grupo pela metade fica com o traço; o que está fora fica apagado.
function criarArvore(id, aoMudar) {
  let arvore = [];
  let flashcards = [];
  let marcados = new Set();
  const abertos = new Set();
  const todos = criar('button', { type: 'button', class: 'btn btn-texto', id: `${id}-todos` });
  const caixa = criar('div', { class: 'org-arvore', id, role: 'group', 'aria-label': 'Subgrupos e baralhos' });
  const vazio = criar('p', { class: 'suave org-vazio', id: `${id}-vazio`, texto: 'Este grupo está vazio.' });
  const tudoMarcado = () => arvore.every((n) => estadoDoNo(n, marcados) === 'tudo');

  function linhas(no, nivel) {
    const estado = estadoDoNo(no, marcados);
    const idCaixa = `${id}-c-${no.id}`;
    const marca = criar('input', { type: 'checkbox', id: idCaixa });
    marca.checked = estado === 'tudo';
    marca.indeterminate = estado === 'parte';
    marca.addEventListener('change', () => { marcados = alternar(no, marcados); desenhar(`[data-no="${no.id}"] input`); aoMudar(); });
    const temFilhos = no.filhos.length > 0;
    const aberto = temFilhos && abertos.has(no.id);
    const seta = temFilhos
      ? criar('button', { type: 'button', class: 'org-arvore-seta', 'aria-expanded': String(aberto), 'aria-label': `${aberto ? 'Fechar' : 'Abrir'} ${no.nome}` },
        criar('i', { class: `ti ti-chevron-${aberto ? 'down' : 'right'}`, 'aria-hidden': 'true' }))
      : criar('span', { class: 'org-arvore-seta', 'aria-hidden': 'true' });
    if (temFilhos) {
      seta.addEventListener('click', () => {
        if (abertos.has(no.id)) abertos.delete(no.id); else abertos.add(no.id);
        desenhar(`[data-no="${no.id}"] .org-arvore-seta`);
      });
    }
    // O nome e a contagem também marcam (alvo maior no celular). Card vem com o ícone de card, como na lista.
    const nome = criar('label', { class: 'org-arvore-rotulo', for: idCaixa },
      ...(no.card ? [criar('i', { class: 'ti ti-cards org-arvore-icone', 'aria-hidden': 'true' })] : []),
      criar('span', { class: 'org-arvore-nome', texto: no.nome }), criar('span', { class: 'org-arvore-info', texto: infoDoNo(no, marcados, flashcards) }));
    const linha = criar('div', { class: `org-arvore-linha${estado === 'nada' ? ' fora' : ''}`, 'data-no': no.id }, marca, seta, nome);
    linha.style.setProperty('--nivel', String(nivel));
    return [linha, ...(aberto ? no.filhos.flatMap((f) => linhas(f, nivel + 1)) : [])];
  }

  // `focar`: o que estava em foco volta para o mesmo lugar depois de redesenhar.
  function desenhar(focar) {
    caixa.replaceChildren(...arvore.flatMap((n) => linhas(n, 0)));
    caixa.hidden = !arvore.length;
    vazio.hidden = !!arvore.length;
    todos.hidden = !arvore.length;
    todos.textContent = tudoMarcado() ? 'Desmarcar todos' : 'Marcar todos';
    if (focar) caixa.querySelector(focar)?.focus();
  }
  todos.addEventListener('click', () => { marcados = tudoMarcado() ? new Set() : marcarTudo(arvore); desenhar(); aoMudar(); });

  return {
    el: grupo(criar('div', { class: 'org-rotulo-linha' }, rotulo('O que levar'), todos), caixa, vazio),
    definir(dados, grupoId) {
      arvore = arvoreDoGrupo(dados.baralhos, grupoId, dados);
      flashcards = dados.flashcards;
      marcados = marcarTudo(arvore);
      abertos.clear();
      desenhar();
    },
    marcados: () => marcados,
    escolhidos: (dados) => flashcardsEscolhidos(dados, arvore, marcados),
  };
}

// `aoCriarGrupo(id)`: chamado depois de criar um grupo (pelo modelo ou duplicando), com a folha já fechada.
export function abrirOrganizarFlash({ estado, aoCriarGrupo = () => {} }) {
  const d = estado.dados;
  const erro = criar('div', { class: 'erro', id: 'flash-org-erro', role: 'alert' });
  const temGrupos = d.baralhos.some((b) => b.e_grupo);
  const grupoPorId = (gid) => d.baralhos.find((b) => b.id === gid);
  const semGrupos = () => criar('p', { class: 'suave org-vazio', texto: 'Crie um grupo primeiro.' });

  let ocupado = false;
  async function ocupar(botao, fazer, mensagem) {
    if (ocupado) return;
    ocupado = true; botao.disabled = true; erro.textContent = '';
    try { await fazer(); } catch (err) { erro.textContent = mensagem(err); } finally { ocupado = false; botao.disabled = false; }
  }

  function conferirNome(nome, paiId) {
    if (!nome) return 'Dê um nome ao grupo.';
    if (nome.length > 60) return 'O nome pode ter até 60 letras.'; // a sugestão ("… (cópia)", "… 2") pode passar do limite
    return nomeRepetidoNoGrupo(estado.dados.baralhos, nome, paiId) ? NOME_REPETIDO : '';
  }

  // Cria o grupo nível por nível (o banco confere que o grupo de cima já existe) e depois os flashcards, como novos.
  // Se algo falhar no meio, desfaz o que entrou — de baixo para cima; os flashcards saem junto com os baralhos.
  function criarGrupo(estrutura, nome, paiId, botao) {
    const plano = planoDeCriacao(estrutura, { nome, paiId }, () => crypto.randomUUID());
    return ocupar(botao, async () => {
      const criados = [];
      try {
        for (const nivel of plano.niveis) { await estado.criarVarios('baralhos', nivel); criados.push(...nivel.map((l) => l.id)); }
        for (let i = 0; i < plano.flashcards.length; i += LOTE) await estado.criarVarios('flashcards', plano.flashcards.slice(i, i + LOTE));
      } catch (err) {
        try { for (const id of criados.reverse()) await estado.excluir('baralhos', id); } catch {
          throw new Error(`${err.message} O grupo "${nome}" ficou incompleto: exclua-o e crie de novo.`);
        }
        throw err;
      }
      fechar();
      aoCriarGrupo(plano.raizId);
    }, (err) => (/registro igual/.test(err.message || '') ? NOME_REPETIDO : err.message || 'Não foi possível criar o grupo.'));
  }

  // ---- Modelos: escolhe o modelo, dá o nome e diz onde fica o grupo novo.
  let escolhido = null;
  const lista = criar('div', { class: 'modelos-lista', id: 'flash-org-modelos' });
  const rotuloQual = rotulo('Qual modelo');
  const vazioModelos = criar('p', { class: 'suave org-vazio', texto: 'Nenhum modelo ainda. Salve um grupo na aba Salvar.' });
  const nomeNovo = campoNome('flash-org-modelo-nome', 'Nome do grupo novo');
  const paiNovo = criarSeletorGrupo({ id: 'flash-org-modelo-pai', baralhos: d.baralhos });
  const criarBtn = criar('button', { type: 'button', class: 'btn btn-principal', id: 'flash-org-criar', texto: 'Criar grupo' });
  const caixaCriar = criar('div', { class: 'org-grupo', id: 'flash-org-criar-caixa' },
    grupo(rotulo('Nome do grupo novo'), nomeNovo.input), grupo(rotulo('Dentro do grupo'), paiNovo), criar('div', { class: 'org-linha org-linha-fim' }, criarBtn));
  const modeloEscolhido = () => estado.dados.modelos_flash.find((m) => m.id === escolhido);
  const sugerirNomeNovo = () => { const m = modeloEscolhido(); if (m) nomeNovo.sugerir(nomeLivre(estado.dados.baralhos, m.nome, paiNovo.value || null)); };

  function marcarEscolhido() {
    lista.querySelectorAll('.modelo-item').forEach((el) => {
      const sim = el.dataset.modelo === escolhido;
      el.classList.toggle('escolhido', sim);
      el.querySelector('.modelo-escolher').setAttribute('aria-pressed', String(sim));
    });
    criarBtn.disabled = !escolhido;
    sugerirNomeNovo();
  }
  function itemDeModelo(m) {
    const escolher = criar('button', { type: 'button', class: 'modelo-escolher', 'aria-pressed': 'false' },
      criar('b', { texto: m.nome }), criar('span', { class: 'suave', texto: descricaoDoModelo(m) }));
    escolher.addEventListener('click', () => { escolhido = m.id; erro.textContent = ''; marcarEscolhido(); });
    const excluir = criar('button', { type: 'button', class: 'btn-icone modelo-excluir', 'aria-label': `Excluir ${m.nome}` }, criar('i', { class: 'ti ti-trash', 'aria-hidden': 'true' }));
    excluir.addEventListener('click', async () => {
      if (!window.confirm(`Excluir o modelo "${m.nome}"?`)) return;
      try { await estado.excluir('modelos_flash', m.id); desenharModelos(); } catch (err) { erro.textContent = explicar(err, 'Não foi possível excluir.'); }
    });
    return criar('div', { class: 'modelo-item', 'data-modelo': m.id }, escolher, excluir);
  }
  function desenharModelos() {
    const modelos = [...estado.dados.modelos_flash].sort(porNome);
    // Um modelo só já vem escolhido; um escolhido que foi excluído deixa de estar.
    if (!modelos.some((m) => m.id === escolhido)) escolhido = modelos.length === 1 ? modelos[0].id : null;
    lista.replaceChildren(...modelos.map(itemDeModelo));
    lista.hidden = !modelos.length; rotuloQual.hidden = !modelos.length; caixaCriar.hidden = !modelos.length; vazioModelos.hidden = !!modelos.length;
    marcarEscolhido();
  }
  paiNovo.addEventListener('change', () => { erro.textContent = ''; sugerirNomeNovo(); });
  nomeNovo.input.addEventListener('input', () => { erro.textContent = ''; });
  criarBtn.addEventListener('click', () => {
    const m = modeloEscolhido();
    if (!m) return;
    const nome = nomeNovo.input.value.trim();
    const paiId = paiNovo.value || null;
    const problema = conferirNome(nome, paiId);
    if (problema) { erro.textContent = problema; return; }
    criarGrupo(m.estrutura, nome, paiId, criarBtn);
  });

  // Salvar e Duplicar começam sem grupo escolhido (pedido do Matheus, 20/12): "O que levar" e "Incluir os flashcards"
  // só aparecem depois de escolher.
  const ESCOLHA_UM_GRUPO = 'Escolha um grupo';
  const mostrarArvore = (arvore, com, sim) => { arvore.el.hidden = !sim; com.el.hidden = !sim; };

  // ---- Salvar: qual grupo, o que levar, nome do modelo (começa vazio) e se leva os flashcards.
  let painelSalvar;
  if (temGrupos) {
    const qual = criarSeletorGrupo({ id: 'flash-org-salvar-grupo', baralhos: d.baralhos, semRaiz: true, vazio: ESCOLHA_UM_GRUPO });
    const nome = campoNome('flash-org-salvar-nome', 'Nome do modelo');
    const com = caixaFlashcards('flash-org-salvar-com');
    const arvore = criarArvore('flash-org-salvar-arvore', () => com.contar(arvore.escolhidos(estado.dados)));
    const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'flash-org-salvar', texto: 'Salvar modelo' });
    const trocarGrupo = () => {
      mostrarArvore(arvore, com, !!qual.value);
      if (!qual.value) return;
      arvore.definir(estado.dados, qual.value);
      com.contar(arvore.escolhidos(estado.dados));
    };
    qual.addEventListener('change', () => { erro.textContent = ''; trocarGrupo(); });
    nome.input.addEventListener('input', () => { erro.textContent = ''; });
    salvar.addEventListener('click', () => {
      const texto = nome.input.value.trim();
      if (!qual.value) { erro.textContent = 'Escolha o grupo.'; return; }
      if (!texto) { erro.textContent = 'Dê um nome ao modelo.'; return; }
      const comFlashcards = com.levar();
      const estrutura = montarEstrutura(estado.dados, qual.value, arvore.marcados(), { comFlashcards });
      const existente = estado.dados.modelos_flash.find((m) => mesmoNome(m.nome, texto));
      if (existente && !window.confirm('Já existe um modelo com esse nome. Substituir?')) return;
      ocupar(salvar, async () => {
        const salvo = existente
          ? await estado.alterar('modelos_flash', existente.id, { estrutura, com_flashcards: comFlashcards, atualizado_em: new Date().toISOString() })
          : await estado.criar('modelos_flash', { nome: texto, estrutura, com_flashcards: comFlashcards });
        escolhido = salvo.id;
        desenharModelos();
        mostrarAba('modelos');
      }, (err) => (/registro igual/.test(err.message || '') ? 'Já existe um modelo com esse nome.' : explicar(err, 'Não foi possível salvar o modelo.')));
    });
    trocarGrupo();
    painelSalvar = [grupo(rotulo('Qual grupo'), qual), arvore.el, grupo(rotulo('Nome do modelo'), nome.input), com.el,
      criar('div', { class: 'org-linha org-linha-fim' }, salvar)];
  } else painelSalvar = [semGrupos()];

  // ---- Duplicar: qual grupo, o que levar, nome da cópia (vem pronto ao escolher o grupo), onde fica e se leva os flashcards.
  let painelDuplicar;
  if (temGrupos) {
    const qual = criarSeletorGrupo({ id: 'flash-org-dup-grupo', baralhos: d.baralhos, semRaiz: true, vazio: ESCOLHA_UM_GRUPO });
    const nome = campoNome('flash-org-dup-nome', 'Nome da cópia');
    const pai = criarSeletorGrupo({ id: 'flash-org-dup-pai', baralhos: d.baralhos });
    const com = caixaFlashcards('flash-org-dup-com');
    const arvore = criarArvore('flash-org-dup-arvore', () => com.contar(arvore.escolhidos(estado.dados)));
    const duplicar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'flash-org-duplicar', texto: 'Duplicar' });
    const sugerirNome = () => {
      if (qual.value) nome.sugerir(nomeLivre(estado.dados.baralhos, `${grupoPorId(qual.value)?.nome || ''} (cópia)`, pai.value || null));
    };
    const trocarGrupo = () => {
      mostrarArvore(arvore, com, !!qual.value);
      if (!qual.value) return;
      arvore.definir(estado.dados, qual.value);
      pai.value = grupoPorId(qual.value)?.pai_id || ''; // a cópia fica ao lado do original
      sugerirNome();
      com.contar(arvore.escolhidos(estado.dados));
    };
    qual.addEventListener('change', () => { erro.textContent = ''; trocarGrupo(); });
    pai.addEventListener('change', () => { erro.textContent = ''; sugerirNome(); });
    nome.input.addEventListener('input', () => { erro.textContent = ''; });
    duplicar.addEventListener('click', () => {
      if (!qual.value) { erro.textContent = 'Escolha o grupo.'; return; }
      const texto = nome.input.value.trim();
      const paiId = pai.value || null;
      const problema = conferirNome(texto, paiId);
      if (problema) { erro.textContent = problema; return; }
      criarGrupo(montarEstrutura(estado.dados, qual.value, arvore.marcados(), { comFlashcards: com.levar() }), texto, paiId, duplicar);
    });
    trocarGrupo();
    painelDuplicar = [grupo(rotulo('Qual grupo'), qual), arvore.el, grupo(rotulo('Nome da cópia'), nome.input), grupo(rotulo('Dentro do grupo'), pai), com.el,
      criar('div', { class: 'org-linha org-linha-fim' }, duplicar)];
  } else painelDuplicar = [semGrupos()];

  // ---- Abas: Modelos (abre primeiro), Salvar e Duplicar.
  const paineis = {
    modelos: criar('div', { class: 'org-painel', id: 'flash-org-painel-modelos', role: 'tabpanel' }, grupo(rotuloQual, lista, vazioModelos), caixaCriar),
    salvar: criar('div', { class: 'org-painel', id: 'flash-org-painel-salvar', role: 'tabpanel' }, ...painelSalvar),
    duplicar: criar('div', { class: 'org-painel', id: 'flash-org-painel-duplicar', role: 'tabpanel' }, ...painelDuplicar),
  };
  const abas = [['modelos', 'Modelos', 'ti-template'], ['salvar', 'Salvar', 'ti-device-floppy'], ['duplicar', 'Duplicar', 'ti-copy']].map(([v, t, i]) => {
    const b = criar('button', { type: 'button', class: 'org-aba', id: `flash-org-aba-${v}`, role: 'tab', 'aria-controls': `flash-org-painel-${v}`, 'data-aba': v },
      criar('i', { class: `ti ${i}`, 'aria-hidden': 'true' }), t);
    b.addEventListener('click', () => mostrarAba(v));
    return b;
  });
  function mostrarAba(v) {
    erro.textContent = '';
    abas.forEach((b) => { const ativa = b.dataset.aba === v; b.classList.toggle('ativa', ativa); b.setAttribute('aria-selected', String(ativa)); });
    Object.entries(paineis).forEach(([k, el]) => { el.hidden = k !== v; });
  }
  desenharModelos();
  mostrarAba('modelos');
  const { janela, fechar } = abrirJanela('flash-org-janela', 'Organizar',
    criar('div', { class: 'org-abas', role: 'tablist', 'aria-label': 'Organizar' }, ...abas),
    paineis.modelos, paineis.salvar, paineis.duplicar, erro);
  return janela;
}
