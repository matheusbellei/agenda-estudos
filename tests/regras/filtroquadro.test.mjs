import test from 'node:test';
import assert from 'node:assert/strict';
import { alternarSelecao, estadoDaCaixa, unidadesDoFiltro, cardPassa, contagemPorTag } from '../../js/regras/filtroquadro.js';

const cats = [
  { id: 'E', name: 'Estudos', color: '#111111', parent_id: null },
  { id: 'esp', name: 'Espanhol', color: '#222222', parent_id: 'E' },
  { id: 'ing', name: 'Inglês', color: '#333333', parent_id: 'E' },
  { id: 'L', name: 'Lazer', color: '#444444', parent_id: null },
];

test('marcar a tag marca as subtags; desmarcar limpa tudo', () => {
  const a = alternarSelecao(cats, new Set(), 'E');
  assert.deepEqual([...a].sort(), ['E', 'esp', 'ing']);
  assert.equal(alternarSelecao(cats, a, 'E').size, 0);
});

test('marcar todas as subtags marca a tag; tirar uma deixa a caixa parcial', () => {
  let s = alternarSelecao(cats, new Set(), 'esp');
  assert.equal(estadoDaCaixa(cats, s, 'E'), 'parcial');
  s = alternarSelecao(cats, s, 'ing');
  assert.equal(estadoDaCaixa(cats, s, 'E'), 'on');
  s = alternarSelecao(cats, s, 'ing');
  assert.equal(estadoDaCaixa(cats, s, 'E'), 'parcial');
  assert.equal(estadoDaCaixa(cats, s, 'L'), 'off');
});

test('unidades: tag inteira vira uma; subtag solta vira outra com nome completo', () => {
  assert.deepEqual(unidadesDoFiltro(cats, alternarSelecao(cats, new Set(), 'E')).map((u) => u.nome), ['Estudos']);
  assert.deepEqual(unidadesDoFiltro(cats, alternarSelecao(cats, new Set(), 'esp')).map((u) => u.nome), ['Estudos › Espanhol']);
});

test('cardPassa: sem filtro passa tudo; qualquer x todas', () => {
  const u = unidadesDoFiltro(cats, new Set(['esp', 'L']));
  assert.equal(cardPassa([], ['x'], 'qualquer'), true);
  assert.equal(cardPassa(u, ['esp'], 'qualquer'), true);
  assert.equal(cardPassa(u, ['esp'], 'todas'), false);
  assert.equal(cardPassa(u, ['esp', 'L'], 'todas'), true);
  assert.equal(cardPassa(u, ['ing'], 'qualquer'), false);
  const inteira = unidadesDoFiltro(cats, alternarSelecao(cats, new Set(), 'E'));
  assert.equal(cardPassa(inteira, ['E'], 'qualquer'), true); // card só com a tag mãe
  assert.equal(cardPassa(inteira, ['ing'], 'todas'), true);
});

test('contagemPorTag: mãe soma os cards das subtags sem repetir; arquivados e fixas ficam de fora', () => {
  const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c', archived: true }, { id: 'd', is_fixed: true }];
  const cc = [{ card_id: 'a', category_id: 'esp' }, { card_id: 'a', category_id: 'ing' }, { card_id: 'b', category_id: 'E' },
    { card_id: 'c', category_id: 'esp' }, { card_id: 'd', category_id: 'L' }];
  const c = contagemPorTag(cats, cards, cc);
  assert.equal(c.get('E'), 2);
  assert.equal(c.get('esp'), 1);
  assert.equal(c.get('ing'), 1);
  assert.equal(c.get('L'), 0);
});
