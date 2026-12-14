import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isoDe, somaDias, diaDaSemana, inicioDaSemana, diasDaSemana, horaTexto, minutosDe,
} from '../../js/regras/datas.js';

test('isoDe: 23h30 local não vira o dia seguinte', () => {
  assert.equal(isoDe(new Date(2026, 10, 16, 23, 30)), '2026-11-16');
});

test('diaDaSemana: segunda é 1', () => {
  assert.equal(diaDaSemana('2026-11-16'), 1);
});

test('diaDaSemana: domingo é 7', () => {
  assert.equal(diaDaSemana('2026-11-22'), 7);
});

test('inicioDaSemana: domingo volta para a segunda', () => {
  assert.equal(inicioDaSemana('2026-11-22'), '2026-11-16');
});

test('inicioDaSemana: segunda fica na própria segunda', () => {
  assert.equal(inicioDaSemana('2026-11-16'), '2026-11-16');
});

test('somaDias: vira o ano', () => {
  assert.equal(somaDias('2026-12-29', 5), '2027-01-03');
});

test('inicioDaSemana: atravessa a virada do ano', () => {
  assert.equal(inicioDaSemana('2027-01-01'), '2026-12-28');
});

test('diasDaSemana: começa na segunda', () => {
  assert.deepEqual(diasDaSemana('2026-11-18').slice(0, 2), ['2026-11-16', '2026-11-17']);
});

test('horaTexto: 390 vira 06:30', () => {
  assert.equal(horaTexto(390), '06:30');
});

test('minutosDe: 22:00 vira 1320', () => {
  assert.equal(minutosDe('22:00'), 1320);
});

test('rótulos da semana e do dia', async () => {
  const { rotuloSemana, rotuloDia, diasDaSemana } = await import('../../js/regras/datas.js');
  assert.equal(rotuloSemana(diasDaSemana('2026-11-18')), '16 a 22 de novembro');
  assert.equal(rotuloSemana(diasDaSemana('2026-12-02')), '30 de novembro a 6 de dezembro');
  assert.equal(rotuloDia('2026-11-16'), 'segunda-feira, 16 de novembro');
  assert.equal(rotuloDia('2026-11-15'), 'domingo, 15 de novembro');
});

// ---- Datas bonitas (chips de data do card e dos itens) ----
import { dataBonita, diaDoInstante, instanteDoDia } from '../../js/regras/datas.js';

test('dataBonita: hoje, ontem e amanhã por extenso', () => {
  assert.equal(dataBonita('2026-12-11', '2026-12-11'), 'Hoje');
  assert.equal(dataBonita('2026-12-10', '2026-12-11'), 'Ontem');
  assert.equal(dataBonita('2026-12-12', '2026-12-11'), 'Amanhã');
});

test('dataBonita: outros dias com mês abreviado, ano só se for outro', () => {
  assert.equal(dataBonita('2026-12-03', '2026-12-11'), '3 de dez.');
  assert.equal(dataBonita('2026-05-20', '2026-12-11'), '20 de mai.');
  assert.equal(dataBonita('2025-11-30', '2026-12-11'), '30 de nov. de 2025');
  assert.equal(dataBonita('2027-01-01', '2026-12-31'), 'Amanhã');
  assert.equal(dataBonita('2027-01-02', '2026-12-31'), '2 de jan. de 2027');
});

test('diaDoInstante: o dia é o do fuso do aparelho, não o de UTC', () => {
  // 01:30 UTC do dia 12 ainda é dia 11 em São Paulo (UTC-3)
  assert.equal(diaDoInstante('2026-12-12T01:30:00.000Z'), '2026-12-11');
  assert.equal(diaDoInstante('2026-12-11T15:00:00+00:00'), '2026-12-11');
  assert.equal(diaDoInstante(null), null);
});

test('instanteDoDia: volta para o mesmo dia e cai no meio do dia', () => {
  const ins = instanteDoDia('2026-12-03');
  assert.equal(diaDoInstante(ins), '2026-12-03');
  assert.equal(new Date(ins).getHours(), 12);
});

// ---- Calendário bonito (igual ao do controle financeiro) ----
import { dataExtensa, gradeDoMes } from '../../js/regras/datas.js';

test('dataExtensa: "dom, 20 de dez. de 2026"', () => {
  assert.equal(dataExtensa('2026-12-20'), 'dom, 20 de dez. de 2026');
  assert.equal(dataExtensa('2026-12-03'), 'qui, 03 de dez. de 2026');
  assert.equal(dataExtensa('2027-05-01'), 'sáb, 01 de mai. de 2027');
});

test('gradeDoMes: domingo primeiro, com espaços antes do dia 1', () => {
  const g = gradeDoMes(2026, 12);
  assert.equal(g.vazios, 2); // 1/12/2026 é terça
  assert.equal(g.dias.length, 31);
  assert.equal(g.dias[0], '2026-12-01'); assert.equal(g.dias[30], '2026-12-31');
  assert.equal(gradeDoMes(2026, 11).vazios, 0); // 1/11/2026 é domingo
  assert.equal(gradeDoMes(2028, 2).dias.length, 29);
});
