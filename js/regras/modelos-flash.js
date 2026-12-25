// Modelos de grupo de flashcards: guardar o esqueleto de um grupo (os subgrupos e baralhos escolhidos, com os ajustes
// e, se quiser, os flashcards) e criar um grupo novo a partir dele — ou duplicar um grupo direto, com a mesma escolha.
import { nomeRepetidoNoGrupo, cardsComFlash } from './flash.js';

// Como na lista de Flashcards: grupos antes dos baralhos, cada um em ordem alfabética.
const naOrdem = (a, b) => (Number(!!b.e_grupo) - Number(!!a.e_grupo)) || a.nome.localeCompare(b.nome, 'pt-BR');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// O que um baralho novo ganha no banco quando ninguém diz nada (e o card não tem ajustes de baralho).
const PADRAO_DE_BARALHO = { fator: 2.5, novos_dia: 20, revisoes_dia: 200 };
const LIMITE_DO_NOME = 60;
const chaveDoNome = (n) => String(n).trim().toLocaleLowerCase('pt-BR');

// O que tem dentro do grupo, na ordem da lista: [{ id, nome, grupo, filhos }]. Grupos vêm abertos em `filhos`.
// Com `cards` e `flashcards`, entram também os cards cujos flashcards foram colocados em cada grupo (como na lista:
// depois dos baralhos, sem os arquivados e só os que têm flashcards), com `card: true`. No Salvar e no Duplicar
// eles viram baralhos com o nome do card (pedido do Matheus, 20/12).
export function arvoreDoGrupo(baralhos, grupoId, { cards = [], flashcards = [] } = {}) {
  const vistos = new Set([grupoId]);
  const cardsDo = (pai) => cardsComFlash({ cards, flashcards, baralhos }, { grupoId: pai })
    .map((c) => ({ id: c.id, nome: String(c.title ?? '').trim() || 'Card', grupo: false, card: true, filhos: [] }));
  const montar = (pai) => [
    ...baralhos.filter((b) => b.pai_id === pai && !vistos.has(b.id)).sort(naOrdem).map((b) => {
      vistos.add(b.id);
      return { id: b.id, nome: b.nome, grupo: !!b.e_grupo, filhos: b.e_grupo ? montar(b.id) : [] };
    }),
    ...cardsDo(pai),
  ];
  return montar(grupoId);
}

// O nome do card como nome de baralho: até 60 letras e, se um vizinho que também vai já tiver esse nome, com número.
function nomeDeBaralho(nome, usados) {
  const base = nome.slice(0, LIMITE_DO_NOME).trim();
  let livre = base;
  for (let i = 2; usados.has(chaveDoNome(livre)); i += 1) livre = `${base.slice(0, LIMITE_DO_NOME - String(i).length - 1).trimEnd()} ${i}`;
  usados.add(chaveDoNome(livre));
  return livre;
}

// O nó e tudo o que tem dentro dele.
const idsDe = (no) => [no.id, ...no.filhos.flatMap(idsDe)];
const baralhosDe = (no) => (no.grupo ? no.filhos.flatMap(baralhosDe) : [no]);

// Começa com tudo marcado.
export function marcarTudo(arvore) {
  return new Set(arvore.flatMap(idsDe));
}

// 'tudo' | 'parte' | 'nada'. Um grupo com coisas dentro vale pelo que tem dentro; vazio, por ele mesmo.
export function estadoDoNo(no, marcados) {
  if (!no.filhos.length) return marcados.has(no.id) ? 'tudo' : 'nada';
  const estados = no.filhos.map((f) => estadoDoNo(f, marcados));
  if (estados.every((e) => e === 'tudo')) return 'tudo';
  if (estados.every((e) => e === 'nada')) return 'nada';
  return 'parte';
}

// Tocar na caixinha: com tudo marcado, desmarca o nó e o que tem dentro; pela metade ou nada, marca tudo.
export function alternar(no, marcados) {
  const novo = new Set(marcados);
  const marcar = estadoDoNo(no, marcados) !== 'tudo';
  for (const id of idsDe(no)) { if (marcar) novo.add(id); else novo.delete(id); }
  return novo;
}

// Os flashcards de um baralho da árvore — ou do card, quando o nó é um card.
const doNo = (no, flashcards) => flashcards.filter((f) => (no.card ? f.card_id : f.baralho_id) === no.id);

// Quantos flashcards vão junto (os dos baralhos e cards marcados).
export function flashcardsEscolhidos({ flashcards = [] }, arvore, marcados) {
  return arvore.flatMap(baralhosDe).filter((b) => marcados.has(b.id)).reduce((n, b) => n + doNo(b, flashcards).length, 0);
}

// Texto ao lado de cada linha: "2 baralhos", "1 de 2 baralhos" (só parte marcada), "3 flashcards" ou "vazio".
// Um card conta como baralho, porque vira um.
export function infoDoNo(no, marcados, flashcards = []) {
  if (!no.grupo) return plural(doNo(no, flashcards).length, 'flashcard', 'flashcards');
  const todos = baralhosDe(no);
  if (!todos.length) return 'vazio';
  const marcadosAqui = todos.filter((b) => marcados.has(b.id)).length;
  const total = plural(todos.length, 'baralho', 'baralhos');
  return estadoDoNo(no, marcados) === 'parte' ? `${marcadosAqui} de ${total}` : total;
}

// O conteúdo de um flashcard (nada do progresso), para o modelo e para a cópia. A dica, o texto antes das respostas e as
// outras certas só vão quando existem: sem eles, a gravação funciona mesmo num banco ainda sem essas colunas.
const conteudoDe = (f) => ({ tipo: f.tipo || 'basico', frente: f.frente, verso: f.verso ?? '', alternativas: [...(f.alternativas || [])],
  ...(f.dica ? { dica: f.dica } : {}), ...(f.antes?.length ? { antes: [...f.antes] } : {}), ...(f.certas?.length ? { certas: [...f.certas] } : {}) });

// O esqueleto do que está marcado, com os ajustes de cada grupo e baralho; com os flashcards se pedir. Card marcado vira baralho com o nome
// dele e os ajustes padrão; o card em si não muda.
export function montarEstrutura({ baralhos = [], cards = [], flashcards = [] }, grupoId, marcados, { comFlashcards = false } = {}) {
  const porId = new Map(baralhos.map((b) => [b.id, b]));
  const raiz = porId.get(grupoId) || {};
  const conteudo = (no) => doNo(no, flashcards)
    .sort((a, b) => String(a.criado_em || '').localeCompare(String(b.criado_em || '')))
    .map(conteudoDe);
  const montar = (nos) => {
    const vao = nos.filter((n) => estadoDoNo(n, marcados) !== 'nada');
    const usados = new Set(vao.filter((n) => !n.card).map((n) => chaveDoNome(n.nome)));
    return vao.map((n) => {
      const levar = comFlashcards ? { flashcards: conteudo(n) } : {};
      if (n.card) return { nome: nomeDeBaralho(n.nome, usados), grupo: false, ...PADRAO_DE_BARALHO, ...levar };
      const b = porId.get(n.id);
      if (n.grupo) {
        return { nome: b.nome, grupo: true, limites_do_grupo: !!b.limites_do_grupo, novos_dia: b.novos_dia, revisoes_dia: b.revisoes_dia, filhos: montar(n.filhos) };
      }
      return { nome: b.nome, grupo: false, fator: Number(b.fator), novos_dia: b.novos_dia, revisoes_dia: b.revisoes_dia, ...levar };
    });
  };
  return {
    limites_do_grupo: !!raiz.limites_do_grupo, novos_dia: raiz.novos_dia, revisoes_dia: raiz.revisoes_dia,
    filhos: montar(arvoreDoGrupo(baralhos, grupoId, { cards, flashcards })),
  };
}

// Quantos grupos, baralhos e flashcards há na estrutura (sem contar o grupo de cima).
export function contarEstrutura(estrutura) {
  const conta = { grupos: 0, baralhos: 0, flashcards: 0 };
  (function andar(nos) {
    for (const n of nos || []) {
      if (n.grupo) { conta.grupos += 1; andar(n.filhos); } else { conta.baralhos += 1; conta.flashcards += (n.flashcards || []).length; }
    }
  })(estrutura?.filhos);
  return conta;
}

// "11 grupos · 22 baralhos · com flashcards", para a lista de modelos.
export function descricaoDoModelo(modelo) {
  const { grupos, baralhos } = contarEstrutura(modelo?.estrutura);
  const partes = [grupos && plural(grupos, 'grupo', 'grupos'), baralhos && plural(baralhos, 'baralho', 'baralhos')].filter(Boolean);
  if (!partes.length) return 'vazio';
  return [...partes, ...(modelo.com_flashcards ? ['com flashcards'] : [])].join(' · ');
}

// As linhas para criar o grupo novo: por nível (cada nível só depois do de cima, pois o banco confere que o grupo
// de cima já existe), com ids novos de `novoId()`; e os flashcards apontando para os baralhos novos.
// Aguenta estrutura incompleta (vinda do banco): o que faltar fica com o padrão.
export function planoDeCriacao(estrutura, { nome, paiId = null }, novoId) {
  const grupo = (id, n, pai) => ({ id, nome: n.nome ?? nome, e_grupo: true, pai_id: pai, limites_do_grupo: !!n.limites_do_grupo, novos_dia: n.novos_dia ?? 20, revisoes_dia: n.revisoes_dia ?? 200 });
  const raizId = novoId();
  const niveis = [[{ ...grupo(raizId, estrutura || {}, paiId), nome }]];
  const flashcards = [];
  (function andar(nos, pai, nivel) {
    for (const n of nos || []) {
      const id = novoId();
      (niveis[nivel] ||= []).push(n.grupo ? grupo(id, n, pai)
        : { id, nome: n.nome, e_grupo: false, pai_id: pai, fator: n.fator ?? 2.5, novos_dia: n.novos_dia ?? 20, revisoes_dia: n.revisoes_dia ?? 200 });
      if (n.grupo) andar(n.filhos, id, nivel + 1);
      else {
        for (const f of n.flashcards || []) flashcards.push({ baralho_id: id, card_id: null, ...conteudoDe(f) });
      }
    }
  })(estrutura?.filhos, raizId, 1);
  return { raizId, niveis, flashcards };
}

// Um nome que ainda não existe naquele grupo: o próprio, ou com número ("Espanhol 2").
export function nomeLivre(baralhos, base, paiId) {
  if (!nomeRepetidoNoGrupo(baralhos, base, paiId)) return base;
  for (let i = 2; ; i += 1) {
    const nome = `${base} ${i}`;
    if (!nomeRepetidoNoGrupo(baralhos, nome, paiId)) return nome;
  }
}
