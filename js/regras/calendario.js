import { somaDias, diaDaSemana } from './datas.js';

// Repetição antiga (até dez/2026, ver repeticao-antiga.js): as duas funções abaixo desenham os dias das regras de
// "Repetir toda semana". O app não usa mais; ficam para a função "lembretes" (que as leva para o index.ts e segue
// lendo a tabela, agora vazia) e para converter um backup antigo.
export function ocorrenciasDeCompromissos(commitments, de, ate) {
  const saida = [];
  for (const c of commitments) {
    for (let dia = de; dia <= ate; dia = somaDias(dia, 1)) {
      if (dia < c.valid_from) continue;
      if (c.valid_to && dia > c.valid_to) continue;
      if (!c.days.includes(diaDaSemana(dia))) continue;
      saida.push({
        virtual: true,
        commitment_id: c.id,
        date: dia,
        start_min: c.start_min,
        end_min: c.end_min,
        // Sem separação estudo/compromisso na tela: com card é estudo (conta no progresso do card).
        kind: c.card_id ? 'study' : 'commitment',
        card_id: c.card_id || null,
        baralho_id: c.baralho_id || null,
        lembrete_min: c.lembrete_min ?? null,
        title: c.title,
        category_id: c.category_id,
        status: 'planned',
        instead_note: '',
      });
    }
  }
  return saida;
}

export function blocosDoPeriodo(commitments, blocks, de, ate) {
  const noPeriodo = blocks.filter((b) => b.date >= de && b.date <= ate);
  // Qualquer bloco gravado de um compromisso (inclusive cancelado) sobrepõe a ocorrência virtual do dia.
  const gravados = new Set(noPeriodo.filter((b) => b.commitment_id).map((b) => `${b.commitment_id}|${b.date}`));
  const virtuais = ocorrenciasDeCompromissos(commitments, de, ate)
    .filter((v) => !gravados.has(`${v.commitment_id}|${v.date}`));
  return [...noPeriodo.filter((b) => !b.cancelled), ...virtuais]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start_min - b.start_min));
}

// Os blocos do período, na ordem do dia. Cancelado é um dia que foi excluído de uma repetição antiga: fica escondido.
export function blocosNoPeriodo(blocks, de, ate) {
  return blocks.filter((b) => b.date >= de && b.date <= ate && !b.cancelled)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start_min - b.start_min));
}

export function horariosLivres(blocosDoDia, inicio, fim) {
  const ordenados = [...blocosDoDia].sort((a, b) => a.start_min - b.start_min);
  const livres = [];
  let cursor = inicio;
  for (const b of ordenados) {
    if (b.start_min > cursor) livres.push({ start_min: cursor, end_min: Math.min(b.start_min, fim) });
    cursor = Math.max(cursor, b.end_min);
    if (cursor >= fim) break;
  }
  if (cursor < fim) livres.push({ start_min: cursor, end_min: fim });
  return livres.filter((l) => l.end_min > l.start_min);
}

// Trecho livre do dia (entre blocos) que contém o minuto tocado; null se o toque caiu num bloco
// ou num vão menor que `minimo` minutos. É o que deixa marcar algo num espaço entre dois blocos.
export function trechoLivreNoMinuto(blocosDoDia, minuto, inicio, fim, minimo = 15) {
  const achado = horariosLivres(blocosDoDia, inicio, fim).find((l) => minuto >= l.start_min && minuto < l.end_min);
  return achado && achado.end_min - achado.start_min >= minimo ? achado : null;
}

export function faixasDaSemana(blocosDoDia, inicio, fim, faixa) {
  const faixas = [];
  for (let ini = inicio; ini < fim; ini += faixa) {
    const end = Math.min(ini + faixa, fim);
    const blocos = blocosDoDia.filter((b) => b.start_min < end && b.end_min > ini);
    const livre_min = horariosLivres(blocos, ini, end).reduce((s, l) => s + l.end_min - l.start_min, 0);
    faixas.push({ start_min: ini, end_min: end, blocos, livre_min });
  }
  return faixas;
}

export function limitesDoDia(blocosDoDia, inicio, fim) {
  return {
    inicio: Math.min(inicio, ...blocosDoDia.map((b) => b.start_min)),
    fim: Math.max(fim, ...blocosDoDia.map((b) => b.end_min)),
  };
}

// Dois blocos que começam a menos disto um do outro ficam lado a lado (nunca um "dentro" do outro).
const MESMO_INICIO_MIN = 30;

// `a` contém `b` quando `b` começa pelo menos 30 min depois de `a` e termina até o fim de `a`.
// O estudo feito no lugar de um não feito fica dentro dele mesmo começando junto (o não feito vira a casca).
const noLugarDe = (a, b) => b.no_lugar_de === a.id && a.status === 'missed' && b.start_min >= a.start_min && b.end_min <= a.end_min;
const contem = (a, b) => a !== b && (noLugarDe(a, b) || (b.start_min - a.start_min >= MESMO_INICIO_MIN && b.end_min <= a.end_min));

// Geometria dos blocos de um dia, no estilo das agendas de e-mail:
// - quem contém outro é `fundo` e fica embaixo; o contido fica por cima com a largura inteira;
// - blocos que começam juntos (< 30 min) dividem a largura (`indice` de `total`);
// - blocos que se cruzam com inícios distantes ficam em cascata (`recuo` = nível, a tela converte em px).
// `camada` ordena a pilha: contido acima de quem o contém; na cascata, quem começa depois fica acima.
export function posicionar(blocosDoDia) {
  const saida = blocosDoDia.map((b) => ({
    ...b,
    fundo: blocosDoDia.some((x) => contem(b, x)),
    profundidade: blocosDoDia.filter((x) => contem(x, b)).length,
    recuo: 0, indice: 0, total: 1, camada: 0,
  }));
  const niveis = [...new Set(saida.map((b) => b.profundidade))].sort((a, b) => a - b);
  for (const nivel of niveis) {
    const doNivel = saida.filter((b) => b.profundidade === nivel)
      .sort((a, b) => a.start_min - b.start_min || b.end_min - a.end_min);
    // Grupos de blocos que se encadeiam no tempo; dentro do grupo, "linhas" de blocos que começam juntos.
    let linhas = [];
    let fimGrupo = -1;
    const fecharGrupo = () => {
      linhas.forEach((linha, n) => linha.blocos.forEach((b, k) => {
        b.recuo = linha.recuo; b.indice = k; b.total = linha.blocos.length; b.camada = nivel * 1000 + n * 10 + 1;
      }));
      linhas = [];
    };
    for (const b of doNivel) {
      if (linhas.length && b.start_min >= fimGrupo) fecharGrupo();
      const atual = linhas[linhas.length - 1];
      if (atual && b.start_min - atual.inicio < MESMO_INICIO_MIN) {
        atual.blocos.push(b); atual.fim = Math.max(atual.fim, b.end_min);
      } else {
        const cruzadas = linhas.filter((l) => l.inicio < b.end_min && l.fim > b.start_min);
        const recuo = cruzadas.length ? 1 + Math.max(...cruzadas.map((l) => l.recuo)) : 0;
        linhas.push({ inicio: b.start_min, fim: b.end_min, recuo, blocos: [b] });
      }
      fimGrupo = Math.max(fimGrupo, b.end_min);
    }
    fecharGrupo();
  }
  return saida.map(({ profundidade, ...b }) => b);
}

// Novo horário a partir de `ini` (ex.: toque no corpo de um bloco): uma hora, até o próximo bloco que comece
// depois de `ini` ou o fim do período. Blocos que começam antes ou em `ini` ficam por baixo e não contam.
export function inicioMaisUmaHora(ini, blocosDoDia, fim) {
  const proximo = blocosDoDia.filter((b) => b.start_min > ini).reduce((m, b) => Math.min(m, b.start_min), Infinity);
  const end = Math.min(ini + 60, proximo, fim, 1440);
  return end > ini ? { start_min: ini, end_min: end } : null;
}

// Uma hora a partir de `ini`, sem entrar em bloco já marcado nem passar do fim do período.
export function umaHoraLivre(ini, blocosDoDia, fim) {
  // Blocos colados: repete até sair de todos (cada volta avança, então termina).
  let start = ini;
  for (let dentro = blocosDoDia.find((b) => b.start_min <= start && b.end_min > start); dentro;
    dentro = blocosDoDia.find((b) => b.start_min <= start && b.end_min > start)) start = dentro.end_min;
  const proximo = blocosDoDia.filter((b) => b.start_min > start).reduce((m, b) => Math.min(m, b.start_min), Infinity);
  const end = Math.min(start + 60, proximo, fim, 1440);
  return end > start ? { start_min: start, end_min: end } : null;
}

export function ajustarAFatia(min, fatia) {
  return Math.min(1440, Math.max(0, Math.round(min / fatia) * fatia));
}

// ---- Semana: regras de apresentação

// Madrugada: das 00:00 às 06:00, recolhida numa faixa só enquanto nada começa nela.
export const FIM_MADRUGADA = 360;
// Todo vão de 20 min ou mais entre blocos aparece pontilhado.
export const LIVRE_MIN = 20;

export function trechosLivres(blocos, inicio, fim) {
  return horariosLivres(blocos, inicio, fim).filter((l) => l.end_min - l.start_min >= LIVRE_MIN);
}

// ---- Semana: posição vertical dos blocos de um dia

// Até aqui o horário do bloco é menor que uma linha de texto.
const MINUSCULO_MIN = 15;

// Posição (`topo`) e `altura`, em px a partir do topo da coluna, de cada bloco de `blocos` (saída de `posicionar`), na mesma ordem.
// Todo bloco ocupa o horário dele, com `margem` px de folga em cima e embaixo. Só por legibilidade há três mínimos:
// o bloco de até 15 min tem a altura de um de 30 min (`alturaCurto`); o de 16 a 30 min, `minimoCurto`; o mais longo, `minimoNormal`
// (o que o CSS já impõe). Como o mínimo passa do horário, o bloco poderia cobrir o que vem depois dele na mesma coluna. Para isso não acontecer:
//  1. o bloco pequeno solto sobe e termina `respiro` px acima do seguinte, se houver espaço livre antes dele;
//  2. senão ele fica no horário e quem vem depois desce (mantendo o fim, até o mínimo), em cascata.
// Um pequeno dentro de outro bloco (ex.: um de 5 min dentro de um de 2 h) fica sempre no horário dele; lado a lado nunca empurra.
export function arrumarVertical(blocos, {
  pxPorMin, inicio, alturaCurto, minimoCurto = 20, minimoNormal = 0, margem = 4, respiro = 8, folgaMinima = 2,
}) {
  const y = (min) => Math.round((min - inicio) * pxPorMin);
  const itens = blocos.map((b) => {
    const dur = b.end_min - b.start_min;
    const minimo = dur <= MINUSCULO_MIN ? alturaCurto : dur <= 30 ? minimoCurto : minimoNormal;
    const topo = y(b.start_min) + margem;
    const altura = Math.max(minimo, Math.round(dur * pxPorMin) - 2 * margem);
    return { b, dur, minimo, topo, altura, fimNatural: topo + altura, empurrado: false };
  });
  const ordem = [...itens].sort((p, q) => p.b.start_min - q.b.start_min || p.b.end_min - q.b.end_min);
  const fim = (x) => x.topo + x.altura;
  const depois = (p, o) => o.b.start_min >= p.b.end_min; // `o` começa quando `p` termina ou mais tarde
  const irmaos = (p, o) => p.b.camada === o.b.camada && p.b.recuo === o.b.recuo && p.b.indice !== o.b.indice; // lado a lado
  const minusculo = (x) => x.dur <= MINUSCULO_MIN;
  const dentroDe = (t) => ordem.some((x) => x !== t && x.b.start_min <= t.b.start_min && x.b.end_min >= t.b.end_min);

  // Do mais cedo para o mais tarde: quando chega a vez de um bloco, tudo o que termina antes dele já está no lugar final.
  for (const o of ordem) {
    for (const p of ordem) {
      if (p === o || !depois(p, o) || irmaos(p, o)) continue;
      const piso = fim(p) + (minusculo(p) || p.empurrado ? respiro : folgaMinima);
      if (o.topo >= piso) continue;
      o.topo = piso;
      o.altura = Math.max(o.minimo, o.fimNatural - piso);
      o.empurrado = true;
    }
    if (!minusculo(o) || o.empurrado || dentroDe(o)) continue;
    const seguintes = ordem.filter((x) => x !== o && depois(o, x) && !irmaos(o, x) && x.topo < fim(o) + respiro);
    if (!seguintes.length) continue;
    const novoTopo = Math.min(...seguintes.map((x) => x.topo)) - respiro - o.altura;
    const cabe = novoTopo >= margem && !ordem.some((x) => x !== o && !seguintes.includes(x) && depois(x, o) && !irmaos(x, o) && fim(x) + respiro > novoTopo);
    if (cabe) o.topo = novoTopo;
  }
  return itens.map(({ topo, altura }) => ({ topo, altura }));
}

// Parte de um vão "Livre" (de `topo` a `base`, em px) que nenhum bloco cobre: `ocupados` são { topo, fim } já no lugar final.
// Devolve o maior pedaço livre, deixando `folga` px de cada lado dos blocos, ou null se sobrar menos que `minimo` px (o texto não cabe).
// Um vão que nenhum bloco toca volta como está, mesmo se for menor que `minimo`.
export function trechoVisivel(topo, base, ocupados, { folga = 3, minimo = 18 } = {}) {
  let livres = [{ topo, base }];
  for (const o of ocupados) {
    const de = o.topo - folga;
    const ate = o.fim + folga;
    livres = livres.flatMap((l) => (ate <= l.topo || de >= l.base ? [l]
      : [{ topo: l.topo, base: Math.min(l.base, de) }, { topo: Math.max(l.topo, ate), base: l.base }].filter((q) => q.base > q.topo)));
  }
  const maior = livres.sort((a, b) => (b.base - b.topo) - (a.base - a.topo))[0];
  return maior && maior.base - maior.topo >= Math.min(minimo, base - topo) ? maior : null;
}

export function temBlocoAte(blocos, limite) {
  return blocos.some((b) => b.start_min < limite);
}

// Título de bloco: sem limite prático ao escrever (só um teto técnico); na agenda o que não couber é cortado com "…".
export const LIMITE_TITULO = 120;

// Bloco curto: 30 min ou menos. Desenhado numa linha, com horário e título cortado em "…" se não couber.
export const ehCurto = (b) => b.end_min - b.start_min <= 30;

// Texto e barra do cabeçalho do dia. Com algo cumprido (ou dia que já passou): "4 de 5 cumpridos"; senão "4 blocos".
export function resumoDoDia(blocos, { passado = false } = {}) {
  const total = blocos.length;
  const cumpridos = blocos.filter((b) => b.status === 'done').length;
  const pct = total ? Math.round((cumpridos / total) * 100) : 0;
  if (!total) return { total, cumpridos, pct, texto: 'Sem blocos' };
  const texto = cumpridos > 0 || passado ? `${cumpridos} de ${total} cumpridos` : `${total} ${total === 1 ? 'bloco' : 'blocos'}`;
  return { total, cumpridos, pct, texto };
}

// Blocos do dia que mudam ao marcar o dia inteiro: os que ainda não estão no estado pedido.
export function blocosParaMarcar(blocos, novo) {
  return blocos.filter((b) => (b.status || 'planned') !== novo);
}

// Não feito: um campo só, "O que aconteceu?". Blocos antigos tinham dois ("por que não fez" e "o que fez no lugar"):
// aqui eles viram um texto só, o porquê primeiro, sem repetir quando os dois são iguais.
export function oQueAconteceu(b) {
  const partes = [(b.motivo || '').trim(), (b.instead_note || '').trim()].filter(Boolean);
  return [...new Set(partes)].join('\n');
}
