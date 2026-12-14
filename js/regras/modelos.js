// Modelos de semana: guardar os blocos de uma semana e recriá-los em outra, de hoje em diante.
import { somaDias, diaDaSemana } from './datas.js';
import { blocosDoPeriodo, ocorrenciasDeCompromissos } from './calendario.js';

const CAMPOS = (b) => ({
  start_min: b.start_min, end_min: b.end_min, kind: b.kind, title: b.title || '', category_id: b.category_id ?? null,
  card_id: b.card_id ?? null, item_id: b.item_id ?? null, lembrete_min: b.lembrete_min ?? null,
});

// Blocos da semana viram itens do modelo. Vínculos que só valem naquela semana (revisão, fixa de card) ficam de fora;
// as ocorrências dos compromissos fixos só entram se `comFixas`.
export function itensDoModelo({ blocks, commitments }, segunda, comFixas, fim = somaDias(segunda, 6)) {
  return blocosDoPeriodo(commitments, blocks, segunda, fim)
    .filter((b) => !b.cancelled && (comFixas || !b.commitment_id))
    .sort((a, b) => (a.date === b.date ? a.start_min - b.start_min : a.date.localeCompare(b.date)))
    .map((b) => ({ dia: diaDaSemana(b.date), ...CAMPOS(b), commitment_id: b.commitment_id ?? null }));
}

// Um dia só: os itens saem com dia 1, para aplicar em qualquer data (a data entra como `segunda`).
export function itensDoDia(dados, dia, comFixas) {
  return itensDoModelo(dados, dia, comFixas, dia).map((i) => ({ ...i, dia: 1 }));
}

const fixaVale = (commitment, data) => !!commitment && blocosDoPeriodo([commitment], [], data, data).length > 0;

// O que sai e o que entra ao aplicar um modelo na semana de `segunda`. Os dias antes de hoje não mudam.
// Com `limparFixas`, as ocorrências de compromissos fixos de hoje em diante também saem (viram um bloco cancelado que cobre a ocorrência).
export function planoDeAplicacao({ itens, dados, segunda, hoje, manterCumpridos, manterNaoFeitos, fim = somaDias(segunda, 6), limparFixas = false }) {
  const domingo = fim;
  const contagem = { planejados: 0, cumpridos: 0, nao_feitos: 0, fixas: 0 };
  const remover = [];
  for (const b of dados.blocks) {
    if (b.cancelled || b.date < segunda || b.date > domingo || b.date < hoje) continue;
    if (b.status === 'done' && manterCumpridos) continue;
    // Compensado anda junto com o não feito: é um bloco marcado que não foi cumprido ali.
    const naoFeito = b.status === 'missed' || b.status === 'compensated';
    if (naoFeito && manterNaoFeitos) continue;
    remover.push(b.id);
    contagem[b.status === 'done' ? 'cumpridos' : naoFeito ? 'nao_feitos' : 'planejados'] += 1;
  }
  const existe = (tabela, id) => id && dados[tabela].some((x) => x.id === id);
  const criar = [];
  for (const it of itens) {
    const date = somaDias(segunda, it.dia - 1);
    if (date < hoje) continue;
    if (it.commitment_id && fixaVale(dados.commitments.find((c) => c.id === it.commitment_id), date)) {
      // A fixa vale neste dia: não se duplica. Se uma limpeza a cancelou, o bloco cancelado sai e ela volta a aparecer.
      for (const b of dados.blocks) {
        if (b.cancelled && b.commitment_id === it.commitment_id && b.date === date && !remover.includes(b.id)) remover.push(b.id);
      }
      continue;
    }
    const card = existe('cards', it.card_id) ? it.card_id : null;
    const item = card && dados.items.some((i) => i.id === it.item_id && i.card_id === card) ? it.item_id : null;
    criar.push({
      date, start_min: it.start_min, end_min: it.end_min, kind: card ? 'study' : 'commitment', title: it.title || '',
      category_id: existe('categories', it.category_id) ? it.category_id : null, card_id: card, item_id: item,
      lembrete_min: it.lembrete_min ?? null, status: 'planned',
    });
  }
  if (limparFixas) {
    const de = segunda < hoje ? hoje : segunda;
    const cobertos = new Set(dados.blocks.filter((b) => b.commitment_id && b.date >= de && b.date <= domingo && !remover.includes(b.id))
      .map((b) => `${b.commitment_id}|${b.date}`));
    const guardados = new Set(dados.blocks.filter((b) => b.commitment_id && b.date >= de && b.date <= domingo).map((b) => `${b.commitment_id}|${b.date}`));
    for (const v of de > domingo ? [] : ocorrenciasDeCompromissos(dados.commitments, de, domingo)) {
      const chave = `${v.commitment_id}|${v.date}`;
      if (cobertos.has(chave)) continue;
      criar.push({
        commitment_id: v.commitment_id, date: v.date, start_min: v.start_min, end_min: v.end_min, kind: v.kind, card_id: v.card_id, baralho_id: v.baralho_id,
        title: v.title, category_id: v.category_id, lembrete_min: v.lembrete_min, status: 'planned', instead_note: '', cancelled: true,
      });
      if (!guardados.has(chave)) contagem.fixas += 1;
    }
  }
  return { remover, criar, contagem };
}

const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);

export function textoDaContagem({ planejados, cumpridos, nao_feitos, fixas = 0 }) {
  const partes = [];
  if (planejados) partes.push(`${planejados} ${planejados === 1 ? 'planejado' : 'planejados'}`);
  if (cumpridos) partes.push(`${cumpridos} ${cumpridos === 1 ? 'cumprido' : 'cumpridos'}`);
  if (nao_feitos) partes.push(`${nao_feitos} ${nao_feitos === 1 ? 'não feito' : 'não feitos'}`);
  if (fixas) partes.push(`${fixas} ${fixas === 1 ? 'fixa' : 'fixas'}`);
  const total = planejados + cumpridos + nao_feitos + fixas;
  if (!total) return 'Nenhum bloco sai.';
  return `${total === 1 ? 'Sai' : 'Saem'} ${juntar(partes)}.`;
}

// "Limpar daqui para frente": a partir de `de`, nos dias da semana `dias` (1 = segunda … 7 = domingo), saem os blocos planejados
// (avulsos e de fixas) e as fixas param de repetir nesses dias (ver "desfazer" abaixo).
// Com `manterMarcados`, blocos cumpridos, não feitos e compensados ficam (soltos da fixa que deixa de valer neles).
export function planoDaquiParaFrente({ dados, de, dias, manterMarcados }) {
  const escolhido = (data) => data >= de && dias.includes(diaDaSemana(data));
  const marcado = (b) => !b.cancelled && b.status !== 'planned';
  const compromissos = [];
  const nomes = [];
  const afetadas = new Set();
  for (const c of dados.commitments || []) {
    if (c.valid_to && c.valid_to < de) continue;
    const tirar = c.days.filter((d) => dias.includes(d));
    if (!tirar.length) continue;
    const restantes = c.days.filter((d) => !dias.includes(d));
    afetadas.add(c.id); nomes.push(c.title);
    if (c.valid_from >= de) {
      compromissos.push(restantes.length ? { tipo: 'dias', id: c.id, days: restantes } : { tipo: 'excluir', id: c.id });
      continue;
    }
    // Já começou: a regra deixa de existir. Os dias anteriores a `de` viram blocos comuns (sem "Repetir toda semana"):
    // os gravados são soltos da regra e os que só existiam pela regra são criados. Os outros dias, se houver, seguem numa regra nova.
    const vespera = somaDias(de, -1);
    const daRegra = dados.blocks.filter((b) => b.commitment_id === c.id);
    const comLinha = new Set(daRegra.filter((b) => b.date < de).map((b) => b.date));
    const materializar = ocorrenciasDeCompromissos([c], c.valid_from, c.valid_to && c.valid_to < vespera ? c.valid_to : vespera)
      .filter((o) => !comLinha.has(o.date))
      .map(({ virtual: _v, ...o }) => ({ ...o, commitment_id: null }));
    const soltarPassado = daRegra.filter((b) => b.date < de && !b.cancelled).map((b) => b.id);
    const repontar = restantes.length ? daRegra.filter((b) => b.date >= de && !dias.includes(diaDaSemana(b.date))).map((b) => b.id) : [];
    compromissos.push({ tipo: 'desfazer', id: c.id, nova: restantes.length ? { ...c, id: undefined, days: restantes, valid_from: de, valid_to: c.valid_to } : null,
      repontar, soltarPassado, materializar });
  }
  const removerBlocos = [];
  const soltar = [];
  const contagem = { planejados: 0, marcados: 0, compromissos: nomes };
  for (const b of dados.blocks) {
    if (!escolhido(b.date)) continue;
    if (marcado(b) && manterMarcados) {
      if (b.commitment_id && afetadas.has(b.commitment_id)) soltar.push(b.id);
      continue;
    }
    removerBlocos.push(b.id);
    if (!b.cancelled) contagem[marcado(b) ? 'marcados' : 'planejados'] += 1;
  }
  return { removerBlocos, soltar, compromissos, contagem };
}
