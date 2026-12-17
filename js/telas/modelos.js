// Modelos: de semana (a semana mostrada) e de dia (um dia salvo e aplicado em qualquer data), com aviso do que sai.
import { criar } from './bloco.js';
import { abrirJanela } from './janela.js';
import { hojeDoApp } from './hoje-do-app.js';
import { itensDoModelo, itensDoDia, planoDeAplicacao, textoDaContagem, planoDaquiParaFrente } from '../regras/modelos.js';
import { criarChipData, melhorarData, temaNasEscolhas } from './data-bonita.js';
import { somaDias, rotuloSemana, DIAS_CURTOS, diaDaSemana } from '../regras/datas.js';

const mesmoNome = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const dataCurta = (d) => `${DIAS_CURTOS[diaDaSemana(d) - 1]} ${d.slice(8)}/${d.slice(5, 7)}`;
// Dia por extenso para o seletor: "Sábado, 28 de novembro".
const dataLonga = (d) => {
  const texto = new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
const ehDia = (m) => m.tipo === 'dia';

// O modelo guarda tudo o que está no período, compromissos fixos incluídos.
function itensParaSalvar(itens) {
  return itens.length ? { itens } : { erro: 'Não há blocos para salvar.' };
}

// Semanas da que está na tela, 4 para trás e 12 para a frente; as que já passaram ficam desativadas.
function seletorDeSemana({ segunda, hoje, id, rotulo }) {
  const sel = criar('select', { id, 'aria-label': rotulo });
  for (let i = -4; i <= 12; i += 1) {
    const seg = somaDias(segunda, i * 7);
    const o = criar('option', { value: seg });
    const passou = somaDias(seg, 6) < hoje;
    o.textContent = `${rotuloSemana([seg, somaDias(seg, 6)])}${seg <= hoje && hoje <= somaDias(seg, 6) ? ' (esta semana)' : passou ? ' (já passou)' : ''}`;
    o.disabled = passou;
    sel.append(o);
  }
  sel.value = segunda;
  if (sel.selectedOptions[0]?.disabled) sel.value = [...sel.options].find((o) => !o.disabled)?.value ?? segunda;
  return sel;
}
const NOMES_DIAS = ['segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados', 'domingos'];
const juntarNomes = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);

export function abrirModelos({ estado, segunda }) {
  const fim = somaDias(segunda, 6);
  const rotulo = rotuloSemana([segunda, fim]);
  const hoje = hojeDoApp(estado);
  const nome = criar('input', { id: 'modelo-nome', type: 'text', maxlength: '60', placeholder: 'Semana de prova', autocomplete: 'off', 'aria-label': 'Nome do modelo de semana' });
  const salvar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'modelo-salvar', texto: 'Salvar semana' });
  // Os "Qual dia" abrem o calendário (pop-up). Salvar aceita qualquer dia (padrão: hoje, se estiver na semana mostrada);
  // limpar e aplicar só de hoje em diante, porque dia que já passou não muda.
  const diaQueVale = segunda > hoje ? segunda : hoje;
  const diaSel = criar('input', { type: 'date', id: 'modelo-dia-escolha', value: segunda <= hoje && hoje <= fim ? hoje : segunda, 'aria-label': 'Dia a salvar' });
  const nomeDia = criar('input', { id: 'modelo-dia-nome', type: 'text', maxlength: '60', placeholder: 'Dia de prova', autocomplete: 'off', 'aria-label': 'Nome do modelo de dia' });
  const salvarDia = criar('button', { type: 'button', class: 'btn btn-principal', id: 'modelo-dia-salvar', texto: 'Salvar dia' });
  const limparDiaSel = criar('input', { type: 'date', id: 'limpar-dia-escolha', value: diaQueVale, min: hoje, 'aria-label': 'Dia a limpar' });
  // Os "Limpar" apagam blocos: ficam vermelhos, como o Excluir.
  const limparDia = criar('button', { type: 'button', class: 'btn perigo', id: 'limpar-dia', texto: 'Limpar dia' });
  const limparSemana = criar('button', { type: 'button', class: 'btn perigo', id: 'limpar-semana', texto: 'Limpar semana' });
  const limparSemanaSel = seletorDeSemana({ segunda, hoje, id: 'limpar-semana-escolha', rotulo: 'Semana a limpar' });
  const atualizarLimpeza = () => { limparSemana.disabled = limparSemanaSel.selectedOptions[0]?.disabled ?? false; };
  atualizarLimpeza();
  limparSemanaSel.addEventListener('change', atualizarLimpeza);
  const erro = criar('div', { class: 'erro', id: 'modelo-erro', role: 'alert' });
  const lista = criar('div', { class: 'modelos-lista' });
  let aba = estado.dados.modelos.some(ehDia) || !estado.dados.modelos.length ? 'dia' : 'semana';
  let escolhido = null; // modelo marcado na lista (um só campo de dia/semana e um só Aplicar para todos)
  const botaoAba = (id, texto) => criar('button', { type: 'button', class: 'modelo-aba', id: `modelos-aba-${id}`, role: 'tab', 'data-aba': id }, texto);
  const abaDia = botaoAba('dia', 'Dias');
  const abaSemana = botaoAba('semana', 'Semanas');
  const abas = criar('div', { class: 'modelo-abas', role: 'tablist', 'aria-label': 'Tipo de modelo' }, abaDia, abaSemana);
  const marcarAbas = () => [abaDia, abaSemana].forEach((b) => {
    const ativa = b.dataset.aba === aba;
    b.classList.toggle('ativa', ativa); b.setAttribute('aria-selected', String(ativa));
    const n = estado.dados.modelos.filter((m) => ehDia(m) === (b.dataset.aba === 'dia')).length;
    b.textContent = `${b.dataset.aba === 'dia' ? 'Dias' : 'Semanas'} (${n})`;
  });
  [abaDia, abaSemana].forEach((b) => b.addEventListener('click', () => { aba = b.dataset.aba; escolhido = null; desenharLista(); }));
  // Três abas: Modelos (o que mais se usa, abre primeiro), Salvar e Limpar. Cada aba tem escolhas em cartões.
  const rotuloCampo = (texto) => criar('p', { class: 'org-rotulo', texto });
  const escolhas = (id, opcoes, aoEscolher) => {
    const botoes = opcoes.map(([v, titulo, sub]) => criar('button', { type: 'button', class: 'org-escolha', id: `${id}-${v}`, 'data-valor': v, 'aria-pressed': 'false' },
      criar('b', { texto: titulo }), criar('span', { texto: sub })));
    const marcar = (v) => { botoes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.valor === v))); aoEscolher(v); };
    botoes.forEach((b) => b.addEventListener('click', () => { erro.textContent = ''; marcar(b.dataset.valor); }));
    return { el: criar('div', { class: 'org-escolhas', id, role: 'group' }, ...botoes), marcar };
  };

  // Salvar: esta semana ou um dia.
  const caixaSalvarSemana = criar('div', { class: 'org-grupo', id: 'org-salvar-semana-caixa' }, rotuloCampo('Nome do modelo'), criar('div', { class: 'org-linha' }, nome, salvar));
  const caixaSalvarDia = criar('div', { class: 'org-grupo', id: 'org-salvar-dia-caixa' }, rotuloCampo('Qual dia'), melhorarData(diaSel, { hoje: () => hoje }),
    rotuloCampo('Nome do modelo'), criar('div', { class: 'org-linha' }, nomeDia, salvarDia));
  const oQueSalvar = escolhas('org-salvar', [['semana', 'Esta semana', rotulo], ['dia', 'Um dia', 'escolha qual']], (v) => {
    caixaSalvarSemana.hidden = v !== 'semana'; caixaSalvarDia.hidden = v !== 'dia';
  });

  // Limpar: um dia, uma semana ou daqui para frente.
  const caixaLimparDia = criar('div', { class: 'org-grupo', id: 'org-limpar-dia-caixa' }, rotuloCampo('Qual dia'),
    criar('div', { class: 'org-linha' }, melhorarData(limparDiaSel, { hoje: () => hoje, min: hoje }), limparDia));
  const caixaSemanaSel = criar('div', { class: 'org-grupo', id: 'org-limpar-qual-semana' }, rotuloCampo('Qual semana'), limparSemanaSel);
  const caixaLimparSemana = criar('div', { class: 'org-grupo', id: 'org-limpar-semana-caixa' }, criar('div', { class: 'org-linha org-linha-fim' }, limparSemana));
  const frente = montarDaquiParaFrente({ estado, segunda, hoje, fechar: () => fechar() });
  const oQueLimpar = escolhas('org-limpar', [['dia', 'Um dia', 'só a data escolhida'], ['semana', 'Uma semana', 'seg a dom'], ['frente', 'Daqui para frente', 'todas as próximas']], (v) => {
    caixaSemanaSel.hidden = v !== 'semana'; caixaLimparDia.hidden = v !== 'dia'; caixaLimparSemana.hidden = v !== 'semana'; frente.el.hidden = v !== 'frente';
  });

  // Modelos: toca no modelo (fica marcado, como os cartões de Salvar e Limpar), escolhe quando e aplica — um campo e um
  // botão só para a lista toda. Modelo de dia usa o calendário; de semana, a lista de semanas.
  const aplicarData = criar('input', { type: 'date', id: 'modelo-aplicar-data', value: diaQueVale, min: hoje, 'aria-label': 'Aplicar em qual dia' });
  const aplicarSemana = seletorDeSemana({ segunda, hoje, id: 'modelo-aplicar-semana', rotulo: 'Aplicar em qual semana' });
  const campoAplicarDia = criar('div', { class: 'org-campo' }, melhorarData(aplicarData, { hoje: () => hoje, min: hoje }));
  const campoAplicarSemana = criar('div', { class: 'org-campo' }, aplicarSemana);
  const rotuloAplicar = rotuloCampo('Em qual dia');
  const aplicar = criar('button', { type: 'button', class: 'btn btn-principal', id: 'modelo-aplicar', texto: 'Aplicar' });
  const caixaAplicar = criar('div', { class: 'org-grupo', id: 'org-aplicar-caixa' }, rotuloAplicar, campoAplicarDia, campoAplicarSemana,
    criar('div', { class: 'org-linha org-linha-fim' }, aplicar));
  const atualizarAplicar = () => {
    aplicar.disabled = !escolhido || (aba === 'semana' && (aplicarSemana.selectedOptions[0]?.disabled ?? false));
  };
  aplicarSemana.addEventListener('change', atualizarAplicar);

  const paineis = {
    modelos: criar('div', { class: 'org-painel', id: 'org-painel-modelos', role: 'tabpanel' }, abas, lista, caixaAplicar),
    salvar: criar('div', { class: 'org-painel', id: 'org-painel-salvar', role: 'tabpanel' }, rotuloCampo('O que guardar'), oQueSalvar.el, caixaSalvarSemana, caixaSalvarDia),
    limpar: criar('div', { class: 'org-painel', id: 'org-painel-limpar', role: 'tabpanel' },
      rotuloCampo('O que limpar'), oQueLimpar.el, caixaSemanaSel, caixaLimparDia, caixaLimparSemana, frente.el,
      criar('p', { class: 'suave org-ajuda', texto: 'Dias que já passaram não mudam.' })),
  };
  const botoesAba = [['modelos', 'Modelos', 'ti-template'], ['salvar', 'Salvar', 'ti-device-floppy'], ['limpar', 'Limpar', 'ti-eraser']].map(([v, t, i]) => {
    const b = criar('button', { type: 'button', class: 'org-aba', id: `org-aba-${v}`, role: 'tab', 'data-aba': v }, criar('i', { class: `ti ${i}`, 'aria-hidden': 'true' }), t);
    b.addEventListener('click', () => mostrarAba(v));
    return b;
  });
  function mostrarAba(v) {
    erro.textContent = '';
    botoesAba.forEach((b) => { const ativa = b.dataset.aba === v; b.classList.toggle('ativa', ativa); b.setAttribute('aria-selected', String(ativa)); });
    Object.entries(paineis).forEach(([k, el]) => { el.hidden = k !== v; });
  }
  oQueSalvar.marcar('semana');
  oQueLimpar.marcar('dia');
  mostrarAba('modelos');
  const { janela, fechar } = abrirJanela('modelos-janela', 'Organizar',
    criar('div', { class: 'org-abas', role: 'tablist', 'aria-label': 'Organizar' }, ...botoesAba),
    paineis.modelos, paineis.salvar, paineis.limpar, erro);
  temaNasEscolhas(janela); // listas de dia e de semana com o tema do app

  limparDia.addEventListener('click', () => { fechar(); abrirAviso({ estado, segunda: limparDiaSel.value, fim: limparDiaSel.value, dia: true }); });
  aplicar.addEventListener('click', () => {
    const m = estado.dados.modelos.find((x) => x.id === escolhido);
    if (!m) return;
    fechar();
    if (ehDia(m)) abrirAviso({ estado, segunda: aplicarData.value, fim: aplicarData.value, modelo: m, dia: true });
    else abrirAviso({ estado, segunda: aplicarSemana.value, fim: somaDias(aplicarSemana.value, 6), modelo: m });
  });
  limparSemana.addEventListener('click', () => { const seg = limparSemanaSel.value; fechar(); abrirAviso({ estado, segunda: seg, fim: somaDias(seg, 6) }); });

  // Marca o modelo escolhido sem redesenhar a lista (o foco fica onde está).
  function marcarEscolhido() {
    lista.querySelectorAll('.modelo-item').forEach((el) => {
      const sim = el.dataset.modelo === escolhido;
      el.classList.toggle('escolhido', sim);
      el.querySelector('.modelo-escolher').setAttribute('aria-pressed', String(sim));
    });
    atualizarAplicar();
  }

  function desenharLista() {
    marcarAbas();
    const dia = aba === 'dia';
    const modelos = estado.dados.modelos.filter((m) => ehDia(m) === dia).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    // Um modelo só já vem escolhido; um escolhido que saiu da lista (excluído, outra aba) deixa de estar.
    if (!modelos.some((m) => m.id === escolhido)) escolhido = modelos.length === 1 ? modelos[0].id : null;
    lista.replaceChildren(...(modelos.length ? modelos.map((m) => {
      const n = (m.blocos || []).length;
      const escolher = criar('button', { type: 'button', class: 'modelo-escolher', 'aria-pressed': 'false' },
        criar('b', { texto: m.nome }), criar('span', { class: 'suave', texto: `${ehDia(m) ? 'Dia' : 'Semana'} · ${n} ${n === 1 ? 'bloco' : 'blocos'}` }));
      escolher.addEventListener('click', () => { escolhido = m.id; erro.textContent = ''; marcarEscolhido(); });
      const excluir = criar('button', { type: 'button', class: 'btn-icone modelo-excluir', 'aria-label': `Excluir ${m.nome}` }, criar('i', { class: 'ti ti-trash', 'aria-hidden': 'true' }));
      excluir.addEventListener('click', async () => {
        if (!window.confirm(`Excluir o modelo "${m.nome}"?`)) return;
        try { await estado.excluir('modelos', m.id); desenharLista(); } catch (err) { erro.textContent = err.message || 'Não foi possível excluir.'; }
      });
      return criar('div', { class: 'modelo-item', 'data-modelo': m.id }, escolher, excluir);
    }) : [criar('p', { class: 'suave org-vazio', texto: dia ? 'Nenhum modelo de dia ainda. Salve um dia na aba Salvar.' : 'Nenhum modelo de semana ainda. Salve uma semana na aba Salvar.' })]));
    caixaAplicar.hidden = !modelos.length;
    rotuloAplicar.textContent = dia ? 'Em qual dia' : 'Em qual semana';
    campoAplicarDia.hidden = !dia; campoAplicarSemana.hidden = dia;
    marcarEscolhido();
  }
  desenharLista();

  let ocupado = false;
  async function gravar(nomeTexto, itens, tipo) {
    const existente = estado.dados.modelos.find((m) => mesmoNome(m.nome, nomeTexto));
    if (existente && !window.confirm('Já existe um modelo com esse nome. Substituir?')) return false;
    if (existente) await estado.alterar('modelos', existente.id, { blocos: itens, tipo, atualizado_em: new Date().toISOString() });
    else await estado.criar('modelos', { nome: nomeTexto, blocos: itens, tipo });
    aba = tipo === 'dia' ? 'dia' : 'semana';
    desenharLista();
    mostrarAba('modelos');
    return true;
  }
  const falhou = (err) => {
    // Outro aparelho salvou o mesmo nome agora há pouco.
    erro.textContent = /registro igual/.test(err.message || '') ? 'Já existe um modelo com esse nome.' : err.message || 'Não foi possível salvar o modelo.';
  };

  // O aviso de nome vazio some assim que a pessoa começa a digitar.
  for (const campo of [nome, nomeDia]) campo.addEventListener('input', () => { erro.textContent = ''; });

  salvar.addEventListener('click', async () => {
    if (ocupado) return;
    const texto = nome.value.trim();
    if (!texto) { erro.textContent = 'Dê um nome ao modelo.'; return; }
    const escolha = itensParaSalvar(itensDoModelo(estado.dados, segunda, true, fim));
    if (!escolha) return;
    if (escolha.erro) { erro.textContent = 'Esta semana não tem blocos para salvar.'; return; }
    ocupado = true; erro.textContent = '';
    try { if (await gravar(texto, escolha.itens, 'semana')) nome.value = ''; } catch (err) { falhou(err); } finally { ocupado = false; }
  });

  salvarDia.addEventListener('click', async () => {
    if (ocupado) return;
    const texto = nomeDia.value.trim();
    if (!texto) { erro.textContent = 'Dê um nome ao modelo de dia.'; return; }
    const dia = diaSel.value;
    const escolha = itensParaSalvar(itensDoDia(estado.dados, dia, true));
    if (!escolha) return;
    if (escolha.erro) { erro.textContent = `${dataCurta(dia)} não tem blocos para salvar.`; return; }
    ocupado = true; erro.textContent = '';
    try { if (await gravar(texto, escolha.itens, 'dia')) nomeDia.value = ''; } catch (err) { falhou(err); } finally { ocupado = false; }
  });
  return janela;
}

// Limpar daqui para frente: data de início (de hoje em diante) e dias da semana; mostra antes o que vai sair.
function montarDaquiParaFrente({ estado, segunda, hoje, fechar }) {
  let de = segunda > hoje ? segunda : hoje;
  const dias = new Set([1, 2, 3, 4, 5, 6, 7]);
  const inicio = criarChipData({ id: 'frente-de', rotulo: 'A partir de', icone: 'ti-calendar-event', hoje: () => hoje, min: hoje, aoMudar: (d) => {
    if (!d) return;
    de = d < hoje ? hoje : d; inicio.definir(de); atualizar();
  } });
  const botoesDias = DIAS_CURTOS.map((t, i) => {
    const b = criar('button', { type: 'button', class: 'org-dia', 'data-dia': String(i + 1), 'aria-pressed': 'true', texto: t });
    b.addEventListener('click', () => { const n = i + 1; if (dias.has(n)) dias.delete(n); else dias.add(n); atualizar(); });
    return b;
  });
  const manter = criar('input', { type: 'checkbox', id: 'frente-manter' });
  manter.checked = true;
  const resumo = criar('div', { class: 'org-resumo', id: 'frente-resumo', 'aria-live': 'polite' });
  const erro = criar('div', { class: 'erro', id: 'frente-erro', role: 'alert' });
  const confirmar = criar('button', { type: 'button', class: 'btn perigo', id: 'frente-limpar' });
  const el = criar('div', { class: 'org-grupo', id: 'org-limpar-frente-caixa' },
    criar('p', { class: 'org-rotulo', texto: 'A partir de' }), inicio.el,
    criar('p', { class: 'org-rotulo', texto: 'Em quais dias da semana' }), criar('div', { class: 'org-dias', role: 'group', 'aria-label': 'Dias da semana' }, ...botoesDias),
    resumo, criar('label', { class: 'campo-check', for: 'frente-manter' }, manter, criar('span', { texto: 'Manter os blocos já marcados (cumprido, não feito, compensado)' })),
    erro, criar('div', { class: 'org-linha org-linha-fim' }, confirmar));
  manter.addEventListener('change', () => atualizar());

  const plano = () => planoDaquiParaFrente({ dados: estado.dados, de, dias: [...dias], manterMarcados: manter.checked });
  const quaisDias = () => (dias.size === 7 ? 'todos os dias' : juntarNomes([...dias].sort().map((d) => NOMES_DIAS[d - 1])));
  function atualizar() {
    inicio.definir(de);
    botoesDias.forEach((b) => b.setAttribute('aria-pressed', String(dias.has(Number(b.dataset.dia)))));
    confirmar.textContent = dias.size === 7 ? 'Limpar daqui para frente' : `Limpar ${quaisDias()}`;
    confirmar.disabled = !dias.size;
    if (!dias.size) { resumo.replaceChildren(criar('span', { texto: 'Escolha pelo menos um dia da semana.' })); return; }
    const { contagem: c } = plano();
    const linhas = [];
    linhas.push(`${c.planejados} ${c.planejados === 1 ? 'bloco planejado sai' : 'blocos planejados saem'}`);
    if (c.marcados) linhas.push(`${c.marcados} ${c.marcados === 1 ? 'bloco marcado sai' : 'blocos marcados saem'}`);
    if (c.compromissos.length) linhas.push(`${c.compromissos.length} ${c.compromissos.length === 1 ? 'compromisso para' : 'compromissos param'} de repetir nesses dias (${c.compromissos.join(', ')})`);
    else linhas.push('Nenhum compromisso fixo repete nesses dias');
    resumo.replaceChildren(criar('b', { texto: `${dias.size === 7 ? 'Todos os dias' : quaisDias().charAt(0).toUpperCase() + quaisDias().slice(1)}, a partir de ${dataLonga(de).toLowerCase()}:` }),
      criar('ul', {}, ...linhas.map((l) => criar('li', { texto: l }))));
  }
  atualizar();

  let ocupado = false;
  confirmar.addEventListener('click', async () => {
    if (ocupado || !dias.size) return;
    if (!window.confirm(`${confirmar.textContent}? Os compromissos fixos param de repetir nesses dias (os dias que já passaram ficam como blocos comuns) e isso não se desfaz sozinho.`)) return;
    ocupado = true; confirmar.disabled = true; erro.textContent = '';
    const p = plano();
    try {
      // Primeiro solta os dias marcados que ficam, para nada marcado sumir junto com a regra.
      for (const id of p.soltar) await estado.alterar('blocks', id, { commitment_id: null });
      if (p.removerBlocos.length) await estado.trocarBlocos(p.removerBlocos, []);
      for (const c of p.compromissos) {
        if (c.tipo === 'excluir') await estado.excluir('commitments', c.id);
        else if (c.tipo === 'dias') await estado.alterar('commitments', c.id, { days: c.days });
        else {
          // Desfazer a regra: o passado vira blocos comuns (sem "Repetir toda semana"), os outros dias seguem numa regra
          // nova, e só então a regra antiga sai (levando junto apenas as marcas de "pulado" dela).
          if (c.materializar.length) await estado.trocarBlocos([], c.materializar);
          for (const id of c.soltarPassado) await estado.alterar('blocks', id, { commitment_id: null });
          if (c.nova) {
            const { id: _sem, owner_id: _dono, created_at: _criado, ...campos } = c.nova;
            const nova = await estado.criar('commitments', campos);
            for (const id of c.repontar) await estado.alterar('blocks', id, { commitment_id: nova.id });
          }
          await estado.excluir('commitments', c.id);
        }
      }
      fechar();
    } catch (err) {
      erro.textContent = err.message || 'Não foi possível limpar.';
      try { await estado.carregar(); } catch { /* a mensagem já está na tela */ }
      atualizar();
    } finally { ocupado = false; confirmar.disabled = !dias.size; }
  });
  return { el };
}

function abrirAviso({ estado, segunda, fim, modelo = null, dia = false }) {
  const hoje = hojeDoApp(estado);
  const caixa = (id, texto) => {
    const c = criar('input', { type: 'checkbox', id });
    c.checked = true;
    return [c, criar('label', { class: 'campo-check', for: id }, c, criar('span', { texto }))];
  };
  const [cumpridos, lCumpridos] = caixa('modelo-manter-cumpridos', 'Manter os blocos marcados como cumpridos');
  const [naoFeitos, lNaoFeitos] = caixa('modelo-manter-nao-feitos', 'Manter os blocos marcados como não feitos');
  const contagem = criar('p', { id: 'modelo-contagem', class: 'modelo-contagem' });
  const erro = criar('div', { class: 'erro', id: 'modelo-aviso-erro', role: 'alert' });
  const confirmar = criar('button', { type: 'button', class: modelo ? 'btn btn-principal' : 'btn perigo', id: 'modelo-confirmar', texto: modelo ? (dia ? 'Substituir o dia' : 'Substituir a semana') : (dia ? 'Limpar dia' : 'Limpar semana') });
  const cancelar = criar('button', { type: 'button', class: 'btn', id: 'modelo-cancelar', texto: 'Cancelar' });
  const quando = dia ? dataCurta(segunda) : rotuloSemana([segunda, fim]);
  const passado = segunda < hoje ? criar('p', { class: 'suave', texto: 'Os dias que já passaram não mudam.' }) : '';
  const titulo = modelo ? `Aplicar "${modelo.nome}" em ${quando}?` : `Limpar ${quando}?`;
  const explicacao = modelo
    ? (dia ? 'Os blocos planejados deste dia serão substituídos pelos do modelo.' : 'Os blocos planejados desta semana serão substituídos pelos do modelo.')
    : (dia ? 'Os blocos planejados deste dia serão removidos.' : 'Os blocos planejados desta semana serão removidos.');
  const { fechar } = abrirJanela('modelo-aviso', titulo,
    criar('p', { texto: explicacao }), passado,
    lCumpridos, lNaoFeitos, contagem, erro, criar('div', { class: 'linha-botoes' }, confirmar, cancelar));

  const plano = () => planoDeAplicacao({ itens: modelo ? modelo.blocos || [] : [], dados: estado.dados, segunda, fim, hoje,
    manterCumpridos: cumpridos.checked, manterNaoFeitos: naoFeitos.checked, limparFixas: !modelo });
  const contar = () => { contagem.textContent = textoDaContagem(plano().contagem); };
  cumpridos.addEventListener('change', contar);
  naoFeitos.addEventListener('change', contar);
  contar();
  cancelar.addEventListener('click', fechar);

  let ocupado = false;
  confirmar.addEventListener('click', async () => {
    if (ocupado) return;
    ocupado = true; confirmar.disabled = true; erro.textContent = '';
    const { remover, criar: novos } = plano();
    try {
      await estado.trocarBlocos(remover, novos);
      fechar();
    } catch (err) {
      erro.textContent = err.message || (modelo ? 'Não foi possível aplicar o modelo.' : 'Não foi possível limpar.');
      try { await estado.carregar(); } catch { /* a mensagem já está na tela */ }
    } finally { ocupado = false; confirmar.disabled = false; }
  });
}
