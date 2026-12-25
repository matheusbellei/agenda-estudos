// Tela Flashcards (baralhos do menu), formulário de flashcard (também usado no card) e contador do menu.
import { registrarTela } from './casca.js';
import { criar } from './bloco.js';
import { criarSeletorGrupo } from './seletor-grupo.js';
import { abrirJanela } from './janela.js';
import { abrirOrganizarFlash } from './flash-organizar.js';
import { hojeDoApp } from './hoje-do-app.js';
import { estudar } from './flash-sessao.js';
import { marcacaoParaHtml, limparSaidaDoEditor } from '../regras/marcacao.js';
import { criarEditor } from '../editor.js';
import { paraHoje, validarFlashcard, MAX_RESPOSTAS, pergunta, resposta, cardsComFlash, nomeRepetidoNoGrupo } from '../regras/flash.js';
import { abrirCard } from './card.js';
import { normalizar } from '../regras/busca.js';
import { arvoreDeBaralhos, contagemDoGrupo, filhosAoExcluirGrupo, grupoQueDefineLimites, cardsAoExcluirGrupo, grupoDoCard, excluirGrupoComTudo, cardsDentro } from '../regras/baralhos.js';

const TIPOS = [['basico', 'Frente e verso'], ['invertido', 'Frente e verso + invertido'], ['lacuna', 'Lacuna'], ['digitar', 'Digitar a resposta'], ['alternativas', 'Escolher alternativa']];
const ROTULO_VERSO = { basico: 'Verso', invertido: 'Verso', lacuna: 'Observação (opcional)', alternativas: 'Alternativas' };
const AJUDA = {
  basico: 'Pergunta na frente, resposta no verso.',
  invertido: 'Gera também o cartão ao contrário (verso → frente).',
  lacuna: 'Marque as partes escondidas com {{ }}. Ex.: Yo {{tuve}} un perro.',
};
const contar = (c) => [c.novos ? `${c.novos} ${c.novos === 1 ? 'novo' : 'novos'}` : '', c.revisar ? `${c.revisar} para revisar` : '']
  .filter(Boolean).join(' · ') || 'Nada para hoje';

// Opção do formulário: caixinha com o texto ao lado.
function opcaoDoForm(id, texto, ligada, aoMudar) {
  const input = criar('input', { type: 'checkbox', id });
  input.checked = ligada;
  input.addEventListener('change', aoMudar);
  return { input, linha: criar('label', { class: 'flash-opcao' }, input, texto) };
}

// Criar ou editar um flashcard de um baralho ou de um card.
// Frente e verso usam o editor das Anotações só com Negrito, Itálico e Lista; a resposta do "digitar" é uma linha simples.
const BARRA_FLASH = [['bold', 'italic'], ['ul']];
export function abrirFormularioFlash(estado, { baralhoId = null, cardId = null, flashcard = null }) {
  // Cartão novo: "Digitar a resposta" ou "Escolher alternativa". Cartão antigo de outro tipo mantém o seu tipo como opção.
  const tiposDoForm = TIPOS.filter(([v]) => v === 'digitar' || v === 'alternativas' || v === flashcard?.tipo);
  const tipo = { value: flashcard?.tipo || 'digitar' };
  const botoesTipo = tiposDoForm.map(([v, r]) => {
    const b = criar('button', { type: 'button', class: 'btn', 'data-tipo': v, role: 'radio', texto: r });
    b.addEventListener('click', () => { tipo.value = v; atualizar(); });
    return b;
  });
  const grupoTipo = criar('div', { id: 'flash-tipo', class: 'flash-modo', role: 'radiogroup', 'aria-label': 'Como responder' }, ...botoesTipo);

  // Alternativas: uma linha por alternativa; a bolinha marca a certa (ou as certas, com a opção ligada). De 2 a 6.
  const ehAlt = flashcard?.tipo === 'alternativas';
  let alts = ehAlt
    ? [...[flashcard.verso || '', ...(flashcard.certas || [])].map((t) => ({ texto: t, certa: true })), ...(flashcard.alternativas || []).map((t) => ({ texto: t, certa: false }))]
    : [{ texto: '', certa: true }, { texto: '', certa: false }, { texto: '', certa: false }, { texto: '', certa: false }];
  const listaAlts = criar('div', { class: 'alt-lista', id: 'flash-alternativas' });
  const maisAlt = criar('button', { type: 'button', class: 'btn alt-mais', id: 'flash-alt-mais', texto: '+ Adicionar alternativa' });
  const variasCertas = opcaoDoForm('flash-varias-certas', 'Mais de uma alternativa certa', quantasCertas() > 1, () => {
    if (!variasCertas.input.checked) soEstaCerta(alts.findIndex((a) => a.certa));
    desenharAlts();
  });
  const dicaAlts = criar('p', { class: 'suave alt-dica' });
  const campoAlts = criar('div', { class: 'campo' }, criar('span', { texto: ROTULO_VERSO.alternativas }), variasCertas.linha, listaAlts, dicaAlts, maisAlt);
  function quantasCertas() { return alts.filter((a) => a.certa).length; }
  function soEstaCerta(i) { alts.forEach((a, j) => { a.certa = j === i; }); }
  function desenharAlts(focar) {
    const varias = variasCertas.input.checked;
    listaAlts.replaceChildren(...alts.map((a, i) => {
      const certa = criar('button', { type: 'button', class: 'alt-certa', role: varias ? 'checkbox' : 'radio', 'aria-checked': String(a.certa),
        'aria-label': `Alternativa ${i + 1} é ${varias ? '' : 'a '}certa`, title: `Marcar como ${varias ? '' : 'a '}certa`, texto: a.certa ? '✓' : '' });
      certa.addEventListener('click', () => {
        if (!varias) soEstaCerta(i);
        else if (!a.certa || quantasCertas() > 1) a.certa = !a.certa; // nunca fica sem nenhuma certa
        desenharAlts();
        listaAlts.querySelectorAll('.alt-certa')[i].focus(); // a linha foi redesenhada: quem usa o teclado continua nela
      });
      const campo = criar('input', { type: 'text', class: 'alt-texto', maxlength: '300', autocomplete: 'off', 'aria-label': `Alternativa ${i + 1}`, placeholder: a.certa ? 'Alternativa certa' : 'Alternativa errada' });
      campo.value = a.texto;
      campo.addEventListener('input', () => { alts[i].texto = campo.value; });
      const tirar = criar('button', { type: 'button', class: 'alt-tirar', 'aria-label': `Tirar alternativa ${i + 1}`, title: 'Tirar', texto: '×' });
      tirar.disabled = alts.length <= 2;
      tirar.addEventListener('click', () => {
        alts = alts.filter((_, j) => j !== i);
        if (!quantasCertas()) alts[0].certa = true;
        desenharAlts();
      });
      return criar('div', { class: `alt-linha${a.certa ? ' certa' : ''}` }, certa, campo, tirar);
    }));
    maisAlt.hidden = alts.length >= 6;
    dicaAlts.textContent = !varias ? 'De 2 a 6 alternativas, uma certa. Ao estudar, a ordem muda a cada vez.'
      : quantasCertas() > 1 ? `${quantasCertas()} certas marcadas. Ao estudar, o cartão avisa.` : 'Toque na bolinha de cada alternativa certa.';
    if (focar) listaAlts.querySelectorAll('.alt-texto')[alts.length - 1]?.focus();
  }
  maisAlt.addEventListener('click', () => { alts.push({ texto: '', certa: false }); desenharAlts(true); });
  desenharAlts();
  const ajuda = criar('p', { class: 'suave flash-ajuda' });
  const caixaFrente = criar('div', { class: 'flash-editor notas-editor' });
  // Dica (opcional): contexto que não entra na pergunta nem na lista; no estudo abre ao tocar em "Dica".
  // Aqui ela vem por último e fechada: quase todo cartão é só frente e resposta.
  const caixaDica = criar('div', { class: 'flash-editor notas-editor' });
  const lampada = () => criar('i', { class: 'ti ti-bulb', 'aria-hidden': 'true' });
  const campoDica = criar('div', { class: 'campo' }, criar('span', { class: 'flash-dica-rotulo' }, lampada(), 'Dica'), caixaDica);
  const abrirDica = criar('button', { type: 'button', class: 'btn alt-mais', id: 'flash-dica-abrir' }, lampada(), 'Adicionar dica');
  campoDica.hidden = !flashcard?.dica;
  abrirDica.hidden = !campoDica.hidden;
  // (O Toast UI tem um textarea escondido, só para copiar e colar: não é nele que se escreve.)
  const focarEditor = (caixa) => caixa.querySelector('.editor-simples, .toastui-editor-ww-container .ProseMirror')?.focus();
  abrirDica.addEventListener('click', () => { campoDica.hidden = false; abrirDica.hidden = true; focarEditor(caixaDica); });
  const caixaVerso = criar('div', { class: 'flash-editor notas-editor' });
  // "Digitar": uma ou mais respostas exatas (todas obrigatórias, na ordem). A 1ª vai no verso; as outras, em `alternativas`.
  // Ao lado de cada uma fica o texto antes (`antes`, na mesma ordem), vazio até a pessoa escrever: ele já aparece escrito ao estudar.
  const ehDigitar = flashcard?.tipo === 'digitar';
  let resps = (ehDigitar ? [flashcard.verso || '', ...(flashcard.alternativas || [])] : ['']).map((certa, i) => ({ certa, antes: (ehDigitar && flashcard.antes?.[i]) || '' }));
  const listaResps = criar('div', { class: 'resp-lista', id: 'flash-respostas' });
  const maisResp = criar('button', { type: 'button', class: 'btn alt-mais', id: 'flash-resp-mais', texto: '+ Adicionar resposta' });
  const dicaResps = criar('p', { class: 'suave alt-dica' });
  // Uma linha só, que cresce para mostrar o texto inteiro: Enter não quebra e o colado perde as quebras.
  function campoDaResp(r, chave, props) {
    const campo = criar('textarea', { rows: '1', autocomplete: 'off', spellcheck: 'false', ...props });
    campo.value = r[chave];
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    campo.addEventListener('input', () => {
      if (campo.value.includes('\n')) campo.value = campo.value.replace(/\s*\n\s*/g, ' ');
      r[chave] = campo.value; medirAntes();
    });
    return campo;
  }
  // A coluna do texto antes acompanha o mais comprido (os limites estão no CSS).
  function medirAntes() { listaResps.style.setProperty('--antes', Math.max(...resps.map((r) => r.antes.length))); }
  function desenharResps(focar) {
    const varias = resps.length > 1;
    listaResps.replaceChildren(
      criar('div', { class: 'resp-linha resp-cabeca' }, criar('span', { texto: 'Texto antes' }), criar('span', { texto: varias ? 'Respostas' : 'Resposta' })),
      ...resps.map((r, i) => {
        const antes = campoDaResp(r, 'antes', { class: 'resp-antes', maxlength: '300', 'aria-label': `Texto antes da resposta ${i + 1}` });
        const campo = campoDaResp(r, 'certa', { class: 'resp-texto', maxlength: i ? '300' : '2000', 'aria-label': `Resposta ${i + 1}` });
        if (i === 0) campo.id = 'flash-resposta';
        const tirar = criar('button', { type: 'button', class: 'alt-tirar', 'aria-label': `Tirar resposta ${i + 1}`, title: 'Tirar', texto: '×' });
        tirar.disabled = !varias;
        tirar.addEventListener('click', () => { resps = resps.filter((_, j) => j !== i); desenharResps(); });
        return criar('div', { class: 'resp-linha' }, antes, campo, tirar);
      }));
    medirAntes();
    maisResp.hidden = resps.length >= MAX_RESPOSTAS;
    dicaResps.textContent = varias ? 'Só conta como acerto se todas forem exatamente iguais, com acentos.' : 'Só conta como acerto se for exatamente igual, com acentos.';
    // Linha nova: quem já escreveu um texto antes começa por ele; quem não, vai direto para a resposta.
    if (focar) listaResps.lastElementChild.querySelector(resps.some((r) => r.antes) ? '.resp-antes' : '.resp-texto').focus();
  }
  maisResp.addEventListener('click', () => { resps.push({ certa: '', antes: '' }); desenharResps(true); });
  desenharResps();
  const rotuloVerso = criar('span');
  const campoVerso = criar('div', { class: 'campo' }, rotuloVerso, caixaVerso);
  const campoResposta = criar('div', { class: 'campo' }, listaResps, dicaResps, maisResp);
  const previa = criar('div', { id: 'flash-previa', class: 'flash-previa' });
  const campoPrevia = criar('div', { class: 'campo' }, criar('span', { texto: 'Prévia' }), previa);
  const erro = criar('div', { class: 'erro', id: 'flash-erro', role: 'alert' });
  const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'flash-salvar', texto: 'Salvar' });
  const cancelar = criar('button', { type: 'button', class: 'btn', texto: 'Cancelar' });
  const janela = abrirJanela('flash-janela', flashcard ? 'Editar flashcard' : 'Novo flashcard',
    criar('div', { class: 'campo' }, criar('span', { texto: 'Como responder' }), grupoTipo), ajuda,
    criar('div', { class: 'campo' }, criar('span', { texto: 'Frente' }), caixaFrente),
    campoVerso, campoResposta, campoAlts, campoPrevia, abrirDica, campoDica,
    erro, criar('div', { class: 'linha-botoes' }, salvar, cancelar));
  const { fechar } = janela;
  // Os ids ficam no editor (modo visual: a caixa; modo simples: a própria caixa de texto).
  const frente = criarEditor(caixaFrente, { markdown: flashcard?.frente || '', barra: BARRA_FLASH, rotulo: 'Frente', id: 'flash-frente', alturaMin: '90px', aoMudar: () => atualizar() });
  const dica = criarEditor(caixaDica, { markdown: flashcard?.dica || '', barra: BARRA_FLASH, rotulo: 'Dica', id: 'flash-dica', alturaMin: '90px' });
  const verso = criarEditor(caixaVerso, { markdown: ehDigitar ? '' : flashcard?.verso || '', barra: BARRA_FLASH, rotulo: 'Verso', id: 'flash-verso', alturaMin: '90px', aoMudar: () => atualizar() });
  if (!caixaFrente.querySelector('#flash-frente')) caixaFrente.id = 'flash-frente';
  if (!caixaDica.querySelector('#flash-dica')) caixaDica.id = 'flash-dica';
  if (!caixaVerso.querySelector('#flash-verso')) caixaVerso.id = 'flash-verso';
  janela.aoFechar = () => { frente.destruir(); dica.destruir(); verso.destruir(); };
  cancelar.addEventListener('click', fechar);

  const textoDe = (ed) => limparSaidaDoEditor(ed.markdown());
  const escritas = (certa) => alts.filter((a) => a.certa === certa).map((a) => a.texto.trim()).filter(Boolean);
  const textoVerso = () => (tipo.value === 'digitar' ? resps[0].certa : tipo.value === 'alternativas' ? escritas(true)[0] || '' : textoDe(verso));
  function atualizar() {
    rotuloVerso.textContent = ROTULO_VERSO[tipo.value];
    ajuda.textContent = AJUDA[tipo.value] || '';
    ajuda.hidden = !ajuda.textContent;
    for (const b of botoesTipo) b.setAttribute('aria-checked', String(b.dataset.tipo === tipo.value));
    campoVerso.hidden = tipo.value === 'digitar' || tipo.value === 'alternativas';
    campoResposta.hidden = tipo.value !== 'digitar';
    campoAlts.hidden = tipo.value !== 'alternativas';
    // Com o editor já formatado, a prévia só serve para ver a lacuna escondida.
    campoPrevia.hidden = tipo.value !== 'lacuna';
    if (campoPrevia.hidden) return;
    const f = { tipo: tipo.value, frente: textoDe(frente), verso: textoVerso() };
    const r = resposta(f, 'frente');
    previa.innerHTML = `${marcacaoParaHtml(pergunta(f, 'frente'))}<hr>${marcacaoParaHtml(r.texto)}${r.observacao ? marcacaoParaHtml(r.observacao) : ''}`;
  }
  caixaFrente.addEventListener('input', atualizar);
  caixaVerso.addEventListener('input', atualizar);
  atualizar();
  // Tab sai do editor para o campo seguinte (o Toast UI escreveria espaços); dentro de uma lista continua recuando o item.
  for (const caixa of [caixaFrente, caixaVerso, caixaDica]) {
    caixa.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !caixa.querySelector('.bullet-list.active')) e.stopPropagation(); }, true);
  }
  // Como no bloco: cartão novo abre com o cursor na Frente; o que já existe abre sem o teclado.
  if (!flashcard) focarEditor(caixaFrente);

  let ocupado = false;
  salvar.addEventListener('click', async () => {
    if (ocupado) return;
    const textoDica = textoDe(dica).trim();
    // Linha toda vazia sai (a 1ª fica: sem ela, a validação pede a resposta); assim o texto antes continua na posição da resposta dele.
    const linhas = resps.map((r) => ({ certa: r.certa.trim(), antes: r.antes.trim() })).filter((r, i) => !i || r.certa || r.antes);
    const antes = tipo.value === 'digitar' && linhas.some((r) => r.antes) ? linhas.map((r) => r.antes) : [];
    const outrasCertas = tipo.value === 'alternativas' ? escritas(true).slice(1) : [];
    const dados = { tipo: tipo.value, frente: textoDe(frente).trim(), verso: textoVerso().trim(),
      // A dica só vai quando tem texto (ou para apagar a que havia): sem ela, salvar funciona num banco ainda sem a coluna.
      // O texto antes e as outras certas também.
      ...(textoDica || flashcard?.dica ? { dica: textoDica } : {}),
      ...(antes.length || flashcard?.antes?.length ? { antes } : {}),
      ...(outrasCertas.length || flashcard?.certas?.length ? { certas: outrasCertas } : {}),
      // Só o "Escolher alternativa" guarda as erradas; trocar de tipo limpa a lista. (Os outros tipos nem mandam o campo.)
      // "Escolher alternativa" guarda as erradas; "Digitar" guarda as respostas a partir da 2ª. Trocar de tipo limpa a lista.
      ...(tipo.value === 'alternativas' || flashcard?.alternativas?.length || (tipo.value === 'digitar' && resps.length > 1)
        ? { alternativas: tipo.value === 'alternativas' ? escritas(false) : tipo.value === 'digitar' ? linhas.slice(1).map((r) => r.certa) : [] } : {}) };
    const problema = validarFlashcard(dados);
    if (problema) { erro.textContent = problema; return; }
    const ladoVerso = flashcard && estado.dados.flash_lados.find((l) => l.flashcard_id === flashcard.id && l.lado === 'verso');
    if (ladoVerso && dados.tipo !== 'invertido' && !window.confirm('O cartão ao contrário (verso → frente) perde o progresso. Continuar?')) return;
    ocupado = true; erro.textContent = '';
    try {
      if (flashcard) {
        await estado.alterar('flashcards', flashcard.id, dados);
        if (ladoVerso && dados.tipo !== 'invertido') await estado.excluir('flash_lados', ladoVerso.id);
      } else {
        await estado.criar('flashcards', { ...dados, baralho_id: baralhoId, card_id: cardId });
      }
      fechar();
    } catch (err) {
      // Migração da dica ainda não rodada no Supabase: diz o que fazer, em vez da mensagem do banco.
      erro.textContent = /'dica' column|column .*dica/i.test(err.message || '')
        ? 'A dica ainda não está no banco: rode a migração no Supabase.' : err.message || 'Não foi possível salvar.';
    } finally { ocupado = false; }
  });
}

// Uma linha da lista de flashcards (baralho ou card).
export function itemDeFlash(estado, f) {
  const editar = criar('button', { type: 'button', class: 'btn-icone flash-editar', 'aria-label': 'Editar flashcard' }, criar('i', { class: 'ti ti-pencil', 'aria-hidden': 'true' }));
  const excluir = criar('button', { type: 'button', class: 'btn-icone flash-excluir', 'aria-label': 'Excluir flashcard' }, criar('i', { class: 'ti ti-trash', 'aria-hidden': 'true' }));
  editar.addEventListener('click', () => abrirFormularioFlash(estado, { flashcard: f }));
  excluir.addEventListener('click', async () => {
    if (!window.confirm('Excluir este flashcard?')) return;
    try { await estado.excluir('flashcards', f.id); } catch (err) { window.alert?.(err.message); }
  });
  const texto = criar('div', { class: 'flash-texto' });
  texto.innerHTML = marcacaoParaHtml(pergunta(f, 'frente'));
  const tipo = TIPOS.find(([v]) => v === f.tipo)?.[1] || '';
  return criar('div', { class: 'flash-item', 'data-flash': f.id }, criar('div', { class: 'flash-corpo' }, texto, criar('span', { class: 'suave flash-tipo', texto: tipo })), editar, excluir);
}

export function iniciarFlashcards({ estado }) {
  const secao = document.querySelector('#tela-flashcards');
  const contador = document.querySelector('#menu-flash-contador');
  let aberto = null; // id do baralho aberto
  // Celular (janela estreita): o Organizar fica no rodapé fixo, como na Agenda; no computador, ao lado de "Novo grupo".
  const estreito = window.matchMedia('(max-width: 700px)');

  const hoje = () => hojeDoApp(estado);

  function atualizarContador() {
    const total = paraHoje(estado.dados, hoje(), estado.ajustes()).total;
    if (!contador) return;
    contador.textContent = String(total);
    contador.setAttribute('aria-label', `${total} para hoje`);
    contador.hidden = !total;
  }

  // Grupos fechados neste aparelho (lista de ids).
  const CHAVE_FECHADOS = 'agenda-baralhos-fechados';
  const fechados = (() => { try { return new Set(JSON.parse(localStorage.getItem(CHAVE_FECHADOS) || '[]')); } catch { return new Set(); } })();
  const guardarFechados = () => { try { localStorage.setItem(CHAVE_FECHADOS, JSON.stringify([...fechados])); } catch { /* sem armazenamento: só nesta sessão */ } };

  function itemDeBaralho(b, hojeTudo) {
    const n = estado.dados.flashcards.filter((f) => f.baralho_id === b.id).length;
    const c = hojeTudo.porBaralho.get(b.id) || { novos: 0, revisar: 0 };
    const nome = criar('button', { type: 'button', class: 'baralho-nome', texto: b.nome });
    nome.addEventListener('click', () => { aberto = b.id; desenhar(); });
    const estudarBtn = criar('button', { type: 'button', class: 'btn btn-principal baralho-estudar', texto: 'Estudar' });
    estudarBtn.disabled = !(c.novos + c.revisar);
    estudarBtn.addEventListener('click', () => estudar({ baralhoId: b.id }, 'flashcards'));
    return criar('div', { class: 'cartao baralho-item', 'data-baralho': b.id },
      criar('div', { class: 'baralho-info' }, nome, criar('span', { class: 'suave', texto: `${n} ${n === 1 ? 'flashcard' : 'flashcards'}` }),
        criar('span', { class: 'baralho-contagem', texto: contar(c) })), estudarBtn);
  }

  function itemDeGrupo(no, hojeTudo) {
    const g = no.baralho;
    const aberto = !fechados.has(g.id);
    const c = contagemDoGrupo(estado.dados.baralhos, hojeTudo.porBaralho, g.id, { cards: estado.dados.cards, porCard: hojeTudo.porCard });
    // Baralhos e grupos de dentro, e depois os cards cujos flashcards foram colocados neste grupo.
    const cardsAqui = cardsComFlash(estado.dados, { grupoId: g.id }).map((card) => itemDeCard(card, hojeTudo, true));
    const filhos = criar('div', { class: 'baralho-filhos', id: `grupo-filhos-${g.id}` },
      ...(no.filhos.length || cardsAqui.length ? [...no.filhos.map((f) => itemDaArvore(f, hojeTudo)), ...cardsAqui]
        : [criar('p', { class: 'suave', texto: 'Grupo vazio. Escolha este grupo em "Dentro do grupo" nos ajustes de um baralho, ou mova para cá os flashcards de um card.' })]));
    filhos.hidden = !aberto;
    const abrir = criar('button', { type: 'button', class: 'btn-icone grupo-abrir', 'aria-expanded': String(aberto), 'aria-controls': `grupo-filhos-${g.id}`, 'aria-label': `${aberto ? 'Fechar' : 'Abrir'} o grupo ${g.nome}` },
      criar('i', { class: `ti ti-chevron-${aberto ? 'down' : 'right'}`, 'aria-hidden': 'true' }));
    abrir.addEventListener('click', () => {
      if (fechados.has(g.id)) fechados.delete(g.id); else fechados.add(g.id);
      guardarFechados(); desenhar();
      secao.querySelector(`.baralho-grupo[data-baralho="${g.id}"] > .baralho-grupo-linha .grupo-abrir`)?.focus();
    });
    const nome = criar('button', { type: 'button', class: 'baralho-nome grupo-nome' }, criar('i', { class: 'ti ti-folder', 'aria-hidden': 'true' }), ` ${g.nome}`);
    nome.addEventListener('click', () => editarGrupo(g));
    const estudarBtn = criar('button', { type: 'button', class: 'btn btn-principal grupo-estudar', texto: 'Estudar' });
    estudarBtn.disabled = !(c.novos + c.revisar);
    estudarBtn.addEventListener('click', () => estudar({ grupoId: g.id }, 'flashcards'));
    return criar('div', { class: 'baralho-grupo', 'data-baralho': g.id },
      criar('div', { class: 'cartao baralho-grupo-linha' }, abrir,
        criar('div', { class: 'baralho-info' }, nome, criar('span', { class: 'baralho-contagem', texto: contar(c) })), estudarBtn),
      filhos);
  }

  // Um card com flashcards: tocar no nome abre o card (para revisar à mão); "Estudar" estuda o pendente de hoje
  // e fica apagado quando não há nada; a pastinha escolhe em qual grupo os flashcards dele aparecem.
  function itemDeCard(card, hojeTudo, noGrupo) {
    const c = hojeTudo.porCard.get(card.id) || { novos: 0, revisar: 0 };
    const pendentes = c.novos + c.revisar;
    const estudarBtn = criar('button', { type: 'button', class: 'btn btn-principal flash-card-estudar', texto: 'Estudar' });
    estudarBtn.disabled = !pendentes;
    estudarBtn.addEventListener('click', () => estudar({ cardId: card.id }, 'flashcards'));
    const abrir = criar('button', { type: 'button', class: 'flash-card-abrir', title: 'Abrir o card' },
      criar('b', {}, ...(noGrupo ? [criar('i', { class: 'ti ti-cards', 'aria-hidden': 'true' }), ' '] : []), card.title || 'Card'),
      ...(pendentes ? [criar('span', { class: 'baralho-contagem', texto: contar(c) })] : []));
    abrir.addEventListener('click', () => abrirCard(card.id));
    const mover = criar('button', { type: 'button', class: 'btn-icone flash-card-mover', 'aria-label': `Escolher o grupo dos flashcards de ${card.title || 'card'}`, title: 'Escolher o grupo' },
      criar('i', { class: 'ti ti-folder-symlink', 'aria-hidden': 'true' }));
    mover.addEventListener('click', () => moverCard(card));
    return criar('div', { class: `flash-card-item${noGrupo ? ' cartao no-grupo' : ''}`, 'data-card': card.id }, abrir, mover, estudarBtn);
  }

  function moverCard(card) {
    const sel = criarSeletorGrupo({ id: 'card-grupo', baralhos: estado.dados.baralhos, valor: grupoDoCard(estado.dados.baralhos, card) || '', rotuloRaiz: 'Nenhum (Flashcards dos cards)' });
    const erro = criar('div', { class: 'erro', role: 'alert' });
    const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'card-grupo-salvar', texto: 'Salvar' });
    const { fechar } = abrirJanela('card-grupo-janela', 'Grupo dos flashcards',
      criar('p', { class: 'suave', texto: `Os flashcards de "${card.title || 'card'}" continuam no card e passam a aparecer e a ser estudados dentro do grupo.` }),
      criar('div', { class: 'campo' }, criar('span', { texto: 'Dentro do grupo' }), sel), erro, criar('div', { class: 'linha-botoes' }, salvar));
    salvar.addEventListener('click', async () => {
      try { await estado.alterar('cards', card.id, { flash_grupo_id: sel.value || null }); fechar(); } catch (err) { erro.textContent = err.message || 'Não foi possível salvar.'; }
    });
  }

  const itemDaArvore = (no, hojeTudo) => (no.baralho.e_grupo ? itemDeGrupo(no, hojeTudo) : itemDeBaralho(no.baralho, hojeTudo));

  function lista() {
    const novo = criar('button', { type: 'button', class: 'btn btn-principal', id: 'flash-novo-baralho' }, criar('i', { class: 'ti ti-plus', 'aria-hidden': 'true' }), ' Novo baralho');
    novo.addEventListener('click', criarBaralho);
    const novoGrupo = criar('button', { type: 'button', class: 'btn', id: 'flash-novo-grupo' }, criar('i', { class: 'ti ti-folder-plus', 'aria-hidden': 'true' }), ' Novo grupo');
    novoGrupo.addEventListener('click', () => editarGrupo(null));
    const organizar = criar('button', { type: 'button', class: 'btn btn-caramelo', id: 'flash-organizar', 'aria-label': 'Organizar os grupos' },
      criar('i', { class: 'ti ti-adjustments-horizontal', 'aria-hidden': 'true' }), ' Organizar');
    organizar.addEventListener('click', () => abrirOrganizarFlash({ estado, aoCriarGrupo: mostrarGrupo }));
    const noRodape = estreito.matches;
    const hojeTudo = paraHoje(estado.dados, hoje(), estado.ajustes());
    const itens = arvoreDeBaralhos(estado.dados.baralhos).map((no) => itemDaArvore(no, hojeTudo));
    // Todos os cards com flashcard, em ordem alfabética: tocar no nome abre o card (para revisar à mão);
    // "Estudar" estuda o que está pendente hoje e fica apagado quando não há nada.
    const doCards = cardsComFlash(estado.dados, { grupoId: null }).map((card) => itemDeCard(card, hojeTudo, false));
    secao.replaceChildren(criar('div', { class: 'linha-botoes' }, novo, novoGrupo, ...(noRodape ? [] : [organizar])),
      ...(itens.length ? itens : [criar('div', { class: 'cartao vazio', texto: 'Crie um baralho para estudar com flashcards. Os flashcards de cada card ficam dentro do próprio card.' })]),
      ...(doCards.length ? [criar('div', { class: 'cartao', id: 'flash-dos-cards' }, criar('h3', { texto: 'Flashcards dos cards' }), ...doCards)] : []),
      ...(noRodape ? [criar('div', { class: 'flash-rodape' }, organizar)] : []));
  }

  // Grupo novo criado pelo Organizar: aparece todo fechado (ele e os grupos de dentro); os grupos de cima abrem
  // para ele aparecer na lista.
  function mostrarGrupo(id) {
    const novos = [id];
    for (let i = 0; i < novos.length; i += 1) {
      for (const g of estado.dados.baralhos) if (g.e_grupo && g.pai_id === novos[i] && !novos.includes(g.id)) novos.push(g.id);
    }
    novos.forEach((g) => fechados.add(g));
    const vistos = new Set();
    let b = estado.dados.baralhos.find((x) => x.id === id);
    while (b?.pai_id && !vistos.has(b.pai_id)) {
      const paiId = b.pai_id;
      vistos.add(paiId);
      fechados.delete(paiId);
      b = estado.dados.baralhos.find((x) => x.id === paiId);
    }
    guardarFechados();
    aberto = null;
    desenhar();
    const nome = secao.querySelector(`.baralho-grupo[data-baralho="${id}"] > .baralho-grupo-linha .grupo-nome`);
    nome?.scrollIntoView({ block: 'center' });
    nome?.focus({ preventScroll: true });
  }

  // Criar (grupo = null) ou editar um grupo: nome, dentro de qual grupo e excluir.
  function editarGrupo(grupo) {
    const nome = criar('input', { id: 'grupo-nome', type: 'text', maxlength: '60', autocomplete: 'off' });
    nome.value = grupo?.nome || '';
    const pai = criarSeletorGrupo({ id: 'grupo-pai', baralhos: estado.dados.baralhos, excluirId: grupo?.id || '__novo__', valor: grupo?.pai_id || '' });
    // Limites para os baralhos de dentro (sobrepõem os de cada baralho; o grupo mais de cima com limites manda).
    const limites = criar('input', { type: 'checkbox', id: 'grupo-limites' });
    limites.checked = !!grupo?.limites_do_grupo;
    const numero = (id, valor, max) => { const i = criar('input', { id, type: 'number', min: '0', max: String(max), step: '1', inputmode: 'numeric' }); i.value = String(valor); return i; };
    const novosG = numero('grupo-novos', grupo?.novos_dia ?? 20, 999);
    const revisoesG = numero('grupo-revisoes', grupo?.revisoes_dia ?? 200, 9999);
    const camposLimites = criar('div', { class: 'linha-campos' },
      criar('label', { class: 'campo' }, criar('span', { texto: 'Novos por dia' }), novosG),
      criar('label', { class: 'campo' }, criar('span', { texto: 'Revisões por dia' }), revisoesG));
    // Um grupo de cima com limites manda: avisa que estes não valem.
    const deCima = grupo && grupoQueDefineLimites(estado.dados.baralhos, grupo.id);
    const avisoDeCima = criar('p', { class: 'aviso-sobreposto', id: 'grupo-sobreposto', hidden: '' });
    if (deCima) { avisoDeCima.hidden = false; avisoDeCima.textContent = `Os limites são definidos pelo grupo ${deCima.nome}. Para mudar, abra esse grupo.`; }
    const mostrarLimites = () => { camposLimites.hidden = !!deCima || !limites.checked; };
    limites.addEventListener('change', mostrarLimites);
    mostrarLimites();
    const erro = criar('div', { class: 'erro', id: 'grupo-erro', role: 'alert' });
    const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'grupo-salvar', texto: grupo ? 'Salvar' : 'Criar grupo' });
    const excluir = criar('button', { type: 'button', class: 'btn perigo', id: 'grupo-excluir', texto: 'Excluir grupo' });
    excluir.hidden = !grupo;
    const escolha = criar('div', { id: 'grupo-excluir-escolha', class: 'grupo-excluir-escolha', role: 'group', 'aria-label': 'Excluir grupo', hidden: '' });
    const { fechar } = abrirJanela('grupo-janela', grupo ? 'Grupo de baralhos' : 'Novo grupo',
      criar('label', { class: 'campo' }, criar('span', { texto: 'Nome' }), nome),
      criar('div', { class: 'campo' }, criar('span', { texto: 'Dentro do grupo' }), pai),
      // Com um grupo de cima definindo os limites, as opções de limite deste grupo não existem: só o aviso.
      ...(deCima ? [avisoDeCima] : [
        criar('label', { class: 'campo-check' }, limites, criar('span', { texto: 'Definir limites para os baralhos deste grupo' })),
        camposLimites, avisoDeCima,
        criar('p', { class: 'suave', texto: 'Valem para cada baralho de dentro, no lugar dos limites dele.' })]),
      erro, criar('div', { class: 'linha-botoes' }, salvar, excluir), escolha);
    nome.focus();
    salvar.addEventListener('click', async () => {
      const texto = nome.value.trim();
      if (!texto) { erro.textContent = 'Dê um nome ao grupo.'; return; }
      if (nomeRepetidoNoGrupo(estado.dados.baralhos, texto, pai.value, grupo?.id)) { erro.textContent = 'Já existe um baralho ou grupo com esse nome neste grupo.'; return; }
      try {
        // Campo vazio não vale como 0.
        const n = novosG.value.trim() === '' ? NaN : Number(novosG.value); const r = revisoesG.value.trim() === '' ? NaN : Number(revisoesG.value);
        if (!deCima && limites.checked && (!Number.isInteger(n) || n < 0 || n > 999 || !Number.isInteger(r) || r < 0 || r > 9999)) {
          erro.textContent = 'Use de 0 a 999 novos e de 0 a 9999 revisões por dia.'; return;
        }
        const dados = { nome: texto, pai_id: pai.value || null, ...(deCima ? {} : { limites_do_grupo: limites.checked, ...(limites.checked ? { novos_dia: n, revisoes_dia: r } : {}) }) };
        if (grupo) await estado.alterar('baralhos', grupo.id, dados);
        else await estado.criar('baralhos', { ...dados, e_grupo: true });
        fechar();
      } catch (err) {
        erro.textContent = /registro igual/.test(err.message || '') ? 'Já existe um baralho ou grupo com esse nome neste grupo.' : err.message || 'Não foi possível salvar.';
      }
    });
    // Excluir: escolha dentro da própria janela. Só o grupo (o de dentro sobe um nível) ou o grupo com tudo dentro.
    excluir.addEventListener('click', () => {
      const d = estado.dados;
      const tudo = excluirGrupoComTudo(d.baralhos, d.cards, d.flashcards, grupo.id);
      const vazio = tudo.baralhos.length === 1 && !tudo.cards.length;
      const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
      const partes = [tudo.nGrupos && plural(tudo.nGrupos, 'grupo', 'grupos'), tudo.nBaralhos && plural(tudo.nBaralhos, 'baralho', 'baralhos'),
        tudo.nFlashcards && plural(tudo.nFlashcards, 'flashcard', 'flashcards')].filter(Boolean);
      const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0] || '';
      const nomesCards = cardsDentro(d.baralhos, d.cards, grupo.id).map((c) => c.title || 'Card');
      const so = criar('button', { type: 'button', class: 'btn', id: 'grupo-excluir-so', texto: vazio ? 'Excluir grupo' : 'Excluir só o grupo' });
      const comTudo = criar('button', { type: 'button', class: 'btn perigo', id: 'grupo-excluir-tudo', texto: 'Excluir o grupo e tudo dentro' });
      const cancelarEx = criar('button', { type: 'button', class: 'btn', id: 'grupo-excluir-cancelar', texto: 'Cancelar' });
      escolha.replaceChildren(
        criar('p', { texto: `Excluir o grupo "${grupo.nome}"?` }),
        ...(vazio ? [] : [
          criar('p', { class: 'suave', texto: `Só o grupo: o que está dentro sobe um nível.${lista ? ` Com tudo dentro: apaga também ${lista}.` : ''}` }),
          ...(nomesCards.length ? [criar('p', { class: 'suave', texto: `${nomesCards.join(', ')} não ${nomesCards.length === 1 ? 'é apagado' : 'são apagados'}: os flashcards ${nomesCards.length === 1 ? 'dele voltam' : 'deles voltam'} para "Flashcards dos cards".` })] : [])]),
        criar('div', { class: 'linha-botoes' }, so, ...(vazio ? [] : [comTudo]), cancelarEx));
      escolha.hidden = false; excluir.hidden = true;
      so.focus();
      cancelarEx.addEventListener('click', () => { escolha.hidden = true; excluir.hidden = false; excluir.focus(); });
      const executar = async (fn) => {
        try { await fn(); fechados.delete(grupo.id); guardarFechados(); fechar(); } catch (err) { erro.textContent = err.message || 'Não foi possível excluir.'; }
      };
      so.addEventListener('click', () => executar(async () => {
        for (const { id: fid, ...mudanca } of filhosAoExcluirGrupo(estado.dados.baralhos, grupo.id)) await estado.alterar('baralhos', fid, mudanca);
        for (const { id: cid, ...mudanca } of cardsAoExcluirGrupo(estado.dados.baralhos, estado.dados.cards, grupo.id)) await estado.alterar('cards', cid, mudanca);
        await estado.excluir('baralhos', grupo.id);
      }));
      comTudo.addEventListener('click', () => executar(async () => {
        for (const { id: cid, ...mudanca } of tudo.cards) await estado.alterar('cards', cid, mudanca);
        for (const bid of tudo.baralhos) await estado.excluir('baralhos', bid);
      }));
    });
  }

  function criarBaralho() {
    const nome = criar('input', { id: 'baralho-novo-nome', type: 'text', maxlength: '60', placeholder: 'Vocabulário de espanhol', autocomplete: 'off' });
    const erro = criar('div', { class: 'erro', role: 'alert' });
    const pai = criarSeletorGrupo({ id: 'baralho-novo-pai', baralhos: estado.dados.baralhos });
    const criarBtn = criar('button', { type: 'button', class: 'btn btn-principal', id: 'baralho-criar', texto: 'Criar' });
    const { fechar } = abrirJanela('baralho-janela', 'Novo baralho', criar('label', { class: 'campo' }, criar('span', { texto: 'Nome' }), nome),
      criar('div', { class: 'campo' }, criar('span', { texto: 'Dentro do grupo' }), pai), erro, criar('div', { class: 'linha-botoes' }, criarBtn));
    nome.focus();
    criarBtn.addEventListener('click', async () => {
      const texto = nome.value.trim();
      if (!texto) { erro.textContent = 'Dê um nome ao baralho.'; return; }
      if (nomeRepetidoNoGrupo(estado.dados.baralhos, texto, pai.value)) { erro.textContent = 'Já existe um baralho ou grupo com esse nome neste grupo.'; return; }
      try {
        const b = await estado.criar('baralhos', { nome: texto, pai_id: pai.value || null });
        aberto = b.id; fechar(); desenhar();
      } catch (err) {
        erro.textContent = /registro igual/.test(err.message || '') ? 'Já existe um baralho ou grupo com esse nome neste grupo.' : err.message || 'Não foi possível criar.';
      }
    });
  }

  let busca = '';
  let preencherLista = null;
  // Depois de salvar os ajustes: a tela é refeita com o painel aberto e o aviso "Ajustes salvos."
  let ajustesAbertos = false;
  let avisoSalvo = '';
  function baralho(b) {
    const voltar = criar('button', { type: 'button', class: 'btn', id: 'baralho-voltar' }, criar('i', { class: 'ti ti-arrow-left', 'aria-hidden': 'true' }), ' Baralhos');
    voltar.addEventListener('click', () => { aberto = null; desenhar(); });
    const c = paraHoje(estado.dados, hoje(), estado.ajustes()).porBaralho.get(b.id) || { novos: 0, revisar: 0 };
    const estudarBtn = criar('button', { type: 'button', class: 'btn btn-principal', id: 'baralho-estudar', texto: `Estudar (${c.novos + c.revisar})` });
    estudarBtn.disabled = !(c.novos + c.revisar);
    estudarBtn.addEventListener('click', () => estudar({ baralhoId: b.id }, 'flashcards'));
    const num = (id, valor, min, max, passo = '1') => { const i = criar('input', { id, type: 'number', min: String(min), max: String(max), step: passo, inputmode: 'decimal' }); i.value = String(valor); return i; };
    const nome = criar('input', { id: 'baralho-nome', type: 'text', maxlength: '60' }); nome.value = b.nome;
    const fator = num('baralho-fator', Number(b.fator), 1.3, 5, '0.1');
    const novos = num('baralho-novos', b.novos_dia, 0, 999);
    const revisoes = num('baralho-revisoes', b.revisoes_dia, 0, 9999);
    const pai = criarSeletorGrupo({ id: 'baralho-pai', baralhos: estado.dados.baralhos, excluirId: b.id, valor: b.pai_id || '' });
    // Grupo com limites próprios: os campos ficam travados com o aviso de onde vêm os números.
    // Recalculado também ao trocar "Dentro do grupo" (antes de salvar), com o grupo escolhido.
    const sobreposto = criar('p', { class: 'aviso-sobreposto', id: 'baralho-sobreposto', hidden: '' });
    novos.setAttribute('aria-describedby', 'baralho-sobreposto');
    revisoes.setAttribute('aria-describedby', 'baralho-sobreposto');
    const travar = () => {
      const lista = estado.dados.baralhos.map((x) => (x.id === b.id ? { ...x, pai_id: pai.value || null } : x));
      const sobre = grupoQueDefineLimites(lista, b.id);
      novos.disabled = !!sobre; revisoes.disabled = !!sobre;
      sobreposto.hidden = !sobre;
      sobreposto.textContent = sobre ? `Definido pelo grupo ${sobre.nome}: ${sobre.novos_dia} novos e ${sobre.revisoes_dia} revisões por dia. Para mudar, abra o grupo.` : '';
    };
    pai.addEventListener('change', travar);
    travar();
    const erro = criar('div', { class: 'erro', id: 'baralho-erro', role: 'alert' });
    // O aviso entra vazio e o texto vem depois: assim o leitor de tela anuncia "Ajustes salvos."
    const salvo = criar('span', { class: 'baralho-salvo', id: 'baralho-salvo', role: 'status' });
    if (avisoSalvo) { const t = avisoSalvo; setTimeout(() => { salvo.textContent = t; }, 50); }
    avisoSalvo = '';
    const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'baralho-salvar', texto: 'Salvar' });
    const excluir = criar('button', { type: 'button', class: 'btn perigo', id: 'baralho-excluir', texto: 'Excluir baralho' });
    salvar.addEventListener('click', async () => {
      const vazioNaN = (i) => (i.value.trim() === '' ? NaN : Number(i.value));
      const f = vazioNaN(fator); const n = vazioNaN(novos); const r = vazioNaN(revisoes); const t = nome.value.trim();
      if (!t) { erro.textContent = 'Dê um nome ao baralho.'; return; }
      if (nomeRepetidoNoGrupo(estado.dados.baralhos, t, pai.value, b.id)) { erro.textContent = 'Já existe um baralho ou grupo com esse nome neste grupo.'; return; }
      if (!(f >= 1.3 && f <= 5)) { erro.textContent = 'Use um fator de 1,3 a 5.'; return; }
      if (!Number.isInteger(n) || n < 0 || n > 999 || !Number.isInteger(r) || r < 0 || r > 9999) { erro.textContent = 'Use de 0 a 999 novos e de 0 a 9999 revisões por dia.'; return; }
      erro.textContent = ''; salvo.textContent = '';
      try {
        await estado.alterar('baralhos', b.id, { nome: t, fator: Math.round(f * 10) / 10, novos_dia: n, revisoes_dia: r, pai_id: pai.value || null });
        ajustesAbertos = true; avisoSalvo = 'Ajustes salvos.';
        const novo = estado.dados.baralhos.find((x) => x.id === b.id);
        if (novo && aberto === b.id) { baralho(novo); document.querySelector('#baralho-salvar')?.focus(); }
      } catch (err) { erro.textContent = /registro igual/.test(err.message || '') ? 'Já existe um baralho ou grupo com esse nome neste grupo.' : err.message || 'Não foi possível salvar.'; }
    });
    excluir.addEventListener('click', async () => {
      const n = estado.dados.flashcards.filter((f) => f.baralho_id === b.id).length;
      if (!window.confirm(`Excluir o baralho "${b.nome}"${n ? ` e os ${n} flashcards dele` : ''}?`)) return;
      try { await estado.excluir('baralhos', b.id); aberto = null; desenhar(); } catch (err) { erro.textContent = err.message || 'Não foi possível excluir.'; }
    });
    const campoBusca = criar('input', { id: 'flash-busca', type: 'search', placeholder: 'Buscar no baralho', autocomplete: 'off' });
    campoBusca.value = busca;
    const adicionar = criar('button', { type: 'button', class: 'btn', id: 'flash-adicionar' }, criar('i', { class: 'ti ti-plus', 'aria-hidden': 'true' }), ' Adicionar');
    adicionar.addEventListener('click', () => abrirFormularioFlash(estado, { baralhoId: b.id }));
    const listaEl = criar('div', { class: 'flash-lista' });
    const preencher = () => {
      const termo = normalizar(busca.trim());
      const fs = estado.dados.flashcards.filter((f) => f.baralho_id === b.id)
        .filter((f) => !termo || normalizar(`${f.frente} ${f.verso}`).includes(termo))
        .sort((x, y) => String(y.criado_em).localeCompare(String(x.criado_em)));
      listaEl.replaceChildren(...(fs.length ? fs.map((f) => itemDeFlash(estado, f)) : [criar('p', { class: 'suave', texto: termo ? 'Nada encontrado.' : 'Nenhum flashcard ainda.' })]));
    };
    campoBusca.addEventListener('input', () => { busca = campoBusca.value; preencher(); });
    preencher();
    preencherLista = preencher;
    secao.replaceChildren(criar('div', { id: 'baralho-tela', class: 'baralho-tela' },
      criar('div', { class: 'linha-botoes' }, voltar, estudarBtn),
      criar('h2', { texto: b.nome }), criar('p', { class: 'baralho-contagem', texto: contar(c) }),
      criar('div', { class: 'cartao' }, criar('div', { class: 'linha-botoes' }, campoBusca, adicionar), listaEl),
      criar('details', { class: 'cartao baralho-ajustes', ...(ajustesAbertos ? { open: '' } : {}) }, criar('summary', { texto: 'Ajustes do baralho' }),
        criar('label', { class: 'campo' }, criar('span', { texto: 'Nome' }), nome),
        criar('div', { class: 'campo' }, criar('span', { texto: 'Dentro do grupo' }), pai),
        criar('div', { class: 'linha-campos' },
          criar('label', { class: 'campo' }, criar('span', { texto: 'Fator (acerto multiplica o intervalo)' }), fator),
          criar('label', { class: 'campo' }, criar('span', { texto: 'Novos por dia' }), novos),
          criar('label', { class: 'campo' }, criar('span', { texto: 'Revisões por dia' }), revisoes)),
        sobreposto,
        erro, criar('div', { class: 'linha-botoes' }, salvar, salvo, excluir))));
    ajustesAbertos = false;
    // Mexeu num campo depois de salvar: o aviso antigo sai.
    [nome, fator, novos, revisoes].forEach((i) => i.addEventListener('input', () => { salvo.textContent = ''; }));
    pai.addEventListener('change', () => { salvo.textContent = ''; });
  }

  function desenhar() {
    if (secao.hidden) return;
    const b = aberto && estado.dados.baralhos.find((x) => x.id === aberto);
    if (!b) { aberto = null; preencherLista = null; lista(); return; }
    // Enquanto se digita nos ajustes ou na busca, só a lista é refeita (o campo não perde o foco).
    const digitando = document.activeElement?.matches?.('.baralho-ajustes input, .baralho-ajustes select') || document.activeElement?.id === 'flash-busca';
    if (digitando && preencherLista) { preencherLista(); return; }
    baralho(b);
  }

  // Pelo menu (ou ao voltar de uma sessão) abre sempre a lista de baralhos.
  registrarTela('flashcards', { mostrar: () => { busca = ''; aberto = null; desenhar(); } });
  estreito.addEventListener('change', () => { if (!aberto) desenhar(); });
  estado.aoMudar(() => { atualizarContador(); desenhar(); });
  atualizarContador();
}
