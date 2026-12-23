// Seletor de "dentro de qual grupo": árvore com recuo, busca e o caminho escolhido no botão.
// Age como um <select>: `el.value` lê/grava o id do grupo ('' = raiz) e `change` é disparado ao escolher.
// `semRaiz`: só grupos (sem a linha da raiz); começa no grupo pedido ou, sem ele, no primeiro.
// `vazio` (com `semRaiz`): começa sem nada escolhido (`value` = ''), com esse texto no botão.
import { criar } from './bloco.js';
import { arvoreDeBaralhos } from '../regras/baralhos.js';

export function criarSeletorGrupo({ id, baralhos, excluirId = '__novo__', valor = '', rotuloRaiz = 'Nenhum (grupo raiz)', semRaiz = false, vazio = '' }) {
  const grupos = baralhos.filter((b) => b.e_grupo);
  const arvore = arvoreDeBaralhos(grupos);
  const porId = new Map(grupos.map((g) => [g.id, g]));
  const caminhos = new Map();
  (function andar(nos, acima) {
    nos.forEach((n) => { const c = [...acima, n.baralho.nome]; caminhos.set(n.baralho.id, c); andar(n.filhos, c); });
  })(arvore, []);

  const valido = (v) => (porId.has(v) ? v : semRaiz && !vazio ? arvore[0]?.baralho.id ?? '' : '');
  let atual = valido(valor);
  const abertos = new Set();
  const abrirAte = (gid) => { const g = porId.get(gid); if (g?.pai_id) { abertos.add(g.pai_id); abrirAte(g.pai_id); } };

  const botao = criar('button', { type: 'button', class: 'sg-botao', id: `${id}-botao`, 'aria-haspopup': 'tree', 'aria-expanded': 'false' });
  const busca = criar('input', { type: 'text', class: 'sg-busca', placeholder: 'Buscar grupo', autocomplete: 'off', 'aria-label': 'Buscar grupo' });
  const lista = criar('div', { class: 'sg-lista', role: 'tree' });
  const painel = criar('div', { class: 'sg-painel', hidden: '' }, busca, lista);
  const el = criar('div', { class: 'sg', id }, botao, painel);

  const semEscolha = () => !atual && semRaiz && !!vazio;
  const texto = () => (atual ? caminhos.get(atual).join(' › ') : semEscolha() ? vazio : rotuloRaiz);
  const nomeProibido = (gid) => gid === excluirId;

  function linha(gid, nome, nivel, { raiz = false, filhos = false, caminho = '' } = {}) {
    const bloq = nomeProibido(gid);
    const l = criar('div', { class: `sg-linha${atual === gid ? ' sel' : ''}${bloq ? ' off' : ''}`, role: 'treeitem', 'data-grupo': gid, 'aria-selected': String(atual === gid) });
    l.style.paddingLeft = `${8 + nivel * 18}px`;
    const seta = criar('span', { class: 'sg-seta' }, ...(filhos && !bloq ? [criar('i', { class: `ti ti-chevron-${abertos.has(gid) ? 'down' : 'right'}`, 'aria-hidden': 'true' })] : []));
    l.append(seta, criar('i', { class: `ti ${raiz ? 'ti-corner-up-left' : 'ti-folder'}`, 'aria-hidden': 'true' }), criar('span', { class: 'sg-nome', texto: nome }));
    if (caminho) l.append(criar('span', { class: 'sg-nota', texto: caminho }));
    if (bloq) l.append(criar('span', { class: 'sg-nota', texto: 'este grupo' }));
    if (atual === gid) l.append(criar('i', { class: 'ti ti-check', 'aria-hidden': 'true' }));
    l.addEventListener('click', (e) => {
      if (filhos && !bloq && seta.contains(e.target)) { if (abertos.has(gid)) abertos.delete(gid); else abertos.add(gid); desenhar(); return; }
      if (bloq) return;
      escolher(gid);
    });
    return l;
  }

  function desenhar() {
    botao.classList.toggle('sem-escolha', semEscolha());
    botao.replaceChildren(criar('i', { class: 'ti ti-folder', 'aria-hidden': 'true' }), criar('span', { class: 'sg-caminho', texto: texto() }),
      criar('i', { class: 'ti ti-chevron-down escolha-seta', 'aria-hidden': 'true' }));
    const q = busca.value.trim().toLowerCase();
    const linhas = [];
    if (q) {
      for (const [gid, c] of caminhos) {
        if (nomeProibido(gid) || !c[c.length - 1].toLowerCase().includes(q)) continue;
        linhas.push(linha(gid, c[c.length - 1], 0, { caminho: c.slice(0, -1).join(' › ') }));
      }
      if (!linhas.length) linhas.push(criar('p', { class: 'suave sg-vazio', texto: 'Nenhum grupo com esse nome.' }));
    } else {
      if (!semRaiz) linhas.push(linha('', rotuloRaiz, 0, { raiz: true }));
      (function montar(nos, nivel) {
        nos.forEach((n) => {
          const gid = n.baralho.id;
          linhas.push(linha(gid, n.baralho.nome, nivel, { filhos: n.filhos.length > 0 }));
          if (n.filhos.length && abertos.has(gid) && !nomeProibido(gid)) montar(n.filhos, nivel + 1);
        });
      })(arvore, 0);
    }
    lista.replaceChildren(...linhas);
  }

  function fechar() { painel.hidden = true; botao.setAttribute('aria-expanded', 'false'); }
  function escolher(gid) {
    atual = gid; busca.value = ''; fechar(); desenhar();
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  botao.addEventListener('click', () => {
    const abrir = painel.hidden;
    painel.hidden = !abrir;
    botao.setAttribute('aria-expanded', String(abrir));
    if (abrir) { abrirAte(atual); desenhar(); busca.focus(); }
  });
  busca.addEventListener('input', desenhar);
  busca.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !painel.hidden) { e.stopPropagation(); fechar(); botao.focus(); } });
  document.addEventListener('click', (e) => { if (!painel.hidden && el.isConnected && !e.composedPath().includes(el)) fechar(); });

  Object.defineProperty(el, 'value', { get: () => atual, set: (v) => { atual = valido(v); desenhar(); } });
  abrirAte(atual);
  desenhar();
  return el;
}
