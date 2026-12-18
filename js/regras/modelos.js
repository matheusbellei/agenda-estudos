// Modelos de semana: guardar os blocos de uma semana e recriá-los em outra, de hoje em diante.
// Não há mais repetição de blocos: para repetir uma semana ou um dia, aplica-se o modelo.
import { somaDias, diaDaSemana } from './datas.js';
import { blocosNoPeriodo } from './calendario.js';

const CAMPOS = (b) => ({
  start_min: b.start_min, end_min: b.end_min, kind: b.kind, title: b.title || '', category_id: b.category_id ?? null,
  card_id: b.card_id ?? null, item_id: b.item_id ?? null, lembrete_min: b.lembrete_min ?? null,
});

// Blocos da semana viram itens do modelo. Vínculos que só valem naquela semana (revisão, fixa de card) ficam de fora.
export function itensDoModelo({ blocks }, segunda, fim = somaDias(segunda, 6)) {
  return blocosNoPeriodo(blocks, segunda, fim).map((b) => ({ dia: diaDaSemana(b.date), ...CAMPOS(b) }));
}

// Um dia só: os itens saem com dia 1, para aplicar em qualquer data (a data entra como `segunda`).
export function itensDoDia(dados, dia) {
  return itensDoModelo(dados, dia, dia).map((i) => ({ ...i, dia: 1 }));
}

// O que sai e o que entra ao aplicar um modelo na semana de `segunda`. Os dias antes de hoje não mudam.
// Item de modelo antigo que vinha de um bloco que repetia (tem `commitment_id`) entra como bloco normal, igual aos outros.
export function planoDeAplicacao({ itens, dados, segunda, hoje, manterCumpridos, manterNaoFeitos, fim = somaDias(segunda, 6) }) {
  const domingo = fim;
  const contagem = { planejados: 0, cumpridos: 0, nao_feitos: 0 };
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
    const card = existe('cards', it.card_id) ? it.card_id : null;
    const item = card && dados.items.some((i) => i.id === it.item_id && i.card_id === card) ? it.item_id : null;
    criar.push({
      date, start_min: it.start_min, end_min: it.end_min, kind: card ? 'study' : 'commitment', title: it.title || '',
      category_id: existe('categories', it.category_id) ? it.category_id : null, card_id: card, item_id: item,
      lembrete_min: it.lembrete_min ?? null, status: 'planned',
    });
  }
  return { remover, criar, contagem };
}

const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);

export function textoDaContagem({ planejados, cumpridos, nao_feitos }) {
  const partes = [];
  if (planejados) partes.push(`${planejados} ${planejados === 1 ? 'planejado' : 'planejados'}`);
  if (cumpridos) partes.push(`${cumpridos} ${cumpridos === 1 ? 'cumprido' : 'cumpridos'}`);
  if (nao_feitos) partes.push(`${nao_feitos} ${nao_feitos === 1 ? 'não feito' : 'não feitos'}`);
  const total = planejados + cumpridos + nao_feitos;
  if (!total) return 'Nenhum bloco sai.';
  return `${total === 1 ? 'Sai' : 'Saem'} ${juntar(partes)}.`;
}

// "Limpar daqui para frente": a partir de `de`, nos dias da semana `dias` (1 = segunda … 7 = domingo), saem os blocos
// planejados. Com `manterMarcados`, blocos cumpridos, não feitos e compensados ficam. Os escondidos (dia excluído de
// uma repetição antiga) não entram na conta e ficam como estão.
export function planoDaquiParaFrente({ dados, de, dias, manterMarcados }) {
  const escolhido = (data) => data >= de && dias.includes(diaDaSemana(data));
  const removerBlocos = [];
  const contagem = { planejados: 0, marcados: 0 };
  for (const b of dados.blocks) {
    if (b.cancelled || !escolhido(b.date)) continue;
    const marcado = b.status !== 'planned';
    if (marcado && manterMarcados) continue;
    removerBlocos.push(b.id);
    contagem[marcado ? 'marcados' : 'planejados'] += 1;
  }
  return { removerBlocos, contagem };
}
