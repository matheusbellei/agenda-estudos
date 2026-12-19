from test_planejar import PlanejarBase
from test_calendario import SEG, TER

# Blocos longos de fundo (o "Expediente" de segunda, o "Descansar" de segunda).
EXP = dict(id='cE', kind='commitment', title='Expediente', date=SEG, start_min=462, end_min=1050)
V_EXP = 'cE'
EXP_DESC = dict(id='cD', kind='commitment', title='Descansar', date=SEG, start_min=540, end_min=960)


class TestSobreposicao(PlanejarBase):
    def caixa(self, sel):
        return self.page.locator(sel).bounding_box()

    def z(self, sel):
        return int(self.page.eval_on_selector(sel, 'e => getComputedStyle(e).zIndex') or 0)

    def bloco_sel(self, ident, dia=SEG):
        return f'.dia[data-data="{dia}"] .bloco[data-bloco="{ident}"]'

    def test_semana_estudo_dentro_do_expediente_fica_por_cima_largura_inteira(self):
        self.semear(blocos=[dict(id='bE', kind='commitment', title='Inglês', date=SEG, start_min=720, end_min=780), EXP])
        exp, est = self.caixa(self.bloco_sel(V_EXP)), self.caixa(self.bloco_sel('bE'))
        self.assertAlmostEqual(est['x'], exp['x'], delta=2)
        self.assertAlmostEqual(est['width'], exp['width'], delta=2)
        self.assertGreater(self.z(self.bloco_sel('bE')), self.z(self.bloco_sel(V_EXP)))
        self.assertIn('bloco-fundo', self.page.get_attribute(self.bloco_sel(V_EXP), 'class'))
        self.assertNotIn('bloco-fundo', self.page.get_attribute(self.bloco_sel('bE'), 'class'))

    def test_semana_mesmo_inicio_lado_a_lado_e_titulo_do_expediente_abre(self):
        self.semear(blocos=[dict(id='bE', kind='commitment', title='Inglês', date=SEG, start_min=462, end_min=540), EXP])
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
        self.semear(blocos=[dict(EXP, id='cE-ter', date=TER)])
        p = self.page
        p.click(f'.dia[data-data="{TER}"] .faixa[data-inicio="1080"]', position={'x': 3, 'y': 60})
        self.folha_aberta()
        p.fill('#bloco-titulo', 'Outro'); p.fill('#bloco-inicio', '08:30'); p.fill('#bloco-fim', '09:30')
        p.dispatch_event('#bloco-inicio', 'change')
        self.assertEqual(p.locator('#bloco-aviso').count(), 0)
        p.click('#bloco-salvar')
        p.wait_for_function("window.__memdb.blocks.length === 2")


AZUL = dict(id='azul', name='Azul', color='#3E6FB0')
PROPS = ['backgroundColor', 'color', 'fontSize', 'fontWeight', 'borderTopLeftRadius', 'borderTopStyle', 'borderTopWidth', 'borderTopColor', 'paddingLeft', 'paddingRight']


def media(png, caixa):
    """Cor média (r, g, b) de uma região da imagem."""
    from PIL import Image, ImageStat
    import io
    img = Image.open(io.BytesIO(png)).convert('RGB').crop(caixa)
    return ImageStat.Stat(img).mean


class TestBlocoPequeno(PlanejarBase):
    """Todo bloco é um compromisso comum: o de 5 min tem o visual do de 30 min, só não pode cobrir os vizinhos."""

    def sel(self, ident, dia=SEG):
        return f'.dia[data-data="{dia}"] .bloco[data-bloco="{ident}"]'

    def caixa(self, ident):
        return self.page.locator(self.sel(ident)).bounding_box()

    def estilo(self, ident):
        return self.page.eval_on_selector(self.sel(ident), '(e, ps) => { const c = getComputedStyle(e); return Object.fromEntries(ps.map((p) => [p, c[p]])); }', PROPS)

    def test_bloco_que_comeca_quando_outro_termina_fica_abaixo_dele(self):
        self.semear(blocos=[dict(id='bA', kind='commitment', title='Descanso', date=SEG, start_min=1200, end_min=1320),
                            dict(id='bM', kind='commitment', title='Orar antes de dormir', date=SEG, start_min=1320, end_min=1325)])
        a, m = self.caixa('bA'), self.caixa('bM')
        self.assertGreaterEqual(m['y'], a['y'] + a['height'] - 1)

    def test_bloco_logo_antes_de_outro_termina_acima_dele_sem_encostar(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Oração ao acordar', date=SEG, start_min=535, end_min=540),
                            dict(id='bD', kind='commitment', title='Descansar', date=SEG, start_min=540, end_min=600)])
        m, d = self.caixa('bM'), self.caixa('bD')
        self.assertLessEqual(m['y'] + m['height'], d['y'] - 2)

    def test_bloco_solto_fica_no_seu_horario(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Avisar', date=SEG, start_min=690, end_min=695),
                            dict(id='bH', kind='commitment', title='Hora cheia', date=SEG, start_min=720, end_min=780)])
        m, h = self.caixa('bM'), self.caixa('bH')
        self.assertLess(m['y'], h['y'])
        self.assertAlmostEqual(h['y'] - m['y'], 30 * 1.1 - 4 + 4, delta=2)

    def test_bloco_curto_dentro_de_bloco_de_fundo_logo_antes_dele_nao_cobre_o_comeco(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Oração ao acordar', date=SEG, start_min=535, end_min=540), EXP_DESC])
        m, d = self.caixa('bM'), self.page.locator(f'.dia[data-data="{SEG}"] .bloco[data-bloco="cD"]').bounding_box()
        self.assertLessEqual(m['y'] + m['height'], d['y'] - 2)

    def test_bloco_sem_espaco_antes_empurra_o_seguinte_para_baixo(self):
        self.semear(blocos=[dict(id='bA', kind='commitment', title='Antes', date=SEG, start_min=480, end_min=535),
                            dict(id='bM', kind='commitment', title='Curto', date=SEG, start_min=535, end_min=540),
                            dict(id='bD', kind='commitment', title='Depois', date=SEG, start_min=540, end_min=620)])
        a, m, d = self.caixa('bA'), self.caixa('bM'), self.caixa('bD')
        self.assertGreaterEqual(m['y'], a['y'] + a['height'] - 1)
        self.assertGreaterEqual(d['y'], m['y'] + m['height'] + 2)

    def test_fila_de_blocos_pequenos_nao_se_cobre(self):
        self.semear(blocos=[dict(id='bA', kind='commitment', title='Antes', date=SEG, start_min=480, end_min=535),
                            dict(id='b1', kind='commitment', title='Um', date=SEG, start_min=535, end_min=540),
                            dict(id='b2', kind='commitment', title='Dois', date=SEG, start_min=540, end_min=545),
                            dict(id='bD', kind='commitment', title='Depois', date=SEG, start_min=545, end_min=620)])
        a, b1, b2, d = (self.caixa(i) for i in ('bA', 'b1', 'b2', 'bD'))
        for de, para in ((a, b1), (b1, b2), (b2, d)):
            self.assertGreaterEqual(para['y'], de['y'] + de['height'] + 2)

    def test_bloco_pequeno_tem_a_cor_da_tag_como_o_de_30_min(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bM', kind='commitment', title='Avisar', category_id='azul', date=SEG, start_min=690, end_min=695),
            dict(id='bT', kind='commitment', title='Meia hora', category_id='azul', date=SEG, start_min=750, end_min=780)])
        pequeno, meia = self.estilo('bM'), self.estilo('bT')
        self.assertEqual(pequeno['backgroundColor'], 'rgb(62, 111, 176)')
        self.assertEqual(pequeno['backgroundColor'], meia['backgroundColor'])

    def test_bloco_pequeno_tem_o_mesmo_visual_do_de_30_min_em_qualquer_estado(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='p1', kind='commitment', title='Avisar', category_id='azul', date=SEG, start_min=690, end_min=695),
            dict(id='g1', kind='commitment', title='Meia hora', category_id='azul', date=SEG, start_min=750, end_min=780),
            dict(id='p2', kind='commitment', title='Avisar', category_id='azul', date=SEG, start_min=810, end_min=815, status='done'),
            dict(id='g2', kind='commitment', title='Meia hora', category_id='azul', date=SEG, start_min=870, end_min=900, status='done'),
            dict(id='p3', kind='commitment', title='Avisar', category_id='azul', date=SEG, start_min=930, end_min=935, status='missed'),
            dict(id='g3', kind='commitment', title='Meia hora', category_id='azul', date=SEG, start_min=990, end_min=1020, status='missed')])
        for pequeno, meia in (('p1', 'g1'), ('p2', 'g2'), ('p3', 'g3')):
            self.assertEqual(self.estilo(pequeno), self.estilo(meia), f'{pequeno} x {meia}')
            self.assertAlmostEqual(self.caixa(pequeno)['height'], self.caixa(meia)['height'], delta=1)

    def test_bloco_pequeno_cumprido_e_nao_feito_ficam_verde_e_vermelho(self):
        self.semear(blocos=[dict(id='bC', kind='commitment', title='Feito', date=SEG, start_min=690, end_min=695, status='done'),
                            dict(id='bN', kind='commitment', title='Faltou', date=SEG, start_min=750, end_min=755, status='missed')])
        cor = lambda i: self.page.eval_on_selector(self.sel(i), 'e => getComputedStyle(e).backgroundColor')
        raiz = lambda v: self.page.evaluate("v => { const e = document.createElement('i'); e.style.background = `var(${v})`; document.body.append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c; }", v)
        self.assertEqual(cor('bC'), raiz('--verde-claro'))
        self.assertEqual(cor('bN'), raiz('--rosa-claro'))

    def test_vao_livre_fica_abaixo_do_bloco_pequeno_e_o_texto_nao_e_cortado(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Avisar', date=SEG, start_min=600, end_min=605),
                            dict(id='bD', kind='commitment', title='Depois', date=SEG, start_min=700, end_min=760)])
        m = self.caixa('bM')
        livre = self.page.locator(f'.dia[data-data="{SEG}"] .livre[data-inicio="605"]').bounding_box()
        self.assertGreaterEqual(livre['y'], m['y'] + m['height'] + 2)
        self.assertGreaterEqual(livre['height'], 18)

    def test_vao_livre_coberto_pelo_bloco_pequeno_some(self):
        self.semear(blocos=[dict(id='bM', kind='commitment', title='Avisar', date=SEG, start_min=600, end_min=605),
                            dict(id='bD', kind='commitment', title='Depois', date=SEG, start_min=625, end_min=700)])
        self.assertEqual(self.page.locator(f'.dia[data-data="{SEG}"] .livre[data-inicio="605"]').count(), 0)

    def test_bloco_por_baixo_de_outro_tem_a_cor_da_tag_mais_clara(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bF', kind='commitment', title='Expediente', category_id='azul', date=SEG, start_min=540, end_min=840),
            dict(id='bG', kind='commitment', title='Dentro', category_id='azul', date=SEG, start_min=660, end_min=720),
            dict(id='nF', kind='commitment', title='Sem tag', date=TER, start_min=540, end_min=840),
            dict(id='nG', kind='commitment', title='Dentro', date=TER, start_min=660, end_min=720)])
        for ident, dia in (('bF', SEG), ('nF', TER)):
            self.assertIn('bloco-fundo', self.page.get_attribute(self.sel(ident, dia), 'class'))

        def cor_de(ident, dia):
            loc = self.page.locator(self.sel(ident, dia))
            png = loc.screenshot()
            from PIL import Image
            import io
            w, h = Image.open(io.BytesIO(png)).size
            return media(png, (8, h - 40, 40, h - 10))

        for tema in ('claro', 'escuro'):
            self.page.evaluate("t => document.documentElement.setAttribute('data-tema', t)", tema)
            com_tag, sem_tag = cor_de('bF', SEG), cor_de('nF', TER)
            self.assertGreater(com_tag[2], com_tag[0], f'{tema}: com tag tende ao azul {com_tag}')
            self.assertGreater(sem_tag[0], sem_tag[2], f'{tema}: sem tag continua neutro {sem_tag}')
        self.page.evaluate("document.documentElement.setAttribute('data-tema', 'claro')")
        claro = cor_de('bF', SEG)
        self.assertGreater(sum(claro), 3 * 105, 'mais claro que a cor da tag')

    def test_bloco_por_baixo_de_outro_tem_borda_tracejada_fininha_e_nao_forte(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bF', kind='commitment', title='Expediente', category_id='azul', date=SEG, start_min=540, end_min=840),
            dict(id='bG', kind='commitment', title='Dentro', category_id='azul', date=SEG, start_min=660, end_min=720),
            dict(id='bF2', kind='commitment', title='Feito', category_id='azul', date=TER, start_min=540, end_min=840, status='done'),
            dict(id='bG2', kind='commitment', title='Dentro', category_id='azul', date=TER, start_min=660, end_min=720)])
        borda = lambda i, dia: self.page.eval_on_selector(self.sel(i, dia), "e => { const c = getComputedStyle(e); return [c.borderTopStyle, c.borderTopWidth, c.boxShadow]; }")
        for ident, dia in (('bF', SEG), ('bF2', TER)):
            estilo, largura, sombra = borda(ident, dia)
            self.assertEqual(estilo, 'dashed', ident)
            self.assertLessEqual(float(largura[:-2]), 1.0, ident)
            self.assertEqual(sombra, 'none', ident)

    def test_bloco_por_cima_de_outro_tem_contorno_tracejado_fino_e_sem_moldura(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bF', kind='commitment', title='Expediente', category_id='azul', date=SEG, start_min=540, end_min=840),
            dict(id='bG', kind='commitment', title='Dentro', category_id='azul', date=SEG, start_min=660, end_min=720),
            dict(id='bP', kind='commitment', title='Avisar', category_id='azul', date=SEG, start_min=600, end_min=605)])
        for ident in ('bG', 'bP'):
            estilo, largura, sombra, linha, fundo = self.page.eval_on_selector(self.sel(ident), "e => { const c = getComputedStyle(e); return [c.borderTopStyle, c.borderTopWidth, c.boxShadow, c.borderTopColor, c.backgroundColor]; }")
            self.assertEqual(estilo, 'dashed', f'{ident}: contorno tracejado')
            self.assertLessEqual(float(largura[:-2]), 1.0, f'{ident}: fino')
            self.assertEqual(sombra, 'none', f'{ident}: sem moldura')
            self.assertNotEqual(linha, fundo, f'{ident}: o tracejado aparece sobre a cor do bloco')

    def test_contornos_de_status_sao_tracejado_fino_e_planejado_nao_tem_linha(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bA', kind='commitment', title='Plano', category_id='azul', date=SEG, start_min=480, end_min=540),
            dict(id='bB', kind='commitment', title='Feito', category_id='azul', date=SEG, start_min=600, end_min=660, status='done'),
            dict(id='bC', kind='commitment', title='Faltou', category_id='azul', date=SEG, start_min=720, end_min=780, status='missed')])
        ler = lambda i: self.page.eval_on_selector(self.sel(i), "e => { const c = getComputedStyle(e); return [c.borderTopStyle, c.borderTopWidth, c.boxShadow, c.borderTopColor, c.backgroundColor]; }")
        for ident in ('bB', 'bC'):
            estilo, largura, sombra, _, _ = ler(ident)
            self.assertEqual(estilo, 'dashed', ident)
            self.assertLessEqual(float(largura[:-2]), 1.0, ident)
            self.assertEqual(sombra, 'none', ident)
        _, largura, sombra, linha, fundo = ler('bA')
        self.assertEqual(linha, fundo, 'planejado sozinho: a borda tem a cor do bloco, não aparece')
        self.assertEqual(sombra, 'none')

    def test_bloco_por_baixo_cumprido_continua_verde(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bF', kind='commitment', title='Expediente', category_id='azul', date=SEG, start_min=540, end_min=840, status='done'),
            dict(id='bG', kind='commitment', title='Dentro', category_id='azul', date=SEG, start_min=660, end_min=720)])
        img = self.page.eval_on_selector(self.sel('bF'), 'e => getComputedStyle(e).backgroundImage')
        raiz = self.page.evaluate("() => { const e = document.createElement('i'); e.style.background = 'var(--verde-claro)'; document.body.append(e); const c = getComputedStyle(e).backgroundColor; e.remove(); return c; }")
        self.assertIn(raiz, img)


class TestBlocoPequenoCelular(PlanejarBase):
    LARGURA = 390

    def test_bloco_pequeno_acompanha_o_de_30_min_no_celular(self):
        self.preparar(categories=[AZUL], blocks=[
            dict(id='bM', kind='commitment', title='Avisar', category_id='azul', date=SEG, start_min=690, end_min=695),
            dict(id='bT', kind='commitment', title='Meia hora', category_id='azul', date=SEG, start_min=750, end_min=780)])
        sel = lambda i: f'.dia[data-data="{SEG}"] .bloco[data-bloco="{i}"]'
        pequeno, meia = self.page.locator(sel('bM')).bounding_box(), self.page.locator(sel('bT')).bounding_box()
        self.assertAlmostEqual(pequeno['height'], meia['height'], delta=1)
        tam = lambda i: self.page.eval_on_selector(sel(i), 'e => getComputedStyle(e).fontSize')
        self.assertEqual(tam('bM'), tam('bT'))

    def test_bloco_logo_antes_de_outro_nao_cobre_no_celular(self):
        self.preparar(blocks=[
            dict(id='bA', kind='commitment', title='Antes', date=SEG, start_min=480, end_min=535),
            dict(id='bM', kind='commitment', title='Curto', date=SEG, start_min=535, end_min=540),
            dict(id='bD', kind='commitment', title='Depois', date=SEG, start_min=540, end_min=620)])
        caixa = lambda i: self.page.locator(f'.dia[data-data="{SEG}"] .bloco[data-bloco="{i}"]').bounding_box()
        a, m, d = caixa('bA'), caixa('bM'), caixa('bD')
        self.assertGreaterEqual(m['y'], a['y'] + a['height'] - 1)
        self.assertGreaterEqual(d['y'], m['y'] + m['height'] + 2)
