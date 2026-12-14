from harness import UITest

SEG, TER, QUA, QUI, SEX = '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'


class CalendarioBase(UITest):

    def preparar(self, **seeds):
        """Login, semeia (tabela=linhas) e recarrega para o estado ler tudo.
        As contas de posição destes testes usam o dia das 6h às 22h (o padrão do app agora é o dia inteiro)."""
        self.login()
        dia = {'day_start_min': 360, 'day_end_min': 1320}
        seeds['settings'] = [{**dia, **l} for l in seeds.get('settings', [{}])]
        for tabela, linhas in seeds.items():
            self.seed(tabela, linhas)
        self.page.reload()
        self.page.wait_for_selector('#tela-semana', state='visible')

    def bloco(self, **kw):
        return {'kind': 'commitment', 'title': 'Aula', **kw}

    def folha_aberta(self):
        self.page.wait_for_selector('#folha-bloco:not([hidden])')

    def ids_na_coluna(self, dia):
        return set(self.page.eval_on_selector_all(
            f'.dia[data-data="{dia}"] .bloco', 'els => els.map(e => e.dataset.bloco)'))

    def criar_repetido(self):
        """Compromisso segunda, quarta e sexta, 09:00-12:00, a partir de 16/11."""
        p = self.page
        p.click(f'.dia[data-data="{SEG}"] .faixa[data-inicio="480"]')
        self.folha_aberta()
        p.fill('#bloco-titulo', 'Trabalho')
        p.fill('#bloco-inicio', '09:00'); p.fill('#bloco-fim', '12:00')
        p.check('#bloco-repetir')
        p.click('.dia-rep[data-dia="3"]'); p.click('.dia-rep[data-dia="5"]')
        p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.commitments.length === 1")


class TestSemana(CalendarioBase):
    def test_semana_vazia(self):
        self.login(); p = self.page
        self.assertEqual(p.eval_on_selector_all('#tela-semana .dia', 'els => els.map(e => e.dataset.data)'),
                         ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'])
        self.assertEqual(p.inner_text('#sem-titulo'), '16 a 22 de novembro')
        for dia in ('2026-11-16', '2026-11-22'):
            self.assertEqual(p.locator(f'.dia[data-data="{dia}"] .faixa').count(), 9)  # das 06:00 à meia-noite, em faixas de 2h
            self.assertEqual(p.locator(f'.dia[data-data="{dia}"] .faixa .livre').count(), 9)
        # A madrugada (00:00–06:00) fica numa faixa só, recolhida; ao abrir aparecem as 3 faixas dela.
        self.assertEqual(p.get_attribute('#sem-madrugada', 'aria-expanded'), 'false')
        self.assertIn('Madrugada', p.inner_text('#sem-madrugada'))
        p.click('#sem-madrugada')
        self.assertEqual(p.locator('.dia[data-data="2026-11-16"] .faixa').count(), 12)
        p.click('#sem-madrugada')
        self.assertEqual(p.locator('.dia[data-data="2026-11-16"] .faixa').count(), 9)

    def test_madrugada_abre_sozinha_quando_ha_bloco_nela(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=300, end_min=360, title='Cedo')]); p = self.page
        self.assertEqual(p.get_attribute('#sem-madrugada', 'aria-expanded'), 'true')
        self.assertTrue(p.is_disabled('#sem-madrugada'))
        # O dia de teste vai das 06:00 às 22:00; o bloco das 05:00 alarga a grade para começar às 05:00.
        self.assertEqual(p.locator(f'.dia[data-data="{TER}"] .faixa').count(), 9)
        self.assertEqual(p.locator(f'.dia[data-data="{TER}"] .faixa[data-inicio="300"]').count(), 1)

    def test_navegar_entre_semanas(self):
        self.login(); p = self.page
        p.click('#sem-prox')
        self.assertEqual(p.inner_text('#sem-titulo'), '23 a 29 de novembro')
        self.assertEqual(p.locator('.dia').first.get_attribute('data-data'), '2026-11-23')
        p.click('#sem-ant'); p.click('#sem-ant')
        self.assertEqual(p.inner_text('#sem-titulo'), '9 a 15 de novembro')
        p.click('#sem-hoje')
        self.assertEqual(p.inner_text('#sem-titulo'), '16 a 22 de novembro')

    def test_semana_entre_dois_meses(self):
        self.login(); p = self.page
        p.click('#sem-prox'); p.click('#sem-prox')
        self.assertEqual(p.inner_text('#sem-titulo'), '30 de novembro a 6 de dezembro')

    def test_tocar_na_faixa_cria_compromisso(self):
        self.login(); p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]')
        self.folha_aberta()
        self.assertEqual(p.input_value('#bloco-data'), TER)
        self.assertEqual(p.input_value('#bloco-inicio'), '08:00')
        self.assertEqual(p.input_value('#bloco-fim'), '10:00')
        p.fill('#bloco-titulo', 'Trabalho')
        p.click('#bloco-salvar')
        p.wait_for_selector(f'.dia[data-data="{TER}"] .bloco:has-text("Trabalho")')
        self.assertEqual(p.locator('#folha-bloco:not([hidden])').count(), 0)
        blocos = self.db()['blocks']
        self.assertEqual([(b['kind'], b['title'], b['date'], b['start_min'], b['end_min']) for b in blocos],
                         [('commitment', 'Trabalho', TER, 480, 600)])

    def test_titulo_com_html_aparece_como_texto(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=480, end_min=540, title='<b>x</b>')])
        self.assertEqual(self.page.inner_text(f'.dia[data-data="{TER}"] .bloco .bloco-titulo'), '<b>x</b>')

    def test_so_vao_de_20_min_ou_mais_mostra_livre(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=480, end_min=585)])  # sobram 15 min na faixa
        faixa = f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]'
        self.assertEqual(self.page.locator(f'{faixa} .livre').count(), 0)
        self.assertEqual(self.page.locator(f'.dia[data-data="{TER}"] .bloco').count(), 1)
        self.assertEqual(self.page.locator(f'.dia[data-data="{TER}"] .faixa[data-inicio="600"] .livre').count(), 1)

    def test_vao_de_30_min_mostra_livre(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=480, end_min=570)])  # sobram 30 min
        self.assertEqual(self.page.locator(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"] .livre').count(), 1)

    def test_bloco_de_varias_faixas_e_uma_peca_sem_livre_por_baixo(self):
        self.preparar(commitments=[{'title': 'Trabalho', 'days': [1], 'start_min': 540, 'end_min': 720, 'valid_from': SEG}])
        p = self.page
        self.assertEqual(p.locator(f'.dia[data-data="{SEG}"] .bloco').count(), 1)
        bloco = p.locator(f'.dia[data-data="{SEG}"] .bloco').bounding_box()
        f480 = p.locator(f'.dia[data-data="{SEG}"] .faixa[data-inicio="480"]').bounding_box()
        f600 = p.locator(f'.dia[data-data="{SEG}"] .faixa[data-inicio="600"]').bounding_box()
        # começa no meio da faixa das 8h e termina no fim da das 10h
        self.assertAlmostEqual(bloco['y'], f480['y'] + f480['height'] / 2, delta=5)  # cartão recuado 4px
        self.assertAlmostEqual(bloco['y'] + bloco['height'], f600['y'] + f600['height'], delta=5)
        self.assertEqual(p.locator(f'.dia[data-data="{SEG}"] .faixa[data-inicio="600"] .livre').count(), 0)
        livre = p.locator(f'.dia[data-data="{SEG}"] .faixa[data-inicio="480"] .livre').bounding_box()
        self.assertLessEqual(livre['y'] + livre['height'], bloco['y'] + 0.5)
        # tocar na cabeça da peça abre a folha; tocar no livre cria ali
        p.locator(f'.dia[data-data="{SEG}"] .bloco .bloco-cabeca').click()
        self.folha_aberta()
        self.assertEqual(p.input_value('#bloco-titulo'), 'Trabalho')
        p.click('#bloco-cancelar')
        p.click(f'.dia[data-data="{SEG}"] .faixa[data-inicio="480"] .livre')
        self.folha_aberta()
        self.assertEqual((p.input_value('#bloco-inicio'), p.input_value('#bloco-fim')), ('08:00', '09:00'))

    def test_bloco_de_varias_faixas_tambem_a_1280(self):
        self.page.set_viewport_size({'width': 1280, 'height': 800})
        self.preparar(commitments=[{'title': 'Trabalho', 'days': [7], 'start_min': 540, 'end_min': 720, 'valid_from': SEG}])
        dom = self.page.locator('.dia[data-data="2026-11-22"] .bloco').bounding_box()
        rolagem = self.page.locator('.semana-rolagem').bounding_box()
        self.assertEqual(self.page.locator('.dia .bloco').count(), 1)
        self.assertLessEqual(dom['x'] + dom['width'], rolagem['x'] + rolagem['width'])

    def test_blocos_empilham_na_mesma_faixa(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='Aaa'),
                              self.bloco(date=SEG, start_min=480, end_min=540, title='Bbb')])
        caixas = [self.page.locator(f'.dia[data-data="{SEG}"] .bloco').nth(i).bounding_box() for i in range(2)]
        self.assertEqual(len(caixas), 2)
        # lado a lado: mesma altura e topo, sem se cobrirem
        self.assertEqual(round(caixas[0]['y']), round(caixas[1]['y']))
        esq, dir_ = sorted(caixas, key=lambda c: c['x'])
        self.assertLessEqual(esq['x'] + esq['width'], dir_['x'] + 0.5)

    def test_compromisso_repetido(self):
        self.login(); p = self.page
        self.criar_repetido()
        for dia in (SEG, QUA, SEX):
            self.assertEqual(len(self.ids_na_coluna(dia)), 1, dia)
        self.assertEqual(len(self.ids_na_coluna(TER)), 0)
        self.assertEqual(len(self.db()['commitments']), 1)
        regra = self.db()['commitments'][0]
        self.assertEqual((regra['title'], regra['days'], regra['start_min'], regra['end_min'], regra['valid_from'], regra['valid_to']),
                         ('Trabalho', [1, 3, 5], 540, 720, SEG, None))
        self.assertEqual(self.db()['blocks'], [])
        p.click('#sem-prox')
        self.assertEqual(sum(len(self.ids_na_coluna(d)) for d in ('2026-11-23', '2026-11-25', '2026-11-27')), 3)
        # uma peça por dia, não uma por faixa
        self.assertEqual(p.locator('.dia .bloco').count(), 3)

    def test_editar_so_este_dia(self):
        self.login(); p = self.page
        self.criar_repetido()
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.fill('#bloco-inicio', '10:00')
        p.click('#bloco-salvar')
        p.click('[data-escopo="dia"]')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        b = self.db()['blocks'][0]
        self.assertEqual((b['date'], b['start_min'], b['end_min'], b['kind']), (QUA, 600, 720, 'commitment'))
        self.assertTrue(b['commitment_id'])
        p.wait_for_selector(f'.dia[data-data="{QUA}"] .bloco:has-text("10:00")')
        # cada dia tem uma peça só; a de quarta ficou mais baixa (10:00-12:00) que as de segunda e sexta (09:00-12:00)
        for dia in (QUA, SEG, SEX):
            self.assertEqual(p.locator(f'.dia[data-data="{dia}"] .bloco').count(), 1, dia)
        alt = lambda dia: p.locator(f'.dia[data-data="{dia}"] .bloco').bounding_box()['height']
        self.assertAlmostEqual((alt(SEG) + 8) * 2 / 3 - 8, alt(QUA), delta=2)  # cada cartão perde 8px de respiro
        self.assertEqual(self.db()['commitments'][0]['start_min'], 540)

    def test_editar_este_e_os_proximos_parte_a_regra(self):
        self.login(); p = self.page
        self.criar_repetido()
        p.click(f'.dia[data-data="{SEX}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.fill('#bloco-titulo', 'Plantão')
        p.click('#bloco-salvar')
        p.click('[data-escopo="proximos"]')
        p.wait_for_function("window.__memdb.commitments.length === 2")
        antiga, nova = self.db()['commitments'][0], self.db()['commitments'][1]
        self.assertEqual(antiga['valid_to'], '2026-11-19')  # véspera de sexta
        self.assertEqual((nova['title'], nova['valid_from']), ('Plantão', SEX))
        self.assertIn('Trabalho', p.inner_text(f'.dia[data-data="{SEG}"]'))
        self.assertIn('Plantão', p.inner_text(f'.dia[data-data="{SEX}"]'))

    def test_desmarcar_repetir_a_partir_deste_dia(self):
        self.login(); p = self.page
        self.criar_repetido()
        p.click(f'.dia[data-data="{SEX}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.uncheck('#bloco-repetir')
        p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        b = self.db()['blocks'][0]
        self.assertEqual((b['date'], b['commitment_id']), (SEX, None))
        self.assertEqual(self.db()['commitments'][0]['valid_to'], '2026-11-19')  # véspera de sexta
        self.assertEqual(len(self.ids_na_coluna(SEG)), 1)

    def test_excluir_so_este_dia(self):
        self.login(); p = self.page
        self.criar_repetido()
        p.click(f'.dia[data-data="{SEX}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir')
        p.click('[data-escopo="dia"]')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        self.assertTrue(self.db()['blocks'][0]['cancelled'])
        self.assertEqual(self.db()['blocks'][0]['date'], SEX)
        self.assertEqual(p.locator(f'.dia[data-data="{SEX}"] .bloco').count(), 0)
        self.assertEqual(len(self.ids_na_coluna(SEG)), 1)

    def test_excluir_este_e_os_proximos(self):
        self.login(); p = self.page
        self.criar_repetido()
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir')
        p.click('[data-escopo="proximos"]')
        p.wait_for_function(f"window.__memdb.commitments[0].valid_to === '{TER}'")
        self.assertEqual(len(self.ids_na_coluna(SEG)), 1)
        self.assertEqual(len(self.ids_na_coluna(QUA)), 0)
        self.assertEqual(len(self.ids_na_coluna(SEX)), 0)

    def test_excluir_todos_apaga_a_regra_e_os_blocos_dela(self):
        self.login(); p = self.page
        self.criar_repetido()
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.fill('#bloco-inicio', '10:00'); p.click('#bloco-salvar'); p.click('[data-escopo="dia"]')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        p.click(f'.dia[data-data="{SEG}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir')
        p.click('[data-escopo="todos"]')
        p.wait_for_function("window.__memdb.commitments.length === 0")
        self.assertEqual(self.db()['blocks'], [])
        self.assertEqual(p.locator('.dia .bloco').count(), 0)

    def test_fim_antes_do_inicio_e_recusado(self):
        self.login(); p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]')
        self.folha_aberta()
        p.fill('#bloco-titulo', 'X'); p.fill('#bloco-inicio', '10:00'); p.fill('#bloco-fim', '09:00')
        p.click('#bloco-salvar')
        self.assertEqual(p.inner_text('#bloco-erro'), 'O fim precisa ser depois do início.')
        self.assertEqual(self.db()['blocks'], [])
        self.assertEqual(p.locator('#folha-bloco:not([hidden])').count(), 1)

    def test_bloco_sem_titulo_e_sem_card_e_recusado(self):
        self.login(); p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]')
        self.folha_aberta()
        p.click('#bloco-salvar')
        self.assertEqual(p.inner_text('#bloco-erro'), 'Dê um título ao bloco.')
        self.assertEqual(self.db()['blocks'], [])

    def test_falha_ao_salvar_mantem_a_folha_e_o_texto(self):
        self.login(); p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]')
        self.folha_aberta()
        p.fill('#bloco-titulo', 'Prova importante')
        p.evaluate("window.__memFalhar = 'insert'")
        p.click('#bloco-salvar')
        p.wait_for_function("document.querySelector('#bloco-erro').textContent.length > 0")
        self.assertEqual(p.inner_text('#bloco-erro'), 'Sem conexão. Tente de novo.')
        self.assertEqual(p.locator('#folha-bloco:not([hidden])').count(), 1)
        self.assertEqual(p.input_value('#bloco-titulo'), 'Prova importante')
        self.assertEqual(self.db()['blocks'], [])
        p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        self.assertEqual(p.locator('#folha-bloco:not([hidden])').count(), 0)

    def test_card_pela_busca_da_titulo_e_vira_estudo(self):
        self.preparar(cards=[{'title': 'Francês avançado', 'is_fixed': False}, {'title': 'Cálculo', 'is_fixed': False}])
        p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]')
        self.folha_aberta()
        p.fill('#bloco-card-busca', 'frances')
        p.click('.card-opcao:has-text("Francês avançado")')
        self.assertEqual(p.locator('.card-opcao').count(), 0)
        p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        b = self.db()['blocks'][0]
        self.assertEqual((b['kind'], b['title'], b['card_id']), ('study', 'Francês avançado', self.db()['cards'][0]['id']))
        self.assertEqual(p.locator(f'.dia[data-data="{TER}"] .bloco:has-text("Francês avançado")').count(), 1)

    def test_nome_do_dia_nao_abre_o_dia(self):
        self.login(); p = self.page
        p.click('.dia-nome:has-text("Qua")')
        self.assertTrue(p.is_visible('#tela-semana'))
        self.assertEqual(p.locator('#tela-hoje').is_visible(), False)

    def test_este_e_os_proximos_atualiza_o_dia_que_ja_tinha_bloco(self):
        self.login(); p = self.page
        self.criar_repetido()
        # sexta vira bloco gravado (Este dia) e depois é editada com Este e os próximos
        p.click(f'.dia[data-data="{SEX}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.fill('#bloco-inicio', '10:00')
        p.click('#bloco-salvar'); p.click('[data-escopo="dia"]')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        p.click(f'.dia[data-data="{SEX}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.fill('#bloco-titulo', 'Plantão')
        p.click('#bloco-salvar'); p.click('[data-escopo="proximos"]')
        p.wait_for_function("window.__memdb.commitments.length === 2")
        nova = [c for c in self.db()['commitments'] if c['valid_from'] == SEX][0]
        blocos = self.db()['blocks']
        self.assertEqual(len(blocos), 1)
        self.assertEqual((blocos[0]['date'], blocos[0]['title'], blocos[0]['commitment_id']), (SEX, 'Plantão', nova['id']))
        self.assertIn('Plantão', p.inner_text(f'.dia[data-data="{SEX}"]'))

    def test_faixa_de_180_minutos(self):
        self.preparar(settings=[{'week_slot_min': 180}])
        p = self.page
        inicios = p.eval_on_selector_all(f'.dia[data-data="{SEG}"] .faixa', 'els => els.map(e => e.dataset.inicio)')
        self.assertEqual(inicios, ['360', '540', '720', '900', '1080', '1260'])


class TestCores(CalendarioBase):
    def test_cor_da_categoria_e_cor_estragada(self):
        self.preparar(categories=[{'name': 'Boa', 'color': '#3E6FB0'}, {'name': 'Ruim', 'color': 'red; background:url(x)'}])
        cats = {c['name']: c['id'] for c in self.db()['categories']}
        self.seed('blocks', [self.bloco(date=SEG, start_min=480, end_min=540, title='B', category_id=cats['Boa']),
                             self.bloco(date=SEG, start_min=600, end_min=660, title='R', category_id=cats['Ruim']),
                             self.bloco(date=SEG, start_min=720, end_min=780, title='S')])
        self.page.reload(); self.page.wait_for_selector('#tela-semana', state='visible')
        p = self.page
        # Bloco planejado com categoria: preenchido com a cor da subtag, sem ponto.
        borda = lambda t: p.eval_on_selector(f'.bloco:has-text("{t}")', 'e => getComputedStyle(e).borderTopColor')
        self.assertEqual(borda('B'), 'rgb(62, 111, 176)')
        self.assertEqual(p.eval_on_selector('.bloco:has-text("B")', 'e => getComputedStyle(e).backgroundColor'), 'rgb(62, 111, 176)')
        self.assertEqual(p.locator('.bloco-ponto').count(), 0)
        self.assertEqual(borda('R'), borda('S'))
        self.assertIn('bloco-sem-categoria', p.get_attribute('.bloco:has-text("R")', 'class'))

    def test_tres_estados_do_bloco(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='P'),
                              self.bloco(date=SEG, start_min=600, end_min=660, title='D', status='done'),
                              self.bloco(date=SEG, start_min=720, end_min=780, title='M', status='missed')])
        p = self.page
        for titulo, classe, status in [('P', 'bloco-planejado', 'planned'), ('D', 'bloco-cumprido', 'done'), ('M', 'bloco-nao-feito', 'missed')]:
            el = p.locator(f'.bloco:has-text("{titulo}")')
            self.assertIn(classe, el.get_attribute('class').split())
            self.assertEqual(el.get_attribute('data-status'), status)
        # Status no contorno e no ícone: cumprido = contorno verde tracejado fino + check; não feito = contorno tracejado terra + X.
        estilo = lambda sel: p.eval_on_selector(sel, 'e => { const c = getComputedStyle(e); return [c.borderTopColor, c.borderTopStyle]; }')
        self.assertEqual(estilo('.bloco-cumprido'), ['rgb(91, 122, 58)', 'dashed'])
        self.assertEqual(estilo('.bloco-nao-feito'), ['rgb(181, 84, 58)', 'dashed'])
        self.assertEqual(p.inner_text('.bloco-cumprido .bloco-marca'), '✓')
        self.assertEqual(p.inner_text('.bloco-nao-feito .bloco-marca'), '✕')


class TestCorrecoes(CalendarioBase):
    def regra_com_blocos(self):
        """Regra seg/qua/sex 09-12 desde 16/11 com blocos gravados: seg (editado), qua (editado), sex (cancelado)."""
        self.preparar(commitments=[{'title': 'Trabalho', 'days': [1, 3, 5], 'start_min': 540, 'end_min': 720, 'valid_from': SEG}])
        rid = self.db()['commitments'][0]['id']
        self.seed('blocks', [
            self.bloco(date=SEG, start_min=600, end_min=720, title='Trabalho', commitment_id=rid),
            self.bloco(date=QUA, start_min=600, end_min=720, title='Trabalho', commitment_id=rid),
            self.bloco(date=SEX, start_min=540, end_min=720, title='Trabalho', commitment_id=rid, cancelled=True)])
        self.page.reload(); self.page.wait_for_selector('#tela-semana .dia', state='visible')

    def test_este_e_os_proximos_apaga_blocos_do_dia_em_diante_e_poe_valid_to(self):
        self.regra_com_blocos(); p = self.page
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir'); p.click('[data-escopo="proximos"]')
        p.wait_for_function(f"window.__memdb.commitments[0].valid_to === '{TER}'")
        self.assertEqual([b['date'] for b in self.db()['blocks']], [SEG])

    def test_este_e_os_proximos_no_primeiro_dia_apaga_a_regra_e_os_blocos(self):
        self.regra_com_blocos(); p = self.page
        p.click(f'.dia[data-data="{SEG}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir'); p.click('[data-escopo="proximos"]')
        p.wait_for_function("window.__memdb.commitments.length === 0")
        self.assertEqual(self.db()['blocks'], [])

    def test_este_e_os_proximos_com_falha_na_regra_nao_perde_blocos(self):
        self.regra_com_blocos(); p = self.page
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir')
        p.evaluate("window.__memFalhar = 'update'")
        p.click('[data-escopo="proximos"]')
        p.wait_for_function("document.querySelector('#bloco-erro').textContent.length > 0")
        self.assertEqual(p.inner_text('#bloco-erro'), 'Sem conexão. Tente de novo.')
        self.assertEqual(self.db()['commitments'][0]['valid_to'], None)
        self.assertEqual(len(self.db()['blocks']), 3)
        self.assertEqual(p.locator('#folha-bloco:not([hidden])').count(), 1)

    def test_excluir_bloco_ja_marcado_pede_confirmacao(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='Feito', status='done'),
                              self.bloco(date=TER, start_min=480, end_min=540, title='Plano')])
        p = self.page
        p.click(f'.dia[data-data="{SEG}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir')
        self.assertIn('Este compromisso já foi marcado. Excluir mesmo assim?', p.inner_text('#bloco-escopo'))
        self.assertEqual(len(self.db()['blocks']), 2)
        p.click('[data-escopo-voltar]')
        self.assertEqual(len(self.db()['blocks']), 2)
        p.click('#bloco-excluir'); p.click('[data-escopo="confirmar"]')
        p.wait_for_function("window.__memdb.blocks.length === 1")
        # planejado continua sem confirmação
        p.click(f'.dia[data-data="{TER}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-excluir')
        p.wait_for_function("window.__memdb.blocks.length === 0")

    def test_editar_estudo_cujo_card_foi_excluido(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='Cálculo', kind='study', card_id=None)])
        p = self.page
        p.click(f'.dia[data-data="{SEG}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.fill('#bloco-fim', '09:30'); p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.blocks[0].end_min === 570")
        self.assertEqual(p.locator('#folha-bloco:not([hidden])').count(), 0)

    def test_so_este_dia_sem_mudar_nada_nao_grava(self):
        self.preparar(commitments=[{'title': 'Trabalho', 'days': [1], 'start_min': 540, 'end_min': 720, 'valid_from': SEG}])
        p = self.page
        p.click(f'.dia[data-data="{SEG}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-salvar')
        p.wait_for_selector('#folha-bloco', state='hidden')
        self.assertEqual(self.db()['blocks'], [])


class TestCartoesNovos(CalendarioBase):
    def test_bloco_curto_mostra_o_texto_e_o_titulo_inteiro_fica_no_tooltip(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=480, end_min=510, title='Ligar para o contador agora')])
        el = self.page.locator(f'.dia[data-data="{TER}"] .bloco')
        self.assertIn('bloco-curto', el.get_attribute('class'))
        self.assertIn('Ligar para o', el.inner_text())
        self.assertEqual(el.get_attribute('title'), 'Ligar para o contador agora')
        self.assertEqual(self.page.eval_on_selector(f'.dia[data-data="{TER}"] .bloco .bloco-titulo', 'e => getComputedStyle(e).textOverflow'), 'ellipsis')

    def test_bloco_longo_mostra_intervalo_e_o_de_uma_hora_so_o_inicio(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=480, end_min=600, title='Longo'), self.bloco(date=TER, start_min=720, end_min=780, title='Uma hora')])
        longo, uma = self.page.locator(f'.dia[data-data="{TER}"] .bloco').all()
        self.assertEqual(longo.locator('.bloco-hora').inner_text(), '08:00–10:00')
        self.assertEqual(uma.locator('.bloco-hora').inner_text(), '12:00')
        self.assertIn('bloco-uma-hora', uma.get_attribute('class'))

    def espacos_hora_titulo(self):
        return self.page.evaluate("""() => [...document.querySelectorAll('.dia-blocos .bloco')].map(b => {
          const h = b.querySelector('.bloco-hora').getBoundingClientRect(), t = b.querySelector('.bloco-titulo').getBoundingClientRect();
          return [b.querySelector('.bloco-titulo').textContent, Math.round(t.x - h.right), Math.round(t.y - h.y)]; })""")

    def test_espaco_entre_horario_e_texto_e_igual_nos_blocos_de_uma_linha(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=a, end_min=b, title=t) for t, a, b in
                              (('Cinco', 1020, 1025), ('Trinta', 1050, 1080), ('Uma hora', 1080, 1140))])
        espacos = {t: d for t, d, _ in self.espacos_hora_titulo()}
        self.assertEqual(len(set(espacos.values())), 1, espacos)
        self.assertGreaterEqual(espacos['Uma hora'], 5)

    def test_titulo_longo_corta_com_reticencias_sem_aumentar_o_bloco(self):
        longo = 'Estudar o capítulo inteiro de Gênesis com anotações e flashcards'
        tempos = ((480, 510), (540, 600), (660, 780))
        self.preparar(blocks=[self.bloco(date=TER, start_min=a, end_min=b, title=longo) for a, b in tempos]
                      + [self.bloco(date=SEG, start_min=a, end_min=b, title='Curto') for a, b in tempos])
        p = self.page
        for el in p.locator(f'.dia[data-data="{TER}"] .bloco').all():
            t = el.locator('.bloco-titulo')
            caixa, tb = el.bounding_box(), t.bounding_box()
            self.assertLessEqual(tb['x'] + tb['width'], caixa['x'] + caixa['width'] + 0.5)
            self.assertLessEqual(tb['y'] + tb['height'], caixa['y'] + caixa['height'] + 0.5)
            self.assertTrue(t.evaluate('e => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight'))
            self.assertEqual(el.get_attribute('title'), longo)
        alturas = lambda d: [el.bounding_box()['height'] for el in p.locator(f'.dia[data-data="{d}"] .bloco').all()]
        self.assertEqual(alturas(TER), alturas(SEG))

    def test_titulo_do_bloco_nao_tem_mais_limite_de_24(self):
        self.preparar(blocks=[]); p = self.page
        p.evaluate("import('/js/telas/bloco.js').then(m => m.abrirBloco({ novo: true, date: '%s', start_min: 600, end_min: 660 }))" % TER)
        p.wait_for_selector('#bloco-titulo')
        longo = 'Estudar o capítulo inteiro de Gênesis com anotações'
        p.fill('#bloco-titulo', longo)
        self.assertEqual(p.input_value('#bloco-titulo'), longo)
        self.assertEqual(p.locator('#bloco-titulo-contador').count(), 0)

    def test_cabecalho_do_dia_tem_barra_e_resumo(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, status='done'), self.bloco(date=SEG, start_min=600, end_min=660),
                              self.bloco(date=TER, start_min=480, end_min=540)])
        p = self.page
        self.assertEqual(p.inner_text(f'.dia[data-data="{SEG}"] .dia-resumo'), '1 de 2 cumpridos')
        self.assertEqual(p.get_attribute(f'.dia[data-data="{SEG}"] .dia-barra i', 'style'), 'width:50%')
        self.assertEqual(p.inner_text(f'.dia[data-data="{TER}"] .dia-resumo'), '1 bloco')
        self.assertEqual(p.inner_text('.dia[data-data="2026-11-18"] .dia-resumo'), 'Sem blocos')

    def test_organizar_e_botao_principal_caramelo_sem_numero_de_semana(self):
        self.login(); p = self.page
        self.assertIn('btn-caramelo', p.get_attribute('#semana-modelos', 'class'))
        self.assertNotIn('Semana 4', p.inner_text('#tela-semana'))

    def test_linha_de_agora_na_coluna_de_hoje(self):
        self.login(); p = self.page
        self.assertEqual(p.locator('.dia.hoje .agora').count(), 1)
        self.assertRegex(p.inner_text('.dia.hoje .agora span'), r'^\d{2}:\d{2}$')
        self.assertEqual(p.locator('.dia:not(.hoje) .agora').count(), 0)


class TestCelularUmDiaPorVez(CalendarioBase):
    LARGURA = 390

    def test_um_dia_por_vez_com_faixa_de_dias_e_organizar_no_rodape(self):
        self.preparar(blocks=[self.bloco(date=TER, start_min=480, end_min=540, title='Aula')]); p = self.page
        self.assertEqual(p.locator('#tela-semana .dia').count(), 1)
        self.assertEqual(p.locator('#sem-dias .cal-dia-botao').count(), 7)
        self.assertEqual(p.get_attribute('#sem-dias .cal-dia-botao.ativo', 'data-data'), SEG)  # hoje (seg) é o dia mostrado
        p.click(f'#sem-dias [data-data="{TER}"]')
        self.assertEqual(p.get_attribute('#tela-semana .dia', 'data-data'), TER)
        self.assertEqual(p.locator(f'.dia[data-data="{TER}"] .bloco:has-text("Aula")').count(), 1)
        self.assertEqual(p.eval_on_selector('.cal-rodape', 'e => getComputedStyle(e).position'), 'fixed')
        self.assertEqual(p.locator('.cal-rodape #semana-modelos').count(), 1)
        p.click('#sem-prox')
        self.assertEqual(p.get_attribute('#tela-semana .dia', 'data-data'), '2026-11-24')  # mantém o dia da semana (ter)
        p.click('#sem-hoje')
        self.assertEqual(p.get_attribute('#tela-semana .dia', 'data-data'), SEG)
        self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'), 390)


class TestMarcarODiaInteiro(CalendarioBase):
    def blocos_do_dia(self, dia):
        return sorted((b['title'], b['status']) for b in self.db()['blocks'] if b['date'] == dia and not b.get('cancelled'))

    def semear(self):
        self.preparar(
            blocks=[self.bloco(date=TER, start_min=480, end_min=540, title='A'), self.bloco(date=TER, start_min=600, end_min=660, title='B', status='done'),
                    self.bloco(date=QUA, start_min=480, end_min=540, title='C')],
            commitments=[{'title': 'Fixo', 'days': [2], 'start_min': 720, 'end_min': 780, 'valid_from': SEG}])

    def abrir(self, dia):
        self.page.click(f'.dia-marcar[data-data="{dia}"]')
        self.page.wait_for_selector('#marcar-dia-janela')

    def aplicar(self, dia, opcao):
        p = self.page
        self.abrir(dia); p.click(f'#marcar-dia-{opcao}'); p.click('#marcar-dia-salvar')
        p.wait_for_selector('#marcar-dia-janela', state='detached')

    def test_escolher_nao_aplica_ate_salvar_e_a_opcao_preenche(self):
        self.semear(); p = self.page
        self.abrir(TER)
        self.assertEqual(p.get_attribute('#marcar-dia-cumprido', 'aria-pressed'), 'false')
        self.assertEqual(p.eval_on_selector('#marcar-dia-cumprido', 'e => getComputedStyle(e).borderTopStyle'), 'dashed')
        p.click('#marcar-dia-cumprido')
        self.assertEqual(p.get_attribute('#marcar-dia-cumprido', 'aria-pressed'), 'true')
        self.assertEqual(p.eval_on_selector('#marcar-dia-cumprido', 'e => getComputedStyle(e).backgroundColor'), 'rgb(91, 122, 58)')
        self.assertIn('Salvar (2)', p.inner_text('#marcar-dia-salvar'))
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'planned'), ('B', 'done')])  # nada gravado ainda
        p.click('#marcar-dia-cumprido')  # tocar de novo tira a escolha
        self.assertTrue(p.is_disabled('#marcar-dia-salvar'))

    def test_tudo_cumprido_muda_so_aquele_dia_e_grava_a_ocorrencia_fixa(self):
        self.semear(); p = self.page
        self.aplicar(TER, 'cumprido')
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'done'), ('B', 'done'), ('Fixo', 'done')])
        self.assertEqual(self.blocos_do_dia(QUA), [('C', 'planned')])
        self.assertEqual(p.inner_text(f'.dia[data-data="{TER}"] .dia-resumo'), '3 de 3 cumpridos')

    def test_compensado_marca_o_dia_todo_de_amarelo(self):
        self.semear(); p = self.page
        self.abrir(TER)
        p.click('#marcar-dia-compensado')
        self.assertTrue(p.is_hidden('#marcar-dia-motivos'))
        p.click('#marcar-dia-salvar')
        p.wait_for_selector('#marcar-dia-janela', state='detached')
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'compensated'), ('B', 'compensated'), ('Fixo', 'compensated')])
        self.assertEqual(p.locator(f'.dia[data-data="{TER}"] .bloco-compensado').count(), 3)
        self.abrir(TER)
        self.assertEqual(p.get_attribute('#marcar-dia-compensado', 'aria-pressed'), 'true')

    def test_nao_cumprido_abre_o_que_aconteceu_e_vale_para_todos(self):
        self.semear(); p = self.page
        self.abrir(TER)
        self.assertTrue(p.is_hidden('#marcar-dia-motivos'))
        p.click('#marcar-dia-nao-cumprido')
        self.assertTrue(p.is_visible('#marcar-dia-motivos'))
        self.assertEqual(p.locator('#marcar-dia-confirmar-nao').count(), 0)  # sem botão extra de confirmar
        self.assertEqual(p.locator('#marcar-dia-motivos textarea').count(), 1)
        self.assertIn('O que aconteceu?', p.inner_text('#marcar-dia-motivos'))
        p.fill('#marcar-dia-no-lugar', 'Dia de folga, descansei')
        p.click('#marcar-dia-salvar')
        p.wait_for_selector('#marcar-dia-janela', state='detached')
        notas = {(b['title'], b['status'], b.get('instead_note'), b.get('motivo')) for b in self.db()['blocks'] if b['date'] == TER and not b.get('cancelled')}
        self.assertEqual(notas, {(t, 'missed', 'Dia de folga, descansei', '') for t in ('A', 'B', 'Fixo')})
        self.assertEqual(p.locator(f'.dia[data-data="{TER}"] .bloco-nao-feito').count(), 3)

    def test_dia_todo_cumprido_abre_com_a_opcao_preenchida_e_tocar_desfaz(self):
        self.semear(); p = self.page
        self.aplicar(TER, 'cumprido')
        self.abrir(TER)
        self.assertEqual(p.get_attribute('#marcar-dia-cumprido', 'aria-pressed'), 'true')
        self.assertEqual(p.locator('#marcar-dia-planejado').count(), 0)  # dia uniforme: a própria opção desfaz
        p.click('#marcar-dia-cumprido')
        self.assertIn('Desfazer marcações (3)', p.inner_text('#marcar-dia-salvar'))
        p.click('#marcar-dia-salvar'); p.wait_for_selector('#marcar-dia-janela', state='detached')
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'planned'), ('B', 'planned'), ('Fixo', 'planned')])

    def test_marcar_vale_para_todos_mesmo_com_bloco_no_outro_estado_e_acerto_manual_se_perde(self):
        self.semear(); p = self.page
        self.aplicar(TER, 'nao-cumprido')
        # acerto manual: um bloco volta a cumprido
        p.click(f'.dia[data-data="{TER}"] .bloco:has-text("A")'); p.wait_for_selector('#bloco-cumprido')
        p.click('#bloco-cumprido'); p.click('#bloco-salvar'); p.wait_for_selector('#bloco-cumprido', state='detached')
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'done'), ('B', 'missed'), ('Fixo', 'missed')])
        # dia misto: nenhuma opção preenchida; cumprido marca TODOS; há como zerar tudo
        self.abrir(TER)
        self.assertEqual(p.get_attribute('#marcar-dia-cumprido', 'aria-pressed'), 'false')
        self.assertIn('Desfazer as marcações do dia (3)', p.inner_text('#marcar-dia-planejado'))
        p.click('#marcar-dia-planejado'); p.wait_for_selector('#marcar-dia-janela', state='detached')
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'planned'), ('B', 'planned'), ('Fixo', 'planned')])
        # aplicar a regra de novo sobrescreve o que foi feito à mão
        self.aplicar(TER, 'cumprido')
        self.assertEqual(self.blocos_do_dia(TER), [('A', 'done'), ('B', 'done'), ('Fixo', 'done')])

    def test_cancelar_nao_altera_e_dia_sem_nada_marcado_nao_tem_desfazer(self):
        self.semear(); p = self.page
        self.abrir(QUA)
        self.assertEqual(p.locator('#marcar-dia-planejado').count(), 0)
        p.click('#marcar-dia-cumprido'); p.click('#marcar-dia-cancelar')
        p.wait_for_selector('#marcar-dia-janela', state='detached')
        self.assertEqual(self.blocos_do_dia(QUA), [('C', 'planned')])

    def test_dia_sem_blocos_deixa_o_salvar_desligado(self):
        self.semear(); p = self.page
        self.abrir('2026-11-21')
        p.click('#marcar-dia-cumprido')
        self.assertTrue(p.is_disabled('#marcar-dia-salvar'))


class TestMarcarODiaNoCelular(CalendarioBase):
    LARGURA = 390

    def test_botao_no_cabecalho_do_dia_mostrado(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='A')]); p = self.page
        p.click('.dia-marcar')
        p.wait_for_selector('#marcar-dia-janela')
        p.click('#marcar-dia-cumprido'); p.click('#marcar-dia-salvar')
        p.wait_for_selector('#marcar-dia-janela', state='detached')
        self.assertEqual([b['status'] for b in self.db()['blocks']], ['done'])
        self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'), 390)


    def test_celular_nao_repete_o_dia_no_cabecalho(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='A')]); p = self.page
        self.assertEqual(p.locator('.dia-nome span').first.is_visible(), False)
        self.assertEqual(p.locator('.dia-nome b').is_visible(), False)
        self.assertTrue(p.is_visible('.dia-nome .dia-resumo'))
        self.assertTrue(p.is_visible('.dia-nome .dia-barra'))
        self.assertTrue(p.is_visible('.dia-marcar'))

    def test_faixa_de_dias_sem_pontinhos(self):
        self.preparar(blocks=[self.bloco(date=SEG, start_min=480, end_min=540, title='A')]); p = self.page
        self.assertEqual(p.locator('#sem-dias i').count(), 0)
