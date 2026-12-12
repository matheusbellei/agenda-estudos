// Chip de data (vencimento e conclusão do card, conclusão dos itens): mostra a data por extenso curto ("Hoje", "3 de dez.")
// num selo colorido, em vez do campo cinza do sistema. Tocar no selo abre o calendário do aparelho para trocar a data.
import { criar } from './quadro.js';
import { dataBonita } from '../regras/datas.js';

// opcoes: id (do campo de data, para testes), rotulo, icone (Tabler), vazio (texto sem data), limpar (botão ×), classe,
// hoje() → 'YYYY-MM-DD', aoMudar(iso | null).
export function criarChipData({ id, rotulo, icone = 'ti-calendar', vazio = 'Definir data', limpar = false, idLimpar, classe = '', hoje, aoMudar }) {
  const campo = criar('input', { type: 'date', class: 'chip-data-campo', tabindex: '-1', 'aria-label': rotulo, ...(id ? { id } : {}) });
  const texto = criar('span', { class: 'chip-data-texto' });
  const botao = criar('button', { type: 'button', class: `chip-data ${classe}`.trim(), title: `${rotulo}: trocar a data` },
    criar('i', { class: `ti ${icone}`, 'aria-hidden': 'true' }), texto);
  const tirar = limpar
    ? criar('button', { type: 'button', class: 'chip-data-limpar', title: 'Tirar a data', 'aria-label': `Tirar ${rotulo.toLowerCase()}`, texto: '×', ...(idLimpar ? { id: idLimpar } : {}) })
    : null;
  const el = criar('span', { class: 'chip-data-caixa' }, botao, campo, ...(tirar ? [tirar] : []));
  let valor = null;

  botao.addEventListener('click', () => {
    campo.value = valor || hoje();
    try { campo.showPicker(); } catch { campo.focus(); campo.click(); }
  });
  campo.addEventListener('change', () => { if (campo.value && campo.value !== valor) aoMudar(campo.value); });
  tirar?.addEventListener('click', () => aoMudar(null));

  // Atualiza o que aparece. extra: classes de estado do selo (ex.: { atrasado: true }).
  function definir(v, extra = {}) {
    valor = v || null;
    if (document.activeElement !== campo) campo.value = valor || '';
    texto.textContent = valor ? dataBonita(valor, hoje()) : vazio;
    botao.setAttribute('aria-label', valor ? `${rotulo}: ${texto.textContent}` : `${rotulo}: ${vazio}`);
    botao.classList.toggle('vazio', !valor);
    for (const [k, ligado] of Object.entries(extra)) botao.classList.toggle(k, !!ligado);
    if (tirar) tirar.hidden = !valor;
  }
  return { el, botao, campo, definir };
}
