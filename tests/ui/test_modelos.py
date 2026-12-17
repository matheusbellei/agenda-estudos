from harness import UITest

QUA = '2026-11-18'
_n = [0]
def B(date, ini, status='planned', titulo='Estudo', **kw):
    _n[0] += 1
    return dict({'id': f'm{_n[0]}', 'date': date, 'start_min': ini, 'end_min': ini + 60, 'kind': 'commitment', 'title': titulo,
                 'status': status, 'cancelled': False}, **kw)


class ModelosBase(UITest):
    TODAY = QUA  # quarta

    def entrar(self, **seeds):
        self.login()
        for t, linhas in seeds.items(): self.seed(t, linhas)
        self.page.reload(); self.page.wait_for_selector('#app', state='visible')
        self.ir('semana')

    def abrir(self):
        p = self.page
        p.click('#semana-modelos'); p.wait_for_selector('#modelos-janela')

    def blocos(self, de, ate):
        return sorted((b['date'], b['start_min'], b['title'], b['status']) for b in self.db()['blocks'] if de <= b['date'] <= ate and not b.get('cancelled'))


class TestSalvarModelo(ModelosBase):
    def test_salva_a_semana_como_modelo(self):
        self.entrar(blocks=[B('2026-11-16', 480, titulo='Gramática'), B('2026-11-18', 600, 'done', titulo='Leitura')]); p = self.page
        self.abrir(); self.page.click('#org-aba-salvar')
        p.fill('#modelo-nome', 'Semana de prova'); p.click('#modelo-salvar')
        p.wait_for_function("window.__memdb.modelos.length === 1")
        m = self.db()['modelos'][0]
        self.assertEqual(m['nome'], 'Semana de prova')
        self.assertEqual([(i['dia'], i['start_min'], i['title']) for i in m['blocos']], [(1, 480, 'Gramática'), (3, 600, 'Leitura')])
        self.assertIn('Semana de prova', p.inner_text('#modelos-janela .modelo-item'))
        self.assertIn('2 blocos', p.inner_text('#modelos-janela .modelo-item'))

    def test_nome_vazio_repetido_e_semana_vazia(self):
        self.entrar(blocks=[B('2026-11-16', 480)], modelos=[{'id': 'M1', 'nome': 'Rotina', 'blocos': []}]); p = self.page
        self.abrir(); self.page.click('#org-aba-salvar')
        p.click('#modelo-salvar')
        self.assertEqual(p.inner_text('#modelo-erro'), 'Dê um nome ao modelo.')
        p.evaluate("() => { window.__confirmOriginal = window.confirm; window.confirm = () => false; }")  # o harness aceita tudo
        p.fill('#modelo-nome', ' rotina '); p.click('#modelo-salvar')
        self.assertEqual(self.db()['modelos'][0]['blocos'], [])
        p.evaluate("() => { window.confirm = window.__confirmOriginal; }")
        p.click('#modelo-salvar')
        p.wait_for_function("window.__memdb.modelos[0].blocos.length === 1")
        self.assertEqual(len(self.db()['modelos']), 1)
        p.keyboard.press('Escape')
        p.click('#sem-prox'); self.abrir(); p.click('#org-aba-salvar')
        p.fill('#modelo-nome', 'Vazia'); p.click('#modelo-salvar')
        self.assertEqual(p.inner_text('#modelo-erro'), 'Esta semana não tem blocos para salvar.')

    def test_excluir_modelo(self):
        self.entrar(modelos=[{'id': 'M1', 'nome': 'Rotina', 'blocos': []}]); p = self.page
        self.abrir()
        p.click('.modelo-item[data-modelo="M1"] .modelo-excluir')
        p.wait_for_function("window.__memdb.modelos.length === 0")
        self.assertEqual(p.locator('.modelo-item').count(), 0)


ITENS = [{'dia': 1, 'start_min': 420, 'end_min': 480, 'kind': 'commitment', 'title': 'Do modelo seg', 'category_id': None, 'card_id': None, 'item_id': None, 'lembrete_min': None, 'commitment_id': None},
         {'dia': 4, 'start_min': 420, 'end_min': 480, 'kind': 'commitment', 'title': 'Do modelo qui', 'category_id': None, 'card_id': None, 'item_id': None, 'lembrete_min': None, 'commitment_id': None}]


class TestAplicarModelo(ModelosBase):
    def preparar(self):
        self.entrar(modelos=[{'id': 'M1', 'nome': 'Rotina', 'blocos': ITENS}], blocks=[
            B('2026-11-17', 480, titulo='Ter passado'), B('2026-11-19', 480, titulo='Qui planejado'),
            B('2026-11-20', 480, 'done', titulo='Sex cumprido'), B('2026-11-21', 480, 'missed', titulo='Sab nao feito'),
            B('2026-11-23', 480, titulo='Prox planejado'), B('2026-11-24', 480, 'done', titulo='Prox cumprido')])

    def aplicar(self):
        p = self.page
        self.abrir(); p.click('.modelo-item[data-modelo="M1"] .modelo-escolher'); p.click('#modelo-aplicar')
        p.wait_for_selector('#modelo-aviso')

    def test_semana_seguinte_com_as_caixas_marcadas(self):
        self.preparar(); p = self.page
        p.click('#sem-prox'); self.aplicar()
        self.assertTrue(p.is_checked('#modelo-manter-cumpridos')); self.assertTrue(p.is_checked('#modelo-manter-nao-feitos'))
        self.assertIn('Manter os blocos marcados como cumpridos', p.inner_text('#modelo-aviso'))
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Sai 1 planejado.')
        p.uncheck('#modelo-manter-cumpridos')
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Saem 1 planejado e 1 cumprido.')
        p.check('#modelo-manter-cumpridos')
        p.click('#modelo-confirmar')
        p.wait_for_function("window.__memdb.blocks.some(b => b.title === 'Do modelo qui')")
        self.assertEqual(self.blocos('2026-11-23', '2026-11-29'), [
            ('2026-11-23', 420, 'Do modelo seg', 'planned'), ('2026-11-24', 480, 'Prox cumprido', 'done'), ('2026-11-26', 420, 'Do modelo qui', 'planned')])

    def test_semana_atual_nao_mexe_nos_dias_passados_e_desmarcados_saem(self):
        self.preparar(); p = self.page
        self.aplicar()
        p.uncheck('#modelo-manter-cumpridos'); p.uncheck('#modelo-manter-nao-feitos')
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Saem 1 planejado, 1 cumprido e 1 não feito.')
        p.click('#modelo-confirmar')
        p.wait_for_function("window.__memdb.blocks.some(b => b.title === 'Do modelo qui')")
        self.assertEqual(self.blocos('2026-11-16', '2026-11-22'), [('2026-11-17', 480, 'Ter passado', 'planned'), ('2026-11-19', 420, 'Do modelo qui', 'planned')])

    def test_cancelar_nao_muda_nada(self):
        self.preparar(); p = self.page
        antes = self.blocos('2026-11-16', '2026-11-29')
        self.aplicar(); p.click('#modelo-cancelar')
        self.assertEqual(self.blocos('2026-11-16', '2026-11-29'), antes)


class TestLimparEOrganizar(ModelosBase):
    def preparar(self):
        self.entrar(blocks=[
            B('2026-11-17', 480, titulo='Ter passado'), B('2026-11-19', 480, titulo='Qui planejado'), B('2026-11-19', 600, 'done', titulo='Qui cumprido'),
            B('2026-11-20', 480, titulo='Sex planejado')])

    def test_botao_chama_organizar_e_dias_passados_ficam_desativados(self):
        self.preparar(); p = self.page
        self.assertIn('Organizar', p.inner_text('#semana-modelos'))
        self.abrir(); self.page.click('#org-aba-limpar')
        self.assertEqual(p.inner_text('#modelos-janela .menu-folha > h3'), 'Organizar')
        self.assertEqual(p.input_value('#limpar-dia-escolha'), QUA)
        p.click('#org-limpar-dia-caixa .data-btn'); p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertTrue(p.is_disabled('#pop-data .cal-dia[data-v="2026-11-17"]'))
        self.assertFalse(p.is_disabled('#pop-data .cal-dia[data-v="2026-11-18"]'))

    def test_limpar_dia_remove_so_o_planejado_do_dia(self):
        self.preparar(); p = self.page
        self.abrir(); self.page.click('#org-aba-limpar')
        p.fill('#limpar-dia-escolha', '2026-11-19'); p.click('#limpar-dia')
        p.wait_for_selector('#modelo-aviso')
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Sai 1 planejado.')
        p.click('#modelo-confirmar')
        p.wait_for_function("!window.__memdb.blocks.some(b => b.title === 'Qui planejado' && !b.cancelled)")
        self.assertEqual(self.blocos('2026-11-16', '2026-11-22'), [
            ('2026-11-17', 480, 'Ter passado', 'planned'), ('2026-11-19', 600, 'Qui cumprido', 'done'), ('2026-11-20', 480, 'Sex planejado', 'planned')])

    def test_limpar_semana_nao_mexe_no_passado(self):
        self.preparar(); p = self.page
        self.abrir(); self.page.click('#org-aba-limpar'); self.page.click('#org-limpar-semana'); p.click('#limpar-semana')
        p.wait_for_selector('#modelo-aviso')
        p.uncheck('#modelo-manter-cumpridos')
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Saem 2 planejados e 1 cumprido.')
        p.click('#modelo-confirmar')
        p.wait_for_function("!window.__memdb.blocks.some(b => b.title === 'Sex planejado' && !b.cancelled)")
        self.assertEqual(self.blocos('2026-11-16', '2026-11-22'), [('2026-11-17', 480, 'Ter passado', 'planned')])

    def test_substituir_o_dia_com_modelo_de_dia(self):
        self.entrar(modelos=[{'id': 'D1', 'nome': 'Dia de prova', 'tipo': 'dia', 'blocos': [dict(ITENS[0], dia=1)]}],
                    blocks=[B('2026-11-20', 480, titulo='Sex planejado')]); p = self.page
        self.abrir()
        p.click('.modelo-item[data-modelo="D1"] .modelo-escolher')
        p.fill('#modelo-aplicar-data', '2026-11-20')
        p.click('#modelo-aplicar'); p.wait_for_selector('#modelo-aviso')
        p.click('#modelo-confirmar')
        p.wait_for_function("window.__memdb.blocks.some(b => b.title === 'Do modelo seg' && b.date === '2026-11-20')")
        self.assertEqual(self.blocos('2026-11-20', '2026-11-20'), [('2026-11-20', 420, 'Do modelo seg', 'planned')])

    def test_limpar_dia_tira_tambem_as_fixas_do_dia(self):
        self.entrar(commitments=[{'id': 'F1', 'title': 'Trabalho', 'days': [3, 4], 'start_min': 540, 'end_min': 1080, 'valid_from': '2026-11-01', 'valid_to': None}],
                    blocks=[B('2026-11-19', 480, titulo='Qui planejado')]); p = self.page
        self.abrir(); self.page.click('#org-aba-limpar')
        p.fill('#limpar-dia-escolha', '2026-11-19'); p.click('#limpar-dia')
        p.wait_for_selector('#modelo-aviso')
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Saem 1 planejado e 1 fixa.')
        p.click('#modelo-confirmar')
        p.wait_for_function("window.__memdb.blocks.some(b => b.commitment_id === 'F1' && b.date === '2026-11-19' && b.cancelled)")
        dia = lambda d: [b for b in self.db()['blocks'] if b['date'] == d and not b.get('cancelled')]
        self.assertEqual(dia('2026-11-19'), [])
        self.assertFalse(any(b['commitment_id'] == 'F1' and b['date'] == '2026-11-18' for b in self.db()['blocks'] if b.get('commitment_id')))

    def test_uma_semana_usa_a_lista_de_semanas_e_um_dia_o_calendario(self):
        self.entrar(blocks=[B('2026-11-24', 480, titulo='Prox planejado'), B('2026-11-19', 480, titulo='Qui planejado')]); p = self.page
        self.abrir(); self.page.click('#org-aba-limpar')
        self.assertTrue(p.is_visible('#org-limpar-dia-caixa')); self.assertTrue(p.is_hidden('#org-limpar-qual-semana'))
        self.page.click('#org-limpar-semana')
        self.assertTrue(p.is_hidden('#org-limpar-dia-caixa')); self.assertTrue(p.is_visible('#org-limpar-qual-semana'))
        self.assertEqual(p.input_value('#limpar-semana-escolha'), '2026-11-16')
        p.select_option('#limpar-semana-escolha', '2026-11-23')
        p.click('#limpar-semana'); p.wait_for_selector('#modelo-aviso')
        self.assertEqual(p.inner_text('#modelo-contagem'), 'Sai 1 planejado.')
        p.click('#modelo-confirmar')
        p.wait_for_function("!window.__memdb.blocks.some(b => b.title === 'Prox planejado' && !b.cancelled)")
        self.assertEqual(self.blocos('2026-11-16', '2026-11-22'), [('2026-11-19', 480, 'Qui planejado', 'planned')])

    def test_titulos_e_abas_de_modelos(self):
        self.entrar(modelos=[{'id': 'M1', 'nome': 'Rotina', 'blocos': []}, {'id': 'D1', 'nome': 'Dia de prova', 'tipo': 'dia', 'blocos': []}]); p = self.page
        self.abrir()
        self.assertEqual([t.strip() for t in p.locator('#modelos-janela .org-aba').all_inner_texts()], ['Modelos', 'Salvar', 'Limpar'])
        self.assertTrue(p.is_visible('#org-painel-modelos')); self.assertTrue(p.is_hidden('#org-painel-limpar'))
        self.assertEqual(p.locator('.modelo-item').count(), 1)
        self.assertEqual(p.get_attribute('.modelo-item', 'data-modelo'), 'D1')
        p.click('#modelos-aba-semana')
        self.assertEqual(p.get_attribute('.modelo-item', 'data-modelo'), 'M1')
        self.assertIn('Semanas (1)', p.inner_text('#modelos-aba-semana'))


class TestModeloSempreComFixas(ModelosBase):
    def test_dia_so_com_fixa_salva_sem_perguntar_e_erro_some_ao_digitar(self):
        self.entrar(commitments=[{'id': 'F1', 'title': 'Trabalho', 'days': [3, 4], 'start_min': 540, 'end_min': 1080, 'valid_from': '2026-11-01', 'valid_to': None}]); p = self.page
        self.abrir(); self.page.click('#org-aba-salvar'); self.page.click('#org-salvar-dia')
        p.evaluate("() => { window.__perguntas = 0; window.confirm = () => { window.__perguntas += 1; return true; }; }")
        p.fill('#modelo-dia-escolha', '2026-11-19')
        p.click('#modelo-dia-salvar')
        self.assertEqual(p.inner_text('#modelo-erro'), 'Dê um nome ao modelo de dia.')
        p.fill('#modelo-dia-nome', 'Terça habitual')
        self.assertEqual(p.inner_text('#modelo-erro'), '')
        p.click('#modelo-dia-salvar')
        p.wait_for_function("window.__memdb.modelos.length === 1")
        self.assertEqual(p.evaluate("window.__perguntas"), 0)
        self.assertEqual(self.db()['modelos'][0]['blocos'][0]['title'], 'Trabalho')


class TestLimparDaquiParaFrente(ModelosBase):
    FIXA = {'id': 'F1', 'title': 'Inglês', 'days': [2, 4, 6], 'start_min': 1200, 'end_min': 1260, 'valid_from': '2026-11-01', 'valid_to': None}

    def abrir_frente(self):
        p = self.page
        self.abrir(); p.click('#org-aba-limpar'); p.click('#org-limpar-frente')
        p.wait_for_selector('#org-limpar-frente-caixa', state='visible')
        return p

    def dias(self, *ligados):
        p = self.page
        for i in range(1, 8):
            b = p.locator(f'#org-limpar-frente-caixa .org-dia[data-dia="{i}"]')
            if (b.get_attribute('aria-pressed') == 'true') != (i in ligados): b.click()

    def test_comeca_em_hoje_com_todos_os_dias_e_mostra_o_resumo(self):
        self.entrar(commitments=[self.FIXA], blocks=[B('2026-11-20', 480, titulo='Avulso')]); p = self.abrir_frente()
        self.assertIn('Hoje', p.inner_text('#org-limpar-frente-caixa .chip-data'))
        self.assertEqual(p.locator('#org-limpar-frente-caixa .org-dia[aria-pressed="true"]').count(), 7)
        self.assertEqual(p.inner_text('#frente-limpar'), 'Limpar daqui para frente')
        self.assertIn('1 bloco planejado sai', p.inner_text('#frente-resumo'))
        self.assertIn('1 compromisso para de repetir nesses dias (Inglês)', p.inner_text('#frente-resumo'))
        self.dias()
        self.assertTrue(p.locator('#frente-limpar').is_disabled())

    def test_limpar_tercas_e_quintas_divide_a_fixa_e_tira_os_planejados(self):
        self.entrar(commitments=[self.FIXA], blocks=[
            B('2026-11-19', 480, titulo='Qui avulso'), B('2026-11-26', 480, titulo='Qui marcado', status='done'),
            B('2026-11-21', 480, titulo='Sab avulso'), B('2026-11-17', 480, titulo='Ter passado')]); p = self.abrir_frente()
        self.dias(2, 4)
        self.assertEqual(p.inner_text('#frente-limpar'), 'Limpar terças e quintas')
        p.click('#frente-limpar')
        p.wait_for_selector('#modelos-janela', state='detached')
        # A regra antiga sai; sábado segue numa regra nova a partir de hoje.
        cs = self.db()['commitments']
        self.assertEqual([(c['days'], c['valid_from'], c['valid_to'], c['title']) for c in cs], [([6], QUA, None, 'Inglês')])
        # Os dias que já passaram viram blocos comuns, sem regra (ter/qui/sáb de 01/11 a 17/11).
        ingles = sorted(b['date'] for b in self.db()['blocks'] if b['title'] == 'Inglês')
        self.assertEqual(ingles, ['2026-11-03', '2026-11-05', '2026-11-07', '2026-11-10', '2026-11-12', '2026-11-14', '2026-11-17'])
        self.assertTrue(all(b['commitment_id'] is None for b in self.db()['blocks'] if b['title'] == 'Inglês'))
        titulos = sorted({b['title'] for b in self.db()['blocks'] if not b.get('cancelled')} - {'Inglês'})
        self.assertEqual(titulos, ['Qui marcado', 'Sab avulso', 'Ter passado'])
        # Na semana na tela: Inglês some na quinta e continua no sábado.
        self.assertEqual(p.locator('.dia[data-data="2026-11-19"] .bloco', has_text='Inglês').count(), 0)
        self.assertEqual(p.locator('.dia[data-data="2026-11-21"] .bloco', has_text='Inglês').count(), 1)
        # A terça passada ficou como bloco comum: ao abrir, "Repetir toda semana" vem desmarcado.
        p.click('.dia[data-data="2026-11-17"] .bloco:has-text("Inglês") .bloco-cabeca'); p.wait_for_selector('#folha-bloco')
        self.assertFalse(p.is_checked('#bloco-repetir'))

    def test_sem_manter_marcados_tira_tambem_os_marcados(self):
        self.entrar(blocks=[B('2026-11-26', 480, titulo='Qui marcado', status='done')]); p = self.abrir_frente()
        self.dias(4)
        p.uncheck('#frente-manter')
        self.assertIn('1 bloco marcado sai', p.inner_text('#frente-resumo'))
        p.click('#frente-limpar')
        p.wait_for_function("window.__memdb.blocks.length === 0")

    def test_data_de_inicio_pode_ser_trocada(self):
        self.entrar(commitments=[self.FIXA]); p = self.abrir_frente()
        p.fill('#frente-de', '2026-12-01')
        p.wait_for_function("document.querySelector('#org-limpar-frente-caixa .chip-data').innerText.includes('1 de dez.')")
        self.assertIn('a partir de terça-feira, 1 de dezembro', p.inner_text('#frente-resumo'))


class TestEscolhasComTema(ModelosBase):
    def test_qual_dia_de_salvar_abre_o_calendario_e_aceita_dia_que_passou(self):
        self.entrar(); p = self.page
        self.abrir(); p.click('#org-aba-salvar'); p.click('#org-salvar-dia')
        self.assertEqual(p.eval_on_selector('#modelo-dia-escolha', 'e => getComputedStyle(e).opacity'), '0')
        self.assertEqual(p.input_value('#modelo-dia-escolha'), QUA)   # hoje, que está na semana mostrada
        p.click('#org-salvar-dia-caixa .data-btn'); p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertFalse(p.is_disabled('#pop-data .cal-dia[data-v="2026-11-17"]'))   # guardar um dia que passou pode
        p.click('#pop-data .cal-dia[data-v="2026-11-17"]'); p.click('#pop-ok')
        self.assertEqual(p.input_value('#modelo-dia-escolha'), '2026-11-17')
        self.assertIn('ter, 17 de nov.', p.inner_text('#org-salvar-dia-caixa .data-btn'))

    def test_semana_passada_aparece_desativada_na_lista_de_semanas(self):
        self.entrar(); p = self.page
        self.abrir(); p.click('#org-aba-limpar'); p.click('#org-limpar-semana')
        caixa = '#org-painel-limpar .sel-caixa:has(#limpar-semana-escolha)'
        p.click(f'{caixa} .sel-btn')
        self.assertTrue(p.locator(f'{caixa} .sel-opcao >> nth=0').is_disabled())
        p.click(f'{caixa} .sel-opcao:has-text("23 a 29")')
        self.assertEqual(p.input_value('#limpar-semana-escolha'), '2026-11-23')


class TestAplicarSemRepeticao(ModelosBase):
    """Um campo de dia (ou de semana) e um Aplicar só para a lista toda: toca no modelo, escolhe quando e aplica."""
    DIAS = [{'id': 'D1', 'nome': 'Segunda-feira habitual', 'tipo': 'dia', 'blocos': [dict(ITENS[0], dia=1)]},
            {'id': 'D2', 'nome': 'Terça-feira habitual', 'tipo': 'dia', 'blocos': [dict(ITENS[1], dia=1)]}]
    ESCOLHER = '.modelo-item[data-modelo="{}"] .modelo-escolher'

    def marcado(self, mid):
        return self.page.get_attribute(self.ESCOLHER.format(mid), 'aria-pressed')

    def test_um_campo_e_um_aplicar_para_a_lista_toda(self):
        self.entrar(modelos=self.DIAS); p = self.page
        self.abrir()
        self.assertEqual(p.locator('#org-painel-modelos .modelo-item').count(), 2)
        self.assertEqual(p.locator('#org-painel-modelos .modelo-item select, #org-painel-modelos .modelo-item .data-caixa').count(), 0)
        self.assertEqual(p.locator('#org-painel-modelos button:text-is("Aplicar")').count(), 1)
        self.assertEqual(p.inner_text('#org-aplicar-caixa .org-rotulo'), 'Em qual dia')
        self.assertTrue(p.is_disabled('#modelo-aplicar'))            # nenhum modelo escolhido ainda
        self.assertEqual(p.eval_on_selector('#modelo-aplicar', 'e => getComputedStyle(e).opacity'), '0.45')   # e parece desativado
        p.click(self.ESCOLHER.format('D2'))
        self.assertEqual((self.marcado('D1'), self.marcado('D2')), ('false', 'true'))
        self.assertFalse(p.is_disabled('#modelo-aplicar'))
        p.click(self.ESCOLHER.format('D1'))                           # troca de modelo
        self.assertEqual((self.marcado('D1'), self.marcado('D2')), ('true', 'false'))
        self.assertEqual(p.input_value('#modelo-aplicar-data'), QUA)
        p.click('#org-aplicar-caixa .data-btn'); p.wait_for_selector('#pop-data .pop', state='visible')
        self.assertTrue(p.is_disabled('#pop-data .cal-dia[data-v="2026-11-17"]'))   # dia que passou não muda
        p.click('#pop-data .cal-nav[aria-label="Próximo mês"]'); p.click('#pop-data .cal-dia[data-v="2026-12-07"]'); p.click('#pop-ok')
        p.click('#modelo-aplicar'); p.wait_for_selector('#modelo-aviso')
        self.assertIn('Aplicar "Segunda-feira habitual"', p.inner_text('#modelo-aviso'))
        p.click('#modelo-confirmar')
        p.wait_for_function("window.__memdb.blocks.some(b => b.title === 'Do modelo seg' && b.date === '2026-12-07')")

    def test_um_modelo_so_ja_vem_escolhido(self):
        self.entrar(modelos=self.DIAS[:1]); p = self.page
        self.abrir()
        self.assertEqual(self.marcado('D1'), 'true')
        self.assertFalse(p.is_disabled('#modelo-aplicar'))

    def test_modelos_de_semana_usam_a_lista_de_semanas(self):
        self.entrar(modelos=[{'id': 'M1', 'nome': 'Rotina', 'blocos': ITENS}, {'id': 'M2', 'nome': 'Provas', 'blocos': ITENS}]); p = self.page
        self.abrir()                                                  # só modelos de semana: abre em Semanas
        self.assertEqual(p.inner_text('#org-aplicar-caixa .org-rotulo'), 'Em qual semana')
        self.assertTrue(p.is_hidden('#org-aplicar-caixa .data-caixa'))
        self.assertEqual(p.input_value('#modelo-aplicar-semana'), '2026-11-16')
        p.click(self.ESCOLHER.format('M2'))
        p.select_option('#modelo-aplicar-semana', '2026-11-23')
        p.click('#modelo-aplicar'); p.wait_for_selector('#modelo-aviso')
        self.assertIn('Aplicar "Provas" em 23 a 29', p.inner_text('#modelo-aviso'))

    def test_trocar_dias_e_semanas_troca_o_campo_e_a_escolha(self):
        self.entrar(modelos=self.DIAS + [{'id': 'M1', 'nome': 'Rotina', 'blocos': ITENS}]); p = self.page
        self.abrir(); p.click(self.ESCOLHER.format('D2'))
        p.click('#modelos-aba-semana')
        self.assertEqual(p.inner_text('#org-aplicar-caixa .org-rotulo'), 'Em qual semana')
        self.assertEqual(self.marcado('M1'), 'true')                  # o único modelo de semana já vem escolhido
        p.click('#modelos-aba-dia')
        self.assertEqual((self.marcado('D1'), self.marcado('D2')), ('false', 'false'))
        self.assertTrue(p.is_disabled('#modelo-aplicar'))

    def test_excluir_o_modelo_escolhido(self):
        self.entrar(modelos=self.DIAS); p = self.page
        self.abrir(); p.click(self.ESCOLHER.format('D2'))
        p.click('.modelo-item[data-modelo="D2"] .modelo-excluir')
        p.wait_for_function("window.__memdb.modelos.length === 1")
        self.assertEqual(self.marcado('D1'), 'true')                  # sobrou um só: fica escolhido
        self.assertFalse(p.is_disabled('#modelo-aplicar'))

    def test_sem_modelos_nao_aparece_o_campo_nem_o_aplicar(self):
        self.entrar(); p = self.page
        self.abrir()
        self.assertTrue(p.is_hidden('#org-aplicar-caixa'))


class TestLimparEmVermelho(ModelosBase):
    def vermelho(self):
        return self.page.evaluate("""() => { const t = document.createElement('span'); t.style.color = 'var(--nao-feito)';
          document.body.append(t); const c = getComputedStyle(t).color; t.remove(); return c; }""")

    def test_botoes_de_limpar_do_organizar_sao_vermelhos(self):
        self.entrar(blocks=[B('2026-11-19', 480)]); p = self.page
        self.abrir(); p.click('#org-aba-limpar')
        for modo, sel in (('dia', '#limpar-dia'), ('semana', '#limpar-semana'), ('frente', '#frente-limpar')):
            p.click(f'#org-limpar-{modo}')
            self.assertIn('perigo', p.get_attribute(sel, 'class'), sel)
            self.assertEqual(p.eval_on_selector(sel, 'e => [getComputedStyle(e).color, getComputedStyle(e).borderTopColor]'), [self.vermelho()] * 2, sel)

    def test_confirmar_limpar_e_vermelho_e_aplicar_nao(self):
        self.entrar(blocks=[B('2026-11-19', 480)], modelos=[{'id': 'D1', 'nome': 'Dia', 'tipo': 'dia', 'blocos': [dict(ITENS[0], dia=1)]}]); p = self.page
        self.abrir(); p.click('#org-aba-limpar'); p.click('#limpar-dia'); p.wait_for_selector('#modelo-aviso')
        self.assertEqual(p.inner_text('#modelo-confirmar'), 'Limpar dia')
        self.assertIn('perigo', p.get_attribute('#modelo-confirmar', 'class'))
        self.assertEqual(p.eval_on_selector('#modelo-confirmar', 'e => getComputedStyle(e).color'), self.vermelho())
        p.click('#modelo-cancelar')
        self.abrir(); p.click('#modelo-aplicar'); p.wait_for_selector('#modelo-aviso')
        self.assertNotIn('perigo', p.get_attribute('#modelo-confirmar', 'class'))
        self.assertIn('btn-principal', p.get_attribute('#modelo-confirmar', 'class'))
