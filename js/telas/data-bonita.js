// Datas e horários com o tema do app: nada do seletor cinza do sistema.
// - abrirPopupData / abrirPopupHora: pop-up por cima de tudo, como o do sistema, mas nas cores do app (calendário do mês;
//   relógio com hora e minutos). Escolhe e confirma no OK; Cancelar, Esc ou tocar fora não mudam nada.
// - melhorarData / melhorarHora: trocam um <input type=date|time> por um botão que abre o pop-up. O input continua existindo
//   (escondido) e é a fonte da verdade. O botão vem ANTES dele: num <label>, o toque no rótulo vai para o primeiro controle,
//   e tem de ser o botão — se fosse o campo escondido, o Android abria o seletor cinza.
// - criarChipData: selo arredondado ("Hoje", "3 de dez.") que abre o mesmo pop-up de data.
// - melhorarSelect / temaNasEscolhas: listas de escolha com o tema do app.
import { criar } from './quadro.js';
import { dataBonita, dataExtensa, gradeDoMes, DIAS_DO_CALENDARIO, MESES } from '../regras/datas.js';

const dois = (n) => String(n).padStart(2, '0');
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ---- Camada do pop-up: fundo escuro e caixa no meio. Esc e toque no fundo fecham; o Tab fica preso dentro da caixa.
function abrirCamada(id, rotulo, aoTeclar) {
  document.getElementById(id)?.remove();
  const fundo = criar('div', { class: 'pop-fundo' });
  const caixa = criar('div', { class: 'pop', role: 'dialog', 'aria-modal': 'true', 'aria-label': rotulo });
  const camada = criar('div', { id, class: 'pop-camada' }, fundo, caixa);
  const voltarPara = document.activeElement;
  const jaTravada = document.body.classList.contains('sem-rolagem');
  document.body.classList.add('sem-rolagem');
  document.body.append(camada);
  // Ouve na janela, antes de todo o resto: o Esc fecha só o pop-up (não a folha nem a janela que estão embaixo).
  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); fechar(); } else if (e.key === 'Tab') prenderTab(e); else aoTeclar?.(e);
    e.stopImmediatePropagation();
  }
  function prenderTab(e) {
    const focaveis = [...caixa.querySelectorAll('button:not(:disabled)')];
    const i = focaveis.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); focaveis.at(-1)?.focus(); } else if (!e.shiftKey && (i === -1 || i === focaveis.length - 1)) { e.preventDefault(); focaveis[0]?.focus(); }
  }
  function fechar() {
    if (!camada.isConnected) return;
    camada.remove();
    window.removeEventListener('keydown', teclas, true);
    if (!jaTravada) document.body.classList.remove('sem-rolagem');
    if (voltarPara?.isConnected) voltarPara.focus({ preventScroll: true });
  }
  window.addEventListener('keydown', teclas, true);
  fundo.addEventListener('click', fechar);
  return { caixa, fechar };
}

// ---- Pop-up de data: "qua, 25 de nov." em destaque, mês com setas, dias (domingo primeiro, hoje com contorno, escolhido
// cheio). Tocar num dia só escolhe; OK confirma. "Hoje" e "Limpar" (campo opcional) já confirmam e fecham.
export function abrirPopupData({ valor = null, hoje, min = null, opcional = false, rotulo = 'Selecionar data', aoConfirmar }) {
  const { caixa, fechar } = abrirCamada('pop-data', rotulo);
  let escolhido = valor || null;
  let [ano, mes] = (escolhido || hoje).split('-').map(Number);
  const grande = criar('strong', { class: 'pop-valor', id: 'pop-data-valor' });
  const nomeDoMes = criar('span', { class: 'cal-mes' });
  const anterior = criar('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Mês anterior', texto: '‹' });
  const proximo = criar('button', { type: 'button', class: 'cal-nav', 'aria-label': 'Próximo mês', texto: '›' });
  const grade = criar('div', { class: 'cal-grade' });
  const limpar = opcional ? criar('button', { type: 'button', class: 'pop-texto cal-limpar', id: 'pop-limpar', texto: 'Limpar' }) : null;
  const btnHoje = criar('button', { type: 'button', class: 'pop-texto cal-hoje', id: 'pop-hoje', texto: 'Hoje' });
  const cancelar = criar('button', { type: 'button', class: 'btn', id: 'pop-cancelar', texto: 'Cancelar' });
  const ok = criar('button', { type: 'button', class: 'btn btn-principal', id: 'pop-ok', texto: 'OK' });
  btnHoje.disabled = Boolean(min && hoje < min);
  const confirmar = (v) => { fechar(); aoConfirmar(v); };
  anterior.addEventListener('click', () => { mes -= 1; if (mes < 1) { mes = 12; ano -= 1; } desenharMes(); });
  proximo.addEventListener('click', () => { mes += 1; if (mes > 12) { mes = 1; ano += 1; } desenharMes(); });
  limpar?.addEventListener('click', () => confirmar(''));
  btnHoje.addEventListener('click', () => confirmar(hoje));
  cancelar.addEventListener('click', fechar);
  ok.addEventListener('click', () => { if (escolhido) confirmar(escolhido); });

  // O ano só aparece quando não é o de hoje.
  const textoGrande = (iso) => (iso.slice(0, 4) === hoje.slice(0, 4) ? dataExtensa(iso).replace(/ de \d{4}$/, '') : dataExtensa(iso));
  function desenharValor() {
    grande.textContent = escolhido ? textoGrande(escolhido) : 'Sem data';
    grande.classList.toggle('sem-data', !escolhido);
    ok.disabled = !escolhido;
    grade.querySelectorAll('.cal-dia').forEach((b) => {
      const sim = b.dataset.v === escolhido;
      b.classList.toggle('ativo', sim); b.setAttribute('aria-pressed', String(sim));
    });
  }
  function desenharMes() {
    nomeDoMes.textContent = `${maiuscula(MESES[mes - 1])} de ${ano}`;
    const { vazios, dias } = gradeDoMes(ano, mes);
    grade.replaceChildren(
      ...DIAS_DO_CALENDARIO.map((d) => criar('span', { class: 'cal-sem', 'aria-hidden': 'true', texto: d })),
      ...Array.from({ length: vazios }, () => criar('span')),
      ...dias.map((iso) => {
        const b = criar('button', { type: 'button', class: `cal-dia${iso === hoje ? ' hoje' : ''}`, 'data-v': iso, 'aria-label': dataExtensa(iso), texto: String(Number(iso.slice(8))) });
        b.disabled = Boolean(min && iso < min);
        b.addEventListener('click', () => { escolhido = iso; desenharValor(); });
        return b;
      }));
    desenharValor();
  }
  caixa.classList.add('pop-data');
  caixa.append(
    criar('div', { class: 'pop-topo' }, criar('span', { class: 'pop-legenda', texto: rotulo }), grande),
    criar('div', { class: 'pop-mes' }, nomeDoMes, criar('span', { class: 'pop-setas' }, anterior, proximo)),
    grade,
    criar('div', { class: 'pop-rodape' },
      criar('span', { class: 'pop-rodape-lado' }, ...(limpar ? [limpar] : []), btnHoje),
      criar('span', { class: 'pop-rodape-lado' }, cancelar, ok)));
  desenharMes();
  (grade.querySelector('.cal-dia.ativo') || grade.querySelector('.cal-dia.hoje:not(:disabled)') || cancelar).focus({ preventScroll: true });
}

// ---- Pop-up de horário: "18:00" grande (hora e minutos são botões) e um relógio. Primeiro a hora — anel de fora 1 a 12,
// de dentro 13 a 23 e 00 —, depois vai sozinho para os minutos (de `passo` em `passo`). Toque ou arrasto no relógio;
// no teclado, dígitos ("0830") e setas. Um minuto fora do passo (ex.: 07:42) continua e ganha uma marca. OK confirma.
const FORA = 40; const DENTRO = 25.5; // raio dos anéis, em % do tamanho do relógio
const ponto = (graus, raio) => {
  const r = (graus * Math.PI) / 180;
  return { left: `${50 + raio * Math.sin(r)}%`, top: `${50 - raio * Math.cos(r)}%` };
};

export function abrirPopupHora({ valor = '', passo = 5, rotulo = 'Horário', aoConfirmar }) {
  let [h, m] = (/^\d{2}:\d{2}/.test(valor) ? valor : '00:00').split(':').map(Number);
  let modo = 'h'; let digitos = ''; let arrastando = false; let tocou = false;
  const { caixa, fechar } = abrirCamada('pop-hora', rotulo, teclar);
  const btnH = criar('button', { type: 'button', class: 'pop-hora-parte', id: 'pop-hora-h' });
  const btnM = criar('button', { type: 'button', class: 'pop-hora-parte', id: 'pop-hora-m' });
  const relogio = criar('div', { class: 'relogio', role: 'group' });
  const cancelar = criar('button', { type: 'button', class: 'btn', id: 'pop-cancelar', texto: 'Cancelar' });
  const ok = criar('button', { type: 'button', class: 'btn btn-principal', id: 'pop-ok', texto: 'OK' });
  const mudarModo = (novo) => { modo = novo; digitos = ''; desenhar(); };
  btnH.addEventListener('click', () => mudarModo('h'));
  btnM.addEventListener('click', () => mudarModo('m'));
  cancelar.addEventListener('click', fechar);
  ok.addEventListener('click', () => { fechar(); aoConfirmar(`${dois(h)}:${dois(m)}`); });

  function desenhar() {
    btnH.textContent = dois(h); btnM.textContent = dois(m);
    for (const [b, k, nome] of [[btnH, 'h', 'Hora'], [btnM, 'm', 'Minutos']]) {
      b.classList.toggle('ativo', modo === k); b.setAttribute('aria-pressed', String(modo === k)); b.setAttribute('aria-label', `${nome}: ${b.textContent}`);
    }
    relogio.dataset.modo = modo;
    relogio.setAttribute('aria-label', modo === 'h' ? 'Escolher a hora' : 'Escolher os minutos');
    const numeros = modo === 'h'
      ? [...Array.from({ length: 12 }, (_, i) => ({ v: i || 12, graus: i * 30, raio: FORA, texto: String(i || 12) })),
        ...Array.from({ length: 12 }, (_, i) => ({ v: i ? i + 12 : 0, graus: i * 30, raio: DENTRO, texto: dois(i ? i + 12 : 0), dentro: true }))]
      : Array.from({ length: 12 }, (_, i) => ({ v: i * 5, graus: i * 30, raio: FORA, texto: dois(i * 5) }));
    const atual = modo === 'h' ? h : m;
    const graus = modo === 'h' ? (h % 12) * 30 : m * 6;
    const raio = modo === 'h' && (h === 0 || h > 12) ? DENTRO : FORA;
    const ponteiro = criar('span', { class: 'relogio-ponteiro', 'aria-hidden': 'true' });
    ponteiro.style.height = `${raio}%`; ponteiro.style.transform = `rotate(${graus}deg)`;
    const marca = criar('span', { class: 'relogio-marca', 'aria-hidden': 'true' });
    Object.assign(marca.style, ponto(graus, raio));
    marca.hidden = numeros.some((n) => n.v === atual); // só quando o minuto não tem número no relógio (ex.: 42)
    const botoes = numeros.map((n) => {
      const b = criar('button', {
        type: 'button', class: `relogio-num${n.dentro ? ' dentro' : ''}${n.v === atual ? ' ativo' : ''}`, 'data-v': dois(n.v),
        'aria-pressed': String(n.v === atual), 'aria-label': `${dois(n.v)} ${modo === 'h' ? 'horas' : 'minutos'}`, texto: n.texto,
      });
      Object.assign(b.style, ponto(n.graus, n.raio));
      // Toque e arrasto são tratados no relógio inteiro (abaixo); aqui só o teclado (Enter/Espaço chegam com detail 0).
      b.addEventListener('click', (e) => { if (!e.detail) escolherPeloTeclado(n.v); });
      return b;
    });
    relogio.replaceChildren(ponteiro, criar('span', { class: 'relogio-centro', 'aria-hidden': 'true' }), marca, ...botoes);
  }

  function escolherPeloTeclado(v) {
    if (modo === 'h') { h = v; modo = 'm'; } else m = v;
    digitos = ''; desenhar();
    (relogio.querySelector('.relogio-num.ativo') || btnM).focus();
  }

  // Toque/arrasto: o ângulo diz o número; na hora, a distância do centro diz o anel (fora 1–12, dentro 13–23 e 00).
  function apontar(e) {
    const r = relogio.getBoundingClientRect();
    const x = e.clientX - (r.left + r.width / 2); const y = e.clientY - (r.top + r.height / 2);
    const dist = (Math.hypot(x, y) / r.width) * 100;
    if (dist < 8) return;
    let graus = (Math.atan2(x, -y) * 180) / Math.PI;
    if (graus < 0) graus += 360;
    if (modo === 'h') {
      const pos = Math.round(graus / 30) % 12;
      h = dist < (FORA + DENTRO) / 2 ? (pos ? pos + 12 : 0) : (pos || 12);
    } else m = (Math.round(graus / (passo * 6)) * passo) % 60;
    tocou = true; digitos = ''; desenhar();
  }
  relogio.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    arrastando = true; tocou = false;
    relogio.setPointerCapture?.(e.pointerId);
    apontar(e);
  });
  relogio.addEventListener('pointermove', (e) => { if (arrastando) apontar(e); });
  relogio.addEventListener('pointerup', (e) => {
    if (!arrastando) return;
    arrastando = false; apontar(e);
    if (tocou && modo === 'h') mudarModo('m'); // soltou a hora: vai para os minutos
  });
  relogio.addEventListener('pointercancel', () => { arrastando = false; });

  // Teclado: dígitos ("0830" = 08:30) e setas (± 1 hora ou ± `passo` minutos). Enter aperta o botão com foco (começa no OK).
  function teclar(e) {
    if (/^\d$/.test(e.key)) { e.preventDefault(); digitar(e.key); } else if (['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault(); girar(e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : -1);
    }
  }
  function digitar(d) {
    digitos += d;
    const n = Number(digitos);
    if (modo === 'h') {
      if (digitos.length === 2 || n > 2) { h = Math.min(n, 23); digitos = ''; modo = 'm'; } else h = n;
    } else if (digitos.length === 2 || n > 5) { m = Math.min(n, 59); digitos = ''; } else m = n;
    desenhar();
  }
  function girar(sinal) {
    if (modo === 'h') h = (h + sinal + 24) % 24; else m = ((((Math.round(m / passo) + sinal) * passo) % 60) + 60) % 60;
    digitos = ''; desenhar();
  }

  caixa.classList.add('pop-horario');
  caixa.append(
    criar('div', { class: 'pop-topo' }, criar('span', { class: 'pop-legenda', texto: rotulo }),
      criar('div', { class: 'pop-hora-valor' }, btnH, criar('span', { class: 'pop-hora-sep', 'aria-hidden': 'true', texto: ':' }), btnM)),
    relogio,
    criar('div', { class: 'pop-rodape' }, criar('span'), criar('span', { class: 'pop-rodape-lado' }, cancelar, ok)));
  desenhar();
  ok.focus({ preventScroll: true });
}

// ---- Peças comuns dos campos melhorados
// Campo do sistema escondido: fora do Tab, do leitor de tela e do toque.
function esconder(campo) {
  campo.classList.add('data-escondida');
  campo.tabIndex = -1;
  campo.setAttribute('aria-hidden', 'true');
}
// Caixa no lugar do campo, com o botão ANTES dele (num <label>, o toque no rótulo vai para o botão).
function montarCaixa(campo, btn, classe = 'data-caixa', ...resto) {
  const caixa = criar('div', { class: classe });
  if (campo.parentNode) campo.replaceWith(caixa);
  caixa.append(btn, campo, ...resto);
  return caixa;
}
// Quem escreve direto no campo (código ou teste) também atualiza o botão. Devolve gravar(v), que avisa input/change.
function vigiar(campo, proto, atualizar) {
  const nativo = Object.getOwnPropertyDescriptor(proto, 'value');
  Object.defineProperty(campo, 'value', { configurable: true, get() { return nativo.get.call(this); }, set(v) { nativo.set.call(this, v); atualizar(); } });
  campo.addEventListener('input', atualizar);
  campo.addEventListener('change', atualizar);
  return (v) => {
    nativo.set.call(campo, v); atualizar();
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('change', { bubbles: true }));
  };
}
// Se algum toque ainda chegar no campo escondido, ele abre o pop-up do app e nunca o seletor cinza.
function desviarToque(campo, abrir) {
  campo.addEventListener('click', (e) => { e.preventDefault(); abrir(); });
}
const rotuloDe = (campo, padrao) => campo.getAttribute('aria-label') || campo.closest('label')?.querySelector('span')?.textContent || padrao;

// opcoes: hoje() → 'YYYY-MM-DD'; opcional (mostra "Limpar"); min ('YYYY-MM-DD' ou função). Devolve a caixa que substitui o input.
export function melhorarData(input, { hoje, opcional = false, min = null } = {}) {
  if (input.dataset.melhorado) return input.closest('.data-caixa') || input;
  input.dataset.melhorado = '1';
  esconder(input);
  const btn = criar('button', { type: 'button', class: 'data-btn', 'aria-haspopup': 'dialog' });
  const caixa = montarCaixa(input, btn);
  const atualizar = () => {
    const v = input.value;
    // Duas formas do texto: a longa ("seg, 14 de dez. de 2026") e, em campo estreito, a curta ("seg, 14/12/2026").
    const curta = v ? `${dataExtensa(v).slice(0, 5)}${v.slice(8)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '';
    btn.replaceChildren(v ? criar('span', { class: 'data-texto' }, criar('span', { class: 'data-longa', texto: dataExtensa(v) }), criar('span', { class: 'data-curta', texto: curta }))
      : criar('span', { class: 'vazio', texto: 'Escolher…' }),
    criar('i', { class: 'ti ti-calendar', 'aria-hidden': 'true' }));
    btn.setAttribute('aria-label', `${rotuloDe(input, 'Data')}: ${v ? dataExtensa(v) : 'sem data'}`);
  };
  const gravar = vigiar(input, HTMLInputElement.prototype, atualizar);
  const abrir = () => abrirPopupData({
    valor: input.value || null, hoje: hoje(), min: typeof min === 'function' ? min() : min, opcional, rotulo: rotuloDe(input, 'Data'),
    aoConfirmar: (v) => { if (v !== input.value) gravar(v); },
  });
  btn.addEventListener('click', abrir);
  desviarToque(input, abrir);
  atualizar();
  queueMicrotask(atualizar); // o rótulo (<label>) só existe depois que a caixa entra no campo
  return caixa; // pôr no lugar do input (quando ele ainda não estava na página)
}

// opcoes: id (do campo de data, para testes), rotulo, icone (Tabler), vazio (texto sem data), limpar (botão ×), classe,
// hoje() → 'YYYY-MM-DD', aoMudar(iso | null), min.
export function criarChipData({ id, rotulo, icone = 'ti-calendar', vazio = 'Definir data', limpar = false, idLimpar, classe = '', hoje, aoMudar, min = null }) {
  const campo = criar('input', { type: 'date', class: 'chip-data-campo', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': rotulo, ...(id ? { id } : {}) });
  const texto = criar('span', { class: 'chip-data-texto' });
  const botao = criar('button', { type: 'button', class: `chip-data ${classe}`.trim(), title: `${rotulo}: trocar a data`, 'aria-haspopup': 'dialog' },
    criar('i', { class: `ti ${icone}`, 'aria-hidden': 'true' }), texto);
  const tirar = limpar
    ? criar('button', { type: 'button', class: 'chip-data-limpar', title: 'Tirar a data', 'aria-label': `Tirar ${rotulo.toLowerCase()}`, texto: '×', ...(idLimpar ? { id: idLimpar } : {}) })
    : null;
  const el = criar('span', { class: 'chip-data-caixa' }, botao, campo, ...(tirar ? [tirar] : []));
  let valor = null;
  const abrir = () => abrirPopupData({
    valor, hoje: hoje(), min: typeof min === 'function' ? min() : min, rotulo,
    aoConfirmar: (v) => { if (v && v !== valor) aoMudar(v); },
  });
  botao.addEventListener('click', abrir);
  desviarToque(campo, abrir);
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

// Horário com o tema do app: botão "08:00" com relógio, que abre o pop-up do relógio. O <input type=time> continua
// existindo, escondido, e guarda o valor. Devolve a caixa que substitui o input.
export function melhorarHora(input, { passo = 5 } = {}) {
  if (input.dataset.melhorado) return input.closest('.data-caixa') || input;
  input.dataset.melhorado = '1';
  esconder(input);
  const btn = criar('button', { type: 'button', class: 'data-btn hora-btn', 'aria-haspopup': 'dialog' });
  const caixa = montarCaixa(input, btn);
  const atualizar = () => {
    const v = input.value;
    btn.replaceChildren(v ? criar('span', { texto: v }) : criar('span', { class: 'vazio', texto: '--:--' }), criar('i', { class: 'ti ti-clock', 'aria-hidden': 'true' }));
    btn.setAttribute('aria-label', `${rotuloDe(input, 'Horário')}: ${v || 'sem horário'}`);
  };
  const gravar = vigiar(input, HTMLInputElement.prototype, atualizar);
  const abrir = () => abrirPopupHora({ valor: input.value, passo, rotulo: rotuloDe(input, 'Horário'), aoConfirmar: (v) => { if (v !== input.value) gravar(v); } });
  btn.addEventListener('click', abrir);
  desviarToque(input, abrir);
  atualizar();
  queueMicrotask(atualizar);
  return caixa;
}

// Fecha o painel ao tocar fora dele ou com Esc (lista de escolha).
function fecharAoSair(caixa, painel, fechar) {
  document.addEventListener('pointerdown', (e) => { if (!painel.hidden && !caixa.contains(e.target)) fechar(); }, true);
  caixa.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !painel.hidden) { e.stopPropagation(); fechar(); } });
}

// Lista de escolha (<select>) com o tema do app: botão com o texto escolhido e uma seta; abre a lista logo abaixo.
// O <select> continua existindo, escondido, e guarda o valor (quem lê .value ou ouve "change" não muda nada).
export function melhorarSelect(sel) {
  if (sel.dataset.melhorado) return sel.closest('.data-caixa') || sel;
  sel.dataset.melhorado = '1';
  sel.classList.add('data-escondida');
  sel.tabIndex = -1;
  sel.setAttribute('aria-hidden', 'true');
  const btn = criar('button', { type: 'button', class: 'data-btn sel-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
  const painel = criar('div', { class: 'data-painel sel-painel', hidden: '' });
  const caixa = criar('div', { class: 'data-caixa sel-caixa' });
  if (sel.parentNode) sel.replaceWith(caixa);
  caixa.append(btn, sel, painel); // botão antes: num <label>, o toque no rótulo vai para ele (e não para a lista cinza)
  painel.addEventListener('click', (e) => e.preventDefault()); // um toque entre as opções não aciona o <label>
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
