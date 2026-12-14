import test from 'node:test';
import assert from 'node:assert/strict';
import { itensDoModelo, planoDeAplicacao, textoDaContagem } from '../../js/regras/modelos.js';

const SEG = '2026-11-16';
const PROX = '2026-11-23';
let n = 0;
const b = (date, start_min, extra = {}) => ({ id: `b${n += 1}`, date, start_min, end_min: start_min + 60, kind: 'study', title: 'Estudo', status: 'planned',
  cancelled: false, category_id: 'E', card_id: 'K', item_id: 'i1', commitment_id: null, fixed_date: null, revisao_id: null, lembrete_min: null, ...extra });
const fixa = { id: 'F', title: 'Trabalho', days: [1, 2, 3, 4, 5], start_min: 540, end_min: 1080, valid_from: '2026-11-01', valid_to: null, category_id: 'W', card_id: null, lembrete_min: null };
const dados = (blocks, extra = {}) => ({ blocks, commitments: [fixa], cards: [{ id: 'K' }], items: [{ id: 'i1', card_id: 'K' }], categories: [{ id: 'E' }, { id: 'W' }], ...extra });

test('itensDoModelo: blocos da semana sem vínculos de revisão e de fixa de card; fixas só se pedido', () => {
  const blocks = [b('2026-11-16', 480), b('2026-11-18', 1200, { status: 'done', fixed_date: '2026-11-18', revisao_id: 'r1' }), b('2026-11-17', 600, { cancelled: true }),
    b('2026-11-25', 480), b('2026-11-17', 540, { commitment_id: 'F', kind: 'commitment', card_id: null, item_id: null, category_id: 'W', title: 'Trabalho' })];
  const sem = itensDoModelo({ blocks, commitments: [fixa] }, SEG, false);
  assert.deepEqual(sem.map((i) => [i.dia, i.start_min]), [[1, 480], [3, 1200]]);
  assert.deepEqual(sem[1], { dia: 3, start_min: 1200, end_min: 1260, kind: 'study', title: 'Estudo', category_id: 'E', card_id: 'K', item_id: 'i1', lembrete_min: null, commitment_id: null });
  const com = itensDoModelo({ blocks, commitments: [fixa] }, SEG, true);
  assert.equal(com.filter((i) => i.commitment_id === 'F').length, 5);
});

test('planoDeAplicacao: semana seguinte, caixas marcadas', () => {
  const blocks = [b(PROX, 480), b('2026-11-24', 600, { status: 'done' }), b('2026-11-25', 600, { status: 'missed' }), b('2026-11-26', 600, { cancelled: true })];
  const itens = [{ dia: 1, start_min: 420, end_min: 480, kind: 'study', title: 'Gramática', category_id: 'E', card_id: 'K', item_id: 'i1', lembrete_min: 10, commitment_id: null }];
  const p = planoDeAplicacao({ itens, dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.remover, [blocks[0].id]);
  assert.deepEqual(p.contagem, { planejados: 1, cumpridos: 0, nao_feitos: 0, fixas: 0 });
  assert.deepEqual(p.criar, [{ date: PROX, start_min: 420, end_min: 480, kind: 'study', title: 'Gramática', category_id: 'E', card_id: 'K', item_id: 'i1', lembrete_min: 10, status: 'planned' }]);
  const tudo = planoDeAplicacao({ itens, dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: false, manterNaoFeitos: false });
  assert.deepEqual(tudo.contagem, { planejados: 1, cumpridos: 1, nao_feitos: 1, fixas: 0 });
  assert.equal(tudo.remover.length, 3);
});

test('planoDeAplicacao: semana atual numa quarta não mexe na segunda e na terça', () => {
  const blocks = [b('2026-11-16', 480), b('2026-11-17', 480), b('2026-11-18', 480), b('2026-11-20', 480)];
  const itens = [1, 2, 3, 5].map((dia) => ({ dia, start_min: 900, end_min: 960, kind: 'study', title: 'X', category_id: null, card_id: null, item_id: null, lembrete_min: null, commitment_id: null }));
  const p = planoDeAplicacao({ itens, dados: dados(blocks), segunda: SEG, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.remover, [blocks[2].id, blocks[3].id]);
  assert.deepEqual(p.criar.map((c) => c.date), ['2026-11-18', '2026-11-20']);
  assert.equal(p.criar[0].kind, 'commitment');
});

test('planoDeAplicacao: fixa válida é pulada, fixa encerrada vira bloco, referências sumidas viram null', () => {
  const itens = [
    { dia: 1, start_min: 540, end_min: 1080, kind: 'commitment', title: 'Trabalho', category_id: 'W', card_id: null, item_id: null, lembrete_min: null, commitment_id: 'F' },
    { dia: 6, start_min: 540, end_min: 600, kind: 'commitment', title: 'Feira', category_id: 'W', card_id: null, item_id: null, lembrete_min: null, commitment_id: 'G' },
    { dia: 2, start_min: 480, end_min: 540, kind: 'study', title: 'Velho', category_id: 'X', card_id: 'SUMIU', item_id: 'i9', lembrete_min: null, commitment_id: null },
  ];
  const p = planoDeAplicacao({ itens, dados: dados([]), segunda: PROX, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.criar.map((c) => [c.date, c.title, c.category_id, c.card_id, c.item_id, c.kind]), [
    ['2026-11-28', 'Feira', 'W', null, null, 'commitment'],
    ['2026-11-24', 'Velho', null, null, null, 'commitment'],
  ]);
});

test('textoDaContagem', () => {
  assert.equal(textoDaContagem({ planejados: 6, cumpridos: 2, nao_feitos: 0 }), 'Saem 6 planejados e 2 cumpridos.');
  assert.equal(textoDaContagem({ planejados: 1, cumpridos: 1, nao_feitos: 1 }), 'Saem 1 planejado, 1 cumprido e 1 não feito.');
  assert.equal(textoDaContagem({ planejados: 0, cumpridos: 0, nao_feitos: 3 }), 'Saem 3 não feitos.');
  assert.equal(textoDaContagem({ planejados: 1, cumpridos: 0, nao_feitos: 0 }), 'Sai 1 planejado.');
  assert.equal(textoDaContagem({ planejados: 0, cumpridos: 0, nao_feitos: 0 }), 'Nenhum bloco sai.');
});

test('itensDoDia: só os blocos daquele dia, com dia 1 (aplica em qualquer data)', async () => {
  const { itensDoDia, planoDeAplicacao } = await import('../../js/regras/modelos.js');
  const dados = {
    blocks: [
      { id: 'a', date: '2026-11-18', start_min: 540, end_min: 600, kind: 'commitment', title: 'Aula', status: 'planned' },
      { id: 'b', date: '2026-11-19', start_min: 600, end_min: 660, kind: 'commitment', title: 'Outro', status: 'planned' },
    ],
    commitments: [], cards: [], items: [], categories: [],
  };
  const itens = itensDoDia(dados, '2026-11-18', false);
  assert.deepEqual(itens.map((i) => [i.title, i.dia]), [['Aula', 1]]);
  const plano = planoDeAplicacao({ itens, dados: { ...dados, commitments: [], cards: [], items: [], categories: [] }, segunda: '2026-11-25', fim: '2026-11-25', hoje: '2026-11-20', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(plano.criar.map((b) => b.date), ['2026-11-25']);
  assert.deepEqual(plano.remover, []);
});

test('planoDeAplicacao sem itens serve para limpar: só sai o que é de hoje em diante e nada entra', () => {
  const blocks = [b('2026-11-17', 600), b('2026-11-18', 600), b('2026-11-19', 600, { status: 'done' }), b('2026-11-20', 600, { cancelled: true })];
  const dia = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: '2026-11-19', fim: '2026-11-19', hoje: '2026-11-18', manterCumpridos: false, manterNaoFeitos: true });
  assert.deepEqual(dia.criar, []);
  assert.equal(dia.remover.length, 1);
  const semana = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: SEG, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(semana.criar, []);
  assert.deepEqual(semana.contagem, { planejados: 1, cumpridos: 0, nao_feitos: 0, fixas: 0 });
});

test('planoDeAplicacao com limparFixas: cancela as ocorrências fixas de hoje em diante, sem repetir as já gravadas', () => {
  // Fixa seg–sex. Hoje é quarta (18): sai quarta, quinta e sexta; quinta tem bloco gravado cumprido que é mantido.
  const blocks = [b('2026-11-19', 540, { commitment_id: 'F', kind: 'commitment', card_id: null, item_id: null, category_id: 'W', title: 'Trabalho', status: 'done' })];
  const p = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: SEG, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true, limparFixas: true });
  assert.deepEqual(p.criar.map((c) => c.date), ['2026-11-18', '2026-11-20']);
  assert.ok(p.criar.every((c) => c.cancelled === true && c.commitment_id === 'F' && c.start_min === 540));
  assert.equal(p.contagem.fixas, 2);
  assert.equal(textoDaContagem(p.contagem), 'Saem 2 fixas.');
  const sem = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: SEG, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(sem.criar, []);
});

test('planoDeAplicacao com limparFixas: bloco gravado e planejado de uma fixa também sai e a ocorrência fica cancelada', () => {
  const blocks = [b('2026-11-19', 600, { commitment_id: 'F', kind: 'commitment', card_id: null, item_id: null, category_id: 'W', title: 'Trabalho' })];
  const p = planoDeAplicacao({ itens: [], dados: dados(blocks), segunda: '2026-11-19', fim: '2026-11-19', hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: true, limparFixas: true });
  assert.equal(p.remover.length, 1);
  assert.deepEqual(p.criar.map((c) => c.date), ['2026-11-19']);
  assert.deepEqual(p.contagem, { planejados: 1, cumpridos: 0, nao_feitos: 0, fixas: 0 });
});

test('planoDeAplicacao: modelo com fixa numa semana que foi limpa remove o bloco cancelado e a fixa volta, sem duplicar', () => {
  const cancelado = b('2026-11-19', 540, { commitment_id: 'F', kind: 'commitment', card_id: null, item_id: null, title: 'Trabalho', cancelled: true });
  const itens = [{ dia: 4, start_min: 540, end_min: 1080, kind: 'commitment', title: 'Trabalho', commitment_id: 'F' },
    { dia: 4, start_min: 1200, end_min: 1260, kind: 'commitment', title: 'Leitura', commitment_id: null }];
  const p = planoDeAplicacao({ itens, dados: dados([cancelado]), segunda: SEG, hoje: '2026-11-16', manterCumpridos: true, manterNaoFeitos: true });
  assert.deepEqual(p.remover, [cancelado.id]);
  assert.deepEqual(p.criar.map((c) => c.title), ['Leitura']);
});

test('planoDeAplicacao: compensado fica junto com os não feitos (mantido com eles, contado com eles)', () => {
  const blocks = [{ ...b(PROX, 480), status: 'compensated' }];
  const itens = [];
  const fica = planoDeAplicacao({ itens, dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: false, manterNaoFeitos: true });
  assert.deepEqual(fica.remover, []);
  const sai = planoDeAplicacao({ itens, dados: dados(blocks), segunda: PROX, hoje: '2026-11-18', manterCumpridos: true, manterNaoFeitos: false });
  assert.deepEqual(sai.contagem, { planejados: 0, cumpridos: 0, nao_feitos: 1, fixas: 0 });
});

// ---- Limpar daqui para frente: dias da semana escolhidos, a partir de uma data ----
import { planoDaquiParaFrente } from '../../js/regras/modelos.js';

const DE = '2026-11-24'; // terça
const fx = (id, extra = {}) => ({ id, title: id, days: [1, 2, 3, 4, 5], start_min: 540, end_min: 600, valid_from: '2026-11-01', valid_to: null, category_id: 'W', card_id: null, baralho_id: null, lembrete_min: null, ...extra });

test('planoDaquiParaFrente: tira os blocos planejados dos dias escolhidos a partir da data; antes e outros dias ficam', () => {
  const blocks = [b('2026-11-23', 480), b(DE, 480), b('2026-11-25', 480), b('2026-12-01', 480), b('2026-12-03', 480, { status: 'done' }), b('2026-12-03', 600, { cancelled: true })];
  const p = planoDaquiParaFrente({ dados: { blocks, commitments: [] }, de: DE, dias: [2, 4], manterMarcados: true });
  assert.deepEqual(p.removerBlocos.sort(), [blocks[1].id, blocks[3].id, blocks[5].id].sort());
  assert.equal(p.contagem.planejados, 2);
  assert.deepEqual(p.soltar, []);
  const sem = planoDaquiParaFrente({ dados: { blocks, commitments: [] }, de: DE, dias: [2, 4], manterMarcados: false });
  assert.ok(sem.removerBlocos.includes(blocks[4].id));
  assert.equal(sem.contagem.marcados, 1);
});

test('planoDaquiParaFrente: fixa que já começou deixa de repetir; o passado vira blocos comuns e os outros dias seguem numa regra nova', () => {
  const c = fx('Trabalho', { days: [2, 3], valid_from: '2026-11-10' }); // terças e quartas desde 10/11
  const feitoPassado = b('2026-11-11', 540, { commitment_id: 'Trabalho', status: 'done' });
  const puladoPassado = b('2026-11-17', 540, { commitment_id: 'Trabalho', cancelled: true });
  const futuro = b('2026-11-25', 540, { commitment_id: 'Trabalho', status: 'done' }); // quarta, outro dia: vai para a regra nova
  const p = planoDaquiParaFrente({ dados: { blocks: [feitoPassado, puladoPassado, futuro], commitments: [c] }, de: DE, dias: [2], manterMarcados: true });
  assert.equal(p.compromissos.length, 1);
  const d = p.compromissos[0];
  assert.equal(d.tipo, 'desfazer'); assert.equal(d.id, 'Trabalho');
  assert.deepEqual(d.nova, { ...c, id: undefined, days: [3], valid_from: DE, valid_to: null });
  assert.deepEqual(d.repontar, [futuro.id]);
  assert.deepEqual(d.soltarPassado, [feitoPassado.id]);
  // Dias passados sem linha gravada (10/11 e 18/11 não; 10/11 terça, 18/11 quarta... ) viram blocos comuns, sem regra.
  assert.deepEqual(d.materializar.map((x) => x.date), ['2026-11-10', '2026-11-18']);
  assert.ok(d.materializar.every((x) => x.commitment_id === null && !x.virtual && x.title === 'Trabalho' && x.status === 'planned'));
  assert.deepEqual(p.contagem.compromissos, ['Trabalho']);
});

test('planoDaquiParaFrente: todos os dias da fixa escolhidos → desfaz sem regra nova; começa depois → sai ou perde os dias', () => {
  const termina = fx('A', { days: [2], valid_from: '2026-11-17' });
  const futuraToda = fx('B', { days: [2, 4], valid_from: '2026-12-01' });
  const futuraParte = fx('C', { days: [2, 5], valid_from: '2026-12-01' });
  const outra = fx('D', { days: [1] });
  const acabou = fx('E', { days: [2], valid_to: '2026-11-20' });
  const marcado = b('2026-12-01', 540, { commitment_id: 'B', status: 'missed' });
  const p = planoDaquiParaFrente({ dados: { blocks: [marcado], commitments: [termina, futuraToda, futuraParte, outra, acabou] }, de: DE, dias: [2, 4], manterMarcados: true });
  assert.deepEqual(p.compromissos.map((c) => [c.tipo, c.id, c.days, c.nova]), [
    ['desfazer', 'A', undefined, null], ['excluir', 'B', undefined, undefined], ['dias', 'C', [5], undefined],
  ]);
  assert.deepEqual(p.compromissos[0].materializar.map((x) => x.date), ['2026-11-17']);
  // O dia já marcado da fixa que sai fica, solto da regra.
  assert.deepEqual(p.soltar, [marcado.id]);
  assert.ok(!p.removerBlocos.includes(marcado.id));
  assert.deepEqual(p.contagem.compromissos, ['A', 'B', 'C']);
});
