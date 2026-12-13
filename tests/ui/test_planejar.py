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
