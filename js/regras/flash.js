// Flashcards: agendamento de 2 botões (Errei/Acertei), fila da sessão com limites do dia, "para hoje",
// lacunas e resposta digitada. Regra pura: usada pelas telas e pela função "lembretes".
import { baralhosDentro, grupoQueDefineLimites, grupoDoCard, cardsDentro, grupoQueDefineLimitesDoCard } from './baralhos.js';
import { somaDias, inicioDaSemana } from './datas.js';
import { semMarcacao } from './marcacao.js';

export function ladosDoTipo(tipo) {
  return tipo === 'invertido' ? ['frente', 'verso'] : ['frente'];
}

// Uma resposta num lado. `eraNovo` = primeira resposta da vida do lado; `primeiraDoDia` = primeira resposta de hoje.
export function responder(lado, acertou, { hoje, fator }) {
  const eraNovo = !lado.introduzido_em;
  const primeiraDoDia = !(lado.introduzido_em === hoje || lado.revisado_em === hoje);
  const marca = eraNovo ? { introduzido_em: hoje } : primeiraDoDia ? { revisado_em: hoje } : {};
  if (!acertou) return { patch: { intervalo: 0, vence: hoje, errado_em: hoje, ...marca }, primeiraDoDia, eraNovo };
  const recomeca = eraNovo || lado.errado_em === hoje;
  const intervalo = recomeca ? 1 : Math.max((lado.intervalo || 0) + 1, Math.round((lado.intervalo || 0) * fator));
  return { patch: { intervalo, vence: somaDias(hoje, intervalo), ...marca }, primeiraDoDia, eraNovo };
}

export function limitesDe(flashcard, { baralhos, ajustes, cards = [] }) {
  if (flashcard.baralho_id) {
    const b = baralhos.find((x) => x.id === flashcard.baralho_id) || {};
    // Grupo com limites próprios sobrepõe novos e revisões (o fator é sempre do baralho).
    const g = grupoQueDefineLimites(baralhos, flashcard.baralho_id) || b;
    return { novos: g.novos_dia ?? 20, revisoes: g.revisoes_dia ?? 200, fator: Number(b.fator ?? 2.5) };
  }
  // Card dentro de um grupo com limites: o grupo manda nos novos e revisões (o fator continua o dos cards).
  const g = grupoQueDefineLimitesDoCard(baralhos, cards.find((c) => c.id === flashcard.card_id));
  return { novos: g ? g.novos_dia ?? 20 : ajustes.flash_card_novos_dia, revisoes: g ? g.revisoes_dia ?? 200 : ajustes.flash_card_revisoes_dia, fator: Number(ajustes.flash_card_fator) };
}

const porCriacao = (a, b) => String(a.flashcard.criado_em || '').localeCompare(String(b.flashcard.criado_em || ''));

// Fila de uma sessão (um baralho ou um card): vencidos (mais antigos primeiro) até o que sobra do limite de revisões,
// novos (por criação) até o que sobra do limite de novos, e por último os errados de hoje (não gastam limite).
export function filaDaSessao({ flashcards, lados, hoje, limites }) {
  const daqui = new Set(flashcards.map((f) => f.id));
  const meus = lados.filter((l) => daqui.has(l.flashcard_id));
  const novosHoje = meus.filter((l) => l.introduzido_em === hoje).length;
  const revisadosHoje = meus.filter((l) => l.revisado_em === hoje && l.introduzido_em !== hoje).length;
  const revisoes = []; const novos = []; const errados = [];
  for (const flashcard of flashcards) {
    for (const nome of ladosDoTipo(flashcard.tipo)) {
      const l = meus.find((x) => x.flashcard_id === flashcard.id && x.lado === nome);
      const item = { flashcard, lado: nome, registro: l || null };
      if (!l || (!l.vence && !l.introduzido_em)) novos.push(item);
      else if (l.vence && l.vence <= hoje) (l.errado_em === hoje ? errados : revisoes).push(item);
    }
  }
  revisoes.sort((a, b) => a.registro.vence.localeCompare(b.registro.vence) || porCriacao(a, b));
  novos.sort(porCriacao);
  return [
    ...revisoes.slice(0, Math.max(0, limites.revisoes - revisadosHoje)),
    ...novos.slice(0, Math.max(0, limites.novos - novosHoje)),
    ...errados,
  ];
}

// O que uma sessão serviria agora, por baralho e por card, e o total (contador do menu e aviso).
export function paraHoje({ baralhos = [], cards = [], flashcards = [], flash_lados: lados = [] }, hoje, ajustes) {
  const grupos = new Map();
  // Card arquivado sai da conta (seus flashcards continuam lá se ele voltar).
  const arquivados = new Set(cards.filter((c) => c.archived).map((c) => c.id));
  for (const f of flashcards) {
    if (f.card_id && arquivados.has(f.card_id)) continue;
    const chave = f.baralho_id ? `b:${f.baralho_id}` : `c:${f.card_id}`;
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(f);
  }
  const porBaralho = new Map(); const porCard = new Map();
  let total = 0;
  for (const [chave, lista] of grupos) {
    const fila = filaDaSessao({ flashcards: lista, lados, hoje, limites: limitesDe(lista[0], { baralhos, ajustes, cards }) });
    const novos = fila.filter((x) => !x.registro || (!x.registro.vence && !x.registro.introduzido_em)).length;
    const contagem = { novos, revisar: fila.length - novos };
    (chave.startsWith('b:') ? porBaralho : porCard).set(chave.slice(2), contagem);
    total += fila.length;
  }
  return { total, porBaralho, porCard };
}

const LACUNA = /\{\{(.*?)\}\}/g;

export function pergunta(flashcard, lado) {
  if (flashcard.tipo === 'invertido' && lado === 'verso') return flashcard.verso;
  if (flashcard.tipo === 'lacuna') return flashcard.frente.replace(LACUNA, '[...]');
  return flashcard.frente;
}

export function resposta(flashcard, lado) {
  if (flashcard.tipo === 'invertido' && lado === 'verso') return { texto: flashcard.frente };
  if (flashcard.tipo === 'lacuna') return { texto: flashcard.frente.replace(LACUNA, '==$1=='), observacao: flashcard.verso };
  if (flashcard.tipo === 'digitar' && (flashcard.alternativas || []).some((t) => String(t).trim())) return { texto: respostasDoDigitar(flashcard).join(' · ') };
  return { texto: flashcard.verso };
}

// "Digitar" com várias respostas: a 1ª fica no verso; as outras, em `alternativas`. Todas obrigatórias, na ordem.
// `antes` (na mesma ordem): o texto que já aparece escrito antes de cada uma; não é digitado nem conferido.
export const MAX_RESPOSTAS = 6;
export function camposDoDigitar(flashcard) {
  return [flashcard.verso, ...(flashcard.alternativas || [])]
    .map((t, i) => ({ antes: String(flashcard.antes?.[i] ?? '').trim(), certa: semMarcacao(String(t || ''), { escapes: false }).trim() }))
    .filter((c) => c.certa);
}
export const respostasDoDigitar = (flashcard) => camposDoDigitar(flashcard).map((c) => c.certa);
export function confereDigitados(digitados, flashcard) {
  const certas = camposDoDigitar(flashcard);
  const itens = certas.map((c, i) => ({ ...confereDigitado(digitados[i] ?? '', { verso: c.certa }), antes: c.antes }));
  const acertos = itens.filter((i) => i.acertou).length;
  return { acertou: acertos === certas.length, acertos, total: certas.length, itens };
}

// "Digitar": acerto só se for idêntico (acentos e maiúsculas contam; só os espaços das pontas são ignorados).
export function confereDigitado(digitado, flashcard) {
  // Formatação só sai quando está "fechada" (**x**, *x*, ==x==); asterisco solto (2*3*4) fica.
  const certa = semMarcacao(flashcard.verso, { escapes: false }).trim();
  const d = String(digitado).trim();
  let ini = 0;
  while (ini < d.length && ini < certa.length && d[ini] === certa[ini]) ini += 1;
  let fim = 0;
  while (fim < d.length - ini && fim < certa.length - ini && d[d.length - 1 - fim] === certa[certa.length - 1 - fim]) fim += 1;
  const trechos = [
    { texto: d.slice(0, ini), igual: true },
    { texto: d.slice(ini, d.length - fim), igual: false },
    { texto: d.slice(d.length - fim), igual: true },
  ];
  return { acertou: d === certa, certa, digitado: d, trechos: d === certa ? [{ texto: d, igual: true }] : trechos };
}

// A dica é escrita para a pergunta da frente: no cartão ao contrário (verso → frente) ela não aparece.
export function dicaDoLado(flashcard, lado) {
  return lado === 'frente' ? String(flashcard?.dica ?? '').trim() : '';
}

export function validarFlashcard({ tipo, frente, verso, alternativas = [], antes = [], certas = [] }) {
  const f = String(frente || ''); const v = String(verso || '');
  if (!f.trim()) return 'Escreva a frente.';
  if (f.length > 2000 || v.length > 2000) return 'Use até 2000 letras em cada lado.';
  if (tipo === 'lacuna') {
    const abertas = (f.match(/\{\{/g) || []).length;
    const fechadas = [...f.matchAll(LACUNA)];
    if (!abertas) return 'Marque pelo menos uma lacuna com {{ }}.';
    if (fechadas.length !== abertas || fechadas.some((m) => !m[1].trim())) return 'Há uma lacuna sem fechar ou vazia.';
    return null;
  }
  if (tipo === 'alternativas') return validarAlternativas(v, certas, alternativas);
  if (!v.trim()) return tipo === 'digitar' ? 'Escreva a resposta exata.' : 'Escreva o verso.';
  if (tipo === 'digitar' && /\n/.test(v.trim())) return 'A resposta exata precisa ser de uma linha só.';
  if (tipo === 'digitar') {
    const extras = (alternativas || []).map((t) => String(t).trim()).filter(Boolean);
    if (extras.length + 1 > MAX_RESPOSTAS) return `Use até ${MAX_RESPOSTAS} respostas.`;
    if (extras.some((t) => /\n/.test(t))) return 'Cada resposta precisa ser de uma linha só.';
    if (extras.some((t) => t.length > 300)) return 'Use até 300 letras em cada resposta.';
    const semResposta = antes.find((t, i) => i && t.trim() && !String(alternativas[i - 1] ?? '').trim());
    if (semResposta) return `Escreva a resposta de "${semResposta.trim()}".`;
    if (antes.some((t) => t.trim().length > 300)) return 'Use até 300 letras no texto antes de cada resposta.';
  }
  return null;
}

export function textoDoAvisoFlash(n) {
  return `Você tem ${n} ${n === 1 ? 'flashcard' : 'flashcards'} para hoje.`;
}

const inicioDoGrao = (iso, grao, de) => {
  if (grao === 'dia') return iso;
  const ini = grao === 'mes' ? `${iso.slice(0, 7)}-01` : inicioDaSemana(iso);
  return ini < de ? de : ini;
};

// Cartões revisados (e acertos de primeira) por dia/semana/mês, a partir do resumo diário.
export function serieFlash(dias, de, ate, grao) {
  const barras = []; const indice = new Map();
  for (let d = de; d <= ate; d = somaDias(d, 1)) {
    const ini = inicioDoGrao(d, grao, de);
    if (!indice.has(ini)) { indice.set(ini, barras.length); barras.push({ inicio: ini, revisados: 0, acertos: 0 }); }
  }
  for (const x of dias) {
    if (x.data < de || x.data > ate) continue;
    const b = barras[indice.get(inicioDoGrao(x.data, grao, de))];
    b.revisados += x.revisados; b.acertos += x.acertos;
  }
  return barras;
}

export function acertoDoPeriodo(dias, de, ate) {
  const doPeriodo = dias.filter((x) => x.data >= de && x.data <= ate);
  const revisados = doPeriodo.reduce((s, x) => s + x.revisados, 0);
  return revisados ? Math.round((doPeriodo.reduce((s, x) => s + x.acertos, 0) * 100) / revisados) : null;
}

// Estudar um grupo: a sessão de cada baralho de dentro (com os limites dele), revisões de todos antes dos novos,
// e os errados de hoje no fim. Baralhos na ordem alfabética.
export function filaDoGrupo({ baralhos = [], cards = [], flashcards = [], flash_lados: lados = [] }, grupoId, hoje, ajustes) {
  const ids = new Set(baralhosDentro(baralhos, grupoId));
  // Baralhos e cards de dentro (em qualquer nível), em ordem alfabética.
  const unidades = [
    ...baralhos.filter((b) => ids.has(b.id)).map((b) => ({ nome: b.nome, lista: flashcards.filter((f) => f.baralho_id === b.id) })),
    ...cardsDentro(baralhos, cards.filter((c) => !c.archived), grupoId).map((c) => ({ nome: String(c.title || ''), lista: flashcards.filter((f) => f.card_id === c.id) })),
  ].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const revisoes = []; const novos = []; const errados = [];
  for (const { lista } of unidades) {
    if (!lista.length) continue;
    for (const item of filaDaSessao({ flashcards: lista, lados, hoje, limites: limitesDe(lista[0], { baralhos, ajustes, cards }) })) {
      const r = item.registro;
      if (!r || (!r.vence && !r.introduzido_em)) novos.push(item);
      else if (r.errado_em === hoje) errados.push(item);
      else revisoes.push(item);
    }
  }
  return [...revisoes, ...novos, ...errados];
}

// Seção "Flashcards dos cards" da tela Flashcards: todos os cards (não arquivados) que têm flashcard, em ordem alfabética
// (sem diferença de acento e maiúscula), para achar qualquer um e revisar à mão, tenha ou não algo para estudar hoje.
// Com `grupoId`: só os cards daquele grupo (null = os soltos).
export function cardsComFlash({ cards = [], flashcards = [], baralhos = [] }, opcoes = {}) {
  const comFlash = new Set(flashcards.filter((f) => f.card_id).map((f) => f.card_id));
  return cards.filter((c) => !c.archived && comFlash.has(c.id) && (!('grupoId' in opcoes) || grupoDoCard(baralhos, c) === opcoes.grupoId))
    .sort((a, b) => String(a.title).localeCompare(String(b.title), 'pt-BR', { sensitivity: 'base' }));
}

// "Escolher alternativa": a certa fica no verso (se houver mais de uma, as outras em `certas`); as erradas, em `alternativas`.
// De 2 a 6 no total, sem repetir.
const MAX_ALTERNATIVAS = 6;
const chaveAlt = (t) => String(t).trim().toLocaleLowerCase('pt-BR');
const preenchidas = (textos) => (textos || []).map((t) => String(t).trim()).filter(Boolean);
function validarAlternativas(certa, outrasCertas, alternativas) {
  if (!certa.trim()) return 'Escreva a alternativa certa.';
  const erradas = preenchidas(alternativas);
  if (!erradas.length) return 'Escreva pelo menos uma alternativa errada.';
  const todas = [certa.trim(), ...preenchidas(outrasCertas), ...erradas];
  if (todas.length > MAX_ALTERNATIVAS) return `Use até ${MAX_ALTERNATIVAS} alternativas.`;
  if (todas.some((t) => t.length > 300)) return 'Use até 300 letras em cada alternativa.';
  if (new Set(todas.map(chaveAlt)).size !== todas.length) return 'Há alternativas repetidas.';
  return null;
}

// As certas, na ordem em que foram escritas.
export const certasDe = (flashcard) => preenchidas([flashcard.verso, ...(flashcard.certas || [])]);

// Alternativas na ordem do estudo: sorteada a cada vez (Fisher–Yates), com as certas marcadas.
export function opcoesDeAlternativas(flashcard, aleatorio = Math.random) {
  const opcoes = [...certasDe(flashcard).map((texto) => ({ texto, certa: true })),
    ...preenchidas(flashcard.alternativas).map((texto) => ({ texto, certa: false }))];
  for (let i = opcoes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(aleatorio() * (i + 1));
    [opcoes[i], opcoes[j]] = [opcoes[j], opcoes[i]];
  }
  return opcoes;
}

// Com mais de uma certa: só é acerto com todas as certas marcadas e nenhuma errada. `marcadas`: posições (Set) em `opcoes`.
export function confereMarcadas(opcoes, marcadas) {
  const total = opcoes.filter((o) => o.certa).length;
  const acertos = opcoes.filter((o, i) => o.certa && marcadas.has(i)).length;
  return { acertou: acertos === total && marcadas.size === total, acertos, total };
}

// Baralhos e grupos podem ter o mesmo nome em grupos diferentes (Espanhol › Verbos e Inglês › Verbos);
// só não pode repetir dentro do mesmo grupo (ou entre os soltos), sem diferença de maiúscula e espaço.
export function nomeRepetidoNoGrupo(baralhos, nome, paiId, ignorarId = null) {
  const chave = String(nome).trim().toLowerCase();
  return baralhos.some((b) => b.id !== ignorarId && (b.pai_id || null) === (paiId || null) && b.nome.trim().toLowerCase() === chave);
}
