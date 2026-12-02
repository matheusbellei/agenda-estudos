"""Celular estreito: nenhuma tela pode ficar mais larga que a janela (senão o topo fica cortado ao afastar o zoom)."""
import test_flashcards as fc
import test_modelos as tm

LONGO = 'Nome muito longo de uma tag para testar quebra de linha em telas pequenas'
ESTOURO = """() => { const W = document.documentElement.clientWidth; return { W, scroll: document.documentElement.scrollWidth,
  fora: [...document.querySelectorAll('body *')].filter((e) => e.offsetParent && e.getBoundingClientRect().right > W + 1).slice(0, 5).map((e) => e.className || e.tagName) }; }"""


class TestSemEstouroLateral(fc.FlashBase):
    def confere(self, nome):
        r = self.page.evaluate(ESTOURO)
        self.assertLessEqual(r['scroll'], r['W'], f'{nome}: a página passa da janela ({r})')

    def rodar(self, largura):
        p = self.page
        p.set_viewport_size({'width': largura, 'height': 780})
        bar = [dict(fc.BAR, id='G', nome=LONGO, e_grupo=True), dict(fc.BAR, id='B', nome='Espanhol: ' + LONGO, pai_id='G')]
        self.entrar(categories=[{'id': 'm', 'name': LONGO, 'color': '#2471A3'}, {'id': 'f', 'name': 'Vocabulário', 'parent_id': 'm'}], baralhos=bar,
                    flashcards=[fc.F('a', LONGO, LONGO, tipo='digitar'), fc.F('b', 'Garfo', 'tenedor')],
                    lists=[{'id': 'L', 'name': 'Backlog', 'position': 1}], cards=[{'id': 'c1', 'title': LONGO, 'list_id': 'L', 'position': 1}],
                    items=[{'card_id': 'c1', 'title': LONGO, 'position': 1, 'notes': LONGO}], blocks=[tm.B('2026-11-16', 540, titulo=LONGO)])
        for tela in ['quadro', 'busca', 'tags', 'dashboards', 'flashcards', 'ajustes']:
            self.ir(tela); p.wait_for_timeout(200); self.confere(tela)
        self.ir('flashcards'); p.click('.baralho-item[data-baralho="B"] .baralho-nome'); p.wait_for_selector('#baralho-tela'); self.confere('baralho')
        self.ir('flashcards'); p.click('.baralho-item[data-baralho="B"] .baralho-estudar'); p.wait_for_selector('#tela-flash-sessao', state='visible'); self.confere('estudar')
        self.ir('quadro'); p.locator('.cartao-card').first.click(); p.wait_for_timeout(300); self.confere('card')

    def test_320(self): self.rodar(320)

    def test_360(self): self.rodar(360)
