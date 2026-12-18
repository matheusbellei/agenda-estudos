import test from 'node:test';
import assert from 'node:assert/strict';
import { itensDoModelo, itensDoDia, planoDeAplicacao, textoDaContagem, planoDaquiParaFrente } from '../../js/regras/modelos.js';

const SEG = '2026-11-16';
const PROX = '2026-11-23';
let n = 0;
const b = (date, start_min, extra = {}) => ({ id: `b${n += 1}`, date, start_min, end_min: start_min + 60, kind: 'study', title: 'Estudo', status: 'planned',
  cancelled: false, category_id: 'E', card_id: 'K', item_id: 'i1', commitment_id: null, fixed_date: null, revisao_id: null, lembrete_min: null, ...extra });
const dados = (blocks, extra = {}) => ({ blocks, cards: [{ id: 'K' }], items: [{ id: 'i1', card_id: 'K' }], categories: [{ id: 'E' }, { id: 'W' }], ...extra });

test('itensDoModelo: todos os blocos da semana, sem vínculos de revisão e de fixa de card; o que veio de uma repetição antiga entra como os outros', () => {
  const blocks = [b('2026-11-16', 480), b('2026-11-18', 1200, { status: 'done', fixed_date: '2026-11-18', revisao_id: 'r1' }), b('2026-11-17', 600, { cancelled: true }),
    b('2026-11-25', 480), b('2026-11-17', 540, { commitment_id: 'F', kind: 'commitment', card_id: null, item_id: null, category_id: 'W', title: 'Trabalho' })];
  const itens = itensDoModelo({ blocks }, SEG);
  assert.deepEqual(itens.map((i) => [i.dia, i.start_min]), [[1, 480], [2, 540], [3, 1200]]);
  assert.deepEqual(itens[2], { dia: 3, start_min: 1200, end_min: 1260, kind: 'study', title: 'Estudo', category_id: 'E', card_id: 'K', item_id: 'i1', lembrete_min: null });
  assert.ok(itens.every((i) => !('commitment_id' in i)));
});

test('itensDoDia: só os blocos daquele dia, com dia 1 (aplica em qualquer data)', () => {
  const blocks = [
    { id: 'a', date: '2026-11-18', start_min: 540, end_min: 600, kind: 'commitment', title: 'Aula', status: 'planned' },
    { id: 'b', date: '2026-11-19', start_min: 600, end_min: 660, kind: 'commitment', title: 'Outro', status: 'planned' },
  ];
  const itens = itensDoDia({ blocks }, '2026-11-18');
  assert.deepEqual(itens.map((i) => [i.title, i.dia]), [['Aula', 1]]);
  const plano = planoDeAplicacao({ itens, dados: { blocks, cards: [], items: [], categories: [] }, segunda: '2026-11-25', fim: '2026-11-25', hoje: '2026-11-20', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(plano.criar.map((x) => x.date), ['2026-11-25']);
  assert.deepEqual(plano.remover, []);
});

test('planoDeAplicacao: semana seguinte, caixas marcadas', () => {
  const blocks = [b(PROX, 480), b('2026-11-24', 600, { status: 'done' }), b('2026-11-25', 600, { status: 'missed' }), b('2026-11-26', 600, { cancelled: true })];
  const itens = [{ dia: 1, start_min: 420, end_min: 480, kind: 'study', title: 'Gramática', category_id: 'E', card_id: 'K', item_id: 'i1', lembrete_min: 10 }];
  const p = planoDeAplicacao({ itens, dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.remover, [blocks[0].id]);
  assert.deepEqual(p.contagem, { planejados: 1, cumpridos: 0, nao_feitos: 0 });
  assert.deepEqual(p.criar, [{ date: PROX, start_min: 420, end_min: 480, kind: 'study', title: 'Gramática', category_id: 'E', card_id: 'K', item_id: 'i1', lembrete_min: 10, status: 'planned' }]);
  const tudo = planoDeAplicacao({ itens, dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: false, manterNaoFeitos: false });
  assert.deepEqual(tudo.contagem, { planejados: 1, cumpridos: 1, nao_feitos: 1 });
  assert.equal(tudo.remover.length, 3);
});

test('planoDeAplicacao: semana atual numa quarta não mexe na segunda e na terça', () => {
  const blocks = [b('2026-11-16', 480), b('2026-11-17', 480), b('2026-11-18', 480), b('2026-11-20', 480)];
  const itens = [1, 2, 3, 5].map((dia) => ({ dia, start_min: 900, end_min: 960, kind: 'study', title: 'X', category_id: null, card_id: null, item_id: null, lembrete_min: null }));
  const p = planoDeAplicacao({ itens, dados: dados(blocks), segunda: SEG, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.remover, [blocks[2].id, blocks[3].id]);
  assert.deepEqual(p.criar.map((c) => c.date), ['2026-11-18', '2026-11-20']);
  assert.equal(p.criar[0].kind, 'commitment');
});

test('planoDeAplicacao: item de modelo antigo que repetia entra como bloco normal; referências sumidas viram null', () => {
  const itens = [
    { dia: 1, start_min: 540, end_min: 1080, kind: 'commitment', title: 'Trabalho', category_id: 'W', card_id: null, item_id: null, lembrete_min: 10, commitment_id: 'F' },
    { dia: 2, start_min: 480, end_min: 540, kind: 'study', title: 'Velho', category_id: 'X', card_id: 'SUMIU', item_id: 'i9', lembrete_min: null, commitment_id: null },
  ];
  const p = planoDeAplicacao({ itens, dados: dados([]), segunda: PROX, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.criar, [
    { date: PROX, start_min: 540, end_min: 1080, kind: 'commitment', title: 'Trabalho', category_id: 'W', card_id: null, item_id: null, lembrete_min: 10, status: 'planned' },
    { date: '2026-11-24', start_min: 480, end_min: 540, kind: 'commitment', title: 'Velho', category_id: null, card_id: null, item_id: null, lembrete_min: null, status: 'planned' },
  ]);
});

test('planoDeAplicacao sem itens serve para limpar: só sai o que é de hoje em diante e nada entra', () => {
  const blocks = [b('2026-11-17', 600), b('2026-11-18', 600), b('2026-11-19', 600, { status: 'done' }), b('2026-11-20', 600, { cancelled: true })];
  const dia = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: '2026-11-19', fim: '2026-11-19', hoje: '2026-11-18', manterCumpridos: false, manterNaoFeitos: true });
  assert.deepEqual(dia.criar, []);
  assert.equal(dia.remover.length, 1);
  const semana = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: SEG, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(semana.criar, []);
  assert.deepEqual(semana.contagem, { planejados: 1, cumpridos: 0, nao_feitos: 0 });
});

test('planoDeAplicacao: compensado fica junto com os não feitos (mantido com eles, contado com eles)', () => {
  const blocks = [{ ...b(PROX, 480), status: 'compensated' }];
  const fica = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: false, manterNaoFeitos: true });
  assert.deepEqual(fica.remover, []);
  const sai = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: false });
  assert.deepEqual(sai.contagem, { planejados: 0, cumpridos: 0, nao_feitos: 1 });
});

test('textoDaContagem', () => {
  assert.equal(textoDaContagem({ planejados: 6, cumpridos: 2, nao_feitos: 0 }), 'Saem 6 planejados e 2 cumpridos.');
  assert.equal(textoDaContagem({ planejados: 1, cumpridos: 1, nao_feitos: 1 }), 'Saem 1 planejado, 1 cumprido e 1 não feito.');
  assert.equal(textoDaContagem({ planejados: 0, cumpridos: 0, nao_feitos: 3 }), 'Saem 3 não feitos.');
  assert.equal(textoDaContagem({ planejados: 1, cumpridos: 0, nao_feitos: 0 }), 'Sai 1 planejado.');
  assert.equal(textoDaContagem({ planejados: 0, cumpridos: 0, nao_feitos: 0 }), 'Nenhum bloco sai.');
});

// ---- Limpar daqui para frente: dias da semana escolhidos, a partir de uma data ----

const DE = '2026-11-24'; // terça

test('planoDaquiParaFrente: tira os blocos dos dias escolhidos a partir da data; antes, outros dias e os escondidos ficam', () => {
  const blocks = [b('2026-11-23', 480), b(DE, 480), b('2026-11-25', 480), b('2026-12-01', 480), b('2026-12-03', 480, { status: 'done' }),
    b('2026-12-03', 600, { cancelled: true }), b('2026-12-01', 540, { commitment_id: 'antiga', status: 'missed' })];
  const p = planoDaquiParaFrente({ dados: { blocks }, de: DE, dias: [2, 4], manterMarcados: true });
  assert.deepEqual(Object.keys(p).sort(), ['contagem', 'removerBlocos']);
  assert.deepEqual(p.removerBlocos.sort(), [blocks[1].id, blocks[3].id].sort());
  assert.deepEqual(p.contagem, { planejados: 2, marcados: 0 });
  const sem = planoDaquiParaFrente({ dados: { blocks }, de: DE, dias: [2, 4], manterMarcados: false });
  assert.deepEqual(sem.removerBlocos.sort(), [blocks[1].id, blocks[3].id, blocks[4].id, blocks[6].id].sort());
  assert.deepEqual(sem.contagem, { planejados: 2, marcados: 2 });
});
