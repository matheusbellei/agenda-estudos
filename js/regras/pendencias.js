// Pendências do Compensado: bloco marcado como "Compensado" fica pendente até a pessoa dizer qual bloco o compensou
// (`compensado_em`) ou que não vai repor (vira "não feito", com a mensagem no "O que aconteceu?").
import { oQueAconteceu } from './calendario.js';
import { diaCurto, horaTexto } from './datas.js';

export const NAO_VOU_REPOR = 'Não vou repor';

// Quem pode compensar outro bloco: planejado ou cumprido, de qualquer dia.
export const podeCompensar = (b) => !b.cancelled && ['planned', 'done'].includes(b.status || 'planned');

// O bloco que compensou `b`, ou null. Se ele foi apagado, virou não feito ou também foi compensado, não vale mais: a pendência volta.
export function quemCompensou(b, blocks) {
  if (b.status !== 'compensated' || !b.compensado_em) return null;
  return blocks.find((x) => x.id === b.compensado_em && podeCompensar(x)) || null;
}

const maisAntigo = (a, b) => a.date.localeCompare(b.date) || a.start_min - b.start_min;

// Compensados que ainda esperam uma resposta, do mais antigo ao mais novo.
export function pendentes(blocks) {
  return blocks.filter((b) => b.status === 'compensated' && !b.cancelled && !quemCompensou(b, blocks)).sort(maisAntigo);
}

// O caminho contrário: as tarefas que `b` compensa, da mais antiga à mais nova.
export function compensadosPor(b, blocks) {
  if (!podeCompensar(b)) return [];
  return blocks.filter((x) => x.status === 'compensated' && !x.cancelled && x.compensado_em === b.id).sort(maisAntigo);
}

// A mensagem é uma linha do texto "O que aconteceu?": entra e sai sem mexer no que a pessoa já tinha escrito.
export const temMensagem = (texto) => texto.split('\n').includes(NAO_VOU_REPOR);
export const semMensagem = (texto) => texto.split('\n').filter((l) => l !== NAO_VOU_REPOR).join('\n').trim();
export const comMensagem = (texto) => [semMensagem(texto), NAO_VOU_REPOR].filter(Boolean).join('\n');
export const naoVaiRepor = (b) => b.status === 'missed' && temMensagem(oQueAconteceu(b));

// O que o bloco diz no calendário sobre a compensação; '' quando não há nada a dizer.
export function etiquetaDoBloco(b, blocks) {
  if (b.status === 'compensated') {
    const quem = quemCompensou(b, blocks);
    if (!quem) return 'Falta compensar';
    return quem.date === b.date ? `Compensado às ${horaTexto(quem.start_min)}` : `Compensado: ${diaCurto(quem.date)}`;
  }
  if (naoVaiRepor(b)) return NAO_VOU_REPOR;
  const compensados = compensadosPor(b, blocks);
  if (!compensados.length) return '';
  return `Compensa ${compensados.length > 1 ? `${compensados.length} tarefas` : compensados[0].title || 'outro bloco'}`;
}
