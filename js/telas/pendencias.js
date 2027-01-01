// Pendências do Compensado: a lista "A compensar" e o cartão com as respostas (o mesmo na lista e na folha do bloco).
import { criar, gravarBloco } from './bloco.js';
import { abrirJanela } from './janela.js';
import { oQueAconteceu } from '../regras/calendario.js';
import { NAO_VOU_REPOR, comMensagem, naoVaiRepor, pendentes, quemCompensou, semMensagem } from '../regras/pendencias.js';
import { diaEMes, haQuantoTempo, horaTexto, isoDe } from '../regras/datas.js';

const MARCAS = { falta: '↻', nao: '✕', ok: '✓' };

export const quandoFoi = (b) => `${diaEMes(b.date)}, ${horaTexto(b.start_min)}–${horaTexto(b.end_min)}`;

// `resposta`: 'falta' (as duas respostas), 'nao' (vermelho, com a mensagem) ou 'ok' (quem compensou, com "Trocar").
export function cartaoPendencia(resposta, { titulo = '', detalhe = '', idade = '', aoNaoRepor, aoEscolher, aoDesfazer, aoAbrir }) {
  const botao = (texto, marca, classe, aoTocar) => {
    const b = criar('button', { type: 'button', class: classe, [marca]: '', texto });
    b.addEventListener('click', aoTocar);
    return b;
  };
  const texto = [criar('b', { texto: titulo }), ...(detalhe ? [criar('span', { texto: detalhe })] : [])];
  const linha = (...partes) => criar('div', { class: 'pend-linha' }, ...partes);
  const marca = criar('span', { class: 'pend-marca', 'aria-hidden': 'true', texto: MARCAS[resposta] });
  const cartao = criar('div', { class: `pend${resposta === 'nao' ? ' pend-nao' : ''}` });
  if (resposta === 'ok') {
    const quem = botao('', 'data-quem-compensou', 'pend-texto', aoAbrir);
    quem.append(...texto);
    cartao.append(linha(marca, quem, botao('Trocar', 'data-escolher', 'pend-link', aoEscolher)));
    return cartao;
  }
  if (titulo) cartao.append(linha(marca, criar('span', { class: 'pend-texto' }, ...texto), criar('span', { class: 'pend-idade', texto: idade })));
  if (resposta === 'falta') {
    cartao.append(criar('div', { class: 'pend-respostas' },
      botao(NAO_VOU_REPOR, 'data-nao-vou-repor', 'btn estado-missed', aoNaoRepor), botao('Escolher bloco', 'data-escolher', 'btn btn-principal', aoEscolher)));
  } else {
    cartao.append(linha(titulo ? criar('span', { class: 'pend-marca' }) : marca,
      criar('b', { class: 'pend-mensagem', role: 'status', texto: NAO_VOU_REPOR }), botao('Desfazer', 'data-desfazer', 'pend-link', aoDesfazer)));
  }
  return cartao;
}

// Na folha do bloco que compensou: quais tarefas ele compensa. Tocar no nome abre o bloco dela; "Tirar" a devolve para "A compensar".
// `tiradas`: as que saem ao salvar; até lá ficam na lista, com "Desfazer".
export function cartaoCompensa(compensados, tiradas, { aoAbrir, aoTirar }) {
  const n = compensados.filter((b) => !tiradas.has(b.id)).length;
  return criar('div', { class: 'pend' }, criar('b', { class: 'pend-titulo', texto: n ? `Compensa ${n} ${n === 1 ? 'tarefa' : 'tarefas'}` : 'Não compensa mais nada' }), ...compensados.map((b) => {
    const sai = tiradas.has(b.id);
    const nome = criar('button', { type: 'button', class: 'pend-texto', 'data-compensado': b.id },
      criar('b', { texto: b.title || 'Bloco' }), criar('span', { texto: sai ? 'Ao salvar, volta para A compensar' : quandoFoi(b) }));
    nome.addEventListener('click', () => aoAbrir(b));
    const botao = criar('button', { type: 'button', class: 'pend-link', 'data-tirar': b.id, 'aria-label': `${sai ? 'Desfazer' : 'Tirar'} ${b.title || 'bloco'}`, texto: sai ? 'Desfazer' : 'Tirar' });
    botao.addEventListener('click', () => aoTirar(b));
    return criar('div', { class: 'pend-linha pend-tarefa' }, criar('span', { class: 'pend-marca', 'aria-hidden': 'true', texto: sai ? MARCAS.falta : MARCAS.ok }), nome, botao);
  }));
}

// Redesenha a lista aberta quando os dados mudam (gravação daqui ou leitura de outro aparelho).
let redesenhar = () => {};
export const atualizarPendencias = () => redesenhar();

// `ancora`: o botão que abriu (no computador a lista fica embaixo dele). `escolher(bloco)`: leva ao calendário.
export function abrirPendencias({ estado, ancora, escolher }) {
  // A lista não encolhe enquanto está aberta: quem virou "Não vou repor" continua no lugar, vermelho, com o Desfazer.
  const itens = pendentes(estado.dados.blocks).map((b) => b.id);
  const antes = new Map(); // id → bloco como estava, para o Desfazer
  let ocupado = false;
  const resumo = criar('p', { class: 'suave', id: 'pendencias-resumo' });
  const lista = criar('div', { class: 'pend-lista' });
  const erro = criar('div', { class: 'erro', id: 'pendencias-erro', role: 'alert' });
  const botaoFechar = criar('button', { type: 'button', class: 'btn', id: 'pendencias-fechar', texto: 'Fechar' });
  const janela = abrirJanela('pendencias-janela', 'A compensar', resumo, lista, erro, botaoFechar);
  janela.aoFechar = () => { redesenhar = () => {}; };
  botaoFechar.addEventListener('click', janela.fechar);
  const { bottom, right } = ancora.getBoundingClientRect();
  janela.painel.style.setProperty('--pend-topo', `${Math.round(bottom + 8)}px`);
  janela.painel.style.setProperty('--pend-direita', `${Math.round(document.documentElement.clientWidth - right)}px`);

  async function gravar(b, patch) {
    if (ocupado) return;
    ocupado = true;
    erro.textContent = '';
    try {
      await gravarBloco(estado, b, patch);
      // O cartão foi redesenhado: quem usa o teclado continua nele.
      [...lista.children].find((c) => c.dataset.bloco === b.id)?.querySelector('button').focus({ preventScroll: true });
    } catch (err) {
      erro.textContent = err.message || 'Não foi possível salvar.';
    } finally {
      ocupado = false;
    }
  }

  function cartao(b) {
    const nao = naoVaiRepor(b);
    const era = antes.get(b.id) || b;
    const el = cartaoPendencia(nao ? 'nao' : 'falta', {
      titulo: b.title || 'Bloco', detalhe: quandoFoi(b), idade: haQuantoTempo(b.date, isoDe(new Date())),
      aoNaoRepor: () => { antes.set(b.id, b); gravar(b, { status: 'missed', instead_note: comMensagem(oQueAconteceu(b)), motivo: '' }); },
      aoDesfazer: () => gravar(b, { status: 'compensated', instead_note: semMensagem(era.instead_note), motivo: era.motivo }),
      aoEscolher: () => { if (ocupado) return; janela.fechar(); escolher(b); },
    });
    el.dataset.bloco = b.id;
    return el;
  }

  redesenhar = () => {
    const { blocks } = estado.dados;
    const n = pendentes(blocks).length;
    resumo.textContent = n === 0 ? 'Nenhuma pendência' : `${n} ${n === 1 ? 'pendência' : 'pendências'}`;
    // Resolvido em outro aparelho (cumprido, ligado a um bloco, apagado): sai da lista.
    lista.replaceChildren(...itens.map((id) => blocks.find((b) => b.id === id))
      .filter((b) => b && (naoVaiRepor(b) || (b.status === 'compensated' && !quemCompensou(b, blocks)))).map(cartao));
  };
  redesenhar();
}
