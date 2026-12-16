import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ladosDoTipo, responder, filaDaSessao, paraHoje, pergunta, resposta, confereDigitado, confereDigitados, respostasDoDigitar, validarFlashcard,
  limitesDe, textoDoAvisoFlash, serieFlash, acertoDoPeriodo, filaDoGrupo,
} from '../../js/regras/flash.js';

const HOJE = '2026-11-24';
const AJ = { flash_card_novos_dia: 20, flash_card_revisoes_dia: 200, flash_card_fator: 2.5 };
const flash = (id, extra = {}) => ({ id, baralho_id: 'B', card_id: null, tipo: 'basico', frente: `f-${id}`, verso: `v-${id}`, criado_em: `2026-11-01T00:00:0${id.length}Z`, ...extra });
const lado = (flashcard_id, extra = {}) => ({ id: `l-${flashcard_id}-${extra.lado || 'frente'}`, flashcard_id, lado: 'frente', intervalo: 0, vence: null, errado_em: null, introduzido_em: null, revisado_em: null, ...extra });

test('ladosDoTipo', () => {
  assert.deepEqual(ladosDoTipo('basico'), ['frente']);
  assert.deepEqual(ladosDoTipo('invertido'), ['frente', 'verso']);
  assert.deepEqual(ladosDoTipo('lacuna'), ['frente']);
  assert.deepEqual(ladosDoTipo('digitar'), ['frente']);
});

test('responder: 1 → 3 → 8 com fator 2,5; errou zera e o acerto seguinte dá 1', () => {
  let l = lado('a');
  let r = responder(l, true, { hoje: HOJE, fator: 2.5 });
  assert.deepEqual(r, { patch: { intervalo: 1, vence: '2026-11-25', introduzido_em: HOJE }, primeiraDoDia: true, eraNovo: true });
  l = { ...l, ...r.patch };
  r = responder(l, true, { hoje: '2026-11-25', fator: 2.5 });
  assert.deepEqual(r.patch, { intervalo: 3, vence: '2026-11-28', revisado_em: '2026-11-25' });
  assert.equal(r.eraNovo, false);
  l = { ...l, ...r.patch };
  r = responder(l, true, { hoje: '2026-11-28', fator: 2.5 });
  assert.deepEqual(r.patch, { intervalo: 8, vence: '2026-12-06', revisado_em: '2026-11-28' });
  l = { ...l, ...r.patch };
  r = responder(l, false, { hoje: '2026-12-06', fator: 2.5 });
  assert.deepEqual(r, { patch: { intervalo: 0, vence: '2026-12-06', errado_em: '2026-12-06', revisado_em: '2026-12-06' }, primeiraDoDia: true, eraNovo: false });
  l = { ...l, ...r.patch };
  r = responder(l, true, { hoje: '2026-12-06', fator: 2.5 });
  assert.deepEqual(r, { patch: { intervalo: 1, vence: '2026-12-07' }, primeiraDoDia: false, eraNovo: false });
});

test('responder: novo errado e depois certo no mesmo dia', () => {
  const r1 = responder(lado('a'), false, { hoje: HOJE, fator: 2.5 });
  assert.deepEqual(r1.patch, { intervalo: 0, vence: HOJE, errado_em: HOJE, introduzido_em: HOJE });
  const r2 = responder({ ...lado('a'), ...r1.patch }, true, { hoje: HOJE, fator: 2.5 });
  assert.deepEqual(r2, { patch: { intervalo: 1, vence: '2026-11-25' }, primeiraDoDia: false, eraNovo: false });
});

test('filaDaSessao: vencidos mais antigos, depois novos por criação, errados de hoje no fim; limites descontam o que já foi feito hoje', () => {
  const flashcards = [flash('n1'), flash('n22'), flash('n333'), flash('r1'), flash('r2'), flash('e1'), flash('ok'), flash('inv', { tipo: 'invertido' })];
  const lados = [
    lado('r1', { intervalo: 3, vence: '2026-11-23' }), lado('r2', { intervalo: 3, vence: '2026-11-20' }),
    lado('e1', { intervalo: 0, vence: HOJE, errado_em: HOJE, revisado_em: HOJE }),
    lado('ok', { intervalo: 1, vence: '2026-11-25', introduzido_em: HOJE }),
    lado('inv', { intervalo: 2, vence: '2026-11-24', lado: 'verso' }),
  ];
  const fila = filaDaSessao({ flashcards, lados, hoje: HOJE, limites: { novos: 3, revisoes: 200 } });
  assert.deepEqual(fila.map((x) => `${x.flashcard.id}:${x.lado}`), ['r2:frente', 'r1:frente', 'inv:verso', 'n1:frente', 'n22:frente', 'e1:frente']);
  const curta = filaDaSessao({ flashcards, lados, hoje: HOJE, limites: { novos: 0, revisoes: 2 } });
  assert.deepEqual(curta.map((x) => x.flashcard.id), ['r2', 'e1']);
});

test('limitesDe: do baralho ou dos ajustes para o card', () => {
  const baralhos = [{ id: 'B', novos_dia: 5, revisoes_dia: 50, fator: 2 }];
  assert.deepEqual(limitesDe(flash('a'), { baralhos, ajustes: AJ }), { novos: 5, revisoes: 50, fator: 2 });
  assert.deepEqual(limitesDe(flash('a', { baralho_id: null, card_id: 'K' }), { baralhos, ajustes: AJ }), { novos: 20, revisoes: 200, fator: 2.5 });
});

test('paraHoje soma baralhos e cards, já com os limites', () => {
  const dados = {
    baralhos: [{ id: 'B', novos_dia: 1, revisoes_dia: 200, fator: 2.5 }],
    flashcards: [flash('a'), flash('b'), flash('c', { baralho_id: null, card_id: 'K' })],
    flash_lados: [lado('b', { intervalo: 2, vence: '2026-11-22' })],
  };
  const r = paraHoje(dados, HOJE, AJ);
  assert.equal(r.total, 3);
  assert.deepEqual(r.porBaralho.get('B'), { novos: 1, revisar: 1 });
  assert.deepEqual(r.porCard.get('K'), { novos: 1, revisar: 0 });
});

test('paraHoje ignora flashcards de cards arquivados', () => {
  const dados = { baralhos: [], cards: [{ id: 'K', archived: true }, { id: 'J', archived: false }],
    flashcards: [flash('a', { baralho_id: null, card_id: 'K' }), flash('b', { baralho_id: null, card_id: 'J' })], flash_lados: [] };
  const r = paraHoje(dados, HOJE, AJ);
  assert.equal(r.total, 1);
  assert.equal(r.porCard.has('K'), false);
});

test('digitar: resposta de uma linha só; asterisco solto não some', () => {
  assert.equal(validarFlashcard({ tipo: 'digitar', frente: 'x', verso: 'linha 1\nlinha 2' }), 'A resposta exata precisa ser de uma linha só.');
  assert.equal(confereDigitado('2*3*4', flash('d', { tipo: 'digitar', verso: '2*3*4' })).acertou, true);
  assert.equal(confereDigitado('perro', flash('d', { tipo: 'digitar', verso: '**perro**' })).acertou, true);
});

test('pergunta e resposta por tipo', () => {
  assert.equal(pergunta(flash('a'), 'frente'), 'f-a');
  assert.equal(resposta(flash('a'), 'frente').texto, 'v-a');
  const inv = flash('i', { tipo: 'invertido', frente: 'perro', verso: 'cachorro' });
  assert.equal(pergunta(inv, 'verso'), 'cachorro');
  assert.equal(resposta(inv, 'verso').texto, 'perro');
  const lac = flash('l', { tipo: 'lacuna', frente: 'Yo {{tuve}} un perro y {{fui}} feliz', verso: 'pretérito' });
  assert.equal(pergunta(lac, 'frente'), 'Yo [...] un perro y [...] feliz');
  assert.deepEqual(resposta(lac, 'frente'), { texto: 'Yo ==tuve== un perro y ==fui== feliz', observacao: 'pretérito' });
});

test('confereDigitado: exato, com acentos e maiúsculas; só as pontas são ignoradas', () => {
  const d = flash('d', { tipo: 'digitar', frente: 'cachorro', verso: '**Perro**' });
  assert.equal(confereDigitado('  Perro ', d).acertou, true);
  assert.equal(confereDigitado('perro', d).acertou, false);
  assert.equal(confereDigitado('Pérro', d).acertou, false);
  assert.deepEqual(confereDigitado('Pero', d).trechos, [{ texto: 'Per', igual: true }, { texto: '', igual: false }, { texto: 'o', igual: true }]);
  assert.equal(confereDigitado('Pero', d).certa, 'Perro');
});

test('validarFlashcard', () => {
  assert.equal(validarFlashcard({ tipo: 'basico', frente: ' ', verso: 'x' }), 'Escreva a frente.');
  assert.equal(validarFlashcard({ tipo: 'basico', frente: 'x', verso: '' }), 'Escreva o verso.');
  assert.equal(validarFlashcard({ tipo: 'digitar', frente: 'x', verso: '' }), 'Escreva a resposta exata.');
  assert.equal(validarFlashcard({ tipo: 'lacuna', frente: 'sem lacuna', verso: '' }), 'Marque pelo menos uma lacuna com {{ }}.');
  assert.equal(validarFlashcard({ tipo: 'lacuna', frente: 'a {{b c', verso: '' }), 'Há uma lacuna sem fechar ou vazia.');
  assert.equal(validarFlashcard({ tipo: 'lacuna', frente: 'a {{ }} c', verso: '' }), 'Há uma lacuna sem fechar ou vazia.');
  assert.equal(validarFlashcard({ tipo: 'lacuna', frente: 'a {{b}} c', verso: '' }), null);
  assert.equal(validarFlashcard({ tipo: 'basico', frente: 'x'.repeat(2001), verso: 'y' }), 'Use até 2000 letras em cada lado.');
});

test('aviso, série e acerto', () => {
  assert.equal(textoDoAvisoFlash(35), 'Você tem 35 flashcards para hoje.');
  assert.equal(textoDoAvisoFlash(1), 'Você tem 1 flashcard para hoje.');
  const dias = [{ data: '2026-11-17', revisados: 10, acertos: 8 }, { data: '2026-11-18', revisados: 10, acertos: 8 }, { data: '2026-11-30', revisados: 5, acertos: 0 }];
  const s = serieFlash(dias, '2026-11-16', '2026-11-22', 'dia');
  assert.equal(s.length, 7);
  assert.deepEqual(s[1], { inicio: '2026-11-17', revisados: 10, acertos: 8 });
  assert.equal(acertoDoPeriodo(dias, '2026-11-16', '2026-11-22'), 80);
  assert.equal(acertoDoPeriodo(dias, '2026-10-01', '2026-10-31'), null);
});


test('filaDoGrupo: junta os baralhos de dentro (cada um com seus limites), revisões antes dos novos', () => {
  const baralhos = [
    { id: 'G', nome: 'Idiomas', e_grupo: true, pai_id: null },
    { id: 'A', nome: 'Alemão', e_grupo: false, pai_id: 'G', novos_dia: 1, revisoes_dia: 200, fator: 2.5 },
    { id: 'B', nome: 'Basco', e_grupo: false, pai_id: 'G', novos_dia: 5, revisoes_dia: 200, fator: 2.5 },
    { id: 'C', nome: 'Fora', e_grupo: false, pai_id: null, novos_dia: 5, revisoes_dia: 200, fator: 2.5 },
  ];
  const flashcards = [flash('a1', { baralho_id: 'A' }), flash('a22', { baralho_id: 'A' }), flash('b1', { baralho_id: 'B' }),
    flash('b22', { baralho_id: 'B' }), flash('c1', { baralho_id: 'C' })];
  const lados = [lado('b22', { vence: HOJE, introduzido_em: '2026-11-01', intervalo: 3 })];
  const fila = filaDoGrupo({ baralhos, flashcards, flash_lados: lados, cards: [] }, 'G', HOJE, AJ);
  assert.deepEqual(fila.map((x) => x.flashcard.id), ['b22', 'a1', 'b1']);
});

test('confereDigitado: resposta com barra invertida é comparada como foi gravada', () => {
  assert.equal(confereDigitado('a\\.b', flash('d', { tipo: 'digitar', verso: 'a\\.b' })).acertou, true);
});

test('limitesDe: grupo com limites sobrepõe novos e revisões do baralho; o fator continua do baralho', () => {
  const baralhos = [
    { id: 'G', nome: 'G', e_grupo: true, pai_id: null, limites_do_grupo: true, novos_dia: 4, revisoes_dia: 40 },
    { id: 'B', nome: 'B', e_grupo: false, pai_id: 'G', novos_dia: 20, revisoes_dia: 200, fator: 3 },
  ];
  assert.deepEqual(limitesDe(flash('x'), { baralhos, ajustes: AJ }), { novos: 4, revisoes: 40, fator: 3 });
  baralhos[0].limites_do_grupo = false;
  assert.deepEqual(limitesDe(flash('x'), { baralhos, ajustes: AJ }), { novos: 20, revisoes: 200, fator: 3 });
});

// ---- Seção "Flashcards dos cards": todos os cards com flashcard, em ordem alfabética ----
import { cardsComFlash } from '../../js/regras/flash.js';

test('cardsComFlash: só cards com flashcard, sem arquivados, em ordem alfabética (acento e maiúscula não contam)', () => {
  const cards = [
    { id: 'z', title: 'Zoologia' }, { id: 'e', title: 'espanhol' }, { id: 'a', title: 'Árvores' },
    { id: 'g', title: 'Gênesis' }, { id: 'x', title: 'Arquivado', archived: true }, { id: 's', title: 'Sem flashcard' },
  ];
  const flashcards = ['z', 'e', 'a', 'g', 'x', 'g'].map((card_id, i) => ({ id: `f${i}`, card_id, baralho_id: null }))
    .concat([{ id: 'fb', card_id: null, baralho_id: 'b1' }]);
  assert.deepEqual(cardsComFlash({ cards, flashcards }).map((c) => c.id), ['a', 'e', 'g', 'z']);
});

// ---- Escolher alternativa ----
import { opcoesDeAlternativas } from '../../js/regras/flash.js';

const ALT = { tipo: 'alternativas', frente: 'Em que lado do Éden ficavam os querubins?', verso: 'Leste', alternativas: ['Oeste', 'Norte', 'Sul'] };

test('validarFlashcard (alternativas): precisa da certa e de pelo menos uma errada', () => {
  assert.equal(validarFlashcard(ALT), null);
  assert.equal(validarFlashcard({ ...ALT, verso: '  ' }), 'Escreva a alternativa certa.');
  assert.equal(validarFlashcard({ ...ALT, alternativas: [] }), 'Escreva pelo menos uma alternativa errada.');
  assert.equal(validarFlashcard({ ...ALT, alternativas: ['  '] }), 'Escreva pelo menos uma alternativa errada.');
});

test('validarFlashcard (alternativas): até 6 no total e sem repetir (maiúscula e espaço não contam)', () => {
  assert.equal(validarFlashcard({ ...ALT, alternativas: ['a', 'b', 'c', 'd', 'e'] }), null);
  assert.equal(validarFlashcard({ ...ALT, alternativas: ['a', 'b', 'c', 'd', 'e', 'f'] }), 'Use até 6 alternativas.');
  assert.equal(validarFlashcard({ ...ALT, alternativas: ['Oeste', ' leste '] }), 'Há alternativas repetidas.');
  assert.equal(validarFlashcard({ ...ALT, alternativas: ['Oeste', 'oeste'] }), 'Há alternativas repetidas.');
  assert.equal(validarFlashcard({ ...ALT, alternativas: ['x'.repeat(301)] }), 'Use até 300 letras em cada alternativa.');
});

test('opcoesDeAlternativas: todas aparecem, só uma é a certa, e a ordem muda com o sorteio', () => {
  const a = opcoesDeAlternativas(ALT, () => 0);
  const b = opcoesDeAlternativas(ALT, () => 0.99);
  for (const o of [a, b]) {
    assert.deepEqual(o.map((x) => x.texto).sort(), ['Leste', 'Norte', 'Oeste', 'Sul']);
    assert.deepEqual(o.filter((x) => x.certa).map((x) => x.texto), ['Leste']);
  }
  assert.notDeepEqual(a.map((x) => x.texto), b.map((x) => x.texto));
});

test('opcoesDeAlternativas: ignora alternativas vazias; resposta é a certa', () => {
  const o = opcoesDeAlternativas({ ...ALT, alternativas: ['Oeste', ' ', ''] }, Math.random);
  assert.equal(o.length, 2);
  assert.deepEqual(resposta(ALT, 'frente'), { texto: 'Leste' });
});

// ---- Nomes de baralho e grupo: só não podem repetir dentro do mesmo grupo ----
import { nomeRepetidoNoGrupo } from '../../js/regras/flash.js';

test('nomeRepetidoNoGrupo: mesmo nome em grupos diferentes pode; no mesmo grupo (ou ambos soltos) não', () => {
  const bs = [{ id: 'esp', nome: 'Espanhol', pai_id: null }, { id: 'ing', nome: 'Inglês', pai_id: null },
    { id: 'v1', nome: 'Verbos', pai_id: 'esp' }];
  assert.equal(nomeRepetidoNoGrupo(bs, 'Verbos', 'ing'), false);
  assert.equal(nomeRepetidoNoGrupo(bs, ' verbos ', 'esp'), true);
  assert.equal(nomeRepetidoNoGrupo(bs, 'Verbos', null), false);
  assert.equal(nomeRepetidoNoGrupo(bs, 'espanhol', null), true);
  assert.equal(nomeRepetidoNoGrupo(bs, 'Verbos', 'esp', 'v1'), false); // ele mesmo
});

// "Digitar" com várias respostas: a 1ª fica no verso, as outras em `alternativas`; todas obrigatórias, na ordem.
test('respostasDoDigitar: verso + alternativas, sem marcação e sem vazias', () => {
  assert.deepEqual(respostasDoDigitar(flash('d', { tipo: 'digitar', verso: '**tengo**' })), ['tengo']);
  assert.deepEqual(respostasDoDigitar(flash('d', { tipo: 'digitar', verso: 'tengo', alternativas: [' tuve ', '', 'tendré'] })), ['tengo', 'tuve', 'tendré']);
});

test('confereDigitados: só acerta se todas estiverem certas, cada campo com a sua resposta', () => {
  const d = flash('d', { tipo: 'digitar', verso: 'tengo', alternativas: ['tuve', 'tendré'] });
  const ok = confereDigitados(['tengo', ' tuve', 'tendré '], d);
  assert.equal(ok.acertou, true); assert.equal(ok.acertos, 3); assert.equal(ok.total, 3);
  const meio = confereDigitados(['tengo', 'tube', 'tendré'], d);
  assert.equal(meio.acertou, false); assert.equal(meio.acertos, 2);
  assert.deepEqual(meio.itens.map((i) => i.acertou), [true, false, true]);
  assert.equal(meio.itens[1].certa, 'tuve');
  // A ordem conta.
  assert.equal(confereDigitados(['tuve', 'tengo', 'tendré'], d).acertos, 1);
  // Campo faltando conta como erro.
  assert.equal(confereDigitados(['tengo'], d).acertou, false);
});

test('validarFlashcard (digitar com várias respostas)', () => {
  const D = { tipo: 'digitar', frente: 'x', verso: 'a' };
  assert.equal(validarFlashcard({ ...D, alternativas: ['b', 'c'] }), null);
  assert.equal(validarFlashcard({ ...D, alternativas: ['b', 'c', 'd', 'e', 'f'] }), null);
  assert.equal(validarFlashcard({ ...D, alternativas: ['b', 'c', 'd', 'e', 'f', 'g'] }), 'Use até 6 respostas.');
  assert.equal(validarFlashcard({ ...D, alternativas: ['linha 1\nlinha 2'] }), 'Cada resposta precisa ser de uma linha só.');
  assert.equal(validarFlashcard({ ...D, alternativas: ['x'.repeat(301)] }), 'Use até 300 letras em cada resposta.');
});

test('resposta (digitar com várias respostas) mostra todas', () => {
  assert.equal(resposta(flash('d', { tipo: 'digitar', verso: 'tengo', alternativas: ['tuve'] }), 'frente').texto, 'tengo · tuve');
});

// ---- Flashcards de um card dentro de um grupo de baralhos (cards.flash_grupo_id) ----
const GB = [
  { id: 'G', nome: 'Idiomas', e_grupo: true, pai_id: null },
  { id: 'E', nome: 'Espanhol', e_grupo: true, pai_id: 'G' },
  { id: 'V', nome: 'Verbos', e_grupo: false, pai_id: 'E', novos_dia: 20, revisoes_dia: 200, fator: 2.5 },
];
const cf = (id, card_id) => flash(id, { baralho_id: null, card_id });

test('cardsComFlash: com grupoId, só os cards daquele grupo; sem, só os soltos (grupo apagado = solto)', () => {
  const cards = [{ id: 'c1', title: 'Gênesis', flash_grupo_id: 'E' }, { id: 'c2', title: 'Física' }, { id: 'c3', title: 'Antigo', flash_grupo_id: 'sumiu' }];
  const flashcards = [cf('a', 'c1'), cf('b', 'c2'), cf('c', 'c3')];
  assert.deepEqual(cardsComFlash({ cards, flashcards, baralhos: GB }, { grupoId: 'E' }).map((c) => c.id), ['c1']);
  assert.deepEqual(cardsComFlash({ cards, flashcards, baralhos: GB }, { grupoId: null }).map((c) => c.id), ['c3', 'c2']);
  // Sem opção: todos (como antes).
  assert.deepEqual(cardsComFlash({ cards, flashcards, baralhos: GB }).map((c) => c.id), ['c3', 'c2', 'c1']);
});

test('filaDoGrupo: inclui os cards do grupo e dos grupos de dentro, junto com os baralhos', () => {
  const cards = [{ id: 'c1', title: 'Gênesis', flash_grupo_id: 'E' }, { id: 'c2', title: 'Fora' }];
  const flashcards = [flash('v1', { baralho_id: 'V' }), cf('g1', 'c1'), cf('f1', 'c2')];
  assert.deepEqual(filaDoGrupo({ baralhos: GB, cards, flashcards, flash_lados: [] }, 'G', HOJE, AJ).map((x) => x.flashcard.id).sort(), ['g1', 'v1']);
  assert.deepEqual(filaDoGrupo({ baralhos: GB, cards, flashcards, flash_lados: [] }, 'E', HOJE, AJ).map((x) => x.flashcard.id).sort(), ['g1', 'v1']);
});

test('limitesDe (card no grupo): grupo com limites manda nos novos e revisões; o fator é o dos cards', () => {
  const baralhos = GB.map((b) => (b.id === 'G' ? { ...b, limites_do_grupo: true, novos_dia: 3, revisoes_dia: 30 } : b));
  const cards = [{ id: 'c1', flash_grupo_id: 'E' }, { id: 'c2' }];
  assert.deepEqual(limitesDe(cf('x', 'c1'), { baralhos, ajustes: AJ, cards }), { novos: 3, revisoes: 30, fator: 2.5 });
  // O próprio grupo do card com limites também vale.
  const soE = GB.map((b) => (b.id === 'E' ? { ...b, limites_do_grupo: true, novos_dia: 7, revisoes_dia: 70 } : b));
  assert.deepEqual(limitesDe(cf('x', 'c1'), { baralhos: soE, ajustes: AJ, cards }), { novos: 7, revisoes: 70, fator: 2.5 });
  // Sem grupo com limites: os dos ajustes.
  assert.deepEqual(limitesDe(cf('x', 'c1'), { baralhos: GB, ajustes: AJ, cards }), { novos: 20, revisoes: 200, fator: 2.5 });
  assert.deepEqual(limitesDe(cf('x', 'c2'), { baralhos, ajustes: AJ, cards }), { novos: 20, revisoes: 200, fator: 2.5 });
});

test('paraHoje usa os limites do grupo para o card de dentro', () => {
  const baralhos = GB.map((b) => (b.id === 'E' ? { ...b, limites_do_grupo: true, novos_dia: 1, revisoes_dia: 10 } : b));
  const cards = [{ id: 'c1', title: 'Gênesis', flash_grupo_id: 'E' }];
  const r = paraHoje({ baralhos, cards, flashcards: [cf('a', 'c1'), cf('b', 'c1')], flash_lados: [] }, HOJE, AJ);
  assert.deepEqual(r.porCard.get('c1'), { novos: 1, revisar: 0 });
});
