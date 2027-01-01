// Sessão de estudo de flashcards (de um baralho ou de um card): pergunta, resposta, Errei/Acertei.
// Cada resposta grava na hora (sair no meio é seguro). Errados voltam no fim da sessão.
import { registrarTela, irPara } from './casca.js';
import { criar } from './bloco.js';
import { hojeDoApp } from './hoje-do-app.js';
import { visualAtual } from '../tema.js';
import { desenhoDoCartao } from '../enfeites.js';
import { criarCena, festejar, reagir, virar } from '../animacoes.js';
import { marcacaoParaHtml } from '../regras/marcacao.js';
import { filaDaSessao, filaDoGrupo, limitesDe, responder, pergunta, resposta, confereDigitados, camposDoDigitar, opcoesDeAlternativas, confereMarcadas, certasDe, dicaDoLado } from '../regras/flash.js';

let iniciar = null;

// Abre a sessão: `alvo` = { baralhoId }, { grupoId } ou { cardId }; `voltar` = tela para onde "Sair" leva.
export function estudar(alvo, voltar = 'flashcards') {
  if (iniciar) iniciar(alvo, voltar);
  irPara('flash-sessao');
}

// Grava uma resposta: o lado (criado na primeira) e o resumo do dia (só na primeira resposta do lado no dia).
export async function gravarResposta(estado, item, acertou, hoje) {
  const fator = limitesDe(item.flashcard, { baralhos: estado.dados.baralhos, ajustes: estado.ajustes(), cards: estado.dados.cards }).fator;
  const atual = estado.dados.flash_lados.find((l) => l.flashcard_id === item.flashcard.id && l.lado === item.lado);
  const base = atual || { intervalo: 0, vence: null, errado_em: null, introduzido_em: null, revisado_em: null };
  const r = responder(base, acertou, { hoje, fator });
  const salvo = atual
    ? await estado.alterar('flash_lados', atual.id, r.patch)
    : await estado.criar('flash_lados', { flashcard_id: item.flashcard.id, lado: item.lado, ...r.patch });
  // O resumo do dia (hoje sem tela que o mostre) é à parte: se falhar, a resposta (já gravada no lado) vale do mesmo jeito.
  if (r.primeiraDoDia) {
    try { await estado.somarDiaFlash(hoje, acertou); } catch (err) { console.warn('Resumo do dia dos flashcards não gravado:', err); }
  }
  return { salvo, primeiraDoDia: r.primeiraDoDia };
}

export function iniciarSessao({ estado }) {
  const secao = document.querySelector('#tela-flash-sessao');
  const titulo = criar('h2', { class: 'sessao-titulo' });
  const restantes = criar('div', { id: 'sessao-restantes', class: 'suave' });
  const perguntaEl = criar('div', { id: 'sessao-pergunta', class: 'sessao-texto sessao-pergunta' });
  // Nos temas, a pergunta fica dentro de um desenho. A letra diminui até caber; se nem assim couber, o cartão fica liso (classe "longa").
  const arte = criar('div', { class: 'sessao-arte', 'aria-hidden': 'true' });
  const quadro = criar('div', { class: 'sessao-quadro' }, arte, perguntaEl);
  // A cena do cartão fica parada enquanto se lê; só se mexe depois de um acerto.
  const telaCurta = window.matchMedia('(max-width: 899px) and (max-height: 800px), (max-height: 619px)');
  const cena = criarCena(arte, () => (telaCurta.matches ? 'cartao-baixo' : 'cartao'), { parada: true });
  function reagirAResposta(acertou, el) { reagir(acertou, el); if (acertou) cena.acontecer(); }
  const TAMANHOS = ['', 'media', 'pequena', 'longa'];
  function ajustarPergunta() {
    quadro.classList.remove(...TAMANHOS.filter(Boolean));
    if (visualAtual().tema === 'cafe' || !quadro.clientWidth) return;
    for (const t of TAMANHOS) {
      quadro.classList.remove(...TAMANHOS.filter(Boolean));
      if (t) quadro.classList.add(t);
      if (perguntaEl.scrollHeight <= perguntaEl.clientHeight + 1 && perguntaEl.scrollWidth <= perguntaEl.clientWidth + 1) return;
    }
  }
  let larguraVista = 0;
  new ResizeObserver(() => { if (quadro.clientWidth !== larguraVista) { larguraVista = quadro.clientWidth; ajustarPergunta(); } }).observe(quadro);
  document.fonts?.addEventListener?.('loadingdone', ajustarPergunta);
  // Dica: o botão só aparece quando o flashcard tem dica; tocando, o texto abre no lugar dele e fica até o próximo
  // cartão (serve também de observação depois de responder). Não muda nada no acerto.
  const dicaBotao = criar('button', { type: 'button', class: 'btn sessao-dica-botao', id: 'sessao-dica-botao', hidden: '' },
    criar('i', { class: 'ti ti-bulb', 'aria-hidden': 'true' }), 'Dica');
  const dicaTexto = criar('div', { class: 'sessao-dica-texto' });
  const dicaEl = criar('div', { id: 'sessao-dica', class: 'sessao-dica', hidden: '' }, criar('i', { class: 'ti ti-bulb', 'aria-hidden': 'true' }), dicaTexto);
  const respostaEl = criar('div', { id: 'sessao-resposta', class: 'sessao-resposta', hidden: '' });
  // "Digitar": um campo por resposta (o 1º mantém o id), com o texto que vem antes dela já escrito em cima. Enter passa para o próximo; no último, confere.
  const listaDigitados = criar('div', { class: 'sessao-digitados' });
  const conferir = criar('button', { type: 'button', class: 'btn btn-principal', id: 'sessao-conferir', texto: 'Conferir' });
  const caixaDigitar = criar('div', { class: 'sessao-digitar' }, listaDigitados, conferir);
  const campos = () => [...listaDigitados.querySelectorAll('.sessao-digitado')];
  // No celular, pôr o cursor no campo abre o teclado por cima do cartão: lá quem decide a hora de escrever é a pessoa, tocando no campo.
  const comDedo = window.matchMedia('(pointer: coarse)');
  function montarDigitados(itens) {
    const varios = itens.length > 1;
    listaDigitados.classList.toggle('varios', varios);
    listaDigitados.replaceChildren(...itens.map(({ antes }, i) => {
      const nome = varios ? `Resposta ${i + 1}` : 'Resposta';
      const campo = criar('input', { type: 'text', class: 'sessao-digitado', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        placeholder: varios && !antes ? nome : 'Digite a resposta', 'aria-label': antes ? `${antes} ${nome}` : nome });
      if (i === 0) campo.id = 'sessao-digitado';
      campo.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const prox = campos()[i + 1];
        if (prox) prox.focus(); else fazerConferencia();
      });
      if (!varios && !antes) return campo;
      return criar(antes ? 'label' : 'div', { class: `sessao-digitado-linha${antes ? ' com-antes' : ''}` },
        ...(varios ? [criar('span', { class: 'resp-num', 'aria-hidden': 'true', texto: String(i + 1) })] : []), ...(antes ? [criar('b', { class: 'sessao-antes', texto: antes })] : []), campo);
    }));
  }
  const resultado = criar('div', { id: 'sessao-resultado', class: 'sessao-resultado', hidden: '' });
  const caixaAlts = criar('div', { id: 'sessao-alternativas', class: 'sessao-alts', role: 'group', 'aria-label': 'Alternativas', hidden: '' });
  const continuar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'sessao-continuar', texto: 'Continuar', hidden: '' });
  const mostrar = criar('button', { type: 'button', class: 'btn btn-principal sessao-grande', id: 'sessao-mostrar', texto: 'Mostrar resposta' });
  const errei = criar('button', { type: 'button', class: 'btn sessao-grande sessao-errei', id: 'sessao-errei', texto: 'Errei' });
  const acertei = criar('button', { type: 'button', class: 'btn sessao-grande sessao-acertei', id: 'sessao-acertei', texto: 'Acertei' });
  const botoes = criar('div', { class: 'sessao-botoes', hidden: '' }, errei, acertei);
  const erro = criar('div', { class: 'erro', id: 'sessao-erro', role: 'alert' });
  const resumo = criar('p', { class: 'sessao-resumo' });
  const fimVoltar = criar('button', { type: 'button', class: 'btn btn-principal', texto: 'Voltar' });
  const fim = criar('div', { id: 'sessao-fim', class: 'cartao sessao-fim', hidden: '' }, criar('h3', { texto: 'Sessão concluída' }), resumo, fimVoltar);
  const sair = criar('button', { type: 'button', class: 'btn', id: 'sessao-sair', texto: 'Sair' });
  const cartao = criar('div', { class: 'cartao sessao-cartao' }, quadro, dicaBotao, dicaEl, respostaEl, caixaAlts, caixaDigitar, resultado, continuar, mostrar, botoes, erro);
  secao.replaceChildren(criar('div', { class: 'sessao-topo' }, titulo, restantes, sair), cartao, fim);

  // Nos temas, o botão Continuar fica preso embaixo no celular: o resultado sobe até aparecer acima dele.
  const mostrarResultado = () => { if (visualAtual().tema !== 'cafe') resultado.scrollIntoView({ block: 'nearest' }); };
  let fila = []; let pos = 0; let voltarPara = 'flashcards';
  let revisados = 0; let acertosDePrimeira = 0; let ocupado = false; let hoje = '';
  let digitarResultado = null;

  const atual = () => fila[pos];
  const html = (el, texto) => { el.innerHTML = marcacaoParaHtml(texto); };

  function desenhar() {
    const item = atual();
    const n = fila.length - pos;
    restantes.textContent = `${n} ${n === 1 ? 'restante' : 'restantes'}`;
    cartao.hidden = !item; fim.hidden = !!item;
    if (!item) {
      const pct = revisados ? Math.round((acertosDePrimeira * 100) / revisados) : 0;
      resumo.textContent = revisados ? `${revisados} ${revisados === 1 ? 'revisado' : 'revisados'} · ${pct}% de acerto` : 'Nada para estudar agora.';
      if (revisados) festejar(fim);
      return;
    }
    const ehDigitar = item.flashcard.tipo === 'digitar';
    const ehAlt = item.flashcard.tipo === 'alternativas';
    html(perguntaEl, pergunta(item.flashcard, item.lado));
    ajustarPergunta();
    dicaBotao.hidden = !dicaDoLado(item.flashcard, item.lado); dicaEl.hidden = true; dicaTexto.replaceChildren();
    respostaEl.hidden = true; respostaEl.replaceChildren();
    const aDigitar = ehDigitar ? camposDoDigitar(item.flashcard) : [];
    caixaDigitar.hidden = !ehDigitar; montarDigitados(aDigitar.length ? aDigitar : [{ antes: '' }]);
    resultado.hidden = true; continuar.hidden = true; digitarResultado = null;
    mostrar.hidden = ehDigitar || ehAlt; botoes.hidden = true; erro.textContent = '';
    caixaAlts.hidden = !ehAlt; caixaAlts.replaceChildren();
    if (ehAlt) desenharAlternativas(item.flashcard);
    if (ehDigitar && !comDedo.matches) campos()[0].focus();
  }

  // "Escolher alternativa": com uma certa, tocar já responde. Com mais de uma, o cartão avisa quantas são: marca-se e toca-se em Conferir.
  // Depois: as certas ficam verdes (a que não foi marcada diz "Faltou") e a marcada errada fica rosa.
  function desenharAlternativas(flashcard) {
    const opcoes = opcoesDeAlternativas(flashcard);
    const total = opcoes.filter((o) => o.certa).length;
    const varias = total > 1;
    const marcadas = new Set();
    const aviso = criar('div', { class: 'sessao-aviso' }, criar('i', { class: 'ti ti-checks', 'aria-hidden': 'true' }),
      criar('div', {}, criar('b', { texto: `${total} alternativas certas.` }), criar('span', { texto: ` Marque as ${total} e toque em Conferir.` })));
    const conferirAlts = criar('button', { type: 'button', class: 'btn btn-principal', id: 'sessao-alt-conferir' });
    const botoesAlt = opcoes.map((o, i) => {
      const b = criar('button', { type: 'button', class: 'sessao-alt', style: `--n:${i}`, 'data-certa': String(o.certa), ...(varias ? { 'aria-pressed': 'false' } : {}) },
        criar('b', { class: 'sessao-alt-letra', texto: String.fromCharCode(65 + i) }), criar('span', { texto: o.texto }), criar('i', { class: 'sessao-alt-marca', 'aria-hidden': 'true' }));
      b.addEventListener('click', () => {
        if (digitarResultado) return;
        if (!marcadas.delete(i)) marcadas.add(i);
        if (!varias) { revelarAlternativas(); return; }
        b.setAttribute('aria-pressed', String(marcadas.has(i)));
        contarMarcadas();
      });
      return b;
    });
    function contarMarcadas() {
      const n = marcadas.size;
      conferirAlts.disabled = !n || n > total;
      conferirAlts.textContent = !n ? 'Conferir' : n > total ? `São só ${total}: desmarque ${n - total}` : `Conferir · ${n} de ${total}`;
    }
    function revelarAlternativas() {
      const { acertou, acertos } = confereMarcadas(opcoes, marcadas);
      digitarResultado = { acertou };
      botoesAlt.forEach((x, j) => {
        x.disabled = true;
        const { certa } = opcoes[j]; const escolhida = marcadas.has(j); const faltou = varias && certa && !escolhida;
        x.classList.add(faltou ? 'faltou' : certa ? 'certa' : escolhida ? 'errada' : 'apagada');
        x.querySelector('.sessao-alt-marca').textContent = faltou ? 'Faltou' : certa ? '✓' : escolhida ? '✕' : '';
      });
      aviso.classList.add('conferido'); conferirAlts.remove();
      const certas = new Intl.ListFormat('pt-BR').format(certasDe(flashcard));
      resultado.replaceChildren(
        criar('b', { class: acertou ? 'sessao-certo' : 'sessao-errado', texto: acertou ? 'Acertou' : varias ? `Errou · ${acertos} de ${total}` : 'Errou' }),
        ...(acertou ? [] : [criar('div', {}, criar('span', { class: 'suave', texto: varias ? 'Certas: ' : 'Certa: ' }), criar('span', { texto: certas }))]));
      resultado.hidden = false; continuar.hidden = false; continuar.focus(); mostrarResultado();
      botoesAlt.forEach((x, j) => { if (marcadas.has(j)) reagirAResposta(opcoes[j].certa, x); });
    }
    conferirAlts.addEventListener('click', revelarAlternativas);
    contarMarcadas();
    caixaAlts.classList.toggle('varias', varias);
    caixaAlts.replaceChildren(...(varias ? [aviso, ...botoesAlt, conferirAlts] : botoesAlt));
  }

  function revelar() {
    const item = atual();
    const r = resposta(item.flashcard, item.lado);
    const texto = criar('div', { class: 'sessao-texto' }); html(texto, r.texto);
    respostaEl.replaceChildren(texto);
    if (r.observacao && r.observacao.trim()) { const obs = criar('div', { class: 'sessao-obs suave' }); html(obs, r.observacao); respostaEl.append(obs); }
    respostaEl.hidden = false; mostrar.hidden = true; botoes.hidden = false;
  }

  async function responderAtual(acertou) {
    if (ocupado || !atual()) return;
    ocupado = true;
    const item = atual();
    hoje = hojeDoApp(estado); // sessão aberta passando da meia-noite grava no dia certo
    try {
      const { salvo, primeiraDoDia } = await gravarResposta(estado, item, acertou, hoje);
      if (primeiraDoDia) { revisados += 1; if (acertou) acertosDePrimeira += 1; }
      if (!acertou) fila.push({ ...item, registro: salvo });
      pos += 1;
      if (atual()) virar(quadro, desenhar); else desenhar();
      // Nos temas o cartão é mais alto: a próxima pergunta começa do topo.
      if (visualAtual().tema !== 'cafe') window.scrollTo(0, 0);
    } catch (err) {
      erro.textContent = err.message || 'Não foi possível gravar a resposta. Tente de novo.';
    } finally { ocupado = false; }
  }

  let escrevia = false;
  dicaBotao.addEventListener('pointerdown', () => { escrevia = listaDigitados.contains(document.activeElement); });
  dicaBotao.addEventListener('click', () => {
    const item = atual();
    if (!item) return;
    html(dicaTexto, dicaDoLado(item.flashcard, item.lado));
    dicaEl.hidden = false; dicaBotao.hidden = true;
    // No "digitar", volta para o campo onde a pessoa estava respondendo (no celular, só se ela já estava escrevendo).
    if (!caixaDigitar.hidden && !digitarResultado && (escrevia || !comDedo.matches)) (campos().find((c) => !c.value) || campos()[0])?.focus();
  });
  mostrar.addEventListener('click', revelar);
  errei.addEventListener('click', () => { reagirAResposta(false, errei); responderAtual(false); });
  acertei.addEventListener('click', () => { reagirAResposta(true, acertei); responderAtual(true); });
  function fazerConferencia() {
    const valores = campos().map((c) => c.value);
    if (digitarResultado || valores.every((v) => !v.trim())) return;
    const c = confereDigitados(valores, atual().flashcard);
    digitarResultado = c;
    campos().forEach((x) => { x.disabled = true; });
    const voce = (it) => [criar('span', { class: 'suave', texto: 'Você: ' }), ...it.trechos.map((t) => criar('span', { class: t.igual ? '' : 'sessao-diferenca', texto: t.texto }))];
    const cabeca = criar('b', { class: c.acertou ? 'sessao-certo' : 'sessao-errado', texto: c.acertou ? 'Acertou' : c.total > 1 ? `Errou · ${c.acertos} de ${c.total}` : 'Errou' });
    if (c.total === 1) {
      const it = c.itens[0];
      resultado.replaceChildren(cabeca, criar('div', {}, ...voce(it)), criar('div', {}, criar('span', { class: 'suave', texto: 'Certa: ' }), criar('span', { texto: it.certa })));
    } else {
      resultado.replaceChildren(cabeca, ...c.itens.map((it, i) => criar('div', { class: 'sessao-resp-linha' },
        criar('span', { class: it.acertou ? 'sessao-certo' : 'sessao-errado', 'aria-label': it.acertou ? 'certa' : 'errada', texto: it.acertou ? '✓' : '✕' }),
        it.antes ? criar('div', {}, criar('b', { texto: it.antes }), ...(it.acertou ? [` ${it.certa}`] : [criar('div', {}, ...voce(it)), criar('div', {}, criar('span', { class: 'suave', texto: 'Certa: ' }), it.certa)]))
          : criar('span', {}, `${i + 1}. `, ...(it.acertou ? [it.certa] : [...voce(it), criar('span', { class: 'suave', texto: ' · Certa: ' }), it.certa])))));
    }
    resultado.hidden = false; continuar.hidden = false; continuar.focus(); mostrarResultado();
    reagirAResposta(c.acertou, listaDigitados);
  }
  conferir.addEventListener('click', fazerConferencia);
  continuar.addEventListener('click', () => { if (digitarResultado) responderAtual(digitarResultado.acertou); });
  const voltar = () => { if (typeof voltarPara === 'function') voltarPara(); else irPara(voltarPara); };
  sair.addEventListener('click', voltar);
  fimVoltar.addEventListener('click', voltar);

  iniciar = (alvo, voltarTela) => {
    voltarPara = voltarTela;
    hoje = hojeDoApp(estado);
    const d = estado.dados;
    pos = 0; revisados = 0; acertosDePrimeira = 0;
    const v = visualAtual();
    arte.innerHTML = desenhoDoCartao(v.tema, v.desenho);
    arte.append(cena.el);
    // Grupo: junta os baralhos de dentro, cada um com os próprios limites.
    if (alvo.grupoId) {
      titulo.textContent = d.baralhos.find((b) => b.id === alvo.grupoId)?.nome || 'Flashcards';
      fila = filaDoGrupo(d, alvo.grupoId, hoje, estado.ajustes());
      desenhar();
      return;
    }
    const flashcards = d.flashcards.filter((f) => (alvo.baralhoId ? f.baralho_id === alvo.baralhoId : f.card_id === alvo.cardId));
    const dono = alvo.baralhoId ? d.baralhos.find((b) => b.id === alvo.baralhoId) : d.cards.find((c) => c.id === alvo.cardId);
    titulo.textContent = dono ? (dono.nome || dono.title) : 'Flashcards';
    const limites = flashcards.length ? limitesDe(flashcards[0], { baralhos: d.baralhos, ajustes: estado.ajustes(), cards: d.cards }) : { novos: 0, revisoes: 0 };
    fila = filaDaSessao({ flashcards, lados: d.flash_lados, hoje, limites });
    pos = 0; revisados = 0; acertosDePrimeira = 0;
    desenhar();
  };
  // Abre no topo: quem veio de uma lista rolada via a sessão começar com a pergunta escondida.
  registrarTela('flash-sessao', { mostrar: () => window.scrollTo(0, 0) });
}
