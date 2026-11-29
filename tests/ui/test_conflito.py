"""Anotação alterada em outro aparelho (conferida ao salvar) e recarga ao voltar para a página."""
from test_quadro import QuadroBase

MSG = 'Esta anotação foi alterada em outro aparelho.'


class TestConflito(QuadroBase):
    def preparar_card(self, notas='base'):
        self.preparar(cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024, 'notes': notas}])
        self.cid = self.card_id('Curso de Python')

    def abrir(self):
        self.page.click(f'.cartao-card[data-card="{self.cid}"] .cartao-titulo')
        self.page.wait_for_selector('#folha-card', state='visible')

    def outro_aparelho(self, texto, tabela='cards', id=None):
        self.page.evaluate('([t, id, x]) => { window.__memdb[t].find((l) => l.id === id).notes = x; }', [tabela, id or self.cid, texto])

    def notas_db(self):
        return [c for c in self.db()['cards'] if c['id'] == self.cid][0]['notes']

    def test_salvar_nao_sobrescreve_e_avisa(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.outro_aparelho('do celular')
        p.fill('#card-notas textarea', 'base + do PC')
        p.click('#card-salvar')
        p.wait_for_selector(f'#card-erro:has-text("{MSG}")')
        self.assertTrue(p.is_visible('#folha-card'))
        self.assertEqual(self.notas_db(), 'do celular')
        # cancelar descarta o texto do PC e não mexe no do celular
        p.click('#card-cancelar'); p.wait_for_selector('#folha-card', state='hidden')
        self.assertEqual(self.notas_db(), 'do celular')

    def test_sem_mudanca_em_outro_aparelho_salva_normalmente(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.fill('#card-notas textarea', 'base + PC')
        p.click('#card-salvar'); p.wait_for_selector('#folha-card', state='hidden')
        self.assertEqual(self.notas_db(), 'base + PC')

    def test_anotacao_de_item_tambem_nao_e_sobrescrita(self):
        self.preparar_card()
        self.seed('items', [{'card_id': self.cid, 'title': 'Aula 1', 'position': 1, 'notes': 'item base'}])
        p = self.page; p.reload(); p.wait_for_selector('#app', state='visible'); self.ir('quadro'); self.abrir()
        item = self.db()['items'][0]['id']
        p.click('#card-itens .item >> nth=0 >> [data-acao="expandir"]')
        self.outro_aparelho('item do celular', 'items', item)
        p.fill('#card-itens .item >> nth=0 >> .item-notas textarea', 'item base + PC')
        p.click('#card-salvar')
        p.wait_for_selector(f'#card-erro:has-text("{MSG}")')
        self.assertEqual(self.db()['items'][0]['notes'], 'item do celular')


class TestRecargaAoVoltar(QuadroBase):
    def voltar(self):
        self.page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")

    def test_recarrega_ao_ficar_visivel(self):
        self.preparar(cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024}]); p = self.page
        lista = self.db()['lists'][0]['id']
        p.evaluate(f"window.__memdb.cards.push({{ id: 'outro1', owner_id: 'u1', title: 'Criado no celular', list_id: '{lista}', position: 9999, notes: '', archived: false, is_fixed: false, fixed_days: [], created_at: '2026-11-16T10:00:00Z', completed_at: null, trello_id: null }})")
        self.voltar()
        p.wait_for_selector('.cartao-card[data-card="outro1"]')

    def test_recarrega_ao_receber_foco(self):
        self.preparar(cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024}]); p = self.page
        cid = self.card_id('Curso de Python')
        p.evaluate(f"window.__memdb.cards.find(c => c.id === '{cid}').title = 'Renomeado no celular'")
        p.evaluate("window.dispatchEvent(new Event('focus'))")
        p.wait_for_selector(f'.cartao-card[data-card="{cid}"]:has-text("Renomeado no celular")')

    def test_nao_recarrega_com_alteracao_nao_salva(self):
        self.preparar(cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024, 'notes': 'base'}]); p = self.page
        cid = self.card_id('Curso de Python')
        p.click(f'.cartao-card[data-card="{cid}"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        p.fill('#card-notas textarea', 'digitando')
        p.evaluate(f"window.__memdb.cards.find(c => c.id === '{cid}').title = 'Renomeado no celular'")
        self.voltar(); p.wait_for_timeout(300)
        self.assertEqual(p.input_value('#card-titulo'), 'Curso de Python')
        self.assertEqual(p.input_value('#card-notas textarea'), 'digitando')

    def test_recarga_nao_troca_o_texto_do_editor_aberto(self):
        # O editor aberto guarda o texto até salvar ou cancelar; a mudança alheia vira conflito ao salvar.
        self.preparar(cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024, 'notes': 'base'}]); p = self.page
        cid = self.card_id('Curso de Python')
        p.click(f'.cartao-card[data-card="{cid}"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        p.evaluate(f"window.__memdb.cards.find(c => c.id === '{cid}').notes = 'do celular'")
        self.voltar(); p.wait_for_timeout(300)
        self.assertEqual(p.input_value('#card-notas textarea'), 'base')
        p.fill('#card-notas textarea', 'base + PC')
        p.click('#card-salvar')
        p.wait_for_selector('#card-erro:has-text("outro aparelho")')


class TestRecargaDuranteGravacao(QuadroBase):
    def test_card_criado_durante_a_recarga_nao_some(self):
        self.preparar(); p = self.page
        lista = self.ids['Backlog']
        p.evaluate("window.__memAtraso = { list: 800 }")
        p.evaluate("window.dispatchEvent(new Event('focus'))")
        p.click(f'.coluna[data-lista="{lista}"] .coluna-add')
        p.fill(f'.coluna[data-lista="{lista}"] .coluna-novo-card input', 'Leitura do capítulo')
        p.press(f'.coluna[data-lista="{lista}"] .coluna-novo-card input', 'Enter')
        p.wait_for_selector('.cartao-card:has-text("Leitura do capítulo")')
        p.wait_for_timeout(2000)
        p.evaluate("window.__memAtraso = null")
        self.assertEqual(p.locator('.cartao-card:has-text("Leitura do capítulo")').count(), 1)
