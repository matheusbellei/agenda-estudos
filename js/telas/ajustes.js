// Tela Configurações (id interno "ajustes"): horários do calendário, importação e backup. As tags ficam em telas/tags.js.
import { registrarTela } from './casca.js';
import { montarPainelNotificacoes } from './notificacoes.js';
import { maesPrimeiro } from '../regras/tags.js';
import { paisPrimeiro } from '../regras/baralhos.js';
import { inicioDaSemana, isoDe } from '../regras/datas.js';
import { planoDeImportacao } from '../regras/trello.js';
import { blocosSemRepeticao } from '../regras/repeticao-antiga.js';
import { TABELAS } from '../estado.js';
import { temaAtual, aplicarTema, visualAtual, aplicarVisual, animacoesAtuais, aplicarAnimacoes } from '../tema.js';
import { revelar } from '../animacoes.js';
import { TEMAS, DESENHOS, LETRAS } from '../temas-lista.js';
import { desenhoDoTopo } from '../enfeites.js';

const PALETA = [
  '#6F4E37', '#C68B59', '#B5543A', '#D9822B', '#C9A227', '#8A9A3B', '#5B7A3A', '#2F7D6D',
  '#3A8FA3', '#3E6FB0', '#5A5BA8', '#7A5C8A', '#A5568B', '#C9658A', '#7A5C46', '#3B2416',
];
const CORES = { espresso: '#3B2416', espuma: '#FBF6EF' };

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

const HEX = /^#[0-9a-f]{6}$/i;
// Cor vinda dos dados pode estar estragada; qualquer coisa fora de #RRGGBB cai na primeira da paleta.
const corValida = (cor) => (typeof cor === 'string' && HEX.test(cor) ? cor.toUpperCase() : PALETA[0]);
const normalizar = corValida;

function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

// Texto em --espuma ou --espresso, o que der mais contraste com a cor.
export function corDoTexto(cor) {
  return contraste(cor, CORES.espuma) >= contraste(cor, CORES.espresso) ? CORES.espuma : CORES.espresso;
}

const ICONE_OK = /^[a-z0-9-]{1,40}$/;

// `nome` permite mostrar "Mãe › Filha" numa subtag; o ícone (Tabler) entra antes do texto.
// Só vale se for texto: em `lista.map(chipCategoria)` o segundo argumento é o índice.
export function chipCategoria(categoria, nome) {
  if (typeof nome !== 'string') nome = categoria.name;
  const cor = corValida(categoria.color);
  const texto = corDoTexto(cor);
  const chip = criar('span', { class: 'chip chip-categoria' });
  if (ICONE_OK.test(categoria.icon || '')) chip.append(criar('i', { class: `ti ti-${categoria.icon}`, 'aria-hidden': 'true' }));
  chip.append(document.createTextNode(nome));
  chip.style.setProperty('--cor', cor);
  chip.style.setProperty('--texto-cat', texto);
  return chip;
}

// Cores da paleta (16 por padrão) mais "Outra cor". `aoEscolher` (opcional) é chamado quando a pessoa escolhe.
export function seletorDeCor(valorInicial, aoEscolher = () => {}, paleta = PALETA) {
  let valor = corValida(valorInicial);
  const opcoes = criar('div', { class: 'cor-opcoes' });
  const outra = criar('input', { type: 'color', value: valor.toLowerCase(), 'aria-label': 'Outra cor' });
  const marcar = () => {
    opcoes.querySelectorAll('.cor-opcao').forEach((b) => b.classList.toggle('ativo', b.dataset.cor === valor));
    outra.value = valor.toLowerCase();
  };
  paleta.forEach((cor) => {
    const b = criar('button', { type: 'button', class: 'cor-opcao', 'data-cor': cor, 'aria-label': `Cor ${cor}` });
    b.style.background = cor;
    b.addEventListener('click', () => { valor = cor; marcar(); aoEscolher(valor); });
    opcoes.append(b);
  });
  outra.addEventListener('input', () => { valor = normalizar(outra.value); marcar(); });
  outra.addEventListener('change', () => { valor = normalizar(outra.value); marcar(); aoEscolher(valor); });
  const el = criar('div', { class: 'seletor-cor' }, opcoes, criar('label', { class: 'cor-outra suave' }, 'Outra cor ', outra));
  marcar();
  return { el, valor: () => valor };
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Chaves de conflito de cada tabela com `trello_id`.
const CONFLITO = 'owner_id,trello_id';

// Grava o plano na ordem categorias, listas, cards, vínculos, itens, anexos. Reimportar não repete nem altera nada.
export async function importarDoTrello(json, { estado, store }) {
  await estado.carregar();
  const plano = planoDeImportacao(json, estado.dados);
  const idPorTrello = (tabela) => new Map(estado.dados[tabela].filter((l) => l.trello_id).map((l) => [l.trello_id, l.id]));
  const ids = { categories: idPorTrello('categories'), lists: idPorTrello('lists'), cards: idPorTrello('cards') };

  async function gravar(tabela, linhas) {
    if (!linhas.length) return;
    const criadas = await store.upsert(tabela, linhas, CONFLITO);
    if (ids[tabela]) criadas.forEach((l) => ids[tabela].set(l.trello_id, l.id));
  }

  await gravar('categories', plano.categories);
  await gravar('lists', plano.lists.map((l) => ({ ...l })));
  await gravar('cards', plano.cards.map(({ list_trello_id: lista, ...c }) => ({ ...c, list_id: lista ? ids.lists.get(lista) || null : null })));

  const vinculos = plano.cardCategories
    .map((v) => ({ card_id: ids.cards.get(v.card_trello_id), category_id: ids.categories.get(v.category_trello_id) }))
    .filter((v) => v.card_id && v.category_id);
  if (vinculos.length) await store.upsert('card_categories', vinculos, 'card_id,category_id');

  const doCard = ({ card_trello_id: card, ...l }) => ({ ...l, card_id: ids.cards.get(card) });
  await gravar('items', plano.items.map(doCard).filter((l) => l.card_id));
  await gravar('attachments', plano.attachments.map(doCard).filter((l) => l.card_id));

  // Sem isto a primeira abertura depois da importação cobraria as fixas da semana passada.
  if (!estado.ajustes().last_rollover) {
    await estado.alterar('settings', null, { last_rollover: inicioDaSemana(isoDe(new Date())) });
  }
  await estado.carregar();
  return plano.resumo;
}

// ---- backup

const VERSAO_BACKUP = 1;
const NAO_E_BACKUP = 'Este arquivo não é um backup deste app.';
const LOTE = 500;
// Chave de conflito de cada tabela no upsert: só entra o que ainda não existe.
const CONFLITO_BACKUP = { card_categories: 'card_id,category_id', settings: 'owner_id' };
const ehObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Arquivo do backup: todas as tabelas, sem `owner_id` (quem restaura é sempre quem está logado).
export function gerarBackup(dados) {
  const tabelas = {};
  for (const t of TABELAS) tabelas[t] = (dados[t] || []).map(({ owner_id: _dono, ...linha }) => linha);
  return JSON.stringify({ app: 'agenda-estudos', versao: VERSAO_BACKUP, exportado_em: new Date().toISOString(), tabelas }, null, 2);
}

// Lê e valida o texto antes de gravar qualquer coisa. Devolve só as tabelas conhecidas, sem `owner_id`.
function lerBackup(texto) {
  let json;
  try { json = JSON.parse(texto); } catch { throw new Error(NAO_E_BACKUP); }
  if (!ehObjeto(json) || json.app !== 'agenda-estudos' || typeof json.versao !== 'number' || !ehObjeto(json.tabelas)) throw new Error(NAO_E_BACKUP);
  if (json.versao > VERSAO_BACKUP) throw new Error('Este backup é de uma versão mais nova do app. Atualize o app e tente de novo.');
  const tabelas = {};
  for (const t of TABELAS) {
    const linhas = json.tabelas[t];
    if (linhas === undefined) continue;
    // Sem `id` (ou, nas tabelas de vínculo, sem as duas pontas) a linha seria duplicada a cada restauração.
    const identificada = (l) => (t === 'card_categories' ? typeof l.card_id === 'string' && typeof l.category_id === 'string'
      : t === 'settings' ? true : typeof l.id === 'string' && l.id !== '');
    if (!Array.isArray(linhas) || !linhas.every((l) => ehObjeto(l) && identificada(l))) throw new Error(NAO_E_BACKUP);
    tabelas[t] = linhas.map(({ owner_id: _dono, ...linha }) => linha);
  }
  // Backup de antes de dez/2026 pode ter blocos que repetiam (tabela commitments): viram blocos normais até
  // 20/12/2026, como na migração, com os mesmos ids — restaurar de novo não duplica.
  const regras = json.tabelas.commitments ?? [];
  const regraValida = (c) => ehObjeto(c) && typeof c.id === 'string' && Array.isArray(c.days) && typeof c.valid_from === 'string';
  if (!Array.isArray(regras) || !regras.every(regraValida)) throw new Error(NAO_E_BACKUP);
  if (tabelas.blocks || regras.length) tabelas.blocks = blocosSemRepeticao(regras, tabelas.blocks || []);
  return tabelas;
}

const NAO_SOMA = 'Este backup não pode ser somado aos dados que já estão nesta conta. Restaure em uma conta vazia, ou na mesma conta de onde o backup saiu.';
// Regras únicas do banco além do `id` (supabase/schema.sql). `card_categories` não tem `id`: a chave é a própria linha.
const UNICAS = {
  categories: [['trello_id']], lists: [['trello_id'], ['is_active'], ['is_done']], cards: [['trello_id']],
  items: [['trello_id']], attachments: [['trello_id']], occurrences: [['card_id', 'date']],
  flash_lados: [['flashcard_id', 'lado']], flash_dias: [['data']],
};
const MARCAS = ['is_active', 'is_done'];

// Uma linha nova do backup (id que a conta não tem) bateria numa regra única com uma linha que já existe?
export function backupColide(tabelas, dados) {
  return Object.entries(UNICAS).some(([t, regras]) => {
    const existentes = dados[t] || [];
    const ids = new Set(existentes.map((l) => l.id));
    const novas = (tabelas[t] || []).filter((l) => !ids.has(l.id));
    return regras.some((cols) => {
      const chave = (l) => {
        if (MARCAS.includes(cols[0])) return l[cols[0]] ? 'marcada' : null; // só uma lista com cada marca
        // Nome de modelo é único sem diferenciar maiúsculas nem espaços nas pontas (índice do banco).
        const valor = (c) => (c === 'nome' ? String(l[c]).trim().toLowerCase() : String(l[c]));
        return cols.some((c) => l[c] == null) ? null : JSON.stringify(cols.map(valor));
      };
      const ocupadas = new Set(existentes.map(chave).filter((k) => k !== null));
      return novas.some((l) => { const k = chave(l); return k !== null && ocupadas.has(k); });
    });
  });
}

// Modelo do backup com o nome de outro modelo que já existe (recriado depois do backup): entra como "nome (restaurado)".
export function nomesLivres(linhas, existentes) {
  const chave = (n) => String(n).trim().toLowerCase();
  const ids = new Set(existentes.map((m) => m.id));
  const usados = new Set(existentes.map((m) => chave(m.nome)));
  return linhas.map((l) => {
    if (ids.has(l.id) || !usados.has(chave(l.nome))) { usados.add(chave(l.nome)); return l; }
    let nome = `${String(l.nome).trim()} (restaurado)`;
    for (let i = 2; usados.has(chave(nome)); i += 1) nome = `${String(l.nome).trim()} (restaurado ${i})`;
    usados.add(chave(nome));
    return { ...l, nome };
  });
}

// Bloco que aponta para outro (estudo no lugar, compensado): o apontado entra antes, porque o banco confere cada linha ao gravar.
// Vínculo com um bloco que não está no arquivo nem na conta, ou com uma revisão (tabela fora do backup), é deixado de fora.
function blocosParaRestaurar(linhas, existentes) {
  const ids = new Set([...linhas, ...existentes].map((b) => b.id));
  // `compensado_em` só vale em bloco compensado. Já o "no lugar de" um bloco que foi compensado não vale mais: sem ele, nunca há dois
  // blocos apontando um para o outro (nenhum dos dois poderia entrar primeiro).
  const compensados = new Set(linhas.filter((b) => b.status === 'compensated' && ids.has(b.compensado_em)).map((b) => b.id));
  const limpas = linhas.map((b) => ({ ...b,
    ...(b.revisao_id ? { revisao_id: null } : {}),
    ...(b.compensado_em && !compensados.has(b.id) ? { compensado_em: null } : {}),
    ...(b.no_lugar_de && (!ids.has(b.no_lugar_de) || compensados.has(b.no_lugar_de)) ? { no_lugar_de: null } : {}) }));
  return paisPrimeiro(limpas, 'no_lugar_de', 'compensado_em');
}

// Os blocos apontam para tags, cards, itens e baralhos: entram por último.
const ORDEM_RESTAURAR = [...TABELAS.filter((t) => t !== 'blocks'), 'blocks'];

// Só acrescenta o que falta (por id), na ordem de ORDEM_RESTAURAR. Nunca apaga nem sobrescreve.
// Decide antes de gravar: se o backup não couber nos dados desta conta, nada é gravado.
export async function restaurarBackup(texto, { estado, store }) {
  const tabelas = lerBackup(texto);
  await estado.carregar();
  if (backupColide(tabelas, estado.dados)) throw new Error(NAO_SOMA);
  const inseridos = {};
  for (const t of ORDEM_RESTAURAR) {
    let linhas = tabelas[t] || [];
    if (t === 'settings' && estado.dados.settings.length) linhas = [];
    if (t === 'categories') linhas = maesPrimeiro(linhas);
    if (t === 'modelos' || t === 'modelos_flash') linhas = nomesLivres(linhas, estado.dados[t]);
    if (t === 'baralhos') linhas = paisPrimeiro(nomesLivres(linhas, estado.dados.baralhos));
    if (t === 'blocks') linhas = blocosParaRestaurar(linhas, estado.dados.blocks);
    inseridos[t] = 0;
    for (let i = 0; i < linhas.length; i += LOTE) {
      const criadas = await store.upsert(t, linhas.slice(i, i + LOTE), CONFLITO_BACKUP[t] || 'id');
      inseridos[t] += criadas.length;
    }
  }
  await estado.carregar();
  return { inseridos };
}

export function iniciarAjustes({ estado, store }) {
  const secao = document.querySelector('#tela-ajustes');

  // ---- esqueleto fixo da tela

  const arquivo = criar('input', { id: 'importar-arquivo', type: 'file', accept: '.json,application/json', 'aria-label': 'Arquivo exportado do Trello' });
  const importarIr = criar('button', { class: 'btn btn-principal', id: 'importar-ir', type: 'button', texto: 'Importar' });
  const resumoEl = criar('div', { id: 'importar-resumo', role: 'status', 'aria-live': 'polite' });
  const cartaoImportar = criar('div', { class: 'cartao', id: 'aj-importar' },
    criar('h2', { texto: 'Importar do Trello' }),
    criar('p', { class: 'suave', texto: 'Escolha o arquivo JSON exportado do quadro. Importar de novo o mesmo arquivo não duplica nada.' }),
    criar('label', { class: 'campo' }, criar('span', { texto: 'Arquivo do Trello' }), arquivo),
    importarIr, resumoEl);

  const baixar = criar('button', { class: 'btn btn-principal', id: 'backup-exportar', type: 'button', texto: 'Exportar backup' });
  const arquivoBackup = criar('input', { id: 'backup-arquivo', type: 'file', accept: '.json,application/json', 'aria-label': 'Arquivo de backup' });
  const restaurarIr = criar('button', { class: 'btn', id: 'backup-importar', type: 'button', texto: 'Importar backup' });
  const resumoBackup = criar('div', { id: 'backup-resumo', role: 'status', 'aria-live': 'polite' });
  const cartaoBackup = criar('div', { class: 'cartao', id: 'aj-backup' },
    criar('h2', { texto: 'Backup' }),
    criar('p', { class: 'suave', texto: 'O arquivo guarda tudo o que foi digitado no app, inclusive as anotações. É gerado neste aparelho e não é enviado a lugar nenhum; guarde-o em local privado. Os arquivos anexados (PDFs, imagens) não entram: só a lista deles.' }),
    baixar,
    criar('label', { class: 'campo' }, criar('span', { texto: 'Restaurar de um backup' }), arquivoBackup),
    criar('p', { class: 'suave', texto: 'Restaure em uma conta vazia ou na mesma conta de onde o backup saiu, e antes de importar o Trello. Restaurar só acrescenta o que está faltando; se o backup não couber nos dados da conta, nada é gravado.' }),
    restaurarIr, resumoBackup);


  // Aparência: Automático (segue o aparelho), Claro ou Escuro, em botões como no controle financeiro.
  const tema = criar('div', { id: 'aj-tema', class: 'chips-escolha', role: 'group', 'aria-label': 'Tema' },
    ...[['auto', 'Automático', 'ti-device-mobile'], ['claro', 'Claro', 'ti-sun'], ['escuro', 'Escuro', 'ti-moon']].map(([v, t, i]) => {
      const b = criar('button', { type: 'button', 'data-tema': v }, criar('i', { class: `ti ${i}`, 'aria-hidden': 'true' }), ` ${t}`);
      b.addEventListener('click', () => { aplicarTema(v); marcarTema(); });
      return b;
    }));
  const marcarTema = () => tema.querySelectorAll('[data-tema]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tema === temaAtual())));
  marcarTema();
  // Tema, cor e (nos Azulejos) desenho: valem na hora. Cada cartão mostra um pedaço do próprio tema, na cor escolhida.
  const temas = criar('div', { id: 'aj-temas', class: 'aj-temas', role: 'group', 'aria-label': 'Tema' });
  const desenhos = criar('div', { id: 'aj-desenhos', class: 'aj-desenhos', role: 'group', 'aria-label': 'Desenho' });
  const cores = criar('div', { id: 'aj-cores', class: 'aj-cores', role: 'group', 'aria-label': 'Cor' });
  const vistos = {}; // a última cor e o último desenho vistos em cada tema, para voltar a eles ao comparar temas
  const amostra = (v) => {
    const el = criar('span', { class: 'aj-amostra', 'aria-hidden': 'true', ...(v.cor ? { 'data-visual': v.tema, 'data-cor': v.cor, 'data-desenho': v.desenho || '' } : {}) });
    el.innerHTML = desenhoDoTopo(v.tema, v.desenho || 'petala', { diaDaSemana: new Date().getDay() });
    return el;
  };
  function marcarVisual() {
    const v = visualAtual();
    vistos[v.tema] = v;
    const escolher = (nova, filhos, ativo, marca) => {
      const b = criar('button', { type: 'button', 'aria-pressed': String(ativo), ...marca }, ...filhos);
      b.addEventListener('click', () => {
        const dentro = b.parentElement;
        for (const x of dentro.children) x.setAttribute('aria-pressed', String(x === b)); // responde já; o tema abre quando as letras chegarem
        revelar(b, () => {
          aplicarVisual(nova);
          marcarVisual();
          [...dentro.children].find((x) => Object.keys(marca).every((k) => x.getAttribute(k) === marca[k]))?.focus({ preventScroll: true });
        }, (LETRAS[nova.desenho] || LETRAS[nova.tema] || LETRAS.petala).flatMap((letra) => [500, 700].map((peso) => document.fonts.load(`${peso} 16px "${letra}"`))));
      });
      return b;
    };
    temas.replaceChildren(...[{ id: 'cafe', nome: 'Café', cores: [['']] }, ...TEMAS].map((t) => {
      const nova = vistos[t.id] || { tema: t.id, cor: t.cores[0][0], desenho: '' };
      return escolher(nova, [amostra(nova), criar('span', { texto: t.nome })], t.id === v.tema, { 'data-visual-opcao': t.id });
    }));
    const lista = TEMAS.find((t) => t.id === v.tema)?.cores || [];
    cores.replaceChildren(...lista.map(([id, nome, [a, b, c]]) => escolher({ ...v, cor: id },
      [criar('i', { class: 'aj-cor', 'aria-hidden': 'true', style: `background:conic-gradient(${a} 0 50%, ${b} 0 75%, ${c} 0)` }), criar('span', { texto: nome })], id === v.cor, { 'data-cor-opcao': id })));
    desenhos.replaceChildren(...(v.tema === 'azulejo' ? DESENHOS : []).map(([id, nome]) => escolher({ ...v, desenho: id }, [amostra({ ...v, desenho: id }), criar('span', { texto: nome })], id === v.desenho, { 'data-desenho-opcao': id })));
    for (const el of [desenhos, cores]) { el.hidden = !el.children.length; el.previousElementSibling.hidden = el.hidden; }
  }
  const animacoes = criar('div', { id: 'aj-animacoes', class: 'chips-escolha', role: 'group', 'aria-label': 'Animações' },
    ...[['tudo', 'Completas'], ['uso', 'Só as de uso'], ['nada', 'Desligadas']].map(([nivel, t]) => {
      const b = criar('button', { type: 'button', 'data-nivel': nivel, texto: t });
      b.addEventListener('click', () => { aplicarAnimacoes(nivel); marcarAnimacoes(); });
      return b;
    }));
  const marcarAnimacoes = () => animacoes.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.nivel === animacoesAtuais())));
  marcarAnimacoes();
  const rotulo = (texto) => criar('p', { class: 'aj-rotulo', texto });
  const cartaoTema = criar('div', { class: 'cartao', id: 'aj-aparencia' }, criar('h2', { texto: 'Aparência' }),
    rotulo('Tema'), temas, rotulo('Desenho'), desenhos, rotulo('Cor'), cores, rotulo('Claro ou escuro'), tema, rotulo('Animações'), animacoes,
    criar('p', { class: 'suave', texto: 'Automático segue o celular ou o computador. As animações completas também movem o desenho do alto da Agenda e dos flashcards. As escolhas ficam guardadas neste aparelho.' }));
  marcarVisual();
  const fcNovos = criar('input', { id: 'aj-flash-card-novos', type: 'number', min: '0', max: '999', inputmode: 'numeric' });
  const fcRevisoes = criar('input', { id: 'aj-flash-card-revisoes', type: 'number', min: '0', max: '9999', inputmode: 'numeric' });
  const fcFator = criar('input', { id: 'aj-flash-card-fator', type: 'number', min: '1.3', max: '5', step: '0.1', inputmode: 'decimal' });
  const erroFlash = criar('div', { class: 'erro', id: 'aj-flash-erro', role: 'alert' });
  const salvarFlash = criar('button', { class: 'btn btn-principal', id: 'aj-flash-salvar', type: 'button', texto: 'Salvar' });
  const cartaoFlash = criar('div', { class: 'cartao', id: 'aj-flash' }, criar('h2', { texto: 'Flashcards dos cards' }),
    criar('p', { class: 'suave', texto: 'Limites por dia e fator de cada card (os baralhos do menu têm os seus próprios).' }),
    criar('div', { class: 'linha-campos' },
      criar('label', { class: 'campo' }, criar('span', { texto: 'Novos por dia' }), fcNovos),
      criar('label', { class: 'campo' }, criar('span', { texto: 'Revisões por dia' }), fcRevisoes),
      criar('label', { class: 'campo' }, criar('span', { texto: 'Fator' }), fcFator)),
    erroFlash, salvarFlash);
  salvarFlash.addEventListener('click', async () => {
    const n = Number(fcNovos.value); const r = Number(fcRevisoes.value); const f = Number(fcFator.value);
    const ok = Number.isInteger(n) && n >= 0 && n <= 999 && Number.isInteger(r) && r >= 0 && r <= 9999 && f >= 1.3 && f <= 5;
    if (!ok) { erroFlash.textContent = 'Use de 0 a 999 novos, de 0 a 9999 revisões e um fator de 1,3 a 5.'; return; }
    erroFlash.textContent = '';
    try { await estado.alterar('settings', null, { flash_card_novos_dia: n, flash_card_revisoes_dia: r, flash_card_fator: Math.round(f * 10) / 10 }); }
    catch (err) { erroFlash.textContent = err.message || 'Não foi possível salvar.'; }
  });
  // Duas abas: Geral (bloco sem card, importação e backup) e Notificações.
  const painelNotif = montarPainelNotificacoes({ estado, store });
  const geral = criar('div', { id: 'aj-geral', class: 'aj-painel' },
    cartaoTema,
    cartaoFlash,
    cartaoImportar,
    cartaoBackup,
  );
  const abas = criar('div', { id: 'aj-abas', class: 'aj-abas', role: 'tablist' },
    ...[['geral', 'Geral'], ['notificacoes', 'Notificações']].map(([v, t]) => criar('button', { type: 'button', role: 'tab', 'data-aba-ajustes': v, texto: t })));
  let abaAtual = 'geral';
  function mostrarAba(nome) {
    abaAtual = nome;
    geral.hidden = nome !== 'geral';
    painelNotif.el.hidden = nome !== 'notificacoes';
    abas.querySelectorAll('[data-aba-ajustes]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.abaAjustes === nome)));
    if (nome === 'notificacoes') painelNotif.mostrar();
  }
  abas.querySelectorAll('[data-aba-ajustes]').forEach((b) => b.addEventListener('click', () => mostrarAba(b.dataset.abaAjustes)));
  secao.replaceChildren(abas, geral, painelNotif.el);
  mostrarAba('geral');

  // ---- horários
  function desenharAjustes() {
    const a = estado.ajustes();
    if (!cartaoFlash.contains(document.activeElement)) {
      fcNovos.value = String(a.flash_card_novos_dia); fcRevisoes.value = String(a.flash_card_revisoes_dia); fcFator.value = String(Number(a.flash_card_fator));
    }
  }

  function mostrarResumo(r) {
    const novo = r.cards + r.itens + r.categorias + r.listas > 0;
    const linhas = [criar('p', { class: novo ? '' : 'suave', texto: novo
      ? `Importado: ${plural(r.cards, 'card', 'cards')}, ${plural(r.itens, 'item', 'itens')}, ${plural(r.categorias, 'categoria', 'categorias')} e ${plural(r.listas, 'lista', 'listas')} (${plural(r.fixas, 'fixa', 'fixas')} e ${plural(r.arquivados, 'arquivado', 'arquivados')} entre os cards).`
      : 'Nada novo para importar.' })];
    if (r.jaExistiam) linhas.push(criar('p', { class: 'suave', texto: `${plural(r.jaExistiam, 'card já estava', 'cards já estavam')} no app e ficou como está.` }));
    if (r.pendentes.length) {
      linhas.push(
        criar('p', { texto: `O Trello não entrega os arquivos enviados. Anexe à mão (${r.pendentes.length}):` }),
        criar('ul', { class: 'importar-pendentes' }, ...r.pendentes.map((p) => criar('li', { texto: `${p.card} — ${p.arquivo}` }))),
      );
    }
    resumoEl.replaceChildren(...linhas);
  }

  importarIr.addEventListener('click', async () => {
    const escolhido = arquivo.files[0];
    if (!escolhido) { resumoEl.textContent = 'Escolha o arquivo JSON exportado do Trello.'; return; }
    importarIr.disabled = true;
    resumoEl.textContent = 'Importando…';
    try {
      let json;
      try { json = JSON.parse(await escolhido.text()); } catch { json = null; }
      mostrarResumo(await importarDoTrello(json, { estado, store }));
    } catch (err) {
      resumoEl.textContent = err.message || 'Não foi possível importar.';
    } finally {
      importarIr.disabled = false;
    }
  });

  baixar.addEventListener('click', async () => {
    baixar.disabled = true;
    try {
      await estado.carregar();
      const url = URL.createObjectURL(new Blob([gerarBackup(estado.dados)], { type: 'application/json' }));
      const link = criar('a', { href: url, download: `agenda-estudos-${isoDe(new Date())}.json` });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      resumoBackup.textContent = '';
    } catch (err) {
      resumoBackup.textContent = err.message || 'Não foi possível gerar o backup.';
    } finally {
      baixar.disabled = false;
    }
  });

  function mostrarRestauracao({ inseridos }) {
    const nomes = { categories: ['categoria', 'categorias'], lists: ['lista', 'listas'], cards: ['card', 'cards'], card_categories: ['vínculo', 'vínculos'],
      items: ['item', 'itens'], attachments: ['anexo', 'anexos'], blocks: ['bloco', 'blocos'],
      occurrences: ['ocorrência', 'ocorrências'], modelos: ['modelo de semana', 'modelos de semana'], modelos_flash: ['modelo de grupo', 'modelos de grupo'],
      baralhos: ['baralho', 'baralhos'], flashcards: ['flashcard', 'flashcards'], flash_lados: ['lado de flashcard', 'lados de flashcard'],
      flash_dias: ['dia de flashcards', 'dias de flashcards'],
      settings: ['ajuste', 'ajustes'] };
    const partes = TABELAS.filter((t) => inseridos[t]).map((t) => plural(inseridos[t], ...nomes[t]));
    resumoBackup.textContent = partes.length ? `Restaurado: ${partes.join(', ')}.` : 'Nada a restaurar: tudo o que está no arquivo já existe no app.';
  }

  restaurarIr.addEventListener('click', async () => {
    const escolhido = arquivoBackup.files[0];
    if (!escolhido) { resumoBackup.textContent = 'Escolha o arquivo de backup.'; return; }
    restaurarIr.disabled = true;
    resumoBackup.textContent = 'Restaurando…';
    try {
      mostrarRestauracao(await restaurarBackup(await escolhido.text(), { estado, store }));
    } catch (err) {
      const recusa = [NAO_E_BACKUP, NAO_SOMA].includes(err.message) || err.message.startsWith('Este backup é de uma versão');
      resumoBackup.textContent = recusa ? err.message
        : `Não foi possível restaurar tudo: ${err.message || 'erro desconhecido'}. Restaurar de novo nesta conta é seguro: só acrescenta o que está faltando.`;
      if (!recusa) await estado.carregar().catch(() => {});
    } finally {
      restaurarIr.disabled = false;
    }
  });

  function desenhar() {
    desenharAjustes();
  }

  registrarTela('ajustes', { mostrar: () => { desenhar(); mostrarAba(abaAtual); } });
  // Um único ouvinte; só redesenha com a tela à vista (aoMudar não tem como remover).
  estado.aoMudar(() => { if (!secao.hidden) desenhar(); });
}
