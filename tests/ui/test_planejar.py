from test_calendario import CalendarioBase, SEG, TER, QUA, SEX

COR = '#C68B59'
ID_AULA = {n: f'i{n}' for n in (1, 2, 3)}


class PlanejarBase(CalendarioBase):
    def semear(self, concluido=True, blocos=(), **mais):
        """Lista ativa com a trilha T (Aula 1 feita, Aula 2, Aula 3) e o avulso A."""
        listas = [dict(id='L1', name='Em andamento', position=1, is_active=True)]
        if concluido:
            listas.append(dict(id='L2', name='Concluído', position=2, is_done=True))
        self.preparar(
            categories=[dict(id='cat1', name='Matemática', color=COR)],
            lists=listas,
            cards=[dict(id='cT', title='T', list_id='L1', position=1), dict(id='cA', title='A', list_id='L1', position=2)],
            card_categories=[dict(card_id='cT', category_id='cat1')],
            items=[dict(id='i1', card_id='cT', title='Aula 1', position=1, done=True),
                   dict(id='i2', card_id='cT', title='Aula 2', position=2),
                   dict(id='i3', card_id='cT', title='Aula 3', position=3)],
            blocks=list(blocos), **mais)

    def estudo(self, **kw):
        return dict(kind='study', title='T · Aula 2', card_id='cT', item_id='i2', date=TER, start_min=1080, end_min=1140, **kw)

    def abrir_bloco_de_terca(self):
        self.page.click(f'.dia[data-data="{TER}"] .bloco .bloco-cabeca')
        self.folha_aberta()

    def salvar_folha(self):
        self.page.click('#bloco-salvar')
        self.folha_fechada()

    def folha_fechada(self):
        self.page.wait_for_function("document.querySelector('#folha-bloco').hidden")


class TestEstado(PlanejarBase):
    """Cumprido / Não feito só valem ao tocar em Salvar, e nada acontece no card nem nos itens."""

    def item(self, id_='i2'):
        return [i for i in self.db()['items'] if i['id'] == id_][0]

    def test_cumprido_so_vale_ao_salvar_e_nao_mexe_no_item(self):
        self.semear(blocos=[self.estudo()])
        p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-cumprido')
        self.assertEqual(p.get_attribute('#bloco-cumprido', 'aria-pressed'), 'true')
        self.assertEqual(self.db()['blocks'][0]['status'], 'planned')
        self.salvar_folha()
        p.wait_for_selector(f'.dia[data-data="{TER}"] .bloco.bloco-cumprido[data-status="done"]')
        db = self.db()
        self.assertEqual(db['blocks'][0]['status'], 'done')
        self.assertFalse(self.item()['done'])

    def test_cancelar_descarta_o_estado_escolhido(self):
        self.semear(blocos=[self.estudo()])
        p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-cumprido')
        self.fechar_folha()
        self.assertEqual(self.db()['blocks'][0]['status'], 'planned')

    def test_tocar_de_novo_volta_a_planejado_ao_salvar(self):
        self.semear(blocos=[self.estudo(status='done')])
        p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-cumprido'); self.salvar_folha()
        p.wait_for_selector(f'.dia[data-data="{TER}"] .bloco[data-status="planned"]')
        self.assertEqual(self.db()['blocks'][0]['status'], 'planned')

    def test_nao_feito_tem_um_campo_so_o_que_aconteceu(self):
        self.semear(blocos=[self.estudo()])
        p = self.page
        self.abrir_bloco_de_terca()
        self.assertEqual(p.locator('#bloco-no-lugar:visible').count(), 0)
        p.click('#bloco-nao-feito')
        self.assertEqual(p.locator('#bloco-no-lugar-caixa textarea').count(), 1)
        self.assertIn('O que aconteceu?', p.inner_text('#bloco-no-lugar-caixa'))
        self.assertEqual(p.locator('#bloco-motivo').count(), 0)
        p.fill('#bloco-no-lugar', 'Machuquei a perna, revisei outra matéria <b>x</b>')
        self.salvar_folha()
        p.wait_for_selector(f'.dia[data-data="{TER}"] .bloco.bloco-nao-feito')
        b = self.db()['blocks'][0]
        self.assertEqual((b['status'], b['motivo'], b['instead_note']), ('missed', '', 'Machuquei a perna, revisei outra matéria <b>x</b>'))
        self.assertFalse(self.item()['done'])
        self.assertEqual(self.page.locator(f'.dia[data-data="{TER}"] .bloco .bloco-nota').count(), 1)

    def test_bloco_antigo_com_dois_textos_abre_juntado_num_campo_so(self):
        self.semear(blocos=[dict(self.estudo(), status='missed', motivo='Cansado', instead_note='Li um capítulo')])
        p = self.page
        self.abrir_bloco_de_terca()
        self.assertEqual(p.input_value('#bloco-no-lugar'), 'Cansado\nLi um capítulo')
        self.assertIn('Cansado', p.get_attribute(f'.dia[data-data="{TER}"] .bloco .bloco-nota', 'title'))

    def test_compensado_marca_amarelo_sem_texto_e_tocar_de_novo_desfaz(self):
        self.semear(blocos=[self.estudo()])
        p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-compensado')
        self.assertTrue(p.is_hidden('#bloco-no-lugar-caixa'))
        self.salvar_folha()
        el = p.wait_for_selector(f'.dia[data-data="{TER}"] .bloco.bloco-compensado')
        self.assertEqual(self.db()['blocks'][0]['status'], 'compensated')
        self.assertEqual(el.query_selector('.bloco-marca').inner_text(), '↻')
        fundo, borda = el.evaluate("e => { const c = getComputedStyle(e); return [c.backgroundColor, c.borderTopStyle]; }")
        r, g, b = [int(x) for x in fundo[fundo.index('(') + 1:fundo.index(')')].split(',')[:3]]
        self.assertTrue(r > b + 20 and g > b + 20, f'amarelo: {fundo}')
        self.assertEqual(borda, 'dashed')
        self.abrir_bloco_de_terca()
        self.assertEqual(p.get_attribute('#bloco-compensado', 'aria-pressed'), 'true')
        p.click('#bloco-compensado'); self.salvar_folha()
        p.wait_for_function("window.__memdb.blocks[0].status === 'planned'")

    def test_cumprir_card_avulso_nao_pergunta_nem_conclui_o_card(self):
        self.semear(blocos=[dict(kind='study', title='A', card_id='cA', date=TER, start_min=1080, end_min=1140)])
        p = self.page
        self.abrir_bloco_de_terca(); p.click('#bloco-cumprido'); p.click('#bloco-salvar')
        self.folha_fechada()
        self.assertEqual(self.db()['blocks'][0]['status'], 'done')
        card = [c for c in self.db()['cards'] if c['id'] == 'cA'][0]
        self.assertEqual(card['list_id'], 'L1'); self.assertIsNone(card['completed_at'])

    def test_ocorrencia_de_compromisso_repetido_so_estado_nao_pergunta_dias(self):
        self.semear(commitments=[dict(title='Trabalho', days=[1, 3, 5], start_min=540, end_min=720, valid_from=SEG)])
        p = self.page
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca')
        self.folha_aberta()
        p.click('#bloco-cumprido'); p.click('#bloco-salvar')
        self.folha_fechada()
        p.wait_for_selector(f'.dia[data-data="{QUA}"] .bloco.bloco-cumprido')
        blocos = self.db()['blocks']
        self.assertEqual([(b['status'], b['date'], b['commitment_id'] is not None) for b in blocos], [('done', QUA, True)])
        for dia in (SEG, SEX):
            self.assertEqual(p.locator(f'.dia[data-data="{dia}"] .bloco:not([data-status="planned"])').count(), 0)

    def test_ocorrencia_de_fixa_nao_feita_grava_o_que_aconteceu_na_linha_nova(self):
        self.semear(commitments=[dict(title='Trabalho', days=[1, 3, 5], start_min=540, end_min=720, valid_from=SEG)])
        p = self.page
        p.click(f'.dia[data-data="{QUA}"] .bloco .bloco-cabeca'); self.folha_aberta()
        p.click('#bloco-nao-feito'); p.fill('#bloco-no-lugar', 'Feriado')
        self.salvar_folha()
        p.wait_for_function("window.__memdb.blocks.length === 1 && window.__memdb.blocks[0].instead_note === 'Feriado'")
        self.assertEqual(self.db()['blocks'][0]['status'], 'missed')

    def test_falha_na_gravacao_mantem_a_folha_com_o_erro(self):
        self.semear(blocos=[self.estudo()])
        p = self.page
        self.abrir_bloco_de_terca()
        p.evaluate("window.__memFalhar = 'update'")
        p.click('#bloco-cumprido'); p.click('#bloco-salvar')
        p.wait_for_function("document.querySelector('#bloco-erro').textContent.length > 0")
        self.assertFalse(p.evaluate("document.querySelector('#folha-bloco').hidden"))
        self.assertIn('Sem conexão', p.inner_text('#bloco-erro'))
        self.assertEqual(self.db()['blocks'][0]['status'], 'planned')

    def test_texto_do_que_fiz_no_lugar_nao_e_apagado_por_mudanca_de_estado(self):
        self.semear(blocos=[self.estudo(status='missed', instead_note='Revisei outra matéria')])
        p = self.page
        self.abrir_bloco_de_terca(); p.click('#bloco-cumprido'); self.salvar_folha()
        self.assertEqual(self.db()['blocks'][0]['status'], 'done')
        self.assertEqual(self.db()['blocks'][0]['instead_note'], 'Revisei outra matéria')
        self.abrir_bloco_de_terca(); p.click('#bloco-nao-feito')
        self.assertEqual(p.input_value('#bloco-no-lugar'), 'Revisei outra matéria')

    def test_fechar_pelo_fundo_com_estado_nao_salvo_pergunta(self):
        self.semear(blocos=[self.estudo()])
        p = self.page
        self.abrir_bloco_de_terca(); p.click('#bloco-cumprido')
        p.keyboard.press('Escape')
        p.wait_for_timeout(300)
        self.assertFalse(p.evaluate("document.querySelector('#folha-bloco').hidden"))
        self.assertEqual(self.db()['blocks'][0]['status'], 'planned')

class TestVinculos(PlanejarBase):
    def test_escolher_card_por_coluna(self):
        self.semear()
        p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="480"]'); self.folha_aberta()
        p.click('#bloco-card-colunas')
        p.click('[data-seletor="L1"]')
        p.click('[data-seletor="cA"]')
        p.wait_for_selector('#bloco-card-escolhido:not([hidden])')
        self.assertEqual(p.inner_text('#bloco-card-escolhido .card-escolhido-nome'), 'A')
        self.assertEqual(p.input_value('#bloco-titulo'), 'A')
        p.click('#bloco-salvar'); self.folha_fechada()
        self.assertEqual(self.db()['blocks'][0]['card_id'], 'cA')

    def test_vincular_baralho_e_so_organizacao(self):
        self.semear(blocos=[dict(kind='commitment', title='Revisar', date=TER, start_min=1080, end_min=1140)],
                    baralhos=[dict(id='bX', nome='Verbos', e_grupo=False, pai_id=None)])
        p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-baralho-escolher')
        p.click('[data-seletor="bX"]')
        p.wait_for_selector('#bloco-baralho-tirar')
        p.click('#bloco-cumprido'); p.click('#bloco-salvar')
        self.folha_fechada()
        b = self.db()['blocks'][0]
        self.assertEqual((b['baralho_id'], b['status']), ('bX', 'done'))
        self.assertEqual(self.db()['baralhos'][0]['id'], 'bX')


class TestEstudoNoLugar(PlanejarBase):
    def jogar(self, **kw):
        return dict(kind='commitment', title='Jogar', date=TER, start_min=1020, end_min=1200, **kw)

    def test_botao_so_aparece_no_nao_feito(self):
        self.semear(blocos=[self.jogar()]); p = self.page
        self.abrir_bloco_de_terca()
        self.assertTrue(p.is_hidden('#bloco-estudei-no-lugar'))
        p.click('#bloco-nao-feito')
        self.assertTrue(p.is_visible('#bloco-estudei-no-lugar'))
        self.assertEqual(p.inner_text('#bloco-estudei-no-lugar').strip(), 'Estudei no lugar?')

    def test_estudei_no_lugar_grava_o_nao_feito_e_cria_o_estudo_cumprido_com_card(self):
        self.semear(blocos=[self.jogar()]); p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-nao-feito'); p.fill('#bloco-no-lugar', 'Cansado')
        p.click('#bloco-estudei-no-lugar')
        p.wait_for_selector('#bloco-no-lugar-de')
        self.assertIn('No lugar de Jogar · 17:00–20:00', p.inner_text('#bloco-no-lugar-de'))
        self.assertEqual(p.inner_text('#folha-bloco h3'), 'Estudo no lugar')
        self.assertTrue(p.is_hidden('#bloco-repetir'))
        self.assertEqual((p.input_value('#bloco-inicio'), p.input_value('#bloco-fim')), ('17:00', '20:00'))
        jogar = next(b for b in self.db()['blocks'] if b['title'] == 'Jogar')
        self.assertEqual((jogar['status'], jogar['instead_note']), ('missed', 'Cansado'))
        # Liga o card como em qualquer bloco, e muda o fim.
        p.fill('#bloco-card-busca', 'T'); p.click('.card-opcao[data-card="cT"]')
        p.fill('#bloco-titulo', 'Inglês'); p.fill('#bloco-fim', '19:00')
        self.salvar_folha()
        estudo = next(b for b in self.db()['blocks'] if b['title'] == 'Inglês')
        self.assertEqual((estudo['status'], estudo['no_lugar_de'], estudo['card_id'], estudo['start_min'], estudo['end_min']), ('done', jogar['id'], 'cT', 1020, 1140))
        # Na agenda: o não feito vira casca com título riscado; o estudo fica dentro, abaixo do título, com etiqueta.
        casca = p.locator(f'.dia[data-data="{TER}"] .bloco.bloco-substituido')
        self.assertEqual(casca.count(), 1)
        self.assertEqual(casca.locator('.bloco-titulo').evaluate("e => getComputedStyle(e).textDecorationLine"), 'line-through')
        dentro = p.locator(f'.dia[data-data="{TER}"] .bloco.bloco-estudo-no-lugar')
        self.assertIn('Estudo no lugar', dentro.inner_text())
        cx, dx = casca.bounding_box(), dentro.bounding_box()
        self.assertGreaterEqual(dx['y'], cx['y'] + 18)
        self.assertLessEqual(dx['y'] + dx['height'], cx['y'] + cx['height'] + 1)

    def test_ocorrencia_de_fixa_tambem_pode_ter_estudo_no_lugar(self):
        self.semear(commitments=[dict(id='F', title='Jogar', days=[2], start_min=1020, end_min=1200, valid_from=SEG)]); p = self.page
        self.abrir_bloco_de_terca()
        p.click('#bloco-nao-feito'); p.click('#bloco-estudei-no-lugar')
        p.wait_for_selector('#bloco-no-lugar-de')
        p.fill('#bloco-titulo', 'Inglês'); self.salvar_folha()
        p.wait_for_function("window.__memdb.blocks.length === 2")
        jogar = next(b for b in self.db()['blocks'] if b['title'] == 'Jogar')
        estudo = next(b for b in self.db()['blocks'] if b['title'] == 'Inglês')
        self.assertEqual((jogar['status'], jogar['commitment_id'], estudo['no_lugar_de']), ('missed', 'F', jogar['id']))

    def test_folha_do_nao_feito_lista_o_estudo_e_abre_ele(self):
        self.semear(blocos=[self.jogar(id='bJ', status='missed'), dict(id='bE', kind='commitment', title='Inglês', date=TER, start_min=1020, end_min=1140, status='done', no_lugar_de='bJ')])
        p = self.page
        p.click(f'.dia[data-data="{TER}"] .bloco.bloco-substituido .bloco-cabeca'); self.folha_aberta()
        self.assertIn('Inglês · 17:00–19:00', p.inner_text('#bloco-no-lugar-caixa'))
        self.assertEqual(p.inner_text('#bloco-estudei-no-lugar').strip(), 'Estudei mais alguma coisa no lugar?')
        p.click('.bloco-estudo-no-lugar-item[data-bloco="bE"]')
        p.wait_for_function("document.querySelector('#bloco-titulo').value === 'Inglês'")


class TestDatasBonitasNoBloco(PlanejarBase):
    """Data num pop-up com o tema do app (como o do sistema, mas nas cores do app): escolhe o dia e confirma no OK."""
    BTN = '#folha-bloco .data-caixa:has(#bloco-data) .data-btn'

    def test_data_do_bloco_aparece_por_extenso_e_troca_pelo_popup(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca()
        self.assertEqual(p.inner_text(self.BTN).strip(), 'ter, 17 de nov. de 2026')
        self.assertEqual(p.eval_on_selector('#bloco-data', 'e => getComputedStyle(e).opacity'), '0')
        p.click(self.BTN)
        p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertEqual(p.inner_text('#pop-data .pop-legenda'), 'Data')
        self.assertEqual(p.inner_text('#pop-data-valor'), 'ter, 17 de nov.')
        self.assertEqual(p.inner_text('#pop-data .cal-mes'), 'Novembro de 2026')
        self.assertIn('ativo', p.get_attribute('#pop-data .cal-dia[data-v="2026-11-17"]', 'class'))
        self.assertIn('hoje', p.get_attribute('#pop-data .cal-dia[data-v="2026-11-16"]', 'class'))
        p.click('#pop-data .cal-dia[data-v="2026-11-19"]')
        self.assertEqual(p.inner_text('#pop-data-valor'), 'qui, 19 de nov.')
        self.assertEqual(p.input_value('#bloco-data'), TER)   # só grava no OK
        p.click('#pop-ok')
        p.wait_for_selector('#pop-data', state='detached')
        self.assertEqual(p.input_value('#bloco-data'), '2026-11-19')
        self.assertEqual(p.inner_text(self.BTN).strip(), 'qui, 19 de nov. de 2026')
        self.salvar_folha()
        p.wait_for_function("window.__memdb.blocks[0].date === '2026-11-19'")

    def test_cancelar_fundo_e_esc_nao_mudam_nada_e_a_folha_continua_aberta(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca()
        for fechar in (lambda: p.click('#pop-cancelar'), lambda: p.mouse.click(4, 4), lambda: p.keyboard.press('Escape')):
            p.click(self.BTN); p.wait_for_selector('#pop-data .pop', state='visible')
            p.click('#pop-data .cal-dia[data-v="2026-11-20"]')
            fechar()
            p.wait_for_selector('#pop-data', state='detached')
            self.assertEqual(p.input_value('#bloco-data'), TER)
            self.assertFalse(p.evaluate("document.querySelector('#folha-bloco').hidden"))

    def test_trocar_de_mes_e_hoje_escolhe_e_fecha(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca()
        p.click(self.BTN)
        p.click('#pop-data .cal-nav[aria-label="Próximo mês"]')
        self.assertEqual(p.inner_text('#pop-data .cal-mes'), 'Dezembro de 2026')
        p.click('#pop-data .cal-dia[data-v="2026-12-02"]')
        self.assertEqual(p.inner_text('#pop-data-valor'), 'qua, 02 de dez.')
        p.click('#pop-hoje')
        p.wait_for_selector('#pop-data', state='detached')
        self.assertEqual(p.input_value('#bloco-data'), SEG)

    def test_ate_da_repeticao_tem_limpar_e_a_partir_de_nao(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); p.check('#bloco-repetir')
        caixa = '#folha-bloco .data-caixa:has(#bloco-ate)'
        self.assertEqual(p.inner_text(f'{caixa} .data-btn').strip(), 'Escolher…')
        p.click(f'{caixa} .data-btn')
        self.assertEqual(p.inner_text('#pop-data .pop-legenda'), 'Até (opcional)')
        self.assertEqual(p.inner_text('#pop-data-valor'), 'Sem data')
        self.assertTrue(p.is_disabled('#pop-ok'))
        p.click('#pop-data .cal-dia[data-v="2026-11-30"]'); p.click('#pop-ok')
        self.assertEqual(p.input_value('#bloco-ate'), '2026-11-30')
        p.click(f'{caixa} .data-btn'); p.click('#pop-limpar')
        p.wait_for_selector('#pop-data', state='detached')
        self.assertEqual(p.input_value('#bloco-ate'), '')
        p.click('#folha-bloco .data-caixa:has(#bloco-de) .data-btn')
        self.assertEqual(p.locator('#pop-limpar').count(), 0)

    def test_no_celular_o_popup_tem_espaco_e_o_rodape_fica_dentro_dele(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); p.check('#bloco-repetir')
        p.set_viewport_size({'width': 390, 'height': 844})
        p.click('#folha-bloco .data-caixa:has(#bloco-ate) .data-btn')
        pop = p.locator('#pop-data .pop').bounding_box()
        self.assertGreaterEqual(pop['width'], 340)
        self.assertLessEqual(pop['x'] + pop['width'], 390)
        larguras = p.eval_on_selector_all('#pop-data .cal-sem', 'es => es.map(e => e.getBoundingClientRect().width)')
        self.assertTrue(all(w >= 40 for w in larguras), larguras)
        rod = p.locator('#pop-data .pop-rodape').bounding_box()
        self.assertLessEqual(rod['y'] + rod['height'], pop['y'] + pop['height'] + 1)
        self.assertEqual(p.eval_on_selector('#pop-data .pop-rodape', 'e => getComputedStyle(e).position'), 'static')


    def test_popup_nao_pula_ao_escolher_o_dia_num_campo_vazio(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); p.check('#bloco-repetir')
        p.click('#folha-bloco .data-caixa:has(#bloco-ate) .data-btn')
        antes = p.locator('#pop-data .pop').bounding_box()
        p.click('#pop-data .cal-dia[data-v="2026-11-26"]')
        depois = p.locator('#pop-data .pop').bounding_box()
        self.assertEqual((round(antes['y']), round(antes['height'])), (round(depois['y']), round(depois['height'])))


class TestHorarioComTema(PlanejarBase):
    """Horário num pop-up com relógio, como o do sistema, nas cores do app: hora, depois minutos, e OK."""
    CAIXA = '#folha-bloco .data-caixa:has(#bloco-inicio)'

    def abrir_relogio(self):
        self.page.click(f'{self.CAIXA} .hora-btn')
        self.page.wait_for_selector('#pop-hora .pop', state='visible')

    def test_relogio_troca_hora_e_minuto_e_grava_no_ok(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca()
        self.assertEqual(p.inner_text(f'{self.CAIXA} .hora-btn').strip(), '18:00')
        self.assertEqual(p.eval_on_selector('#bloco-inicio', 'e => getComputedStyle(e).opacity'), '0')
        self.abrir_relogio()
        self.assertEqual(p.inner_text('#pop-hora .pop-legenda'), 'Início')
        self.assertEqual((p.inner_text('#pop-hora-h'), p.inner_text('#pop-hora-m')), ('18', '00'))
        self.assertEqual(p.get_attribute('#pop-hora .relogio', 'data-modo'), 'h')
        self.assertEqual(p.locator('#pop-hora .relogio-num').count(), 24)
        self.assertEqual(p.get_attribute('#pop-hora .relogio-num.ativo', 'data-v'), '18')
        p.click('#pop-hora .relogio-num[data-v="10"]')
        self.assertEqual(p.inner_text('#pop-hora-h'), '10')
        self.assertEqual(p.get_attribute('#pop-hora .relogio', 'data-modo'), 'm')   # foi sozinho para os minutos
        self.assertEqual(p.locator('#pop-hora .relogio-num').count(), 12)
        p.click('#pop-hora .relogio-num[data-v="15"]')
        self.assertEqual(p.inner_text('#pop-hora-m'), '15')
        self.assertEqual(p.input_value('#bloco-inicio'), '18:00')   # só grava no OK
        p.click('#pop-ok')
        p.wait_for_selector('#pop-hora', state='detached')
        self.assertEqual(p.input_value('#bloco-inicio'), '10:15')
        self.assertEqual(p.inner_text(f'{self.CAIXA} .hora-btn').strip(), '10:15')

    def test_anel_de_dentro_e_arrastar_o_ponteiro(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); self.abrir_relogio()
        p.click('#pop-hora .relogio-num[data-v="21"]')          # anel de dentro: 13 a 23 e 00
        self.assertEqual(p.inner_text('#pop-hora-h'), '21')
        p.click('#pop-hora-h')
        a = p.locator('#pop-hora .relogio-num[data-v="03"]').bounding_box()
        b = p.locator('#pop-hora .relogio-num[data-v="09"]').bounding_box()
        p.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2); p.mouse.down()
        p.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2, steps=6); p.mouse.up()
        self.assertEqual(p.inner_text('#pop-hora-h'), '09')
        self.assertEqual(p.get_attribute('#pop-hora .relogio', 'data-modo'), 'm')
        p.click('#pop-ok')
        self.assertEqual(p.input_value('#bloco-inicio'), '09:00')

    def test_minuto_fora_do_passo_continua_e_tem_marca(self):
        self.semear(blocos=[dict(self.estudo(), start_min=462)]); p = self.page   # 07:42
        self.abrir_bloco_de_terca(); self.abrir_relogio()
        self.assertEqual((p.inner_text('#pop-hora-h'), p.inner_text('#pop-hora-m')), ('07', '42'))
        p.click('#pop-hora-m')
        self.assertEqual(p.locator('#pop-hora .relogio-num.ativo').count(), 0)
        self.assertTrue(p.is_visible('#pop-hora .relogio-marca'))
        p.click('#pop-ok')
        self.assertEqual(p.input_value('#bloco-inicio'), '07:42')

    def test_digitar_a_hora_no_teclado(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); self.abrir_relogio()
        p.keyboard.type('0830')
        self.assertEqual((p.inner_text('#pop-hora-h'), p.inner_text('#pop-hora-m')), ('08', '30'))
        p.keyboard.press('Enter')
        p.wait_for_selector('#pop-hora', state='detached')
        self.assertEqual(p.input_value('#bloco-inicio'), '08:30')

    def test_cancelar_e_esc_nao_mudam_nada(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca()
        for fechar in (lambda: p.click('#pop-cancelar'), lambda: p.keyboard.press('Escape')):
            self.abrir_relogio(); p.click('#pop-hora .relogio-num[data-v="10"]'); fechar()
            p.wait_for_selector('#pop-hora', state='detached')
            self.assertEqual(p.input_value('#bloco-inicio'), '18:00')
            self.assertFalse(p.evaluate("document.querySelector('#folha-bloco').hidden"))


class TestNadaDeCampoCinza(PlanejarBase):
    """O campo do sistema fica escondido e nunca abre: nem tocando no rótulo, nem num toque que chegue nele."""

    def contar_cliques_nos_nativos(self):
        self.page.evaluate("""() => { window.__nativos = 0;
          document.querySelectorAll('#folha-bloco input[type=date], #folha-bloco input[type=time]')
            .forEach((i) => i.addEventListener('click', () => { window.__nativos += 1; })); }""")

    def test_tocar_no_rotulo_abre_o_popup_do_app(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); p.check('#bloco-repetir')
        self.contar_cliques_nos_nativos()
        p.click('#folha-bloco label.campo:has(#bloco-ate) > span')
        p.wait_for_selector('#pop-data .pop', state='visible')
        p.click('#pop-cancelar')
        p.click('#folha-bloco label.campo:has(#bloco-inicio) > span')
        p.wait_for_selector('#pop-hora .pop', state='visible')
        p.click('#pop-cancelar')
        self.assertEqual(p.evaluate('window.__nativos'), 0)

    def test_toque_que_chegue_no_campo_escondido_abre_o_popup_e_nao_o_cinza(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); p.check('#bloco-repetir')
        cancelado = p.eval_on_selector('#bloco-de', "e => !e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))")
        self.assertTrue(cancelado)
        p.wait_for_selector('#pop-data .pop', state='visible')
        p.click('#pop-cancelar')
        cancelado = p.eval_on_selector('#bloco-fim', "e => !e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))")
        self.assertTrue(cancelado)
        p.wait_for_selector('#pop-hora .pop', state='visible')

    def test_campos_escondidos_ficam_fora_do_tab_e_do_leitor(self):
        self.semear(blocos=[self.estudo()]); p = self.page
        self.abrir_bloco_de_terca(); p.check('#bloco-repetir')
        for sel in ('#bloco-data', '#bloco-inicio', '#bloco-fim', '#bloco-de', '#bloco-ate'):
            self.assertEqual((p.get_attribute(sel, 'tabindex'), p.get_attribute(sel, 'aria-hidden')), ('-1', 'true'), sel)
