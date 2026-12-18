import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  arvoreDoGrupo, marcarTudo, estadoDoNo, alternar, montarEstrutura, contarEstrutura, flashcardsEscolhidos,
  planoDeCriacao, nomeLivre, infoDoNo, descricaoDoModelo,
} from '../../js/regras/modelos-flash.js';

// Espanhol › Animales (Vocabulario), Casa (Frases, Vocabulario), Vazio (sem nada) e Verbos (baralho direto no grupo).
const G = (id, nome, pai, extra = {}) => ({ id, nome, e_grupo: true, pai_id: pai, limites_do_grupo: false, novos_dia: 20, revisoes_dia: 200, fator: 2.5, ...extra });
const D = (id, nome, pai, extra = {}) => ({ id, nome, e_grupo: false, pai_id: pai, limites_do_grupo: false, novos_dia: 20, revisoes_dia: 200, fator: 2.5, ...extra });
const BARALHOS = [
  G('esp', 'Espanhol', null, { limites_do_grupo: true, novos_dia: 15, revisoes_dia: 150 }),
  G('ing', 'Inglês', null),
  G('cas', 'Casa', 'esp'), G('ani', 'Animales', 'esp'), G('vaz', 'Vazio', 'esp'),
  D('c1', 'Vocabulario', 'cas', { fator: 2.3, novos_dia: 10, revisoes_dia: 100 }), D('c2', 'Frases', 'cas'),
  D('a1', 'Vocabulario', 'ani'), D('solto', 'Verbos', 'esp'),
];
const FL = (id, baralho, extra = {}) => ({ id, baralho_id: baralho, card_id: null, tipo: 'basico', frente: `f-${id}`, verso: `v-${id}`, alternativas: [], criado_em: `2026-11-01T00:00:0${id.slice(-1)}Z`, ...extra });
const FLASH = [
  FL('f2', 'c1', { tipo: 'alternativas', frente: 'mesa', verso: 'table', alternativas: ['chair', 'bed'] }),
  FL('f1', 'c1', { frente: 'casa', verso: 'house' }),
  FL('f3', 'a1', { tipo: 'digitar', frente: 'perro', verso: 'dog' }),
  { id: 'f4', baralho_id: null, card_id: 'K', tipo: 'basico', frente: 'do card', verso: '', alternativas: [] },
];
const DADOS = { baralhos: BARALHOS, flashcards: FLASH };
const no = (arvore, id) => arvore.flatMap(function achar(n) { return n.id === id ? [n] : n.filhos.flatMap(achar); })[0];

test('arvoreDoGrupo: o que tem dentro, em ordem alfabética, com os grupos abertos em filhos', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  assert.deepEqual(a.map((n) => n.id), ['ani', 'cas', 'vaz', 'solto']);
  assert.deepEqual(no(a, 'cas').filhos.map((n) => n.id), ['c2', 'c1']);
  assert.equal(no(a, 'solto').grupo, false);
  assert.deepEqual(no(a, 'vaz').filhos, []);
});

test('estadoDoNo e alternar: tudo, parte e nada; o grupo vale pelo que tem dentro', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  let m = marcarTudo(a);
  assert.equal(estadoDoNo(no(a, 'cas'), m), 'tudo');
  m = alternar(no(a, 'c2'), m);
  assert.equal(estadoDoNo(no(a, 'c2'), m), 'nada');
  assert.equal(estadoDoNo(no(a, 'cas'), m), 'parte');
  m = alternar(no(a, 'cas'), m);                       // pela metade → marca tudo
  assert.equal(estadoDoNo(no(a, 'cas'), m), 'tudo');
  m = alternar(no(a, 'cas'), m);                       // tudo → desmarca tudo
  assert.equal(estadoDoNo(no(a, 'cas'), m), 'nada');
  assert.equal(estadoDoNo(no(a, 'c1'), m), 'nada');
  assert.equal(estadoDoNo(no(a, 'vaz'), m), 'tudo');   // grupo vazio vale por ele mesmo
  m = alternar(no(a, 'vaz'), m);
  assert.equal(estadoDoNo(no(a, 'vaz'), m), 'nada');
});

test('montarEstrutura: só o que está marcado, com os ajustes; sem flashcards por padrão', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  let m = marcarTudo(a);
  m = alternar(no(a, 'c2'), m);                        // tira Casa › Frases
  m = alternar(no(a, 'ani'), m);                       // tira Animales inteiro
  m = alternar(no(a, 'vaz'), m);                       // tira o grupo vazio
  const e = montarEstrutura(DADOS, 'esp', m);
  assert.deepEqual(e, {
    limites_do_grupo: true, novos_dia: 15, revisoes_dia: 150,
    filhos: [
      { nome: 'Casa', grupo: true, limites_do_grupo: false, novos_dia: 20, revisoes_dia: 200,
        filhos: [{ nome: 'Vocabulario', grupo: false, fator: 2.3, novos_dia: 10, revisoes_dia: 100 }] },
      { nome: 'Verbos', grupo: false, fator: 2.5, novos_dia: 20, revisoes_dia: 200 },
    ],
  });
});

test('montarEstrutura com flashcards: na ordem em que foram criados, sem os dos cards', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  const e = montarEstrutura(DADOS, 'esp', marcarTudo(a), { comFlashcards: true });
  const casa = e.filhos.find((n) => n.nome === 'Casa');
  const voc = casa.filhos.find((n) => n.nome === 'Vocabulario');
  assert.deepEqual(voc.flashcards, [
    { tipo: 'basico', frente: 'casa', verso: 'house', alternativas: [] },
    { tipo: 'alternativas', frente: 'mesa', verso: 'table', alternativas: ['chair', 'bed'] },
  ]);
  assert.deepEqual(casa.filhos.find((n) => n.nome === 'Frases').flashcards, []);
  assert.deepEqual(contarEstrutura(e), { grupos: 3, baralhos: 4, flashcards: 3 });
});

test('flashcardsEscolhidos: conta só os dos baralhos marcados', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  const m = marcarTudo(a);
  assert.equal(flashcardsEscolhidos(DADOS, a, m), 3);
  assert.equal(flashcardsEscolhidos(DADOS, a, alternar(no(a, 'c1'), m)), 1);
});

test('infoDoNo: baralhos do grupo (ou "x de y") e flashcards do baralho', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  const m = marcarTudo(a);
  assert.equal(infoDoNo(no(a, 'cas'), m, FLASH), '2 baralhos');
  assert.equal(infoDoNo(no(a, 'cas'), alternar(no(a, 'c2'), m), FLASH), '1 de 2 baralhos');
  assert.equal(infoDoNo(no(a, 'ani'), m, FLASH), '1 baralho');
  assert.equal(infoDoNo(no(a, 'vaz'), m, FLASH), 'vazio');
  assert.equal(infoDoNo(no(a, 'c1'), m, FLASH), '2 flashcards');
  assert.equal(infoDoNo(no(a, 'a1'), m, FLASH), '1 flashcard');
  assert.equal(infoDoNo(no(a, 'c2'), m, FLASH), '0 flashcards');
});

test('planoDeCriacao: por nível (pais antes dos filhos), ids novos, flashcards nos baralhos novos', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  const e = montarEstrutura(DADOS, 'esp', marcarTudo(a), { comFlashcards: true });
  let n = 0;
  const p = planoDeCriacao(e, { nome: 'Francês', paiId: 'ing' }, () => `n${(n += 1)}`);
  assert.equal(p.raizId, 'n1');
  assert.deepEqual(p.niveis[0], [{ id: 'n1', nome: 'Francês', e_grupo: true, pai_id: 'ing', limites_do_grupo: true, novos_dia: 15, revisoes_dia: 150 }]);
  assert.deepEqual(p.niveis[1].map((l) => [l.nome, l.e_grupo, l.pai_id]), [['Animales', true, 'n1'], ['Casa', true, 'n1'], ['Vazio', true, 'n1'], ['Verbos', false, 'n1']]);
  const casa = p.niveis[1].find((l) => l.nome === 'Casa');
  assert.deepEqual(p.niveis[2].filter((l) => l.pai_id === casa.id).map((l) => l.nome), ['Frases', 'Vocabulario']);
  const voc = p.niveis[2].find((l) => l.pai_id === casa.id && l.nome === 'Vocabulario');
  assert.deepEqual([voc.fator, voc.novos_dia, voc.revisoes_dia], [2.3, 10, 100]);
  assert.deepEqual(p.flashcards.filter((f) => f.baralho_id === voc.id).map((f) => f.frente), ['casa', 'mesa']);
  assert.ok(p.flashcards.every((f) => f.card_id === null && Array.isArray(f.alternativas)));
  assert.equal(p.flashcards.length, 3);
});

test('planoDeCriacao aguenta estrutura incompleta (vinda do banco): usa os padrões', () => {
  const p = planoDeCriacao({ filhos: [{ nome: 'Solto' }, { nome: 'G', grupo: true }] }, { nome: 'Novo' }, (() => { let i = 0; return () => `x${(i += 1)}`; })());
  assert.deepEqual(p.niveis[0], [{ id: 'x1', nome: 'Novo', e_grupo: true, pai_id: null, limites_do_grupo: false, novos_dia: 20, revisoes_dia: 200 }]);
  assert.deepEqual(p.niveis[1], [
    { id: 'x2', nome: 'Solto', e_grupo: false, pai_id: 'x1', fator: 2.5, novos_dia: 20, revisoes_dia: 200 },
    { id: 'x3', nome: 'G', e_grupo: true, pai_id: 'x1', limites_do_grupo: false, novos_dia: 20, revisoes_dia: 200 },
  ]);
  assert.deepEqual(p.flashcards, []);
});

test('nomeLivre: o próprio nome se estiver livre naquele grupo; senão, com número', () => {
  assert.equal(nomeLivre(BARALHOS, 'Francês', null), 'Francês');
  assert.equal(nomeLivre(BARALHOS, 'Espanhol', null), 'Espanhol 2');
  assert.equal(nomeLivre(BARALHOS, 'Espanhol', 'ing'), 'Espanhol');
  assert.equal(nomeLivre([...BARALHOS, G('e2', 'Espanhol 2', null)], 'Espanhol', null), 'Espanhol 3');
});

test('descricaoDoModelo: grupos e baralhos de dentro, e se leva os flashcards', () => {
  const a = arvoreDoGrupo(BARALHOS, 'esp');
  assert.equal(descricaoDoModelo({ estrutura: montarEstrutura(DADOS, 'esp', marcarTudo(a)), com_flashcards: false }), '3 grupos · 4 baralhos');
  assert.equal(descricaoDoModelo({ estrutura: montarEstrutura(DADOS, 'esp', marcarTudo(a), { comFlashcards: true }), com_flashcards: true }), '3 grupos · 4 baralhos · com flashcards');
  assert.equal(descricaoDoModelo({ estrutura: { filhos: [{ nome: 'Só', grupo: false }] }, com_flashcards: false }), '1 baralho');
  assert.equal(descricaoDoModelo({ estrutura: null }), 'vazio');
});

test('arvoreDoGrupo: como na lista de Flashcards, grupos antes dos baralhos, cada um em ordem alfabética', () => {
  const b = [G('r', 'Raiz', null), D('d1', 'Adjetivos', 'r'), G('g2', 'Verbos', 'r'), G('g1', 'Casa', 'r'), D('d2', 'Zumbido', 'r')];
  assert.deepEqual(arvoreDoGrupo(b, 'r').map((n) => n.nome), ['Casa', 'Verbos', 'Adjetivos', 'Zumbido']);
});
