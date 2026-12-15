// Datas bonitas, iguais às do controle financeiro: nada do campo cinza do sistema.
// - criarCalendario: o calendário do mês (domingo primeiro, hoje com contorno, escolhido cheio, "Hoje" e "Limpar").
// - melhorarData: troca um <input type=date> por um botão "dom, 20 de dez. de 2026" que abre o calendário logo abaixo.
//   O input continua existindo (escondido) e é a fonte da verdade, então quem já lia/escrevia nele continua igual.
// - criarChipData: selo arredondado ("Hoje", "3 de dez.") que abre o calendário por cima (card e itens do card).
import { criar } from './quadro.js';
import { dataBonita, dataExtensa, gradeDoMes, DIAS_DO_CALENDARIO, MESES } from '../regras/datas.js';

export function criarCalendario({ valor, hoje, min = null, opcional = false, aoEscolher }) {
  const el = criar('div', { class: 'cal', role: 'dialog', 'aria-label': 'Escolher data' });
  let [ano, mes] = (valor || hoje).split('-').map(Number);
  function desenhar() {
    const { vazios, dias } = gradeDoMes(ano, mes);
    const anterior = criar('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Mês anterior', texto: '‹' });
    const proximo = criar('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Próximo mês', texto: '›' });
    anterior.addEventListener('click', () => { mes -= 1; if (mes < 1) { mes = 12; ano -= 1; } desenhar(); });
    proximo.addEventListener('click', () => { mes += 1; if (mes > 12) { mes = 1; ano += 1; } desenhar(); });
    const botoes = dias.map((iso) => {
      const b = criar('button', { type: 'button', class: `cal-dia${iso === valor ? ' ativo' : ''}${iso === hoje ? ' hoje' : ''}`, 'data-v': iso, texto: String(Number(iso.slice(8))) });
      if (min && iso < min) b.disabled = true;
      b.addEventListener('click', () => aoEscolher(iso));
      return b;
    });
    const btnHoje = criar('button', { type: 'button', class: 'cal-hoje', texto: 'Hoje' });
    btnHoje.disabled = Boolean(min && hoje < min);
    btnHoje.addEventListener('click', () => aoEscolher(hoje));
    const limpar = criar('button', { type: 'button', class: 'cal-limpar', texto: 'Limpar' });
    limpar.hidden = !opcional;
    limpar.addEventListener('click', () => aoEscolher(''));
    el.replaceChildren(
      criar('div', { class: 'cal-topo' }, anterior, criar('span', { class: 'cal-mes', texto: `${MESES[mes - 1]} de ${ano}` }), proximo),
      criar('div', { class: 'cal-grade' },
        ...DIAS_DO_CALENDARIO.map((d) => criar('span', { class: 'cal-sem', texto: d })),
        ...Array.from({ length: vazios }, () => criar('span')), ...botoes),
      criar('div', { class: 'cal-rodape' }, limpar, btnHoje));
  }
  desenhar();
  return el;
}

// Fecha o painel ao tocar fora dele ou com Esc.
function fecharAoSair(caixa, painel, fechar) {
  document.addEventListener('pointerdown', (e) => { if (!painel.hidden && !caixa.contains(e.target)) fechar(); }, true);
  caixa.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !painel.hidden) { e.stopPropagation(); fechar(); } });
}

// opcoes: hoje() → 'YYYY-MM-DD'; opcional (mostra "Limpar"); min ('YYYY-MM-DD' ou função). Devolve a caixa que substitui o input.
export function melhorarData(input, { hoje, opcional = false, min = null } = {}) {
  if (input.dataset.melhorado) return input.closest('.data-caixa') || input;
  input.dataset.melhorado = '1';
  input.classList.add('data-escondida');
  input.tabIndex = -1;
  const btn = criar('button', { type: 'button', class: 'data-btn' });
  const painel = criar('div', { class: 'data-painel', hidden: '' });
  const caixa = criar('div', { class: 'data-caixa' });
  if (input.parentNode) input.replaceWith(caixa);
  caixa.append(input, btn, painel);
  const atualizar = () => {
    const v = input.value;
    // Duas formas do texto: a longa ("seg, 14 de dez. de 2026") e, em campo estreito, a curta ("seg, 14/12/2026").
    const curta = v ? `${dataExtensa(v).slice(0, 5)}${v.slice(8)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '';
    btn.replaceChildren(v ? criar('span', { class: 'data-texto' }, criar('span', { class: 'data-longa', texto: dataExtensa(v) }), criar('span', { class: 'data-curta', texto: curta }))
      : criar('span', { class: 'vazio', texto: 'Escolher…' }),
      criar('i', { class: 'ti ti-calendar', 'aria-hidden': 'true' }));
    const rotulo = input.getAttribute('aria-label') || input.closest('label')?.querySelector('span')?.textContent || 'Data';
    btn.setAttribute('aria-label', `${rotulo}: ${v ? dataExtensa(v) : 'sem data'}`);
  };
  // Quem escreve direto no input (código ou teste) também atualiza o botão.
  const nativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(input, 'value', { configurable: true, get() { return nativo.get.call(this); }, set(v) { nativo.set.call(this, v); atualizar(); } });
  input.addEventListener('input', atualizar);
  input.addEventListener('change', atualizar);
  const fechar = () => { painel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', () => {
    if (!painel.hidden) { fechar(); return; }
    const limite = typeof min === 'function' ? min() : min;
    painel.replaceChildren(criarCalendario({ valor: input.value || null, hoje: hoje(), min: limite, opcional, aoEscolher: (v) => {
      nativo.set.call(input, v); atualizar(); fechar();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      btn.focus();
    } }));
    painel.hidden = false; btn.setAttribute('aria-expanded', 'true');
  });
  fecharAoSair(caixa, painel, fechar);
  atualizar();
  return caixa; // pôr no lugar do input (quando ele ainda não estava na página)
}

// opcoes: id (do campo de data, para testes), rotulo, icone (Tabler), vazio (texto sem data), limpar (botão ×), classe,
// hoje() → 'YYYY-MM-DD', aoMudar(iso | null), min.
export function criarChipData({ id, rotulo, icone = 'ti-calendar', vazio = 'Definir data', limpar = false, idLimpar, classe = '', hoje, aoMudar, min = null }) {
  const campo = criar('input', { type: 'date', class: 'chip-data-campo', tabindex: '-1', 'aria-label': rotulo, ...(id ? { id } : {}) });
  const texto = criar('span', { class: 'chip-data-texto' });
  const botao = criar('button', { type: 'button', class: `chip-data ${classe}`.trim(), title: `${rotulo}: trocar a data`, 'aria-expanded': 'false' },
    criar('i', { class: `ti ${icone}`, 'aria-hidden': 'true' }), texto);
  const tirar = limpar
    ? criar('button', { type: 'button', class: 'chip-data-limpar', title: 'Tirar a data', 'aria-label': `Tirar ${rotulo.toLowerCase()}`, texto: '×', ...(idLimpar ? { id: idLimpar } : {}) })
    : null;
  const painel = criar('div', { class: 'data-painel chip-data-painel', hidden: '' });
  const el = criar('span', { class: 'chip-data-caixa' }, botao, campo, ...(tirar ? [tirar] : []), painel);
  let valor = null;
  const fechar = () => { painel.hidden = true; botao.setAttribute('aria-expanded', 'false'); };

  botao.addEventListener('click', () => {
    if (!painel.hidden) { fechar(); return; }
    painel.replaceChildren(criarCalendario({ valor, hoje: hoje(), min, aoEscolher: (v) => {
      fechar(); botao.focus();
      if (v && v !== valor) aoMudar(v);
    } }));
    painel.hidden = false; botao.setAttribute('aria-expanded', 'true');
  });
  fecharAoSair(el, painel, fechar);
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

// Horário com o tema do app: botão "08:00" com relógio; abre duas colunas (horas e minutos de 5 em 5) logo abaixo.
// Tocar na hora troca só a hora; tocar no minuto troca o minuto e fecha. Um minuto fora do passo (ex.: 07:42) aparece na lista.
// O <input type=time> continua existindo, escondido, e guarda o valor. Devolve a caixa que substitui o input.
export function melhorarHora(input, { passo = 5 } = {}) {
  if (input.dataset.melhorado) return input.closest('.data-caixa') || input;
  input.dataset.melhorado = '1';
  input.classList.add('data-escondida');
  input.tabIndex = -1;
  const btn = criar('button', { type: 'button', class: 'data-btn hora-btn', 'aria-expanded': 'false' });
  const painel = criar('div', { class: 'data-painel hora-painel', hidden: '' });
  const caixa = criar('div', { class: 'data-caixa' });
  if (input.parentNode) input.replaceWith(caixa);
  caixa.append(input, btn, painel);
  const dois = (n) => String(n).padStart(2, '0');
  const atualizar = () => {
    const v = input.value;
    btn.replaceChildren(v ? criar('span', { texto: v }) : criar('span', { class: 'vazio', texto: '--:--' }), criar('i', { class: 'ti ti-clock', 'aria-hidden': 'true' }));
    const rotulo = input.getAttribute('aria-label') || input.closest('label')?.querySelector('span')?.textContent || 'Horário';
    btn.setAttribute('aria-label', `${rotulo}: ${v || 'sem horário'}`);
  };
  const nativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(input, 'value', { configurable: true, get() { return nativo.get.call(this); }, set(v) { nativo.set.call(this, v); atualizar(); } });
  input.addEventListener('input', atualizar);
  input.addEventListener('change', atualizar);
  const fechar = () => { painel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const gravar = (v) => {
    nativo.set.call(input, v); atualizar();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  function desenhar() {
    const [h, m] = (input.value || '00:00').split(':').map(Number);
    const minutos = [...new Set([...Array.from({ length: 60 / passo }, (_, i) => i * passo), m])].sort((a, b) => a - b);
    const coluna = (rotulo, valores, atual, escolher) => criar('div', { class: 'hora-coluna', role: 'listbox', 'aria-label': rotulo },
      ...valores.map((n) => {
        const b = criar('button', { type: 'button', class: `hora-opcao${n === atual ? ' ativo' : ''}`, role: 'option', 'aria-selected': String(n === atual), 'data-v': dois(n), texto: dois(n) });
        b.addEventListener('click', () => escolher(n));
        return b;
      }));
    painel.replaceChildren(criar('div', { class: 'hora-colunas' },
      coluna('Horas', Array.from({ length: 24 }, (_, i) => i), h, (n) => { gravar(`${dois(n)}:${dois(m)}`); desenhar(); }),
      coluna('Minutos', minutos, m, (n) => { gravar(`${dois(h)}:${dois(n)}`); fechar(); btn.focus(); })));
    painel.querySelectorAll('.hora-opcao.ativo').forEach((b) => { b.parentElement.scrollTop = b.offsetTop - b.parentElement.clientHeight / 2 + b.offsetHeight / 2; });
  }
  btn.addEventListener('click', () => {
    if (!painel.hidden) { fechar(); return; }
    painel.hidden = false; btn.setAttribute('aria-expanded', 'true'); desenhar();
  });
  fecharAoSair(caixa, painel, fechar);
  atualizar();
  return caixa;
}

// Lista de escolha (<select>) com o tema do app: botão com o texto escolhido e uma seta; abre a lista logo abaixo.
// O <select> continua existindo, escondido, e guarda o valor (quem lê .value ou ouve "change" não muda nada).
export function melhorarSelect(sel) {
  if (sel.dataset.melhorado) return sel.closest('.data-caixa') || sel;
  sel.dataset.melhorado = '1';
  sel.classList.add('data-escondida');
  sel.tabIndex = -1;
  const btn = criar('button', { type: 'button', class: 'data-btn sel-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
  const painel = criar('div', { class: 'data-painel sel-painel', hidden: '' });
  const caixa = criar('div', { class: 'data-caixa sel-caixa' });
  if (sel.parentNode) sel.replaceWith(caixa);
  caixa.append(sel, btn, painel);
  const atualizar = () => {
    const op = sel.selectedOptions[0];
    btn.replaceChildren(criar('span', { texto: op?.textContent || 'Escolher…' }), criar('i', { class: 'ti ti-chevron-down', 'aria-hidden': 'true' }));
    btn.setAttribute('aria-label', `${sel.getAttribute('aria-label') || 'Escolha'}: ${op?.textContent || 'nada escolhido'}`);
    btn.disabled = sel.disabled;
  };
  const nativo = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(sel, 'value', { configurable: true, get() { return nativo.get.call(this); }, set(v) { nativo.set.call(this, v); atualizar(); } });
  sel.addEventListener('change', atualizar);
  new MutationObserver(atualizar).observe(sel, { childList: true, subtree: true, attributes: true });
  const fechar = () => { painel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', () => {
    if (!painel.hidden) { fechar(); return; }
    const lista = criar('div', { class: 'sel-lista', role: 'listbox', 'aria-label': sel.getAttribute('aria-label') || 'Opções' },
      ...[...sel.options].map((o) => {
        const b = criar('button', { type: 'button', class: `sel-opcao${o.selected ? ' ativo' : ''}`, role: 'option', 'aria-selected': String(o.selected), 'data-v': o.value, texto: o.textContent });
        b.disabled = o.disabled;
        b.addEventListener('click', () => {
          fechar(); btn.focus();
          if (sel.value === o.value) return;
          nativo.set.call(sel, o.value); atualizar();
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        });
        return b;
      }));
    painel.replaceChildren(lista);
    painel.hidden = false; btn.setAttribute('aria-expanded', 'true');
    const ativo = lista.querySelector('.ativo');
    if (ativo) lista.scrollTop = ativo.offsetTop - lista.clientHeight / 2 + ativo.offsetHeight / 2;
  });
  fecharAoSair(caixa, painel, fechar);
  atualizar();
  return caixa;
}

// Aplica o tema a todas as listas de escolha dentro de `raiz`, inclusive às que aparecerem depois (listas redesenhadas).
export function temaNasEscolhas(raiz) {
  const aplicar = () => raiz.querySelectorAll('select:not([data-melhorado])').forEach(melhorarSelect);
  aplicar();
  new MutationObserver(aplicar).observe(raiz, { childList: true, subtree: true });
}
