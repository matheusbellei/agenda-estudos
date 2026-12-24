// Grupos de baralhos: um grupo é um baralho com `e_grupo`; baralhos e grupos ficam dentro de um grupo por `pai_id`.
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');

// Pai que vale: só um grupo que existe (pai sumido ou que não é grupo = raiz).
function paiValido(baralhos, b) {
  const pai = b.pai_id && baralhos.find((x) => x.id === b.pai_id);
  return pai && pai.e_grupo && pai.id !== b.id ? pai.id : null;
}

// Em cada nível: grupos primeiro, depois baralhos, em ordem alfabética. Ciclo (não deveria existir) é cortado.
export function arvoreDeBaralhos(baralhos) {
  const filhosDe = (paiId, vistos) => baralhos
    .filter((b) => paiValido(baralhos, b) === paiId && !vistos.has(b.id))
    .sort((a, b) => (Number(b.e_grupo) - Number(a.e_grupo)) || porNome(a, b))
    .map((b) => {
      const v = new Set(vistos).add(b.id);
      return { baralho: b, filhos: b.e_grupo ? filhosDe(b.id, v) : [] };
    });
  const raiz = filhosDe(null, new Set());
  // Quem ficou preso num ciclo aparece na raiz.
  const achados = new Set();
  const marcar = (ns) => ns.forEach((n) => { achados.add(n.baralho.id); marcar(n.filhos); });
  marcar(raiz);
  const soltos = baralhos.filter((b) => !achados.has(b.id)).sort(porNome).map((b) => ({ baralho: b, filhos: [] }));
  return [...raiz, ...soltos];
}

// Tudo que está dentro do grupo, em qualquer nível (ids).
function dentro(baralhos, grupoId) {
  const saida = new Set();
  const fila = [grupoId];
  while (fila.length) {
    const atual = fila.shift();
    for (const b of baralhos) {
      if (paiValido(baralhos, b) === atual && !saida.has(b.id) && b.id !== grupoId) { saida.add(b.id); fila.push(b.id); }
    }
  }
  return saida;
}

// Só os baralhos (que têm flashcards) dentro do grupo, em qualquer nível.
export function baralhosDentro(baralhos, grupoId) {
  const ids = dentro(baralhos, grupoId);
  return baralhos.filter((b) => ids.has(b.id) && !b.e_grupo).map((b) => b.id);
}

// Grupos para onde o baralho/grupo `id` pode ir: nunca ele mesmo nem um que está dentro dele.
export function destinosPossiveis(baralhos, id) {
  const proibidos = dentro(baralhos, id).add(id);
  return baralhos.filter((b) => b.e_grupo && !proibidos.has(b.id)).sort(porNome);
}

export function contagemDoGrupo(baralhos, porBaralho, grupoId, { cards = [], porCard = new Map() } = {}) {
  const somar = (soma, c) => (c ? { novos: soma.novos + c.novos, revisar: soma.revisar + c.revisar } : soma);
  const daqui = baralhosDentro(baralhos, grupoId).reduce((soma, id) => somar(soma, porBaralho.get(id)), { novos: 0, revisar: 0 });
  return cardsDentro(baralhos, cards, grupoId).reduce((soma, c) => somar(soma, porCard.get(c.id)), daqui);
}

// ---- Card com flashcards dentro de um grupo (cards.flash_grupo_id) ----
// Grupo do card que vale: só um grupo que existe (apagado ou que não é grupo = solto).
export function grupoDoCard(baralhos, card) {
  const g = card?.flash_grupo_id && baralhos.find((b) => b.id === card.flash_grupo_id);
  return g && g.e_grupo ? g.id : null;
}

// Cards no grupo ou em qualquer grupo de dentro dele.
export function cardsDentro(baralhos, cards, grupoId) {
  const grupos = dentro(baralhos, grupoId).add(grupoId);
  return cards.filter((c) => { const g = grupoDoCard(baralhos, c); return g && grupos.has(g); });
}

// Limites do card de dentro de um grupo: o grupo mais de cima com limites, contando o próprio grupo do card.
export function grupoQueDefineLimitesDoCard(baralhos, card) {
  const gid = grupoDoCard(baralhos, card);
  if (!gid) return null;
  const g = baralhos.find((b) => b.id === gid);
  return grupoQueDefineLimites(baralhos, gid) || (g.limites_do_grupo ? g : null);
}

// Ao excluir um grupo, os cards dele sobem para o grupo de cima (ou ficam soltos).
export function cardsAoExcluirGrupo(baralhos, cards, grupoId) {
  const grupo = baralhos.find((b) => b.id === grupoId);
  const cima = grupo ? paiValido(baralhos, grupo) : null;
  return cards.filter((c) => c.flash_grupo_id === grupoId).map((c) => ({ id: c.id, flash_grupo_id: cima }));
}

// Ao excluir um grupo, os filhos diretos sobem para o grupo de cima dele (nada é apagado).
export function filhosAoExcluirGrupo(baralhos, grupoId) {
  const grupo = baralhos.find((b) => b.id === grupoId);
  const cima = grupo ? paiValido(baralhos, grupo) : null;
  // Nome só não repete dentro do mesmo grupo: quem sobe e encontra o mesmo nome lá em cima ganha "(nome do grupo apagado)".
  const chave = (n) => String(n).trim().toLowerCase();
  const usados = new Set(baralhos.filter((b) => b.id !== grupoId && paiValido(baralhos, b) === cima).map((b) => chave(b.nome)));
  return baralhos.filter((b) => paiValido(baralhos, b) === grupoId).sort(porNome).map((b) => {
    if (!usados.has(chave(b.nome))) { usados.add(chave(b.nome)); return { id: b.id, pai_id: cima }; }
    let nome = `${b.nome.trim()} (${grupo.nome.trim()})`;
    for (let n = 2; usados.has(chave(nome)); n += 1) nome = `${b.nome.trim()} (${grupo.nome.trim()} ${n})`;
    usados.add(chave(nome));
    return { id: b.id, pai_id: cima, nome };
  });
}

// Ordem de gravação na restauração do backup: o grupo antes do que está dentro dele (o banco exige o pai antes).
// `campos`: os vínculos que apontam para outra linha da mesma tabela.
export function paisPrimeiro(baralhos, ...campos) {
  if (!campos.length) campos = ['pai_id'];
  const ids = new Set(baralhos.map((b) => b.id));
  const saida = [];
  const feitos = new Set();
  let resto = [...baralhos];
  while (resto.length) {
    const prontos = resto.filter((b) => campos.every((c) => !b[c] || !ids.has(b[c]) || feitos.has(b[c])));
    if (!prontos.length) { saida.push(...resto); break; } // ciclo: grava o que sobrou como veio
    prontos.forEach((b) => { saida.push(b); feitos.add(b.id); });
    resto = resto.filter((b) => !feitos.has(b.id));
  }
  return saida;
}

// Grupo cujos limites (novos e revisões por dia) valem para o baralho: o mais de cima, entre os grupos acima dele
// que têm "limites para os baralhos de dentro" ligados. Sem nenhum: null (vale o limite do próprio baralho).
export function grupoQueDefineLimites(baralhos, baralhoId) {
  let atual = baralhos.find((b) => b.id === baralhoId);
  let achado = null;
  const vistos = new Set();
  while (atual && !vistos.has(atual.id)) {
    vistos.add(atual.id);
    const paiId = paiValido(baralhos, atual);
    atual = paiId ? baralhos.find((b) => b.id === paiId) : null;
    if (atual?.limites_do_grupo) achado = atual;
  }
  return achado;
}

// Excluir o grupo com tudo o que tem dentro: grupos e baralhos (com os flashcards deles), do mais fundo para cima,
// e o grupo por último. Os cards que estavam dentro não são apagados: os flashcards deles voltam a ficar soltos.
export function excluirGrupoComTudo(baralhos, cards, flashcards, grupoId) {
  const ids = dentro(baralhos, grupoId);
  const nivel = (id) => { let n = 0; let b = baralhos.find((x) => x.id === id); const vistos = new Set();
    while (b && b.id !== grupoId && !vistos.has(b.id)) { vistos.add(b.id); n += 1; b = baralhos.find((x) => x.id === b.pai_id); } return n; };
  const ordem = [...ids].sort((a, b) => nivel(b) - nivel(a));
  const decks = baralhos.filter((b) => ids.has(b.id) && !b.e_grupo).map((b) => b.id);
  const comDecks = new Set(decks);
  return {
    baralhos: [...ordem, grupoId],
    cards: cardsDentro(baralhos, cards, grupoId).map((c) => ({ id: c.id, flash_grupo_id: null })),
    nGrupos: ids.size - decks.length,
    nBaralhos: decks.length,
    nFlashcards: flashcards.filter((f) => comDecks.has(f.baralho_id)).length,
  };
}
