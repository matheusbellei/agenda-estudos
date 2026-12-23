// Cópia de trabalho do card aberto: tudo o que se edita na tela do card muda só aqui até tocar em Salvar.
// Tem a mesma forma do `estado` (dados, criar, alterar, excluir, definirCategorias), então as funções da tela
// e do quadro (moverCard, cardsDaLista...) funcionam sobre ela sem saber. `salvar` grava a diferença de uma vez.
const PERTENCE = {
  cards: (l, id) => l.id === id,
  items: (l, id) => l.card_id === id,
  attachments: (l, id) => l.card_id === id,
  card_categories: (l, id) => l.card_id === id,
};
const PADROES = {
  items: () => ({ group_name: '', done: false, done_at: null, notes: '' }),
  attachments: () => ({ item_id: null, path: null, url: null }),
};

export function criarRascunho(real, cardId) {
  const local = {};
  for (const t of Object.keys(PERTENCE)) local[t] = real.dados[t].filter((l) => PERTENCE[t](l, cardId)).map((l) => ({ ...l }));
  const tocados = new Map();     // 'tabela:id' -> campos que o usuário mudou
  const novas = new Set();       // 'tabela:id' ainda não gravadas
  const removidas = new Map();   // 'tabela:id' -> linha que existe no banco e foi tirada
  const arquivos = new Map();    // caminho -> File ainda não enviado
  let categoriasMudaram = false;
  let sujo = false;
  let ouvinte = () => {};
  const avisar = () => { sujo = true; ouvinte(); };
  const k = (t, id) => `${t}:${id}`;

  // Linhas deste card vêm da cópia; o resto (listas, outros cards...) é o estado de verdade.
  const dados = {};
  for (const t of Object.keys(real.dados)) {
    Object.defineProperty(dados, t, {
      enumerable: true,
      get: () => (PERTENCE[t] ? [...real.dados[t].filter((l) => !PERTENCE[t](l, cardId)), ...local[t]] : real.dados[t]),
    });
  }

  const marcar = (t, id, campos) => {
    const s = tocados.get(k(t, id)) || new Set();
    Object.keys(campos).forEach((c) => s.add(c));
    tocados.set(k(t, id), s);
  };
  const soTocados = (t, linha) => {
    const s = tocados.get(k(t, linha.id));
    return s ? Object.fromEntries([...s].filter((c) => c in linha).map((c) => [c, linha[c]])) : {};
  };

  const api = {
    dados,
    arquivos,
    aoMudar(cb) { ouvinte = cb; },
    get sujo() { return sujo; },
    marcarSujo() { sujo = true; },
    ajustes: () => real.ajustes(),
    async criar(tabela, linha) {
      const nova = { ...PADROES[tabela]?.(), ...linha, id: linha.id || crypto.randomUUID() };
      local[tabela].push(nova);
      novas.add(k(tabela, nova.id));
      avisar();
      return nova;
    },
    async alterar(tabela, id, patch) {
      const l = local[tabela].find((x) => x.id === id);
      if (!l) throw new Error('Este item não existe mais.');
      Object.assign(l, patch);
      marcar(tabela, id, patch);
      avisar();
      return l;
    },
    async excluir(tabela, id) {
      const l = local[tabela].find((x) => x.id === id);
      local[tabela] = local[tabela].filter((x) => x.id !== id);
      if (tabela === 'items') {
        for (const a of local.attachments.filter((x) => x.item_id === id)) api.descartarAnexo(a);
      }
      if (novas.has(k(tabela, id))) { novas.delete(k(tabela, id)); tocados.delete(k(tabela, id)); } else if (l) removidas.set(k(tabela, id), l);
      avisar();
    },
    descartarAnexo(a) {
      local.attachments = local.attachments.filter((x) => x.id !== a.id);
      if (novas.has(k('attachments', a.id))) { novas.delete(k('attachments', a.id)); if (a.path) arquivos.delete(a.path); } else removidas.set(k('attachments', a.id), a);
    },
    async definirCategorias(id, ids) {
      local.card_categories = [...new Set(ids)].map((c) => ({ card_id: id, category_id: c }));
      categoriasMudaram = true;
      avisar();
    },
    // Mudou no banco por outro caminho (arquivar, outro aparelho): os campos que o usuário não mexeu acompanham.
    sincronizar() {
      const r = real.dados.cards.find((c) => c.id === cardId);
      const c = local.cards[0];
      if (!r || !c) return;
      const meus = tocados.get(k('cards', cardId)) || new Set();
      for (const campo of Object.keys(r)) if (!meus.has(campo)) c[campo] = r[campo];
    },

    // Grava só a diferença. Se algo falhar, o que já foi gravado deixa de ser diferença: tentar de novo continua de onde parou.
    async salvar(store) {
      const card = local.cards[0];
      if (card) {
        const patch = soTocados('cards', card);
        if (Object.keys(patch).length) { await real.alterar('cards', cardId, patch); tocados.delete(k('cards', cardId)); }
      }
      if (categoriasMudaram) { await real.definirCategorias(cardId, local.card_categories.map((cc) => cc.category_id)); categoriasMudaram = false; }
      for (const it of [...local.items]) {
        const chave = k('items', it.id);
        if (novas.has(chave)) { await real.criar('items', { ...it }); novas.delete(chave); tocados.delete(chave); continue; }
        const patch = soTocados('items', it);
        if (Object.keys(patch).length) { await real.alterar('items', it.id, patch); tocados.delete(chave); }
      }
      for (const a of [...local.attachments]) {
        const chave = k('attachments', a.id);
        const enviar = async (caminho, gravar) => {
          const arquivo = arquivos.get(caminho);
          if (!arquivo) return gravar();
          await store.uploadFile(caminho, arquivo);
          try { await gravar(); } catch (err) { store.removeFile(caminho).catch(() => {}); throw err; }
          arquivos.delete(caminho);
        };
        if (novas.has(chave)) { await enviar(a.path, () => real.criar('attachments', { ...a })); novas.delete(chave); continue; }
        const patch = soTocados('attachments', a);
        if (Object.keys(patch).length) { await enviar(patch.path, () => real.alterar('attachments', a.id, patch)); tocados.delete(chave); }
      }
      for (const [chave, l] of [...removidas]) {
        if (!chave.startsWith('items:')) continue;
        if (real.dados.items.some((x) => x.id === l.id)) await real.excluir('items', l.id);
        removidas.delete(chave);
      }
      for (const [chave, a] of [...removidas]) {
        if (!chave.startsWith('attachments:')) continue;
        if (real.dados.attachments.some((x) => x.id === a.id)) await real.excluir('attachments', a.id);
        if (a.path) await store.removeFile(a.path).catch(() => {});
        removidas.delete(chave);
      }
      sujo = false;
    },
  };
  return api;
}
