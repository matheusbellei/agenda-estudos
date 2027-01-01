// Movimento do app: cenas vivas, estouros de festa, cartas que viram e folhas que descem ao fechar. O resto é CSS (css/animacoes.css).
// Se o app se mexe está no <html> (js/tema.js): data-anima="tudo" ou, sem o atributo, parado (o aparelho pede menos movimento).
import { azulejosSoltos } from './enfeites.js';

const raiz = document.documentElement;
const EM_PIXEL = ['castelo', 'reino', 'biblioteca'];
export const animado = () => 'anima' in raiz.dataset;
const descansa = () => 'descanso' in raiz.dataset;
const SAIDA = 'cubic-bezier(.23, 1, .32, 1)';

// ---- Cenas vivas: o desenho do topo da Agenda e o do cartão do flashcard
// Temas em pixel: por cima do desenho parado vai uma tira de quadros, um embaixo do outro (temas/*-dia.webp e *-noite.webp). Os 24 primeiros são
// a cena, em volta contínua; os outros, quando há, são o acontecimento: o dragão cospe fogo, o cavaleiro sai do portão, o livro voa.
// Temas em vetor: o css move as camadas do desenho, e o acontecimento é a classe .acontece no palco (nos Azulejos, mais a onda de peças).
const ALTURAS = { topo: 74, larga: 74, cartao: 163, 'cartao-baixo': 100 };
const VOLTA = 24;
const QUADRO_MS = 125;

// `palco`: a caixa do desenho. `qual()` diz a tira. Cena `parada`: só se mexe quando alguém chama acontecer(), e uma volta por vez.
export function criarCena(palco, qual, { parada = false } = {}) {
  const el = document.createElement('canvas');
  el.className = 'cena';
  const ctx = el.getContext('2d', { willReadFrequently: true }); // desenho pequeno: fica na memória comum, sem ocupar a placa de vídeo
  let avista = false; let atual = ''; let tira = null; let altura = 0; let total = 0;
  let q = 0; let voltas = 1; let relogio = 0;

  const parar = () => { clearInterval(relogio); relogio = 0; };
  const rodar = () => { parar(); if (!descansa()) relogio = setInterval(andar, QUADRO_MS); };
  function escolher() {
    const { visual, cor, tema } = raiz.dataset;
    const nome = qual();
    const novo = !animado() || !visual ? '' : EM_PIXEL.includes(visual) ? `temas/${visual}-${cor}-${nome}-${tema === 'escuro' ? 'noite' : 'dia'}.webp` : visual;
    if (novo === atual) return;
    parar(); atual = novo; tira = null; el.width = 0;
    if (!novo.endsWith('.webp')) { entrar(); return; }
    const imagem = new Image();
    imagem.onload = () => {
      if (atual !== novo) return;
      tira = imagem; altura = ALTURAS[nome]; total = imagem.naturalHeight / altura; q = 0;
      el.width = imagem.naturalWidth * (nome === 'larga' ? 2 : 1); el.height = altura; // o panorama leva um vizinho ao lado
      entrar();
    };
    imagem.src = novo;
  }
  // Ao abrir a tela ou trocar de tema. Em pixel, a cena abre no acontecimento; o dragão, já na pose do desenho parado que estava ali.
  function entrar() {
    if (parada || !avista) return;
    if (tira) { q = raiz.dataset.visual === 'reino' ? 31 : VOLTA; pintar(); rodar(); } else if (atual && !atual.endsWith('.webp')) { esperar(); if (atual === 'azulejo') acontecer(); }
  }
  function pintar() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(tira, 0, -q * altura);
    if (el.width === tira.width) return;
    if (raiz.dataset.visual === 'castelo') ctx.setTransform(1, 0, 0, 1, tira.width, 0); else ctx.setTransform(-1, 0, 0, 1, el.width, 0); // o vizinho: igual no Castelo, espelhado nos outros
    ctx.drawImage(tira, 0, -q * altura);
  }
  function andar() {
    if (document.hidden) return;
    q += 1;
    if (q === total) q = total % VOLTA; // fim do acontecimento: a cena segue do mesmo ponto da volta
    else if (q === VOLTA && voltas--) q = 0;
    if (q === VOLTA) voltas = 1 + Math.floor(Math.random() * 3);
    pintar();
    if (parada && !q) parar();
  }
  // Temas em vetor: de tempos em tempos, um acontecimento.
  function esperar() { parar(); if (!descansa()) relogio = setTimeout(() => { if (!document.hidden) acontecer(); esperar(); }, 8000 + Math.random() * 5000); }
  function acontecer() {
    if (!animado()) return;
    if (tira && parada) { if (!relogio) rodar(); return; }
    // Chamado no meio da volta, entra no mesmo ponto da batida das asas e das bandeiras, que se repete a cada 8 quadros.
    if (tira) { if (q < VOLTA) q = VOLTA + (raiz.dataset.visual === 'biblioteca' ? 0 : q % 8); return; }
    if (EM_PIXEL.includes(raiz.dataset.visual) || palco.classList.contains('acontece')) return;
    palco.classList.add('acontece');
    const onda = raiz.dataset.visual === 'azulejo' && soltarPecas(palco);
    setTimeout(() => { palco.classList.remove('acontece'); if (onda) onda.remove(); }, onda ? 5600 : 3200);
  }
  new IntersectionObserver(([e]) => { avista = e.isIntersecting; if (avista) { escolher(); entrar(); } else parar(); }).observe(palco);
  const conferir = () => { if (avista) escolher(); };
  new MutationObserver(conferir).observe(raiz, { attributeFilter: ['data-visual', 'data-cor', 'data-tema', 'data-anima'] });
  new MutationObserver(() => { if (descansa()) parar(); else if (avista && !parada && !relogio && atual) { if (tira) rodar(); else esperar(); } }).observe(raiz, { attributeFilter: ['data-descanso'] });
  window.addEventListener('resize', conferir); // girar o celular troca a tira estreita pela larga
  return { el, acontecer };
}

// Descanso: 1 minuto sem toque, tecla nem rolagem, e as cenas param onde estão (a bateria agradece). Voltam no primeiro toque.
let sono = 0;
function acordar() {
  clearTimeout(sono);
  delete raiz.dataset.descanso;
  sono = setTimeout(() => { raiz.dataset.descanso = ''; }, 60000);
}
for (const ev of ['pointerdown', 'keydown', 'scroll', 'focus']) window.addEventListener(ev, acordar, { passive: true, capture: true });
document.addEventListener('visibilitychange', acordar);
acordar();

// Onda dos Azulejos: as mesmas peças, soltas por cima da parede, viram uma a uma e desviram.
function soltarPecas(palco) {
  const parede = palco.querySelector('.azulejos')?.parentElement;
  if (!parede) return null; // tema recém-trocado: a parede ainda não foi desenhada
  const onda = document.createElement('div');
  onda.className = 'onda';
  onda.innerHTML = azulejosSoltos(raiz.dataset.desenho, parede.clientWidth, parede.clientHeight);
  parede.append(onda);
  return onda;
}

// ---- Festa: pecinhas que estouram de um ponto. Cada tema tem as suas formas, cores e peso (negativo sobe, como brasa).
// Em pixel, cada letra vale um quadradinho de 2 px: x cheio, o claro. Nos outros, a forma é um desenho de uns 10 px que cai girando.
const FESTAS = {
  castelo: { peso: 420, cores: ['--caramelo', '--corda', '--caramelo', '--texto-suave'], pixel: ['xxxx..|xxoxxx|xxxx..|x.....|x.....', '..x..|.xxx.|xxoxx|.xxx.|..x..', 'xxx|xox|xxx', 'xx|xx'] },
  reino: { peso: -90, cores: ['#FFC94A', '#F07A2A', '#FFB347', '#E2502E'], pixel: ['..x..|.xx..|.xxx.|xxoxx|xooox|.xxx.', '.x.|xox|xxx|.x.', 'xx|xx', '.x.|xxx|.x.'] },
  biblioteca: { peso: 30, cores: ['--caramelo', '--corda', '#FBF3DC', '--caramelo'], pixel: ['...x...|...x...|..xxx..|xxxoxxx|..xxx..|...x...|...x...', '.x.|xox|.x.', 'xxxxx|xooox|xxxxx|xooox|xxxxx|xooxx|xxxxx', 'x.x|.x.|x.x'] },
  azulejo: { peso: 420, cores: ['--petala', '--extra', '--caramelo', '--miolo'], vetor: ['M-6 -6h12a12 12 0 0 1 -12 12z', 'M-5 -5h10v10h-10z', 'M0 -7l5 7l-5 7l-5 -7z'] },
  formas: { peso: 260, cores: ['--sol', '--morro-a', '--tinta', '--morro-b'], vetor: ['M-6 0a6 6 0 0 1 12 0a6 6 0 0 1 -12 0z', 'M-7 4C-4 -5 4 -6 8 -4C7 3 1 7 -7 4z', 'M-6 3a6 6 0 0 1 12 0z'] },
  sumi: { peso: 70, cores: ['--sol', '--sol', '--sol', '--tinta'], vetor: ['M0 -6C5 -4 5 3 0 6C-5 3 -5 -4 0 -6z', 'M0 -4C3.5 -3 3.5 2 0 4C-3.5 2 -3.5 -3 0 -4z', 'M0 -5.5C4 -3 4 3 0 5.5C-3 3 -3 -3 0 -5.5z'] },
};
let tela = null; let pecas = []; let antes = 0;

function desenharFesta(agora) {
  const dt = Math.min(0.04, (agora - antes) / 1000); antes = agora;
  const ctx = tela.getContext('2d');
  ctx.clearRect(0, 0, tela.width, tela.height);
  pecas = pecas.filter((p) => p.vida > 0);
  for (const p of pecas) {
    if ((p.espera -= dt) > 0) continue;
    p.vida -= dt;
    p.vx *= 1 - 1.6 * dt; p.vy = p.vy * (1 - 1.6 * dt) + p.peso * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.giro) { // em vetor: gira, balança de perfil e some aos poucos
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.giro * p.vida); ctx.scale(Math.cos(p.vida * 5 + p.giro), 1);
      ctx.globalAlpha = Math.min(1, Math.max(0, p.vida) * 4); ctx.fillStyle = p.cor; ctx.fill(p.forma); ctx.restore();
    } else if (p.vida > 0.35 || Math.floor(p.vida * 20) % 2) { // em pixel: pisca antes de sumir
      for (const [x, y, claro] of p.forma) { ctx.fillStyle = claro ? '#FFFFFF' : p.cor; ctx.fillRect(Math.round(p.x / 2) * 2 + x * 2, Math.round(p.y / 2) * 2 + y * 2, 2, 2); }
    }
  }
  if (pecas.length) requestAnimationFrame(desenharFesta); else { tela.remove(); tela = null; }
}

// Estouro em (x, y), na tela. `n` peças, `forca` da velocidade, `espera` em ms.
export function estourar(x, y, { n = 22, forca = 1, espera = 0 } = {}) {
  const festa = animado() && FESTAS[raiz.dataset.visual];
  if (!festa) return;
  const estilo = getComputedStyle(raiz);
  const cores = festa.cores.map((c) => (c.startsWith('--') ? estilo.getPropertyValue(c).trim() : c));
  const formas = festa.vetor?.map((d) => new Path2D(d)) || festa.pixel.map((f) => f.split('|').flatMap((l, b) => [...l].flatMap((c, a) => (c === '.' ? [] : [[a, b, c === 'o']]))));
  for (let i = 0; i < n; i++) {
    const a = ((i + Math.random()) / n) * 2 * Math.PI; const v = (70 + Math.random() * 190) * forca;
    pecas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * forca, peso: festa.peso * (0.7 + Math.random() * 0.6), cor: cores[i % cores.length], forma: formas[i % formas.length],
      giro: festa.vetor && 2 + Math.random() * 5, vida: (0.55 + Math.random() * 0.6 * forca) * (festa.vetor ? 1.4 : 1), espera: espera / 1000 });
  }
  if (tela) return;
  tela = document.createElement('canvas');
  tela.className = 'festa';
  const fino = festa.vetor ? window.devicePixelRatio : 1; // em pixel, a tela grossa deixa os quadradinhos nítidos
  tela.width = window.innerWidth * fino; tela.height = window.innerHeight * fino;
  tela.getContext('2d').scale(fino, fino);
  document.body.append(tela);
  antes = performance.now();
  requestAnimationFrame(desenharFesta);
}

// Festa grande (dia fechado, fim do estudo): cinco fogos espalhados pela área pedida.
export function festejar(area) {
  const r = area.getBoundingClientRect();
  const [x, y, l, a] = r.height ? [r.left, r.top, r.width, r.height] : [0, 0, window.innerWidth, 148]; // janela baixa: sem o desenho do topo
  [[0.5, 0.45], [0.2, 0.6], [0.8, 0.35], [0.35, 0.3], [0.66, 0.65]].forEach(([u, v], i) => estourar(x + l * u, y + a * v, { n: i ? 26 : 44, forca: i ? 1.2 : 1.8, espera: i * 260 }));
}

// ---- Chegada de uma tela: .entrando por 1,6 s, para o desenho do topo, e .chega no que entra em fila, de cima para baixo a partir do que está à vista.
// O que se redesenha depois, a cada mudança nos dados, já nasce no lugar. No quadro entra a faixa inteira: mover lista por lista mexe no encaixe da rolagem.
const EM_FILA = '.dia-blocos .bloco, .quadro-colunas, .tag-bloco, .baralho-grupo-linha, .baralho-item, #flash-dos-cards, .resultado, .aj-painel > *';
let chegada = 0;
export function chegar(secao) {
  clearTimeout(chegada);
  document.querySelector('.entrando')?.classList.remove('entrando');
  if (!animado()) return;
  secao.classList.add('entrando');
  chegada = setTimeout(() => secao.classList.remove('entrando'), 1600);
  const fila = [...secao.querySelectorAll(EM_FILA)];
  const alturas = fila.map((el) => Math.min(1, Math.max(0, el.getBoundingClientRect().top / window.innerHeight)));
  fila.forEach((el, i) => { el.classList.add('chega'); el.style.setProperty('--espera', `${Math.round(alturas[i] * 160)}ms`); });
}

// ---- Movimentos curtos dos elementos
const mover = (el, de, para, duration, extra) => animado() && el.animate([de, para], { duration, easing: SAIDA, ...extra });
// Troca de dia ou de semana: os blocos entram pela direita (`lado` 1) ou pela esquerda (-1). A grade corta o que passa dela: sem isso surge uma barra de rolagem.
export function deslizar(grade, els, lado) {
  mover(grade, { overflowX: 'clip' }, { overflowX: 'clip' }, 200);
  els.forEach((el) => mover(el, { translate: `${lado * 24}px 0`, opacity: 0 }, { translate: '0 0', opacity: 1 }, 200));
}
export const encher = (barra, de, ate) => ate && mover(barra, { scale: `${de / ate} 1`, transformOrigin: '0 0' }, { scale: '1 1', transformOrigin: '0 0' }, 600, { delay: 300, fill: 'backwards' });

// Número que muda: só os algarismos diferentes giram, para cima quando o valor sobe e para baixo quando desce.
export function girarNumero(el, texto) {
  const antes = el.textContent;
  el.textContent = texto;
  if (!animado() || antes === texto || antes.replace(/\d/g, '0') !== texto.replace(/\d/g, '0')) return;
  const sobe = Number(texto.replace(/\D/g, '')) > Number(antes.replace(/\D/g, '')) ? 1 : -1;
  el.replaceChildren(...[...texto].map((c, i) => {
    if (c === antes[i]) return c;
    const [caixa, novo, velho] = [0, 0, 0].map(() => document.createElement('span'));
    caixa.className = 'gira'; novo.textContent = c; velho.textContent = antes[i]; velho.setAttribute('aria-hidden', 'true');
    caixa.append(novo, velho);
    mover(novo, { translate: `0 ${sobe * 100}%` }, { translate: '0 0' }, 460, { delay: 240, fill: 'backwards' });
    mover(velho, { translate: '0 0' }, { translate: `0 ${-sobe * 100}%` }, 460, { delay: 240, fill: 'both' });
    return caixa;
  }));
  setTimeout(() => { if (el.querySelector('.gira')) el.textContent = texto; }, 720);
}

// Troca de tema: o novo se abre em círculo a partir do botão tocado. Antes, espera as letras e a cena dele, no máximo 0,7 s.
let pedido = 0;
export async function revelar(origem, mudar, preparos) {
  if (!animado() || !document.startViewTransition) { mudar(); return; }
  const vez = ++pedido;
  const r = origem.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2;
  await Promise.race([Promise.allSettled(preparos), new Promise((ok) => { setTimeout(ok, 700); })]);
  if (vez !== pedido) return; // tocou em outro tema enquanto este chegava
  const raio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const t = document.startViewTransition(mudar);
  // Durante a abertura, o navegador entrega o toque à página, e não ao botão: ela termina na hora e o toque vai para o que está embaixo.
  const repassar = (e) => {
    if (e.target !== raiz) return;
    t.skipTransition();
    const alvo = document.elementFromPoint(e.clientX, e.clientY);
    if (alvo && alvo !== raiz) alvo.click();
  };
  document.addEventListener('click', repassar);
  t.finished.catch(() => {}).then(() => setTimeout(() => document.removeEventListener('click', repassar), 400)); // quem encostou o dedo no fim da abertura solta depois dela
  t.ready.then(() => raiz.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${raio}px at ${x}px ${y}px)`] },
    { duration: 560, easing: 'cubic-bezier(.45, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' }), () => {});
}

// Flashcard: o acerto estoura no lugar da resposta e o erro dá uma tremida curta.
export function reagir(acertou, el) {
  const r = el.getBoundingClientRect();
  if (acertou) estourar(r.left + r.width / 2, r.top + r.height / 2, { n: 24, forca: 1.2 });
  else if (animado()) el.animate([0, -7, 6, -4, 3, 0].map((x) => ({ translate: `${x}px 0` })), 320);
}

// ---- Carta que vira: uma cópia do cartão antigo gira para fora e o novo termina o giro. A troca já aconteceu: ninguém espera por ela.
export function virar(el, trocar) {
  if (!animado()) { trocar(); return; }
  const copia = el.cloneNode(true);
  const { offsetTop: top, offsetLeft: left, offsetWidth: width, offsetHeight: height } = el;
  trocar();
  copia.inert = true;
  Object.assign(copia.style, { position: 'absolute', top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px`, margin: 0 });
  el.after(copia);
  // No meio do giro a carta recua: a borda de perto não cresce para fora da página.
  const giro = (graus) => ({ transform: `perspective(900px) translateZ(${graus ? -0.7 * width : 0}px) rotateY(${graus}deg)` });
  copia.animate([giro(0), giro(-90)], { duration: 110, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => copia.remove());
  el.animate([giro(90), giro(0)], { duration: 180, delay: 110, easing: SAIDA, fill: 'backwards' });
}

// ---- Folhas e janelas que fecham: o conteúdo já saiu do app; vai para uma casca sem toque nem foco, que desce e some (css: .saindo).
const rolagens = new WeakMap();
function sair(camada, conteudo) {
  if (!animado() || camada.classList.contains('saindo') || !conteudo.length) return;
  const casca = camada.cloneNode(false);
  casca.hidden = false; casca.inert = true; casca.classList.add('saindo');
  casca.append(...conteudo);
  document.body.append(casca);
  if (rolagens.has(camada)) { casca.scrollTop = rolagens.get(camada); rolagens.delete(camada); }
  for (const el of casca.querySelectorAll('*')) if (rolagens.has(el)) el.scrollTop = rolagens.get(el);
  setTimeout(() => casca.remove(), 220);
}
export function animarFolhas() {
  // No computador, a barra de rolagem some quando uma folha abre. A largura dela fica guardada, e a página reserva o lugar
  // (body.sem-rolagem, em css/estilos.css): sem isso, tudo o que está atrás andava para o lado.
  new ResizeObserver(() => { if (!document.body.classList.contains('sem-rolagem')) raiz.style.setProperty('--rolagem', `${window.innerWidth - raiz.clientWidth}px`); }).observe(raiz);
  const folhas = '.menu-camada, .pop-camada, .folha-card';
  const aoEsvaziar = (registros) => {
    const camada = registros[0].target;
    if (camada.hidden) sair(camada, registros.flatMap((r) => [...r.removedNodes]).filter((no) => !no.isConnected));
  };
  // As que só se escondem (bloco, card, tag, menu do card) ficam na página; as outras entram e saem do <body>.
  document.querySelectorAll(folhas).forEach((camada) => new MutationObserver(aoEsvaziar).observe(camada, { childList: true }));
  new MutationObserver((registros) => {
    for (const no of registros.flatMap((r) => [...r.removedNodes])) if (no.nodeType === 1 && no.matches(folhas) && !no.isConnected) sair(no, [...no.childNodes]);
  }).observe(document.body, { childList: true });
  document.addEventListener('scroll', (e) => { if (e.target.closest?.(folhas)) rolagens.set(e.target, e.target.scrollTop); }, true);
}
