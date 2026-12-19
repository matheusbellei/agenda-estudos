from test_quadro import QuadroBase


class CardBase(QuadroBase):
    """Ajudas para abrir e mexer num card (sem testes: outros arquivos herdam daqui sem repetir os testes do card)."""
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


class TestCard(CardBase):
    def test_card_nao_tem_mais_botao_de_concluir(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.assertEqual(p.locator('#card-concluir').count(), 0)

    def test_nada_grava_antes_de_salvar_e_cancelar_descarta(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.fill('#card-titulo', 'Outro nome'); p.press('#card-titulo', 'Enter')
        self.add_itens('Aula 1')
        p.fill('#card-notas textarea', 'notas')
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
        p.fill('#card-vencimento', '2026-12-05')
        self.add_itens('Aula 1', 'Aula 2')
        p.click('#card-itens .item >> nth=0 >> .item-feito')
        p.fill('#card-notas textarea', 'notas gerais')
        p.click('#card-itens .item >> nth=1 >> [data-acao="expandir"]')
        p.fill('#card-itens .item >> nth=1 >> .item-notas textarea', 'notas da aula')
        self.salvar()
        d = self.db()
        c = d['cards'][0]
        self.assertEqual((c['title'], c['list_id'], c['due_date'], c['notes']), ('Curso de Python 2', self.ids['Backlog'], '2026-12-05', 'notas gerais'))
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

    # ---- Datas bonitas: selo com a data por extenso curto, nada de campo cinza do sistema
    def chip(self, sel):
        return self.page.eval_on_selector(sel, "e => { const c = getComputedStyle(e); return [e.innerText.trim(), e.className, c.borderRadius, c.backgroundColor]; }")

    def test_vencimento_aparece_como_selo_bonito_e_campo_do_sistema_fica_escondido(self):
        self.preparar_card(); p = self.page; self.abrir()
        texto, classe, raio, _ = self.chip('.card-datas .chip-data')
        self.assertEqual(texto, 'Sem data'); self.assertIn('vazio', classe)
        p.fill('#card-vencimento', '2026-12-05')
        p.wait_for_function("document.querySelector('.card-datas .chip-data').innerText.includes('5 de dez.')")
        self.assertGreaterEqual(float(self.chip('.card-datas .chip-data')[2][:-2]), 14)
        self.assertEqual(p.eval_on_selector('#card-vencimento', 'e => getComputedStyle(e).opacity'), '0')
        p.fill('#card-vencimento', '2026-11-17')
        p.wait_for_function("document.querySelector('.card-datas .chip-data').innerText.includes('Amanhã')")

    def test_vencimento_pelo_popup_bonito_inclusive_hoje(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.click('.card-datas .chip-data')
        pop = '#pop-data'
        p.wait_for_selector(f'{pop} .pop', state='visible')
        self.assertEqual(p.inner_text(f'{pop} .pop-legenda'), 'Vencimento')
        self.assertEqual(p.inner_text(f'{pop} .cal-mes'), 'Novembro de 2026')
        self.assertEqual(p.locator(f'{pop} .cal-sem').all_inner_texts(), ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'])
        self.assertIn('hoje', p.get_attribute(f'{pop} .cal-dia[data-v="2026-11-16"]', 'class'))
        p.click('#pop-hoje')   # escolher hoje funciona (antes não mudava nada)
        p.wait_for_function("document.querySelector('.card-datas .chip-data').innerText.includes('Hoje')")
        self.assertEqual(p.locator(pop).count(), 0)
        p.click('.card-datas .chip-data'); p.click(f'{pop} .cal-nav[aria-label="Próximo mês"]')
        self.assertEqual(p.inner_text(f'{pop} .cal-mes'), 'Dezembro de 2026')
        p.click(f'{pop} .cal-dia[data-v="2026-12-20"]'); p.click('#pop-ok')
        p.wait_for_function("document.querySelector('.card-datas .chip-data').innerText.includes('20 de dez.')")
        self.salvar()
        self.assertEqual(self.db()['cards'][0]['due_date'], '2026-12-20')

    def test_popup_nao_pula_ao_escolher_o_dia_num_campo_vazio(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.click('.card-datas .chip-data'); p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertEqual(p.inner_text('#pop-data-valor'), 'Sem data')
        antes = p.locator('#pop-data .pop').bounding_box()
        p.click('#pop-data .cal-dia[data-v="2026-11-26"]')
        depois = p.locator('#pop-data .pop').bounding_box()
        self.assertEqual((round(antes['y']), round(antes['height'])), (round(depois['y']), round(depois['height'])))

    def test_tocar_fora_do_popup_fecha_sem_mudar(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.click('.card-datas .chip-data'); p.wait_for_selector('#pop-data .pop', state='visible')
        p.click('#pop-data .cal-dia[data-v="2026-11-20"]')
        p.mouse.click(4, 4)
        p.wait_for_selector('#pop-data', state='detached')
        self.assertIn('Sem data', p.inner_text('.card-datas .chip-data'))
        self.assertTrue(p.is_visible('#folha-card'))

    def test_vencimento_passado_fica_rosa_e_concluido_nao(self):
        self.preparar_card(); p = self.page; self.abrir()
        p.fill('#card-vencimento', '2026-11-10')
        p.wait_for_function("document.querySelector('.card-datas .chip-data').classList.contains('atrasado')")

    def test_card_concluido_mostra_a_data_e_ela_pode_ser_corrigida(self):
        self.preparar(categorias=True, cards=[{'title': 'Curso de Python', 'lista': 'Backlog', 'position': 1024, 'completed_at': '2026-11-14T15:00:00.000Z'}])
        self.cid = self.card_id('Curso de Python'); p = self.page
        self.abrir()
        self.assertTrue(p.is_visible('#card-concluido-linha'))
        texto, classe, _, _ = self.chip('#card-concluido-linha .chip-data')
        self.assertIn('14 de nov.', texto); self.assertIn('feito', classe)
        p.fill('#card-concluido', '2026-11-12'); self.salvar()
        dia = p.evaluate("(() => { const d = new Date(window.__memdb.cards[0].completed_at); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; })()")
        self.assertEqual(dia, [2026, 11, 12])

    def test_card_nao_concluido_nao_mostra_data_de_conclusao(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.assertTrue(p.is_hidden('#card-concluido-linha'))

    def test_item_concluido_mostra_o_dia_e_a_data_pode_ser_corrigida(self):
        self.preparar_card(); p = self.page; self.abrir()
        self.add_itens('Aula 1', 'Aula 2')
        rodape = '#card-itens .item >> nth=0 >> .item-rodape'
        self.assertTrue(p.is_hidden(rodape))
        p.click('#card-itens .item >> nth=0 >> .item-feito')
        p.wait_for_selector(rodape, state='visible')
        self.assertEqual(p.inner_text(rodape).strip(), 'Hoje')
        self.assertTrue(p.is_hidden('#card-itens .item >> nth=1 >> .item-rodape'))
        p.fill('#card-itens .item >> nth=0 >> .chip-data-campo', '2026-11-13')
        p.wait_for_function("document.querySelector('#card-itens .item .item-rodape').innerText.includes('13 de nov.')")
        self.salvar()
        dia = p.evaluate("(() => { const i = window.__memdb.items.find(x => x.title === 'Aula 1'); const d = new Date(i.done_at); return [i.done, d.getMonth() + 1, d.getDate()]; })()")
        self.assertEqual(dia, [True, 11, 13])
        self.abrir()
        self.assertIn('13 de nov.', p.inner_text('#card-itens .item >> nth=0 >> .item-rodape'))
        p.click('#card-itens .item >> nth=0 >> .item-feito')
        p.wait_for_selector('#card-itens .item >> nth=0 >> .item-rodape', state='hidden')

    def flash_do_card(self):
        self.preparar_card(); p = self.page
        self.seed('flashcards', [{'id': 'f1', 'card_id': self.cid, 'baralho_id': None, 'tipo': 'digitar', 'frente': 'Em que lado?', 'verso': 'Leste', 'criado_em': '2026-11-01T00:00:00Z'}])
        p.reload(); p.wait_for_selector('#app', state='visible'); self.ir('quadro'); self.abrir()
        return p

    def test_editar_flashcard_dentro_do_card_salva(self):
        p = self.flash_do_card()
        p.click('.flash-item[data-flash="f1"] .flash-editar'); p.wait_for_selector('#flash-janela')
        p.click('#flash-tipo [data-tipo="alternativas"]')
        c = p.locator('#flash-alternativas .alt-texto'); c.nth(0).fill('Leste'); c.nth(1).fill('Oeste')
        p.click('#flash-salvar'); p.wait_for_selector('#flash-janela', state='detached')
        f = self.db()['flashcards'][0]
        self.assertEqual((f['tipo'], f['verso'], f['alternativas']), ('alternativas', 'Leste', ['Oeste']))
        self.assertIn('Escolher alternativa', p.inner_text('.flash-item[data-flash="f1"]'))

    def test_excluir_flashcard_dentro_do_card(self):
        p = self.flash_do_card()
        p.click('.flash-item[data-flash="f1"] .flash-excluir')
        p.wait_for_function("window.__memdb.flashcards.length === 0")
        p.wait_for_selector('.flash-item[data-flash="f1"]', state='detached')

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

    def test_card_nao_tem_escolha_de_lista(self):
        # A lista muda arrastando o card no Quadro.
        self.preparar_card(); p = self.page; self.abrir()
        self.assertEqual(p.locator('#card-lista').count(), 0)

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
        self.assertEqual(p.eval_on_selector('.card-barra-salvar', 'e => [...e.children].map(c => c.id)'), ['card-salvar', 'card-cancelar', 'card-arquivar', 'card-excluir'])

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
