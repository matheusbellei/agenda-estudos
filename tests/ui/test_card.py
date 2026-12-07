from test_quadro import QuadroBase


class TestCard(QuadroBase):
    def preparar_card(self, **kw):
        self.preparar(categorias=True, cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024}], **kw)
        self.cid = self.card_id('Curso de Python')

    def abrir(self):
        p = self.page
        p.click(f'.cartao-card[data-card="{self.cid}"] .cartao-titulo')
        p.wait_for_selector('#folha-card', state='visible')

    def fechar(self):
        """← com alteração pergunta e descarta (o diálogo é aceito pelo harness)."""
        self.page.click('#card-fechar')
        self.page.wait_for_selector('#folha-card', state='hidden')

    def salvar(self):
        self.page.click('#card-salvar')
        self.page.wait_for_selector('#folha-card', state='hidden')

    def add_itens(self, *titulos):
        p = self.page
        for t in titulos:
            n = p.locator('#card-itens .item').count()
            p.fill('#card-itens .grupo >> nth=0 >> .novo-item input', t)
            p.press('#card-itens .grupo >> nth=0 >> .novo-item input', 'Enter')
            p.wait_for_function(f"document.querySelectorAll('#card-itens .item').length === {n + 1}")

    def test_marcar_como_concluido_grava_so_ao_salvar_e_reabrir_limpa(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.assertIn('Marcar como concluído', p.inner_text('#card-concluir'))
        p.click('#card-concluir')
        self.assertIn('Concluído em', p.inner_text('#card-concluir'))
        self.assertIn('Reabrir', p.inner_text('#card-concluir'))
        self.assertIsNone(self.db()['cards'][0]['completed_at'])  # nada grava antes de Salvar
        self.salvar()
        self.assertTrue(self.db()['cards'][0]['completed_at'])
        self.abrir()
        p.click('#card-concluir'); self.salvar()
        self.assertIsNone(self.db()['cards'][0]['completed_at'])

    def test_nada_grava_antes_de_salvar_e_cancelar_descarta(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.fill('#card-titulo', 'Outro nome'); p.press('#card-titulo', 'Enter')
        self.add_itens('Aula 1')
        p.fill('#card-notas textarea', 'notas')
        p.click('#card-lista'); p.click(f"#card-lista-lista [data-lista=\"{self.ids['Em andamento']}\"]")
        p.fill('#card-vencimento', '2026-12-05')
        d = self.db()
        self.assertEqual((d['cards'][0]['title'], d['cards'][0]['list_id'], d['cards'][0]['notes'], len(d['items'])),
                         ('Curso de Python', self.ids['Backlog'], '', 0))
        p.click('#card-cancelar')
        p.wait_for_selector('#folha-card', state='hidden')
        d = self.db()
        self.assertEqual((d['cards'][0]['title'], d['cards'][0]['list_id'], d['cards'][0].get('due_date'), len(d['items'])),
                         ('Curso de Python', self.ids['Backlog'], None, 0))
        self.abrir()
        self.assertEqual(p.input_value('#card-titulo'), 'Curso de Python')
        self.assertEqual(p.locator('#card-itens .item').count(), 0)

    def test_salvar_grava_tudo_de_uma_vez(self):
        self.preparar_card(); p = self.page; self.abrir()
        cat = next(x['id'] for x in self.db()['categories'] if x['name'] == 'Programação')
        p.fill('#card-titulo', 'Curso de Python 2'); p.press('#card-titulo', 'Enter')
        p.click('#card-tag'); p.click(f'#card-tag-lista [data-cat="{cat}"]')
        p.click('#card-lista'); p.click(f"#card-lista-lista [data-lista=\"{self.ids['Em andamento']}\"]")
        p.fill('#card-vencimento', '2026-12-05')
        self.add_itens('Aula 1', 'Aula 2')
        p.click('#card-itens .item >> nth=0 >> .item-feito')
        p.fill('#card-notas textarea', 'notas gerais')
        p.click('#card-itens .item >> nth=1 >> [data-acao="expandir"]')
        p.fill('#card-itens .item >> nth=1 >> .item-notas textarea', 'notas da aula')
        self.salvar()
        d = self.db()
        c = d['cards'][0]
        self.assertEqual((c['title'], c['list_id'], c['due_date'], c['notes']), ('Curso de Python 2', self.ids['Em andamento'], '2026-12-05', 'notas gerais'))
        self.assertEqual(len(d['card_categories']), 1)
        itens = {i['title']: i for i in d['items']}
        self.assertTrue(itens['Aula 1']['done']); self.assertTrue(itens['Aula 1']['done_at'])
        self.assertEqual(itens['Aula 2']['notes'], 'notas da aula')
        self.abrir()
        self.assertEqual(p.input_value('#card-vencimento'), '2026-12-05')
        self.assertIn('Programação', p.inner_text('#card-tag'))
        self.assertEqual(p.locator('#card-itens .item').count(), 2)

    def test_vencimento_aparece_no_quadro_e_limpar_tira(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.fill('#card-vencimento', '2026-12-05'); self.salvar()
        self.assertEqual(p.inner_text(f'.cartao-card[data-card="{self.cid}"] .quadro-vence'), '05/12')
        self.abrir()
        p.click('#card-vencimento-limpar'); self.salvar()
        self.assertIsNone(self.db()['cards'][0]['due_date'])
        self.assertEqual(p.locator('.quadro-vence').count(), 0)

    def test_item_com_anotacao_tem_a_seta_marcada(self):
        self.preparar_card()
        self.seed('items', [{'card_id': self.cid, 'title': 'Com nota', 'position': 1, 'notes': 'algo'},
                            {'card_id': self.cid, 'title': 'Sem nota', 'position': 2}])
        p = self.page; p.reload(); p.wait_for_selector('#app', state='visible'); self.ir('quadro'); self.abrir()
        self.assertEqual(p.locator('#card-itens .item >> nth=0 >> .tem-notas').count(), 1)
        self.assertEqual(p.locator('#card-itens .item >> nth=1 >> .tem-notas').count(), 0)

    def test_falha_ao_salvar_mantem_o_card_aberto_e_tenta_de_novo(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1')
        p.evaluate("window.__memFalhar = 'insert'")
        p.click('#card-salvar')
        p.wait_for_selector('#card-erro:has-text("Sem conexão")')
        self.assertTrue(p.is_visible('#folha-card'))
        self.assertEqual(len(self.db()['items']), 0)
        p.evaluate("window.__memFalhar = null")
        self.salvar()
        self.assertEqual([i['title'] for i in self.db()['items']], ['Aula 1'])

    def test_criar_card_pelo_mais_da_coluna_e_editar_titulo_e_categorias(self):
        self.preparar(categorias=True)
        p = self.page
        p.click(f'.coluna[data-lista="{self.ids["Backlog"]}"] .coluna-add')
        p.fill(f'.coluna[data-lista="{self.ids["Backlog"]}"] .coluna-novo-card input', 'Estudar CSS')
        p.press(f'.coluna[data-lista="{self.ids["Backlog"]}"] .coluna-novo-card input', 'Enter')
        p.wait_for_selector('.cartao-card')
        c = self.db()['cards'][0]
        self.assertEqual((c['title'], c['list_id']), ('Estudar CSS', self.ids['Backlog']))
        self.cid = c['id']
        self.abrir()
        p.fill('#card-titulo', 'Estudar CSS Grid'); p.press('#card-titulo', 'Enter')
        cat = next(x['id'] for x in self.db()['categories'] if x['name'] == 'Programação')
        p.click('#card-tag'); p.click(f'#card-tag-lista [data-cat="{cat}"]')
        self.salvar()
        self.assertEqual(len(self.db()['card_categories']), 1)
        self.abrir()
        self.assertEqual(p.input_value('#card-titulo'), 'Estudar CSS Grid')
        self.assertIn('Programação', p.inner_text('#card-tag'))
        p.click('#card-tag'); p.click('#card-tag-lista [data-cat=""]')
        self.salvar()
        self.assertEqual(len(self.db()['card_categories']), 0)

    def test_trocar_lista_no_card(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.click('#card-lista'); p.click(f"#card-lista-lista [data-lista=\"{self.ids['Em andamento']}\"]")
        self.salvar()
        self.assertEqual(self.db()['cards'][0]['list_id'], self.ids['Em andamento'])

    def test_itens_progresso_e_done_at(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1', 'Aula 2', 'Aula 3')
        self.assertEqual(p.inner_text('#card-progresso'), '0 de 3')
        p.click('#card-itens .item >> nth=0 >> .item-feito')
        self.assertEqual(p.inner_text('#card-progresso'), '1 de 3')
        self.salvar()
        feito = next(i for i in self.db()['items'] if i['done'])
        self.assertEqual(feito['title'], 'Aula 1'); self.assertTrue(feito['done_at'])
        self.abrir()
        p.click('#card-itens .item >> nth=0 >> .item-feito'); self.salvar()
        self.assertTrue(all(not i['done'] and i['done_at'] is None for i in self.db()['items']))
        self.abrir()
        titulos = p.eval_on_selector_all('#card-itens .item-titulo', 'els => els.map(e => e.value)')
        self.assertEqual(titulos, ['Aula 1', 'Aula 2', 'Aula 3'])

    def test_reordenar_renomear_e_excluir_item(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('A', 'B', 'C'); self.salvar(); self.abrir()
        p.click('#card-itens .item >> nth=2 >> [data-acao="subir"]')
        p.wait_for_function("document.querySelectorAll('#card-itens .item-titulo')[1].value === 'C'")
        p.fill('#card-itens .item >> nth=0 >> .item-titulo', 'A2'); p.press('#card-itens .item >> nth=0 >> .item-titulo', 'Enter')
        p.click('#card-itens .item >> nth=1 >> [data-acao="excluir"]')
        p.wait_for_function("document.querySelectorAll('#card-itens .item').length === 2")
        self.assertEqual(len(self.db()['items']), 3)  # nada gravado ainda
        self.salvar()
        self.assertEqual(sorted(i['title'] for i in self.db()['items']), ['A2', 'B'])
        pos = {i['title']: i['position'] for i in self.db()['items']}
        self.assertLess(pos['A2'], pos['B'])

    def test_novo_grupo(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Primeiro')
        p.click('#card-novo-grupo')
        p.fill('#novo-grupo-nome', 'Revisão final'); p.fill('#novo-grupo-item', 'Ler capítulo')
        p.click('#novo-grupo-criar')
        p.wait_for_function("document.querySelectorAll('#card-itens .item').length === 2")
        self.assertEqual(p.locator('#card-itens .grupo').count(), 2)
        self.assertIn('Revisão final', p.inner_text('#card-itens'))
        self.salvar()
        grupos = {i['title']: i['group_name'] for i in self.db()['items']}
        self.assertEqual(grupos, {'Primeiro': '', 'Ler capítulo': 'Revisão final'})

    def test_anotacoes_gerais_e_do_item_persistem_cada_uma_no_seu_lugar(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1')
        p.fill('#card-notas textarea', 'notas gerais')
        p.click('#card-itens .item >> nth=0 >> [data-acao="expandir"]')
        p.fill('#card-itens .item >> nth=0 >> .item-notas textarea', 'notas da aula')
        self.salvar()
        d = self.db()
        self.assertEqual(d['cards'][0]['notes'], 'notas gerais')
        self.assertEqual(d['items'][0]['notes'], 'notas da aula')
        self.abrir()
        self.assertEqual(p.input_value('#card-notas textarea'), 'notas gerais')
        p.click('#card-itens .item >> nth=0 >> [data-acao="expandir"]')
        self.assertEqual(p.input_value('#card-itens .item >> nth=0 >> .item-notas textarea'), 'notas da aula')

    def test_nota_do_item_nao_se_perde_ao_abrir_outro_item(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('A', 'B')
        p.click('#card-itens .item >> nth=0 >> [data-acao="expandir"]')
        p.fill('#card-itens .item >> nth=0 >> .item-notas textarea', 'nota de A')
        p.click('#card-itens .item >> nth=1 >> [data-acao="expandir"]')
        self.assertEqual(p.locator('#card-itens .item >> nth=0 >> .tem-notas').count(), 1)
        self.salvar()
        self.assertEqual({i['title']: i['notes'] for i in self.db()['items']}, {'A': 'nota de A', 'B': ''})

    def test_digitar_nao_perde_o_foco(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1')
        p.click('#card-itens .item >> nth=0 >> [data-acao="expandir"]')
        p.click('#card-itens .item >> nth=0 >> .item-notas textarea')
        p.keyboard.type('abc def')
        p.keyboard.type(' ghi')
        self.assertEqual(p.input_value('#card-itens .item >> nth=0 >> .item-notas textarea'), 'abc def ghi')
        # abrir e fechar sem escrever não grava nada
        self.fechar()
        p.evaluate("window.__memdb.cards[0].notes = 'externo'")
        self.abrir(); self.fechar()
        self.assertEqual(self.db()['cards'][0]['notes'], 'externo')

    def test_card_fixo_volta_ao_quadro(self):
        self.preparar(cards=[{'title': 'Curso de Python', 'is_fixed': True, 'fixed_days': [1], 'list_id': None, 'position': 1024}])
        self.cid = self.card_id('Curso de Python'); p = self.page
        self.ir('quadro')
        p.evaluate(f"import('/js/telas/card.js').then(m => m.abrirCard('{self.cid}'))")
        p.wait_for_selector('#folha-card', state='visible')
        p.select_option('#card-voltar-lista', self.ids['Em andamento'])
        p.click('#card-voltar')
        self.salvar()
        c = self.db()['cards'][0]
        self.assertEqual((c['is_fixed'], c['list_id'], c['fixed_days']), (False, self.ids['Em andamento'], []))

    def test_card_comum_nao_tem_secao_na_agenda(self):
        self.preparar_card(); self.abrir()
        self.assertEqual(self.page.locator('#card-sessao, #card-fixa, #card-revisoes').count(), 0)

    def test_excluir_card_preserva_bloco_passado_e_apaga_o_futuro(self):
        self.preparar_card(); p = self.page
        self.seed('blocks', [
            {'date': '2026-11-10', 'start_min': 600, 'end_min': 660, 'kind': 'study', 'title': 'Curso de Python', 'card_id': self.cid, 'status': 'done'},
            {'date': '2026-11-20', 'start_min': 600, 'end_min': 660, 'kind': 'study', 'title': 'Curso de Python', 'card_id': self.cid, 'status': 'planned'}])
        p.reload(); p.wait_for_selector('#app', state='visible'); self.ir('quadro')
        self.abrir()
        p.click('#card-excluir')
        p.wait_for_selector('#folha-card', state='hidden')
        p.wait_for_function("window.__memdb.cards.length === 0")
        blocos = self.db()['blocks']
        self.assertEqual([(b['date'], b['card_id'], b['title']) for b in blocos], [('2026-11-10', None, 'Curso de Python')])
        self.assertEqual(p.locator('.cartao-card').count(), 0)

    def test_arquivar_pelo_card_fecha_e_tira_do_quadro(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.click('#card-arquivar')
        p.wait_for_selector('#folha-card', state='hidden')
        self.assertTrue(self.db()['cards'][0]['archived'])
        self.assertEqual(p.locator('.cartao-card').count(), 0)

    def test_abrir_card_com_item_expandido(self):
        self.preparar_card()
        self.seed('items', [{'card_id': self.cid, 'title': f'Aula {n}', 'position': n, 'notes': f'nota {n}'} for n in range(1, 31)])
        p = self.page
        p.reload(); p.wait_for_selector('#app', state='visible')
        alvo = self.db()['items'][24]['id']
        p.evaluate(f"import('/js/telas/card.js').then(m => m.abrirCard('{self.cid}', {{ itemId: '{alvo}' }}))")
        p.wait_for_selector('#folha-card', state='visible')
        r = p.evaluate(f"""() => {{ const el = document.querySelector('.item[data-item="{alvo}"]');
          const f = document.querySelector('#folha-card').getBoundingClientRect(); const b = el.getBoundingClientRect();
          return {{ aberto: el.classList.contains('aberto'), nota: el.querySelector('.item-notas textarea').value,
                    visivel: b.top >= f.top && b.bottom <= f.bottom + 1 }}; }}""")
        self.assertTrue(r['aberto']); self.assertEqual(r['nota'], 'nota 25'); self.assertTrue(r['visivel'])
        self.assertEqual(p.locator('.item.aberto').count(), 1)

    def test_texto_digitado_nao_vira_html(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.fill('#card-titulo', '<img src=x onerror=window.__x=1>'); p.press('#card-titulo', 'Enter')
        self.add_itens('<i>item</i>')
        self.assertEqual(p.locator('#folha-card i:not(.ti)').count(), 0)  # os ícones do app são <i class="ti">
        self.assertEqual(p.evaluate('window.__x'), None)

    def test_esc_pergunta_e_fecha_com_titulo_em_edicao(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1')
        p.fill('#card-titulo', 'Curso de Python 3')
        p.keyboard.press('Escape')  # confirma o título, não fecha
        self.assertTrue(p.is_visible('#folha-card'))
        self.assertEqual(p.input_value('#card-titulo'), 'Curso de Python 3')
        p.fill('#card-itens .item >> nth=0 >> .item-titulo', 'Aula 1 revisada')
        p.keyboard.press('Escape')
        self.assertTrue(p.is_visible('#folha-card'))
        p.click('#card-salvar')
        p.wait_for_selector('#folha-card', state='hidden')
        self.assertEqual((self.db()['cards'][0]['title'], self.db()['items'][0]['title']), ('Curso de Python 3', 'Aula 1 revisada'))


class TestCardSuspenso(QuadroBase):
    preparar_card = TestCard.preparar_card
    abrir = TestCard.abrir
    add_itens = TestCard.add_itens

    def test_no_computador_o_card_e_uma_janela_com_fundo_e_fecha_pelo_fundo(self):
        self.preparar_card(); p = self.page; self.abrir()
        caixa = p.eval_on_selector('#folha-card', 'e => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.left]; }')
        self.assertLessEqual(caixa[0], 800)
        self.assertLess(caixa[1], p.viewport_size['height'])
        self.assertGreater(caixa[2], 100)
        self.assertTrue(p.is_visible('#card-fundo'))
        p.click('#card-fundo', position={'x': 5, 'y': 5})
        p.wait_for_selector('#folha-card', state='hidden')
        self.assertFalse(p.is_visible('#card-fundo'))

    def test_salvar_cancelar_e_excluir_juntos_no_fim_e_sem_barra_fixa(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.assertEqual(p.locator('.card-barra-salvar').count(), 1)
        self.assertEqual(p.eval_on_selector('.card-barra-salvar', 'e => getComputedStyle(e).position'), 'static')
        self.assertEqual(p.eval_on_selector('.card-barra-salvar', 'e => [...e.children].map(c => c.id)'), ['card-salvar', 'card-cancelar', 'card-excluir'])
        self.assertEqual(p.locator('#card-arquivar').count(), 1)
        self.assertEqual(p.locator('.card-barra-salvar #card-arquivar').count(), 0)

    def test_item_com_anotacao_tem_sinal_visivel_sem_abrir(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1', 'Aula 2')
        self.assertEqual(p.locator('#card-itens .item-sinal-nota:not([hidden])').count(), 0)
        p.click('#card-itens .item >> nth=0 >> .item-acao[data-acao="expandir"]')
        p.fill('#card-itens .item >> nth=0 >> .item-notas textarea', 'texto da anotação')
        p.click('#card-itens .item >> nth=0 >> .item-acao[data-acao="expandir"]')  # fecha
        self.assertEqual(p.locator('#card-itens .item-sinal-nota:not([hidden])').count(), 1)
        self.assertEqual(p.locator('#card-itens .item >> nth=0 >> .item-sinal-nota:not([hidden])').count(), 1)
        self.assertEqual(p.locator('#card-itens .item >> nth=1 >> .item-sinal-nota:not([hidden])').count(), 0)
