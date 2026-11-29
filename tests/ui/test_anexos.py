"""Gravação das anotações com rascunho local e anexos do card (modo simples do editor)."""
import json
from test_quadro import QuadroBase

FALHAR_UPDATE = "window.__memFalhar = 'update';"


class TestAnexos(QuadroBase):
    def preparar_card(self, anexos=None):
        self.preparar(cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024}])
        self.cid = self.card_id('Curso de Python')
        if anexos:
            self.seed('attachments', [{'card_id': self.cid, **a} for a in anexos])
            self.page.reload(); self.page.wait_for_selector('#app', state='visible'); self.ir('quadro')
        self.page.click(f'.cartao-card[data-card="{self.cid}"] .cartao-titulo')
        self.page.wait_for_selector('#folha-card', state='visible')

    def arquivo(self, nome, tamanho):
        return {'name': nome, 'mimeType': 'application/pdf', 'buffer': b'x' * tamanho}

    def test_link_so_http_ou_https(self):
        self.preparar_card(); p = self.page
        p.click('#anexo-link-abrir')
        p.fill('#anexo-link-nome', 'Ruim'); p.fill('#anexo-link-url', 'javascript:alert(1)')
        p.click('#anexo-link-salvar')
        p.wait_for_selector('#card-erro:has-text("http")')
        self.assertEqual(self.db()['attachments'], [])
        p.fill('#anexo-link-nome', 'Exemplo'); p.fill('#anexo-link-url', 'https://exemplo.com')
        p.click('#anexo-link-salvar')
        p.wait_for_selector('#card-anexos .anexo')
        self.assertEqual(self.db()['attachments'], [])  # só grava ao salvar o card
        p.click('#card-salvar'); p.wait_for_selector('#folha-card', state='hidden')
        a = self.db()['attachments'][0]
        self.assertEqual((a['kind'], a['name'], a['url'], a['card_id']), ('link', 'Exemplo', 'https://exemplo.com', self.cid))
        self.page.click(f'.cartao-card[data-card="{self.cid}"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        self.assertIn('Exemplo', p.inner_text('#card-anexos'))
        self.assertEqual(p.get_attribute('#card-anexos .anexo a', 'href'), 'https://exemplo.com')

    def test_card_nao_oferece_anexar_arquivo(self):
        self.preparar_card()
        self.assertEqual(self.page.locator('#anexo-arquivo, #anexo-arquivo-abrir').count(), 0)
        self.assertEqual(self.page.locator('#anexo-link-abrir').count(), 1)

    def test_excluir_anexo_apaga_linha_e_arquivo(self):
        caminho = 'u1/x/a.pdf'
        self.preparar_card(anexos=[{'kind': 'file', 'name': 'a.pdf', 'path': caminho}]); p = self.page
        p.evaluate("(c) => { window.__memArquivos[c] = 'x'; }", caminho)
        p.click('#card-anexos .anexo [data-acao="excluir"]')
        self.assertEqual(p.locator('#card-anexos .anexo').count(), 0)
        self.assertEqual(len(self.db()['attachments']), 1)  # ainda não foi salvo
        p.click('#card-salvar'); p.wait_for_selector('#folha-card', state='hidden')
        p.wait_for_function('window.__memdb.attachments.length === 0')
        p.wait_for_function(f"!('{caminho}' in window.__memArquivos)")

    def test_cancelar_nao_apaga_o_anexo(self):
        caminho = 'u1/x/b.pdf'
        self.preparar_card(anexos=[{'kind': 'file', 'name': 'b.pdf', 'path': caminho}]); p = self.page
        p.evaluate("(c) => { window.__memArquivos[c] = 'x'; }", caminho)
        p.click('#card-anexos .anexo [data-acao="excluir"]')
        p.click('#card-cancelar'); p.wait_for_selector('#folha-card', state='hidden')
        self.assertEqual(len(self.db()['attachments']), 1)
        self.assertTrue(p.evaluate(f"'{caminho}' in window.__memArquivos"))

    def test_pendente_do_trello_e_substituido(self):
        self.preparar_card(anexos=[{'kind': 'pending', 'name': 'slide.pdf', 'trello_id': 't1'}]); p = self.page
        self.assertIn('Arquivo do Trello: anexe de novo', p.inner_text('#card-anexos'))
        p.set_input_files('#card-anexos .anexo input[type="file"]', self.arquivo('slide.pdf', 2048))
        p.wait_for_function("!document.querySelector('#card-anexos').innerText.includes('anexe de novo')")
        self.assertEqual(self.db()['attachments'][0]['kind'], 'pending')  # o arquivo só sobe ao salvar
        self.assertEqual(p.evaluate('Object.keys(window.__memArquivos).length'), 0)
        p.click('#card-salvar'); p.wait_for_selector('#folha-card', state='hidden')
        a = self.db()['attachments'][0]
        self.assertEqual(a['kind'], 'file')
        self.assertTrue(a['path'].startswith('u1/'))
        self.assertEqual(len(self.db()['attachments']), 1)
        self.assertEqual(p.evaluate('Object.keys(window.__memArquivos).length'), 1)
