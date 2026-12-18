// Repetição antiga: até dez/2026 o app tinha "Repetir toda semana" (regras na tabela `commitments`, com os dias
// desenhados na hora). Agora, para repetir, aplica-se um modelo. A migração migracao-2026-12-fim-da-repeticao.sql
// transformou cada dia das regras em bloco normal até FIM_DA_REPETICAO; aqui o mesmo, para um backup antigo.
import { ocorrenciasDeCompromissos } from './calendario.js';

export const FIM_DA_REPETICAO = '2026-12-20';

// O id que a migração dá ao dia: o da regra com a data no lugar de 8 dígitos. Assim, restaurar o mesmo backup de
// novo, ou um backup de antes da migração, não duplica os dias.
export const idDoDia = (regraId, data) => `${regraId.slice(0, 24)}${data.replaceAll('-', '')}${regraId.slice(32)}`;

// Blocos de um backup antigo sem as regras: cada dia de cada regra que ainda não está gravado vira um bloco
// planejado (até FIM_DA_REPETICAO); os gravados — marcados, editados ou excluídos só naquele dia — ficam como
// estão, sem apontar para a regra.
export function blocosSemRepeticao(commitments, blocks) {
  const gravados = new Set(blocks.filter((b) => b.commitment_id).map((b) => `${b.commitment_id}|${b.date}`));
  const novos = commitments.flatMap((c) => {
    const ate = c.valid_to && c.valid_to < FIM_DA_REPETICAO ? c.valid_to : FIM_DA_REPETICAO;
    return ocorrenciasDeCompromissos([c], c.valid_from, ate)
      .filter((o) => !gravados.has(`${c.id}|${o.date}`))
      .map(({ virtual: _v, commitment_id: _r, ...o }) => ({ id: idDoDia(c.id, o.date), ...o }));
  });
  return [...blocks.map((b) => (b.commitment_id ? { ...b, commitment_id: null } : b)), ...novos];
}
