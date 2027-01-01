import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
// Lido assim para um config.js antigo, sem VAPID_PUBLIC_KEY, não quebrar o app.
import * as config from './config.js';
import { criarStoreReal } from './armazenamento.js';
import { criarEstado } from './estado.js';
import { iniciarCasca, irPara } from './telas/casca.js';
import { iniciarAjustes } from './telas/ajustes.js';
import { iniciarTags } from './telas/tags.js';
import { iniciarFlashcards } from './telas/flashcards.js';
import { iniciarSessao } from './telas/flash-sessao.js';
import { iniciarQuadro } from './telas/quadro.js';
import { iniciarCard, abrirCard } from './telas/card.js';
import { iniciarBloco, abrirBloco } from './telas/bloco.js';
import { blocosNoPeriodo } from './regras/calendario.js';
import { sincronizar as sincronizarAparelho } from './notificacoes.js';
import { iniciarSemana, mostrarSemana, escolherBloco } from './telas/semana.js';
import { iniciarBusca } from './telas/busca.js';
import { isoDe } from './regras/datas.js';
import { haTextoNaoSalvo } from './telas/folhas.js';
import { prepararLogin } from './telas/login.js';
import { animarFolhas } from './animacoes.js';

// App instalável: o service worker só entra no site publicado (nos testes o banco é simulado).
if ('serviceWorker' in navigator && !window.__TEST_STORE__) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

(async function iniciar() {
  prepararLogin();
  if (!window.__TEST_STORE__ && SUPABASE_URL === 'COLOQUE_A_URL_AQUI') {
    document.querySelector('#tela-login').hidden = false;
    document.querySelector('#login-erro').textContent = 'Falta configurar o Supabase em js/config.js';
    // Sem Supabase não há o que enviar: o formulário não pode fazer envio nativo (recarregaria a página).
    document.querySelector('#login-form').addEventListener('submit', (e) => e.preventDefault());
    document.querySelector('#login-entrar').disabled = true;
    return;
  }
  const store = window.__TEST_STORE__ || criarStoreReal(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { vapid: config.VAPID_PUBLIC_KEY || '' });
  const estado = criarEstado(store);
  iniciarAjustes({ estado, store });
  iniciarTags({ estado });
  iniciarFlashcards({ estado });
  iniciarSessao({ estado });
  iniciarQuadro({ estado, abrirCard });
  iniciarCard({ estado, store });
  iniciarBloco({ estado, abrirCard, escolherBloco });
  iniciarSemana({ estado, abrirCard });
  iniciarBusca({ estado, abrirCard, mostrarDia: mostrarSemana });
  animarFolhas();
  let dentro = false;
  let ultimoDia = null;
  let voltando = null;
  // Publicou versão nova com o app aberto? O site informa a data da publicação; a da página aberta é a de quando ela carregou.
  // Tenta uma vez só por versão: o GitHub pode levar uns minutos para entregar a nova a todos.
  async function haVersaoNova() {
    const noAr = Date.parse((await fetch('./', { method: 'HEAD', cache: 'no-store' })).headers.get('last-modified'));
    if (!(noAr > Date.parse(document.lastModified)) || sessionStorage.getItem('agenda-versao') === String(noAr)) return false;
    sessionStorage.setItem('agenda-versao', String(noAr));
    return true;
  }
  // Ao voltar para a página: se há versão nova (e ninguém está no meio de um estudo), recarrega tudo. Com a página antiga aberta,
  // os desenhos novos apareciam no estilo antigo. Se não há, relê os dados (outro aparelho pode ter gravado) e, se o dia mudou, refaz a virada.
  // Com texto digitado e não salvo em alguma folha, espera a próxima volta para não atrapalhar quem escreve.
  async function aoVoltar() {
    if (!dentro || document.visibilityState === 'hidden' || haTextoNaoSalvo()) return;
    if (document.querySelector('#tela-flash-sessao').hidden && await haVersaoNova().catch(() => false) && !haTextoNaoSalvo()) { location.reload(); return; }
    const hoje = isoDe(new Date());
    try {
      // A foto só é aplicada se nenhuma gravação aconteceu durante a leitura e ainda não há texto por salvar.
      if (!(await estado.recarregar({ podeAplicar: () => dentro && !haTextoNaoSalvo() }))) return;
      if (hoje !== ultimoDia) {
        const antes = ultimoDia;
        ultimoDia = hoje;
        document.dispatchEvent(new CustomEvent('dia-mudou', { detail: { antes, agora: hoje } }));
      }
    } catch (err) {
      console.warn('Não foi possível atualizar os dados:', err);
    }
  }
  const voltar = () => { if (!voltando) voltando = aoVoltar().finally(() => { voltando = null; }); };
  document.addEventListener('visibilitychange', voltar);
  window.addEventListener('focus', voltar);

  // Toque na notificação: ./?bloco=<ref>&data=<AAAA-MM-DD> abre o dia no Hoje e o bloco por cima.
  function abrirDoLink(endereco) {
    const u = new URL(endereco, location.href);
    // Aviso dos flashcards: abre a tela.
    const tela = u.searchParams.get('tela');
    if (tela === 'flashcards') { history.replaceState(null, '', location.pathname); irPara(tela); return; }
    const data = u.searchParams.get('data');
    const ref = u.searchParams.get('bloco');
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return;
    history.replaceState(null, '', location.pathname);
    mostrarSemana(data);
    // Aviso de antes da migração, de um bloco que repetia ("v:<regra>"), não acha bloco: abre só o dia.
    const bloco = ref && blocosNoPeriodo(estado.dados.blocks, data, data).find((b) => b.id === ref);
    if (bloco) abrirBloco(bloco);
  }
  navigator.serviceWorker?.addEventListener?.('message', (e) => { if (dentro && e.data?.tipo === 'abrir') abrirDoLink(e.data.url); });

  await iniciarCasca({
    store,
    aoEntrar: async () => {
      await estado.carregar();
      ultimoDia = isoDe(new Date());
      dentro = true;
      // Depois de a casca mostrar a tela inicial (Semana), para o dia do link não ser sobrescrito.
      setTimeout(() => abrirDoLink(location.href), 0);
      sincronizarAparelho(store).catch(() => {});
    },
    aoSair: () => { dentro = false; },
  });
})();
