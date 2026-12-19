import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocosSemRepeticao, idDoDia, FIM_DA_REPETICAO } from '../../js/regras/repeticao-antiga.js';

const R1 = 'aaaaaaaa-1111-4111-8111-123456789abc';
const R2 = 'bbbbbbbb-2222-4222-8222-cccccccccccc';
const regra = (extra = {}) => ({
  id: R1, title: 'Trabalhar', category_id: 'k1', days: [1, 3], start_min: 480, end_min: 540, valid_from: '2026-12-07',
  valid_to: null, card_id: null, baralho_id: null, lembrete_min: 10, ...extra,
});
const novo = (date, extra = {}) => ({
  id: idDoDia(R1, date), date, start_min: 480, end_min: 540, kind: 'commitment', card_id: null, baralho_id: null, lembrete_min: 10,
  title: 'Trabalhar', category_id: 'k1', status: 'planned', instead_note: '', ...extra,
});

test('a repetição acaba no domingo, 20/12/2026 (a mesma data da migração)', () => {
  assert.equal(FIM_DA_REPETICAO, '2026-12-20');
});

test('idDoDia: o id da regra com a data no lugar de 8 dígitos, como na migração', () => {
  assert.equal(idDoDia(R1, '2026-12-07'), 'aaaaaaaa-1111-4111-8111-202612079abc');
});

test('cada dia da regra vira bloco normal até 20/12; os gravados ficam como estão, sem apontar para a regra', () => {
  const feito = { id: 'b1', date: '2026-12-09', start_min: 480, end_min: 540, kind: 'commitment', title: 'Trabalhar', commitment_id: R1, status: 'done', diario: 'foi bem' };
  const cancelado = { id: 'b2', date: '2026-12-14', start_min: 480, end_min: 540, kind: 'commitment', title: 'Trabalhar', commitment_id: R1, cancelled: true };
  const avulso = { id: 'b3', date: '2026-12-10', start_min: 600, end_min: 660, kind: 'commitment', title: 'Médico', commitment_id: null };
  assert.deepEqual(blocosSemRepeticao([regra()], [feito, cancelado, avulso]), [
    { ...feito, commitment_id: null },
    { ...cancelado, commitment_id: null },   // continua escondido e o dia não volta
    avulso,
    novo('2026-12-07'),
    novo('2026-12-16'),
  ]);   // 21/12 em diante: nada
});

test('regra com card vira estudo; com fim antes de 20/12 para no fim; começando depois de 20/12 não vira nada', () => {
  const estudo = { ...regra({ id: R2, title: 'Estudar', days: [7], valid_from: '2026-11-29', valid_to: '2026-12-06', card_id: 'c1', baralho_id: 'd1', category_id: null, lembrete_min: null }) };
  const futura = regra({ id: 'cccccccc-3333-4333-8333-dddddddddddd', valid_from: '2027-01-04' });
  const blocos = blocosSemRepeticao([estudo, futura], []);
  assert.deepEqual(blocos.map((b) => [b.id, b.date, b.kind, b.card_id, b.baralho_id]), [
    [idDoDia(R2, '2026-11-29'), '2026-11-29', 'study', 'c1', 'd1'],
    [idDoDia(R2, '2026-12-06'), '2026-12-06', 'study', 'c1', 'd1'],
  ]);
});

test('sem regras, bloco que ainda apontava para uma regra fica solto', () => {
  assert.deepEqual(blocosSemRepeticao([], [{ id: 'b1', date: '2026-12-09', commitment_id: R1 }]), [{ id: 'b1', date: '2026-12-09', commitment_id: null }]);
});
