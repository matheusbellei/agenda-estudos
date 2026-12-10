from test_planejar import PlanejarBase
from test_calendario import SEG, TER

EXP = dict(id='cE', title='Expediente', days=[1, 2, 3, 4, 5], start_min=462, end_min=1050, valid_from=SEG)
V_EXP = f'v:cE:{SEG}'
EXP_DESC = dict(id='cD', title='Descansar', days=[1, 2, 3, 4, 5], start_min=540, end_min=960, valid_from=SEG)


class TestSobreposicao(PlanejarBase):
    def caixa(self, sel):
        return self.page.locator(sel).bounding_box()

    def z(self, sel):
        return int(self.page.eval_on_selector(sel, 'e => getComputedStyle(e).zIndex') or 0)

    def bloco_sel(self, ident, dia=SEG):
        return f'.dia[data-data="{dia}"] .bloco[data-bloco="{ident}"]'

    def test_semana_estudo_dentro_do_expediente_fica_por_cima_largura_inteira(self):
        self.semear(blocos=[dict(id='bE', kind='commitment', title='Inglês', date=SEG, start_min=720, end_min=780)], commitments=[EXP])
        exp, est = self.caixa(self.bloco_sel(V_EXP)), self.caixa(self.bloco_sel('bE'))
        self.assertAlmostEqual(est['x'], exp['x'], delta=2)
        self.assertAlmostEqual(est['width'], exp['width'], delta=2)
        self.assertGreater(self.z(self.bloco_sel('bE')), self.z(self.bloco_sel(V_EXP)))
        self.assertIn('bloco-fundo', self.page.get_attribute(self.bloco_sel(V_EXP), 'class'))
        self.assertNotIn('bloco-fundo', self.page.get_attribute(self.bloco_sel('bE'), 'class'))

    def test_semana_mesmo_inicio_lado_a_lado_e_titulo_do_expediente_abre(self):
        self.semear(blocos=[dict(id='bE', kind='commitment', title='Inglês', date=SEG, start_min=462, end_min=540)], commitments=[EXP])
        p = self.page
        exp, est = self.caixa(self.bloco_sel(V_EXP)), self.caixa(self.bloco_sel('bE'))
        coluna = self.caixa(f'.dia[data-data="{SEG}"] .dia-blocos')
        self.assertLess(exp['width'], coluna['width'] * 0.55)
        self.assertLess(est['width'], coluna['width'] * 0.55)
        self.assertNotAlmostEqual(exp['x'], est['x'], delta=10)
        self.assertTrue(p.is_visible(self.bloco_sel(V_EXP) + ' .bloco-cabeca'))
        p.click(self.bloco_sel(V_EXP) + ' .bloco-cabeca')
        self.folha_aberta()
        self.assertEqual(p.input_value('#bloco-titulo'), 'Expediente')

    def ponto_no_corpo(self, sel_bloco, sel_hora):
        b, h = self.caixa(sel_bloco), self.caixa(sel_hora)
        return b['x'] + b['width'] / 2, h['y'] + 3

    def test_formulario_nao_avisa_sobreposicao(self):
        self.semear(commitments=[EXP])
        p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="1080"]', position={'x': 3, 'y': 60})
        self.folha_aberta()
        p.fill('#bloco-titulo', 'Outro'); p.fill('#bloco-inicio', '08:30'); p.fill('#bloco-fim', '09:30')
        p.dispatch_event('#bloco-inicio', 'change')
        self.assertEqual(p.locator('#bloco-aviso').count(), 0)
        p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.blocks.length === 1")


class TestLembreteFino(PlanejarBase):
    def caixa(self, ident):
        return self.page.locator(f'.dia[data-data="{SEG}"] .bloco[data-bloco="{ident}"]').bounding_box()

    def test_lembrete_que_comeca_quando_outro_bloco_termina_fica_abaixo_dele(self):
        self.semear(blocos=[dict(id='bA', kind='commitment', title='Descanso', date=SEG, start_min=1200, end_min=1320),
                            dict(id='bM', kind='commitment', title='Orar antes de dormir', date=SEG, start_min=1320, end_min=1325)])
        a, m = self.caixa('bA'), self.caixa('bM')
        self.assertGreaterEqual(m['y'], a['y'] + a['height'] - 1)

    def test_lembrete_logo_antes_de_um_bloco_termina_acima_dele_sem_encostar(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Oração ao acordar', date=SEG, start_min=535, end_min=540),
                            dict(id='bD', kind='commitment', title='Descansar', date=SEG, start_min=540, end_min=600)])
        m, d = self.caixa('bM'), self.caixa('bD')
        self.assertLessEqual(m['y'] + m['height'], d['y'] - 2)

    def test_lembrete_solto_fica_no_seu_horario(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Lembrete', date=SEG, start_min=690, end_min=695)])
        m = self.caixa('bM')
        self.assertIsNotNone(m)

    def test_bloco_curto_dentro_de_bloco_de_fundo_logo_antes_dele_nao_cobre_o_comeco(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Oração ao acordar', date=SEG, start_min=535, end_min=540)], commitments=[EXP_DESC])
        m, d = self.caixa('bM'), self.page.locator(f'.dia[data-data="{SEG}"] .bloco[data-bloco="v:cD:{SEG}"]').bounding_box()
        self.assertLessEqual(m['y'] + m['height'], d['y'] - 2)

    def test_bloco_curto_sem_espaco_antes_empurra_o_seguinte_para_baixo(self):
        self.semear(blocos=[dict(id='bA', kind='commitment', title='Antes', date=SEG, start_min=480, end_min=535),
                            dict(id='bM', kind='commitment', title='Curto', date=SEG, start_min=535, end_min=540),
                            dict(id='bD', kind='commitment', title='Depois', date=SEG, start_min=540, end_min=620)])
        a, m, d = self.caixa('bA'), self.caixa('bM'), self.caixa('bD')
        self.assertGreaterEqual(m['y'], a['y'] + a['height'] - 1)
        self.assertGreaterEqual(d['y'], m['y'] + m['height'] + 2)

    def test_bloco_curto_cumprido_e_nao_feito_ficam_verde_e_vermelho(self):
        self.semear(blocos=[dict(id='bC', kind='commitment', title='Feito', date=SEG, start_min=690, end_min=695, status='done'),
                            dict(id='bN', kind='commitment', title='Faltou', date=SEG, start_min=750, end_min=755, status='missed')])
        cor = lambda i: self.page.eval_on_selector(f'.dia[data-data="{SEG}"] .bloco[data-bloco="{i}"]', 'e => getComputedStyle(e).backgroundColor')
        raiz = lambda v: self.page.evaluate("v => { const e = document.createElement('i'); e.style.background = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c; }", v)
        self.assertEqual(cor('bC'), raiz('--verde-claro'))
        self.assertEqual(cor('bN'), raiz('--rosa-claro'))
