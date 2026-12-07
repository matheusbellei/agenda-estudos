// Filtro do Quadro por tags: uma caixinha por tag e por subtag.
// Marcar a tag marca as subtags dela; "unidades" são o que de fato se combina (tag inteira, ou subtag solta).
import { filhasDe, nomeCompleto } from './tags.js';

// Seleção depois de clicar na caixinha de `id`. Devolve um novo conjunto de ids.
export function alternarSelecao(categories, selecionados, id) {
  const sel = new Set(selecionados);
  const c = categories.find((x) => x.id === id);
  if (!c) return sel;
  const filhas = c.parent_id ? [] : filhasDe(categories, id);
  if (!c.parent_id && filhas.length) {
    const ligada = sel.has(id);
    for (const x of [c, ...filhas]) { if (ligada) sel.delete(x.id); else sel.add(x.id); }
    return sel;
  }
  if (sel.has(id)) sel.delete(id); else sel.add(id);
  if (c.parent_id) {
    const mae = categories.find((x) => x.id === c.parent_id);
    const irmas = filhasDe(categories, c.parent_id);
    if (mae && irmas.length && irmas.every((f) => sel.has(f.id))) sel.add(mae.id); else if (mae) sel.delete(mae.id);
  }
  return sel;
}

// 'on', 'parcial' ou 'off' para a caixinha de uma tag.
export function estadoDaCaixa(categories, selecionados, id) {
  if (selecionados.has(id)) return 'on';
  const filhas = filhasDe(categories, id);
  return filhas.some((f) => selecionados.has(f.id)) ? 'parcial' : 'off';
}

// Cada unidade é um conjunto de ids (a tag e suas subtags, ou só uma subtag) com o nome que aparece no chip.
export function unidadesDoFiltro(categories, selecionados) {
  const unidades = [];
  const ja = new Set();
  const maes = categories.filter((c) => !c.parent_id && !c.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  for (const m of maes) {
    const filhas = filhasDe(categories, m.id, { incluirArquivadas: true });
    if (selecionados.has(m.id)) {
      unidades.push({ id: m.id, nome: m.name, ids: new Set([m.id, ...filhas.map((f) => f.id)]), cor: m.color });
      ja.add(m.id); filhas.forEach((f) => ja.add(f.id));
    } else {
      for (const f of filhas.filter((x) => selecionados.has(x.id))) {
        unidades.push({ id: f.id, nome: nomeCompleto(categories, f), ids: new Set([f.id]), cor: f.color });
        ja.add(f.id);
      }
    }
  }
  return unidades;
}

// Sem unidades, todos os cards passam. "qualquer": basta uma unidade; "todas": o card precisa de todas.
export function cardPassa(unidades, idsDoCard, modo) {
  if (!unidades.length) return true;
  const tem = (u) => idsDoCard.some((i) => u.ids.has(i));
  return modo === 'todas' ? unidades.every(tem) : unidades.some(tem);
}

// Quantos cards (não arquivados, não fixas) têm cada tag; a tag conta também os cards das subtags dela, sem repetir.
export function contagemPorTag(categories, cards, cardCategories) {
  const vivos = new Set(cards.filter((c) => !c.archived && !c.is_fixed).map((c) => c.id));
  const porCard = new Map();
  for (const cc of cardCategories) {
    if (!vivos.has(cc.card_id)) continue;
    if (!porCard.has(cc.card_id)) porCard.set(cc.card_id, new Set());
    porCard.get(cc.card_id).add(cc.category_id);
  }
  const cont = new Map(categories.map((c) => [c.id, 0]));
  for (const ids of porCard.values()) {
    const contadas = new Set();
    for (const id of ids) {
      const c = categories.find((x) => x.id === id);
      if (!c) continue;
      for (const alvo of [id, c.parent_id].filter(Boolean)) {
        if (!contadas.has(alvo)) { contadas.add(alvo); cont.set(alvo, (cont.get(alvo) || 0) + 1); }
      }
    }
  }
  return cont;
}
