import test from 'node:test';
import assert from 'node:assert/strict';
import { posicionar, arrumarVertical, trechoVisivel } from '../../js/regras/calendario.js';

// Computador: faixa de 2 h com 132 px => 1,1 px por minuto; o bloco de 30 min tem 33 - 8 = 25 px.
const OPC = { pxPorMin: 1.1, inicio: 360, alturaCurto: 25, minimoCurto: 20, minimoNormal: 40 };
const y = (min) => Math.round((min - OPC.inicio) * OPC.pxPorMin);
const bl = (id, ini, fim) => ({ id, start_min: ini, end_min: fim });
const fim = (x) => x.topo + x.altura;

// Devolve { id: { topo, altura, b } } já com a geometria de `posicionar`.
function arrumar(blocos, opc = {}) {
  const dispostos = posicionar(blocos);
  const v = arrumarVertical(dispostos, { ...OPC, ...opc });
  return Object.fromEntries(dispostos.map((b, i) => [b.id, { ...v[i], b }]));
}

test('blocos normais ficam no horário, com 4 px de folga em cima e embaixo', () => {
  const r = arrumar([bl('a', 540, 600), bl('b', 600, 630)]);
  assert.deepEqual([r.a.topo, r.a.altura], [y(540) + 4, 58]);
  assert.deepEqual([r.b.topo, r.b.altura], [y(600) + 4, 25]);
});

test('bloco de até 15 min tem a altura de um bloco de 30 min e fica no horário quando está solto', () => {
  const r = arrumar([bl('m', 690, 695), bl('t', 750, 780)]);
  assert.equal(r.m.altura, r.t.altura);
  assert.equal(r.m.altura, OPC.alturaCurto);
  assert.equal(r.m.topo, y(690) + 4);
});

test('bloco de 16 a 30 min nunca fica menor que uma linha', () => {
  const r = arrumar([bl('a', 600, 620)]);
  assert.equal(r.a.altura, OPC.minimoCurto);
});

test('bloco longo respeita a altura mínima do CSS (a conta tem de bater com o que a tela desenha)', () => {
  const r = arrumar([bl('a', 540, 575)]);
  assert.equal(r.a.altura, OPC.minimoNormal);
});

test('bloco pequeno logo antes de outro, com espaço em cima, sobe e termina 8 px acima dele', () => {
  const r = arrumar([bl('m', 535, 540), bl('d', 540, 600)]);
  assert.ok(r.m.topo < y(535) + 4, 'subiu');
  assert.equal(fim(r.m) + 8, r.d.topo);
  assert.deepEqual([r.d.topo, r.d.altura], [y(540) + 4, 58], 'o bloco grande não se mexe');
});

test('bloco pequeno sem espaço em cima fica no horário e empurra o seguinte, que mantém o fim', () => {
  const r = arrumar([bl('a', 480, 535), bl('m', 535, 540), bl('d', 540, 620)]);
  assert.equal(r.m.topo, y(535) + 4);
  assert.equal(r.d.topo, fim(r.m) + 8);
  assert.equal(fim(r.d), y(540) + 4 + 80, 'o fim de Depois continua onde estava');
});

test('vários pequenos em fila: nenhum cobre o outro nem o bloco grande do fim', () => {
  const r = arrumar([bl('a', 480, 535), bl('m1', 535, 540), bl('m2', 540, 545), bl('d', 545, 620)]);
  assert.equal(r.m1.topo, y(535) + 4);
  assert.ok(r.m2.topo >= fim(r.m1) + 8);
  assert.ok(r.d.topo >= fim(r.m2) + 8);
});

test('empurrar um bloco não o deixa menor que a altura mínima, e quem vem depois também é empurrado', () => {
  const r = arrumar([bl('a', 480, 535), bl('m', 535, 540), bl('d', 540, 575), bl('e', 575, 640)]);
  assert.ok(r.d.altura >= OPC.minimoNormal);
  assert.ok(r.e.topo >= fim(r.d) + 8);
});

test('bloco pequeno dentro de outro (fundo) fica no horário dele e o de fundo não se mexe', () => {
  const r = arrumar([bl('f', 540, 960), bl('t', 600, 605)]);
  assert.equal(r.t.topo, y(600) + 4);
  assert.deepEqual([r.f.topo, r.f.altura], [y(540) + 4, Math.round(420 * OPC.pxPorMin) - 8]);
});

test('pequeno e grande que começam juntos ficam lado a lado, sem empurrar', () => {
  const r = arrumar([bl('m', 540, 545), bl('d', 540, 600)]);
  assert.equal(r.m.topo, y(540) + 4);
  assert.equal(r.d.topo, y(540) + 4);
});

test('celular: o bloco pequeno acompanha a altura do bloco de 30 min daquela tela', () => {
  const cel = { pxPorMin: 1.2, alturaCurto: 28, minimoNormal: 52 };
  const r = arrumar([bl('m', 690, 695), bl('t', 750, 780)], cel);
  assert.equal(r.m.altura, 28);
  assert.equal(r.t.altura, 28);
});

// Gerador simples e repetível (mulberry32) para sortear dias variados.
function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('qualquer dia: nenhum bloco pequeno cobre outro bloco que vem depois dele na mesma coluna', () => {
  for (let semente = 1; semente <= 300; semente += 1) {
    const rnd = sorteio(semente);
    const n = 2 + Math.floor(rnd() * 9);
    const blocos = Array.from({ length: n }, (_, i) => {
      const ini = 360 + 5 * Math.floor(rnd() * 150);
      const dur = [5, 5, 10, 15, 20, 30, 45, 60, 120][Math.floor(rnd() * 9)];
      return bl(`b${i}`, ini, ini + dur);
    });
    const dispostos = posicionar(blocos);
    const v = arrumarVertical(dispostos, OPC);
    dispostos.forEach((p, i) => {
      assert.ok(Number.isFinite(v[i].topo) && Number.isFinite(v[i].altura), `semente ${semente}: números válidos`);
      const dur = p.end_min - p.start_min;
      if (dur <= 15) assert.equal(v[i].altura, OPC.alturaCurto, `semente ${semente}: pequeno com altura de bloco de 30 min`);
      dispostos.forEach((o, j) => {
        const irmaos = p.camada === o.camada && p.recuo === o.recuo && p.indice !== o.indice;
        if (i === j || dur > 15 || o.start_min < p.end_min || irmaos) return;
        assert.ok(v[j].topo >= fim(v[i]) + 8 - 1e-9,
          `semente ${semente}: ${o.id} (${o.start_min}) cobre o pequeno ${p.id} (${p.start_min})`);
      });
    });
  }
});

test('qualquer dia: ninguém sobe além do horário, a não ser o pequeno que sai de cima do bloco seguinte', () => {
  for (let semente = 1; semente <= 300; semente += 1) {
    const rnd = sorteio(1000 + semente);
    const n = 2 + Math.floor(rnd() * 9);
    const blocos = Array.from({ length: n }, (_, i) => {
      const ini = 360 + 5 * Math.floor(rnd() * 150);
      return bl(`b${i}`, ini, ini + [5, 10, 15, 20, 30, 45, 60, 120][Math.floor(rnd() * 8)]);
    });
    const dispostos = posicionar(blocos);
    const v = arrumarVertical(dispostos, OPC);
    dispostos.forEach((b, i) => {
      if (b.end_min - b.start_min > 15) assert.ok(v[i].topo >= y(b.start_min) + 4 - 1e-9, `semente ${semente}: ${b.id} subiu`);
    });
  }
});

test('trechoVisivel: sem nada por cima, o vão fica como está', () => {
  assert.deepEqual(trechoVisivel(100, 160, []), { topo: 100, base: 160 });
});

test('trechoVisivel: bloco que invade o começo do vão empurra o topo para baixo dele (com folga)', () => {
  assert.deepEqual(trechoVisivel(100, 160, [{ topo: 90, fim: 125 }]), { topo: 128, base: 160 });
});

test('trechoVisivel: vão pequeno que nenhum bloco toca fica como está', () => {
  assert.deepEqual(trechoVisivel(100, 116, [{ topo: 10, fim: 60 }, { topo: 130, fim: 200 }]), { topo: 100, base: 116 });
});

test('trechoVisivel: o que sobra pequeno demais some, e o vão todo coberto também', () => {
  assert.equal(trechoVisivel(100, 160, [{ topo: 90, fim: 150 }]), null);
  assert.equal(trechoVisivel(100, 160, [{ topo: 90, fim: 200 }]), null);
});

test('trechoVisivel: com um bloco no meio, fica o pedaço maior', () => {
  assert.deepEqual(trechoVisivel(100, 220, [{ topo: 110, fim: 130 }]), { topo: 133, base: 220 });
});
