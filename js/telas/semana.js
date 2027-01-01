// Tela Semana: sete colunas (segunda a domingo) com faixas grandes.
import { abrirModelos } from './modelos.js';
import { registrarTela, irPara } from './casca.js';
import { criar, elementoBloco, abrirBloco, gravarBloco, ligarAbertura, ligarCabecaECorpo, mudarEstado } from './bloco.js';
import { abrirPendencias, atualizarPendencias } from './pendencias.js';
import { abrirJanela } from './janela.js';
import { diasDaSemana, somaDias, isoDe, horaTexto, rotuloSemana, rotuloDia, DIAS_CURTOS, diaCurto, inicioDaSemana, MESES } from '../regras/datas.js';
import { pendentes, podeCompensar } from '../regras/pendencias.js';
import { visualAtual } from '../tema.js';
import { desenhoDoTopo } from '../enfeites.js';
import { animado, criarCena, deslizar, encher, estourar, festejar, girarNumero } from '../animacoes.js';
import { blocosNoPeriodo, faixasDaSemana, limitesDoDia, posicionar, arrumarVertical, trechoVisivel, trechoLivreNoMinuto, inicioMaisUmaHora, trechosLivres, temBlocoAte, resumoDoDia, blocosParaMarcar, FIM_MADRUGADA } from '../regras/calendario.js';

// Altura de cada faixa da grade: os blocos são desenhados numa camada por cima, proporcionais à duração.
const ALTURA_FAIXA = 132; // computador: sete colunas, cada hora com 66px
const ALTURA_FAIXA_CELULAR = 144; // no celular cada faixa é mais alta: blocos e lembretes respiram
const ALTURA_TITULO_RISCADO = 22; // espaço do título riscado do não feito que tem estudo dentro
const MINIMO_CURTO_PX = 20; // blocos de 16 a 30 min: uma linha legível
// Recuo, por nível, de um bloco em cascata (começa depois de outro com que se cruza).
const RECUO_PX = 14;

// Abre a Semana que contém o dia `iso` (botão "Semana" da tela do dia).
let semanaPedida = null;
export function mostrarSemana(iso) {
  semanaPedida = iso;
  irPara('semana');
}

// Escolhendo, no calendário, quem compensou este bloco (id); null = uso normal.
let escolhendo = null;
export function escolherBloco(bloco) {
  escolhendo = bloco.id;
  irPara('semana');
}

// "28 dez": cabe numa linha entre as setas do celular.
const semanaCurta = (iso) => `${Number(iso.slice(8))} ${MESES[Number(iso.slice(5, 7)) - 1].slice(0, 3)}`;

const TEXTO_MARCAR = { done: 'cumpridos', missed: 'não cumpridos', planned: 'planejados' };

export function iniciarSemana({ estado }) {
  const secao = document.querySelector('#tela-semana');
  let referencia = isoDe(new Date()); // qualquer dia da semana mostrada

  // Celular (janela estreita): um dia por vez, com a faixa dos 7 dias para trocar. Computador: as sete colunas.
  const estreito = window.matchMedia('(max-width: 700px)');
  let diaSel = referencia;
  // Madrugada (00:00–06:00): null = automática (aberta só se algo começa nela); true/false = escolha da pessoa.
  let madrugadaManual = null;
  const trocarSemana = (n) => { referencia = somaDias(referencia, n * 7); diaSel = somaDias(diaSel, n * 7); desenhar(); };

  const titulo = criar('h2', { id: 'sem-titulo' });
  const botao = (id, texto, rotulo) => criar('button', { type: 'button', class: 'btn', id, 'aria-label': rotulo, texto });
  const ant = botao('sem-ant', '‹', 'Semana anterior');
  const prox = botao('sem-prox', '›', 'Próxima semana');
  const hoje = botao('sem-hoje', 'Hoje', 'Voltar para hoje');
  ant.addEventListener('click', () => trocarSemana(-1));
  prox.addEventListener('click', () => trocarSemana(1));
  hoje.addEventListener('click', () => { referencia = isoDe(new Date()); diaSel = referencia; rolarParaAgora = true; desenhar(); });
  let rolarParaAgora = true;
  const modelos = criar('button', { type: 'button', class: 'btn btn-caramelo', id: 'semana-modelos', 'aria-label': 'Organizar a semana' },
    criar('i', { class: 'ti ti-adjustments-horizontal', 'aria-hidden': 'true' }), ' Organizar');
  modelos.addEventListener('click', () => abrirModelos({ estado, segunda: inicioDaSemana(referencia) }));
  const topo = criar('div', { class: 'cal-topo' }, ant, titulo, prox, hoje);
  const faixaDeDias = criar('div', { class: 'cal-dias', id: 'sem-dias', role: 'group', 'aria-label': 'Dias da semana' });
  const rodape = criar('div', { class: 'cal-rodape' });

  // Pendências do Compensado: o botão com a contagem, a faixa que aparece enquanto escolhe e o aviso com "Desfazer".
  const quantas = criar('span', { class: 'cal-pend-n' });
  const pendencias = criar('button', { type: 'button', class: 'btn', id: 'sem-pendencias' }, criar('span', { 'aria-hidden': 'true', texto: '↻' }), 'A compensar', quantas);
  pendencias.addEventListener('click', () => abrirPendencias({ estado, ancora: pendencias, escolher: escolherBloco }));
  const escolhaTexto = criar('div', { role: 'status' });
  const escolhaCancelar = criar('button', { type: 'button', class: 'btn', id: 'sem-escolha-cancelar', texto: 'Cancelar' });
  const faixaEscolha = criar('div', { class: 'cal-escolha', id: 'sem-escolha' }, escolhaTexto, escolhaCancelar);
  const cancelarEscolha = () => { escolhendo = null; desenhar(); };
  escolhaCancelar.addEventListener('click', cancelarEscolha);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && escolhendo && !secao.hidden) cancelarEscolha(); });

  const avisoTexto = criar('span');
  const avisoDesfazer = criar('button', { type: 'button', class: 'pend-link', id: 'sem-aviso-desfazer', texto: 'Desfazer' });
  const aviso = criar('div', { class: 'cal-aviso', id: 'sem-aviso', role: 'status', hidden: '' }, avisoTexto, avisoDesfazer);
  let avisoRelogio = 0;
  let desfazer = null;
  function avisar(texto, aoDesfazer = null) {
    clearTimeout(avisoRelogio);
    desfazer = aoDesfazer;
    avisoTexto.textContent = texto;
    avisoDesfazer.hidden = !aoDesfazer;
    aviso.hidden = !texto;
    if (texto) avisoRelogio = setTimeout(avisar, 8000, '');
  }
  avisoDesfazer.addEventListener('click', async () => {
    const voltar = desfazer;
    avisar('');
    try { await voltar(); } catch (err) { avisar(err.message || 'Não foi possível desfazer.'); }
  });

  // Topo ilustrado dos temas: o dia e quanto dele já foi cumprido. No Café, o CSS não o mostra.
  const heroiArte = criar('div', { class: 'heroi-arte', 'aria-hidden': 'true' });
  const heroiDia = criar('b');
  const heroiResumo = criar('span');
  const heroi = criar('div', { class: 'heroi', id: 'sem-heroi' }, heroiArte, criar('div', { class: 'heroi-placa' }, heroiDia, heroiResumo));
  const cena = criarCena(heroi, () => (window.matchMedia('(max-width: 390px)').matches ? 'topo' : 'larga'));
  heroiArte.after(cena.el);
  let noTopo = {}; // o que está desenhado: sem mudança, o desenho fica como está e o movimento dele não recomeça
  function desenharHeroi(iso, hojeIso) {
    const v = visualAtual();
    if (v.tema === 'cafe') { heroiArte.replaceChildren(); noTopo = {}; return; }
    const r = resumoDoDia(blocosNoPeriodo(estado.dados.blocks, iso, iso), { passado: iso < hojeIso });
    const [semana] = rotuloDia(iso).split('-');
    heroiDia.textContent = `${semana[0].toUpperCase()}${semana.slice(1).split(',')[0]}, ${Number(iso.slice(8))}`;
    if (noTopo.iso === iso) girarNumero(heroiResumo, r.texto); else heroiResumo.textContent = r.texto;
    const novo = { qual: v.tema + v.desenho, iso, pct: r.pct };
    if (['qual', 'iso', 'pct'].every((k) => noTopo[k] === novo[k])) return;
    const mesmaCena = noTopo.qual === novo.qual;
    const antes = mesmaCena && noTopo.iso === iso ? noTopo.pct : r.pct; // folhas e flores novas brotam
    noTopo = novo;
    const desenho = criar('div');
    desenho.innerHTML = desenhoDoTopo(v.tema, v.desenho, { feito: r.pct / 100, antes: antes / 100, diaDaSemana: new Date(`${iso}T12:00`).getDay() });
    if (!mesmaCena) { heroiArte.replaceChildren(...desenho.childNodes); return; }
    // A mesma cena em outro dia, ou com mais um bloco cumprido: mudam as folhas e o selo. O sol, o vento e a onda dos azulejos seguem de onde estão.
    for (const parte of ['.ramo', '.arte-selo']) heroiArte.querySelector(parte)?.replaceChildren(...desenho.querySelector(parte).childNodes);
  }

  const grade = criar('div', { class: 'semana-grade', id: 'sem-grade' });
  const rolagem = criar('div', { class: 'semana-rolagem', tabindex: '-1' }, grade);
  secao.replaceChildren(criar('div', { class: 'cal-layout' },
    criar('div', { class: 'cal-principal' }, heroi, criar('div', { class: 'cal-cabeca' }, topo, faixaDeDias), rolagem, aviso, rodape)));
  estreito.addEventListener('change', () => { if (!secao.hidden) desenhar(); });

  // Camada de blocos de cada dia -> o que é preciso para achar a hora de um ponto tocado no corpo de um bloco.
  const infoDoDia = new WeakMap();

  // Hora nova a partir do ponto `y` sobre a camada do dia: fatia do dia (para baixo) e uma hora, até o próximo bloco.
  // `piso`: início do bloco tocado — o novo nunca começa antes dele.
  function horaNoPonto(camada, y, piso = 0) {
    const d = infoDoDia.get(camada);
    if (!d) return null;
    const bruto = d.inicio + (y - camada.getBoundingClientRect().top) / d.pxPorMin;
    const min = Math.max(d.inicio, piso, Math.floor(bruto / d.fatia) * d.fatia);
    const hora = inicioMaisUmaHora(min, d.doDia, d.fim);
    return hora && { date: d.date, ...hora };
  }

  // Enquanto escolhe, o bloco inteiro é um botão (sem cabeça e corpo); quem não pode compensar fica apagado.
  function prepararEscolha(el, bloco, alvo) {
    if (!podeCompensar(bloco)) {
      el.classList.add('bloco-fora');
      el.setAttribute('aria-disabled', 'true');
      el.removeAttribute('tabindex');
      return;
    }
    el.classList.add('bloco-escolha');
    el.setAttribute('aria-label', `Escolher ${bloco.title || 'bloco'}, ${horaTexto(bloco.start_min)}–${horaTexto(bloco.end_min)}`);
    el.append(criar('span', { class: 'bloco-bola', 'aria-hidden': 'true' }));
    ligarAbertura(el, bloco, () => escolher(bloco, alvo, el));
  }

  let gravandoEscolha = false;
  async function escolher(bloco, alvo, el) {
    if (gravandoEscolha) return;
    gravandoEscolha = true;
    el.classList.add('escolhido');
    const antes = alvo.compensado_em ?? null;
    try {
      await gravarBloco(estado, alvo, { compensado_em: bloco.id });
      escolhendo = null;
      desenhar();
      avisar(`${bloco.title || 'Este bloco'} compensa ${alvo.title || 'o outro bloco'}.`, () => gravarBloco(estado, alvo, { compensado_em: antes }));
    } catch (err) {
      el.classList.remove('escolhido');
      avisar(err.message || 'Não foi possível salvar.');
    } finally {
      gravandoEscolha = false;
    }
  }

  // Marcar o dia inteiro: cumprido, não cumprido ou de volta a planejado. Só os blocos mudam (cards e itens ficam como estão).
  function abrirMarcarDia(iso) {
    const doDia = () => blocosNoPeriodo(estado.dados.blocks, iso, iso);
    const estadoDe = (bloco) => bloco.status || 'planned';
    const todos = doDia();
    // Dia uniforme (todos cumpridos, ou todos não cumpridos): a opção já abre preenchida e tocar de novo desfaz (tudo volta a planejado).
    const uniforme = ['done', 'missed', 'compensated'].find((alvo) => todos.length > 0 && todos.every((x) => estadoDe(x) === alvo)) || null;
    let escolha = uniforme; // 'done' | 'missed' | 'planned' | null (nada escolhido)
    const erro = criar('div', { class: 'erro', id: 'marcar-dia-erro', role: 'alert' });
    let ocupado = false;
    const opcao = (id, valor, texto) => {
      const el = criar('button', { type: 'button', class: `btn estado-btn estado-${valor} marcar-dia-opcao`, id, texto });
      el.addEventListener('click', () => { escolha = escolha === valor ? (uniforme === valor ? 'planned' : null) : valor; atualizar(); });
      return el;
    };
    const btnCumprido = opcao('marcar-dia-cumprido', 'done', 'Cumprido');
    const btnNao = opcao('marcar-dia-nao-cumprido', 'missed', 'Não cumprido');
    const btnCompensado = opcao('marcar-dia-compensado', 'compensated', 'Compensado');
    // Não cumprido: "O que aconteceu?" (opcional), igual ao bloco; o texto vale para todos os blocos do dia.
    const noLugar = criar('textarea', { id: 'marcar-dia-no-lugar', rows: '3', placeholder: 'Opcional. Ex.: cansado, li um capítulo no lugar' });
    const caixaMotivos = criar('div', { class: 'bloco-no-lugar-caixa', id: 'marcar-dia-motivos' },
      criar('label', { class: 'campo' }, criar('span', { texto: 'O que aconteceu?' }), noLugar));
    const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'marcar-dia-salvar' });
    const cancelar = criar('button', { type: 'button', class: 'btn', id: 'marcar-dia-cancelar', texto: 'Cancelar' });
    function atualizar() {
      btnCumprido.setAttribute('aria-pressed', String(escolha === 'done'));
      btnNao.setAttribute('aria-pressed', String(escolha === 'missed'));
      btnCompensado.setAttribute('aria-pressed', String(escolha === 'compensated'));
      caixaMotivos.hidden = escolha !== 'missed';
      const n = escolha ? blocosParaMarcar(doDia(), escolha).length : 0;
      salvar.textContent = escolha === 'planned' ? `Desfazer marcações (${n})` : `Salvar (${n})`;
      salvar.disabled = n === 0;
    }
    // Dia misto (por exemplo, depois de acertar um bloco à mão): ainda dá para zerar tudo, inclusive o que foi editado.
    const marcados = blocosParaMarcar(todos, 'planned').length;
    const zerar = marcados > 0 && !uniforme ? criar('button', { type: 'button', class: 'btn', id: 'marcar-dia-planejado', texto: `Desfazer as marcações do dia (${marcados})` }) : '';
    async function aplicar(novoEstado, extra = {}) {
      if (ocupado) return;
      ocupado = true; erro.textContent = '';
      try {
        for (const bloco of blocosParaMarcar(doDia(), novoEstado)) await mudarEstado(estado, bloco, novoEstado, extra);
        fechar();
      } catch (err) {
        erro.textContent = err.message || 'Não foi possível marcar o dia.';
        ocupado = false;
      }
    }
    salvar.addEventListener('click', () => escolha && aplicar(escolha, escolha === 'missed' ? { instead_note: noLugar.value } : {}));
    if (zerar) zerar.addEventListener('click', () => aplicar('planned'));
    const { fechar } = abrirJanela('marcar-dia-janela', `Marcar ${rotuloDia(iso)}`,
      criar('p', { class: 'suave', texto: 'Vale para todos os blocos do dia, mesmo os que já foram marcados de outro jeito. O número entre parênteses é quantos blocos mudam.' }),
      criar('div', { class: 'bloco-estado marcar-dia-opcoes', role: 'group', 'aria-label': 'Estado do dia' }, btnCumprido, btnNao, btnCompensado),
      caixaMotivos, zerar, erro, criar('div', { class: 'linha-botoes' }, cancelar, salvar));
    cancelar.addEventListener('click', fechar);
    atualizar();
  }

  let linhaAgora = null; // { el, inicio, pxPorMin } da coluna de hoje

  function posicionarAgora() {
    if (!linhaAgora) return;
    const agora = new Date();
    const min = agora.getHours() * 60 + agora.getMinutes();
    linhaAgora.el.style.top = `${Math.round((min - linhaAgora.inicio) * linhaAgora.pxPorMin)}px`;
    linhaAgora.el.firstChild.textContent = horaTexto(min);
  }

  // Faixa dos 7 dias (celular): botões para trocar de dia, sem arrastar para os lados.
  function desenharFaixaDeDias(dias, hojeIso) {
    faixaDeDias.replaceChildren(...dias.map((iso, i) => {
      const b = criar('button', { type: 'button', class: `cal-dia-botao${iso === diaSel ? ' ativo' : ''}${iso === hojeIso ? ' hoje' : ''}`, 'data-data': iso,
        'aria-pressed': String(iso === diaSel), 'aria-label': rotuloDia(iso) }, criar('span', { texto: DIAS_CURTOS[i] }), criar('b', { texto: String(Number(iso.slice(8))) }));
      b.addEventListener('click', () => { diaSel = iso; desenhar(); });
      return b;
    }));
  }

  // Movimento: o selo que carimba quando o estado de um bloco muda, a barra do dia que enche e a troca de dia que entra pelo lado certo.
  const estados = new Map(); // bloco -> estado no último desenho
  const carimbos = new Map(); // bloco -> { quando o selo bate, se as pecinhas já foram }. Vale entre desenhos: marcar o dia grava um bloco por vez
  const novos = new Map(); // bloco que acabou de ser criado -> quando ele nasce
  const cheias = new Map(); // dia -> quanto da barra estava cheio no último desenho
  let vista = ''; // dia ou semana no último desenho
  function notarMudancas(dias) {
    const agora = performance.now();
    for (const [id, c] of carimbos) if (agora - c.quando > 700) carimbos.delete(id);
    for (const [id, quando] of novos) if (agora - quando > 900) novos.delete(id);
    const primeiro = !estados.size;
    for (const b of estado.dados.blocks) {
      const novo = b.status || 'planned';
      if (!primeiro && !estados.has(b.id) && dias.includes(b.date)) novos.set(b.id, agora + 180);
      if (estados.has(b.id) && estados.get(b.id) !== novo && novo !== 'planned' && dias.includes(b.date)) carimbos.set(b.id, { quando: Math.max(agora + 240, ...[...carimbos.values()].map((c) => c.quando + 90)) });
      estados.set(b.id, novo);
    }
  }
  // O CSS bate o selo na hora certa (--atraso); aqui saem as pecinhas e, com o dia todo cumprido, a festa no desenho do topo.
  function carimbar(el, bloco, diaFechou) {
    const c = carimbos.get(bloco.id);
    const atraso = Math.round(c.quando - performance.now());
    el.classList.add('carimbou');
    el.style.setProperty('--atraso', `${atraso}ms`);
    if (c.solto || bloco.status !== 'done') return;
    c.solto = true;
    setTimeout(() => {
      const selo = grade.querySelector(`[data-bloco="${bloco.id}"] > .bloco-marca`)?.getBoundingClientRect();
      if (!selo) return;
      estourar(selo.left + selo.width / 2, selo.top + selo.height / 2);
      cena.acontecer();
      if (diaFechou) festejar(heroi);
    }, atraso + 150);
  }

  function desenhar() {
    const dias7 = diasDaSemana(referencia);
    if (!dias7.includes(diaSel)) diaSel = dias7[0];
    const hojeIso = isoDe(new Date());
    const modoDia = estreito.matches;
    const dias = modoDia ? [diaSel] : dias7;
    // No celular, com o topo ilustrado à vista (ele já diz o dia), o título mostra a semana.
    titulo.replaceChildren(...(modoDia ? [criar('span', { class: 'titulo-dia', texto: rotuloDia(diaSel) }), criar('span', { class: 'titulo-semana', texto: `${semanaCurta(dias7[0])} a ${semanaCurta(dias7[6])}` })] : [rotuloSemana(dias7)]));
    desenharHeroi(modoDia ? diaSel : hojeIso, hojeIso);
    secao.classList.toggle('modo-dia', modoDia);
    grade.classList.toggle('semana-grade-dia', modoDia);
    grade.style.gridTemplateColumns = modoDia ? '44px minmax(0, 1fr)' : '';
    // A escolha só vale enquanto o bloco continua compensado (outro aparelho pode ter resolvido).
    const alvo = estado.dados.blocks.find((b) => b.id === escolhendo && b.status === 'compensated') || null;
    if (!alvo) escolhendo = null;
    secao.classList.toggle('escolhendo', Boolean(alvo));
    const faltam = pendentes(estado.dados.blocks).length;
    quantas.textContent = String(faltam);
    pendencias.hidden = Boolean(alvo) || !faltam;
    modelos.hidden = Boolean(alvo);
    faixaEscolha.hidden = !alvo;
    if (alvo) {
      secao.style.setProperty('--altura-barra', `${document.querySelector('#cabecalho').offsetHeight}px`);
      escolhaTexto.replaceChildren(criar('b', { texto: `${modoDia ? 'Toque' : 'Clique'} no bloco que compensou` }), ' ',
        criar('span', { texto: `${alvo.title || 'Bloco'}, ${diaCurto(alvo.date)}` }));
    }
    (modoDia ? rodape : topo).append(pendencias, modelos, faixaEscolha);
    const a = estado.ajustes();
    const todos = blocosNoPeriodo(estado.dados.blocks, dias7[0], dias7[6]);
    if (animado()) notarMudancas(dias);
    if (modoDia) desenharFaixaDeDias(dias7, hojeIso, todos); else faixaDeDias.replaceChildren();
    // Um bloco fora do período configurado alarga a grade da semana toda, para ele não ficar invisível.
    const limites = limitesDoDia(todos, a.day_start_min, a.day_end_min);
    const fim = limites.fim;
    // Madrugada: recolhida numa faixa só quando o dia começa antes das 06:00 e nada começa nela (ou a pessoa recolheu).
    const temMadrugada = limites.inicio < FIM_MADRUGADA;
    const ocupada = temMadrugada && temBlocoAte(todos, FIM_MADRUGADA);
    const madrugadaAberta = !temMadrugada || ocupada || (madrugadaManual ?? false);
    const inicio = temMadrugada && !madrugadaAberta ? FIM_MADRUGADA : limites.inicio;
    const porDia = dias.map((d) => faixasDaSemana(todos.filter((b) => b.date === d), inicio, fim, a.week_slot_min));
    const linhas = porDia[0].length;
    const r0 = temMadrugada ? 3 : 2; // primeira linha das horas (a faixa da madrugada ocupa a linha 2)
    const alturaFaixa = modoDia ? ALTURA_FAIXA_CELULAR : ALTURA_FAIXA;
    grade.style.gridTemplateRows = `auto ${temMadrugada ? 'auto ' : ''}repeat(${linhas}, ${alturaFaixa}px)`;
    const pxPorMin = alturaFaixa / a.week_slot_min;
    // Todo bloco de até 15 min tem a altura de um de 30 min; o mínimo dos blocos longos vem do CSS (--bloco-min).
    const alturaCurto = Math.max(MINIMO_CURTO_PX, Math.round(30 * pxPorMin) - 8);
    const minimoNormal = parseFloat(getComputedStyle(grade).getPropertyValue('--bloco-min')) || 40;
    linhaAgora = null;

    const celulas = [criar('div', { class: 'semana-canto', style: 'grid-column:1;grid-row:1' })];
    if (temMadrugada) {
      const alternar = criar('button', { type: 'button', class: `madrugada${madrugadaAberta ? ' aberta' : ''}`, id: 'sem-madrugada', 'aria-expanded': String(madrugadaAberta),
        style: 'grid-column:1 / -1;grid-row:2' },
        criar('i', { class: `ti ti-chevron-${madrugadaAberta ? 'down' : 'right'}`, 'aria-hidden': 'true' }),
        criar('span', { texto: `Madrugada · ${horaTexto(0)}–${horaTexto(FIM_MADRUGADA)}` }));
      if (ocupada) { alternar.disabled = true; alternar.title = 'Há blocos na madrugada'; }
      alternar.addEventListener('click', () => { madrugadaManual = !madrugadaAberta; desenhar(); });
      celulas.push(alternar);
    }
    porDia[0].forEach((f, i) => {
      celulas.push(criar('div', { class: 'hora', style: `grid-column:1;grid-row:${i + r0}`, texto: horaTexto(f.start_min) }));
    });
    // Quanto algum bloco passa do fim do dia (em px): ver o fim do desenho.
    let sobraEmbaixo = 0;
    const comDesenho = []; // o desenho do tema que cada bloco ganhou, para os vizinhos não repetirem
    dias.forEach((iso, k) => {
      const c = k + 2; // coluna da grade
      const doDia = todos.filter((b) => b.date === iso);
      const resumo = resumoDoDia(doDia, { passado: iso < hojeIso });
      const marcar = criar('button', { type: 'button', class: 'dia-marcar', 'data-data': iso, title: 'Marcar o dia inteiro', 'aria-label': `Marcar o dia inteiro: ${rotuloDia(iso)}` },
        criar('i', { class: 'ti ti-checks', 'aria-hidden': 'true' }));
      marcar.addEventListener('click', (ev) => { ev.stopPropagation(); abrirMarcarDia(iso); });
      marcar.hidden = Boolean(alvo);
      const barra = criar('i', { style: `width:${resumo.pct}%` });
      if (cheias.has(iso) && cheias.get(iso) !== resumo.pct) encher(barra, cheias.get(iso), resumo.pct);
      cheias.set(iso, resumo.pct);
      const nome = criar('div', { class: 'dia-nome', style: `grid-column:${c};grid-row:1` },
        criar('span', { texto: DIAS_CURTOS[dias7.indexOf(iso)] }), criar('b', { texto: String(Number(iso.slice(8))) }),
        criar('span', { class: 'dia-barra', role: 'img', 'aria-label': resumo.texto }, barra),
        criar('span', { class: 'dia-resumo', texto: resumo.texto }),
        marcar);
      const coluna = criar('div', { class: `dia${iso === hojeIso ? ' hoje' : ''}`, 'data-data': iso }, nome);
      // Posição e altura de cada bloco do dia (px a partir do topo da coluna): ver arrumarVertical.
      const dispostos = posicionar(doDia);
      const vertical = arrumarVertical(dispostos, { pxPorMin, inicio, alturaCurto, minimoCurto: MINIMO_CURTO_PX, minimoNormal });
      const ocupados = vertical.map((v) => ({ topo: v.topo, fim: v.topo + v.altura }));
      porDia[k].forEach((f, i) => {
        const faixa = criar('div', { class: 'faixa', 'data-inicio': String(f.start_min), style: `grid-column:${c};grid-row:${i + r0}` });
        coluna.append(faixa);
        if (alvo) return; // escolhendo: horário livre não cria bloco
        // Todo vão de 20 min ou mais fica pontilhado: tocar nele cria ou agenda ali.
        // Um bloco pequeno, mais alto que o horário dele, pode invadir o vão: o "Livre" fica só na parte que sobra (ou some).
        trechosLivres(f.blocos, f.start_min, f.end_min).forEach((l) => {
          const topoFaixa = i * alturaFaixa;
          const topo = Math.round((l.start_min - f.start_min) * pxPorMin) + 3;
          const visivel = trechoVisivel(topoFaixa + topo, topoFaixa + topo + Math.round((l.end_min - l.start_min) * pxPorMin) - 6, ocupados);
          if (!visivel) return;
          const livre = criar('div', { class: 'livre', 'data-inicio': String(l.start_min), texto: 'Livre',
            style: `top:${visivel.topo - topoFaixa}px;height:${visivel.base - visivel.topo}px` });
          livre.addEventListener('click', (ev) => {
            ev.stopPropagation();
            abrirBloco({ novo: true, date: iso, start_min: l.start_min, end_min: l.end_min });
          });
          faixa.append(livre);
        });
        faixa.addEventListener('click', (ev) => {
          // Vão entre dois blocos (curto demais para ganhar o "Livre"): tocar nele marca um compromisso ali.
          const minuto = f.start_min + (ev.clientY - faixa.getBoundingClientRect().top) / pxPorMin;
          const trecho = trechoLivreNoMinuto(doDia, minuto, inicio, fim);
          if (trecho) abrirBloco({ novo: true, date: iso, start_min: trecho.start_min, end_min: Math.min(trecho.end_min, trecho.start_min + 60) });
        });
      });
      // Cada bloco é um cartão, da hora de início à de fim. Sobrepostos: fundo embaixo, lado a lado ou cascata.
      const camada = criar('div', { class: 'dia-blocos', style: `grid-column:${c};grid-row:${r0} / span ${linhas}` });
      infoDoDia.set(camada, { date: iso, inicio, fim, pxPorMin, fatia: a.day_slot_min, doDia });
      // Estudo no lugar dentro do não feito: começa abaixo do título riscado do não feito (a casca continua à mostra em cima).
      dispostos.forEach((b, n) => {
        if (!b.no_lugar_de) return;
        const k = dispostos.findIndex((x) => x.id === b.no_lugar_de && x.status === 'missed');
        if (k < 0) return;
        const pai = vertical[k]; const v = vertical[n];
        const piso = pai.topo + ALTURA_TITULO_RISCADO;
        if (v.topo >= piso) return;
        const fimV = v.topo + v.altura;
        v.topo = piso; v.altura = Math.max(MINIMO_CURTO_PX, Math.min(fimV, pai.topo + pai.altura - 4) - piso);
      });
      vertical.forEach((v) => { sobraEmbaixo = Math.max(sobraEmbaixo, v.topo + v.altura - linhas * alturaFaixa); });
      dispostos.forEach((b, n) => {
        const el = elementoBloco(b, { compacto: true });
        // Desenho do tema: o primeiro dos seis que os dois blocos de cima e os do dia ao lado, na mesma hora, não têm.
        const vizinhos = comDesenho.filter((x) => (x.c === c ? x.n >= n - 2 : x.c === c - 1 && x.b.start_min < b.end_min && x.b.end_min > b.start_min)).map((x) => x.figura);
        const figura = [0, 1, 2, 3, 4, 5].map((i) => (n + c * 2 + i) % 6 + 1).find((f) => !vizinhos.includes(f)) || 1;
        comDesenho.push({ b, c, n, figura });
        el.dataset.figura = String(figura);
        if (b.fundo) el.classList.add('bloco-fundo');
        // Por cima de outro (dentro dele ou em cascata): contorno na cor da página para separar.
        else if (b.camada >= 1000 || b.recuo > 0) el.classList.add('bloco-sobre');
        const recuo = b.recuo * RECUO_PX;
        el.dataset.inicio = String(b.start_min);
        el.style.top = `${vertical[n].topo}px`;
        el.style.height = `${vertical[n].altura}px`;
        el.style.left = `calc(${recuo}px + (100% - ${recuo}px) * ${b.indice / b.total} + 6px)`;
        el.style.width = `calc((100% - ${recuo}px) / ${b.total} - 12px)`;
        el.style.zIndex = String(b.camada);
        const original = doDia.find((x) => x.id === b.id) || b;
        if (alvo) prepararEscolha(el, original, alvo);
        else ligarCabecaECorpo(el, original, {
          aoCorpo: (e) => {
            const hora = horaNoPonto(camada, e.clientY, b.start_min);
            if (hora) abrirBloco({ novo: true, ...hora });
          },
        });
        if (carimbos.has(b.id)) carimbar(el, b, resumo.pct === 100);
        if (novos.has(b.id)) { el.classList.add('novo'); el.style.setProperty('--atraso', `${Math.round(novos.get(b.id) - performance.now())}ms`); }
        camada.append(el);
      });
      if (iso === hojeIso) {
        const el = criar('div', { class: 'agora', 'aria-hidden': 'true' }, criar('span'), criar('i')); // o <i> é a parte que se mexe (css/animacoes.css)
        camada.append(el);
        linhaAgora = { el, inicio, pxPorMin };
        posicionarAgora();
        const min = new Date().getHours() * 60 + new Date().getMinutes();
        if (min < inicio || min > fim) el.hidden = true;
      }
      coluna.append(camada);
      celulas.push(coluna);
    });
    grade.replaceChildren(...celulas);
    const nova = modoDia ? diaSel : dias7[0];
    if (vista && vista !== nova) deslizar(grade, grade.querySelectorAll('.dia-blocos, .livre'), nova > vista ? 1 : -1);
    vista = nova;
    // Bloco curto que desce para depois do fim do dia (ex.: 23:55 logo depois de um que acaba 23:55): a grade ganha
    // esse espaço embaixo. Sem isso ele ficava cortado e a grade ganhava uma barra de rolagem própria.
    grade.style.paddingBottom = sobraEmbaixo > 0 ? `${Math.ceil(sobraEmbaixo)}px` : '';
    // Com o dia inteiro na grade, a semana de hoje abre perto da hora atual (só na primeira vez e no botão Hoje).
    if (rolarParaAgora && dias.includes(hojeIso)) {
      rolarParaAgora = false;
      const agora = new Date();
      const min = agora.getHours() * 60 + agora.getMinutes();
      const faixas = [...grade.querySelectorAll('.dia.hoje .faixa')].filter((f) => Number(f.dataset.inicio) <= min);
      faixas[faixas.length - 1]?.scrollIntoView({ block: 'start' });
    }
  }
  // A linha de "agora" anda sozinha, sem redesenhar a grade.
  setInterval(() => { if (!secao.hidden) posicionarAgora(); }, 30000);

  // Virada do dia com o app aberto: quem olhava a semana de hoje passa a ver a nova semana de hoje.
  document.addEventListener('dia-mudou', ({ detail }) => {
    if (diaSel === detail.antes) diaSel = detail.agora; // celular: quem olhava hoje continua em hoje
    if (detail.antes && diasDaSemana(referencia)[0] === diasDaSemana(detail.antes)[0]) referencia = detail.agora;
    if (!secao.hidden) desenhar();
  });
  registrarTela('semana', { mostrar: () => { if (semanaPedida) { referencia = semanaPedida; diaSel = semanaPedida; semanaPedida = null; } desenhar();
    // Nos temas, quem rola é esta caixa, e não a página: com o foco nela, Page Down e as setas do teclado funcionam ao abrir.
    if (visualAtual().tema !== 'cafe') rolagem.focus({ preventScroll: true }); } });
  estado.aoMudar(() => { if (!secao.hidden) desenhar(); atualizarPendencias(); });
}
