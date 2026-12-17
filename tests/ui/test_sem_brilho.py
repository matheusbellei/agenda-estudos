"""Nada de brilho em volta: sem sombra clara (no tema escuro, sombra feita de --espresso vira um halo claro) e sem realce
de passar o mouse grudado depois de um toque no celular (o contorno tracejado que ficava no selo "Hoje")."""
from test_card import CardBase
from test_modelos import ModelosBase

VARRER = """(teste) => {
  const achados = [];
  const varrer = (regras, emHover) => {
    for (const r of regras) {
      if (r instanceof CSSMediaRule) varrer(r.cssRules, emHover || /hover:\\s*hover/.test(r.conditionText));
      else if (r instanceof CSSStyleRule && teste(r, emHover)) achados.push(r.selectorText);
    }
  };
  for (const f of document.styleSheets) if ((f.href || '').endsWith('/css/estilos.css')) varrer(f.cssRules, false);
  return achados;
}"""


class TestSemBrilhoNoCss(CardBase):
    def regras(self, teste):
        return self.page.evaluate(f"(() => {{ const v = {VARRER}; return v({teste}); }})()")

    def test_realce_de_passar_o_mouse_so_vale_onde_ha_mouse(self):
        self.preparar_card()
        soltas = self.regras("(r, emHover) => r.selectorText.includes(':hover') && !emHover")
        self.assertEqual(soltas, [])

    def test_nenhuma_sombra_feita_da_cor_do_texto(self):
        # --espresso é o texto: escuro no tema claro, CLARO no tema escuro — sombra com ele vira brilho.
        self.preparar_card()
        com_brilho = self.regras("(r) => /var\\(--espresso\\)/.test(r.style.boxShadow) && !/^0 0 0 /.test(r.style.boxShadow.trim())")
        self.assertEqual(com_brilho, [])


class TestSemBrilhoNaTela(CardBase):
    def test_popup_de_data_sem_sombra_em_volta_no_tema_escuro(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.evaluate("document.documentElement.setAttribute('data-tema', 'escuro')")
        p.click('.card-datas .chip-data'); p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertEqual(p.eval_on_selector('#pop-data .pop', 'e => getComputedStyle(e).boxShadow'), 'none')

    def test_selo_concluido_do_item_abre_o_popup_e_troca_o_dia(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Capítulo 18')
        p.click('#card-itens .item >> nth=0 >> .item-feito')
        selo = '#card-itens .item >> nth=0 >> .item-rodape .chip-data'
        p.wait_for_selector(selo, state='visible')
        p.click(selo)
        p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertEqual(p.inner_text('#pop-data .pop-legenda'), 'Concluído')
        self.assertEqual(p.locator('.chip-data-painel').count(), 0)   # nada do calendário antigo embaixo do selo
        p.click('#pop-data .cal-dia[data-v="2026-11-14"]'); p.click('#pop-ok')
        p.wait_for_function("document.querySelector('#card-itens .item .item-rodape').innerText.includes('14 de nov.')")


class TestListaDoOrganizarSemBrilho(ModelosBase):
    def test_lista_de_semanas_sem_sombra_clara_no_tema_escuro(self):
        self.entrar(); p = self.page
        p.evaluate("document.documentElement.setAttribute('data-tema', 'escuro')")
        self.abrir(); p.click('#org-aba-limpar'); p.click('#org-limpar-semana')
        caixa = '#org-painel-limpar .sel-caixa:has(#limpar-semana-escolha)'
        p.click(f'{caixa} .sel-btn')
        self.assertEqual(p.eval_on_selector(f'{caixa} .sel-lista', 'e => getComputedStyle(e).boxShadow'), 'none')


class TestToqueNoCelularNaoDeixaContorno(CardBase):
    """Celular de verdade (toque, sem mouse): tocar no selo não deixa o contorno do "passar o mouse" grudado nele."""
    LARGURA = 390

    def setUp(self):
        original = type(self.browser).new_context
        self.browser.new_context = lambda **kw: original(self.browser, **kw, has_touch=True, is_mobile=True)
        try:
            super().setUp()
        finally:
            del self.browser.new_context

    def test_tocar_no_selo_concluido_nao_deixa_contorno(self):
        self.preparar_card(); p = self.page
        self.assertFalse(p.evaluate("matchMedia('(hover: hover)').matches"))
        p.tap(f'.cartao-card[data-card="{self.cid}"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        self.add_itens('Capítulo 18')
        p.tap('#card-itens .item >> nth=0 >> .item-feito')
        selo = '#card-itens .item >> nth=0 >> .item-rodape .chip-data'
        p.wait_for_selector(selo, state='visible')
        p.tap(selo); p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertEqual(p.eval_on_selector(selo, 'e => getComputedStyle(e).borderTopColor'), 'rgba(0, 0, 0, 0)')
