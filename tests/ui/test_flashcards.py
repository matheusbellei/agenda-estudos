from harness import UITest

HOJE = '2026-11-16'
BAR = {'id': 'B', 'nome': 'Vocabulário', 'fator': 2.5, 'novos_dia': 20, 'revisoes_dia': 200}


def F(id, frente, verso='', tipo='basico', **kw):
    return dict({'id': id, 'baralho_id': 'B', 'card_id': None, 'tipo': tipo, 'frente': frente, 'verso': verso, 'criado_em': f'2026-11-01T00:00:{len(id):02d}Z'}, **kw)


class FlashBase(UITest):
    def entrar(self, **seeds):
        self.login()
        for t, linhas in seeds.items(): self.seed(t, linhas)
        self.page.reload(); self.page.wait_for_selector('#app', state='visible')

    def escolher_grupo(self, seletor, gid):
        p = self.page
        p.click(f'{seletor}-botao')
        if gid and not p.locator(f'{seletor} [data-grupo="{gid}"]').count():
            p.fill(f'{seletor} .sg-busca', '')
        p.click(f'{seletor} [data-grupo="{gid}"]')

    def destinos(self, seletor):
        p = self.page
        p.click(f'{seletor}-botao')
        # abre todas as pastas fechadas para listar a árvore inteira
        while p.locator(f'{seletor} .sg-seta:has(.ti-chevron-right)').count():
            p.locator(f'{seletor} .sg-seta:has(.ti-chevron-right)').first.click()
        textos = [t.replace('\n', ' ').strip() for t in p.locator(f'{seletor} .sg-linha').all_inner_texts()]
        p.click(f'{seletor}-botao')
        return textos

    def abrir_baralho(self, bid='B'):
        p = self.page
        self.ir('flashcards'); p.click(f'.baralho-item[data-baralho="{bid}"] .baralho-nome'); p.wait_for_selector('#baralho-tela')

    def estudar_baralho(self, bid='B'):
        p = self.page
        self.ir('flashcards'); p.click(f'.baralho-item[data-baralho="{bid}"] .baralho-estudar'); p.wait_for_selector('#tela-flash-sessao', state='visible')

    def lados(self):
        return {(l['flashcard_id'], l['lado']): l for l in self.db()['flash_lados']}


class TestBaralhos(FlashBase):
    def test_criar_baralho_e_flashcard_so_digitar_a_resposta(self):
        self.entrar(); p = self.page
        self.ir('flashcards')
        p.click('#flash-novo-baralho'); p.fill('#baralho-novo-nome', 'Espanhol'); p.click('#baralho-criar')
        p.wait_for_function("window.__memdb.baralhos.length === 1")
        bid = self.db()['baralhos'][0]['id']
        p.wait_for_selector('#baralho-tela')
        p.click('#flash-adicionar'); p.wait_for_selector('#flash-janela')
        # Cartão novo: só "Digitar a resposta" (marcado) e "Escolher alternativa".
        self.assertEqual(p.eval_on_selector_all('#flash-tipo [data-tipo]', 'bs => bs.map(b => [b.dataset.tipo, b.getAttribute("aria-checked")])'), [['digitar', 'true'], ['alternativas', 'false']])
        p.fill('#flash-frente', 'cachorro'); p.fill('#flash-resposta', 'Perro')
        p.click('#flash-salvar'); p.wait_for_selector('#flash-janela', state='detached')
        fs = self.db()['flashcards']
        self.assertEqual([f['tipo'] for f in fs], ['digitar'])
        self.assertTrue(all(f['baralho_id'] == bid and f['card_id'] is None for f in fs))
        self.assertEqual(p.locator('#baralho-tela .flash-item').count(), 1)
        self.ir('flashcards')
        self.assertIn('1 novo', p.inner_text(f'.baralho-item[data-baralho="{bid}"] .baralho-contagem'))
        self.assertEqual(p.inner_text('#menu-flash-contador'), '1')

    def test_lacuna_sem_marcacao_da_erro(self):
        self.entrar(baralhos=[BAR], flashcards=[F('l', 'Yo {{tuve}} un perro', '', 'lacuna')]); self.abrir_baralho(); p = self.page
        p.click('.flash-item[data-flash="l"] .flash-editar'); p.wait_for_selector('#flash-janela')
        p.fill('#flash-frente', 'sem lacuna'); p.click('#flash-salvar')
        self.assertEqual(p.inner_text('#flash-erro'), 'Marque pelo menos uma lacuna com {{ }}.')

    def test_formulario_sem_texto_de_formatacao_e_previa_so_na_lacuna(self):
        self.entrar(baralhos=[BAR], flashcards=[F('l', 'Yo {{tuve}} un perro', '', 'lacuna')]); self.abrir_baralho(); p = self.page
        p.click('.flash-item[data-flash="l"] .flash-editar'); p.wait_for_selector('#flash-janela')
        self.assertNotIn('Formatação', p.inner_text('#flash-janela'))
        p.click('#flash-tipo [data-tipo=\"digitar\"]')
        self.assertFalse(p.is_visible('#flash-previa'))
        p.click('#flash-tipo [data-tipo=\"lacuna\"]'); p.fill('#flash-frente', 'Yo {{tuve}} un perro')
        self.assertTrue(p.is_visible('#flash-previa'))
        self.assertNotIn('tuve', p.inner_text('#flash-previa').split('\n')[0])

    def test_digitar_usa_caixa_de_uma_linha(self):
        self.entrar(baralhos=[BAR]); self.abrir_baralho(); p = self.page
        p.click('#flash-adicionar'); p.wait_for_selector('#flash-janela')
        self.assertTrue(p.is_visible('#flash-resposta'))
        self.assertFalse(p.is_visible('#flash-verso'))
        self.assertEqual(p.get_attribute('#flash-resposta', 'type'), 'text')
        p.fill('#flash-frente', 'cachorro'); p.fill('#flash-resposta', 'Perro'); p.click('#flash-salvar')
        p.wait_for_function("window.__memdb.flashcards.length === 1")
        self.assertEqual(self.db()['flashcards'][0]['verso'], 'Perro')
        # editar abre com a resposta na caixa certa
        p.click('.flash-item .flash-editar')
        self.assertEqual(p.input_value('#flash-resposta'), 'Perro')

    def test_salvar_ajustes_mostra_que_salvou_e_atualiza_o_nome(self):
        self.entrar(baralhos=[BAR]); self.abrir_baralho(); p = self.page
        p.click('.baralho-ajustes summary')
        p.fill('#baralho-nome', 'Vocabulário 2'); p.fill('#baralho-novos', '7'); p.click('#baralho-salvar')
        p.wait_for_function("window.__memdb.baralhos[0].novos_dia === 7")
        p.wait_for_function("document.querySelector('#baralho-salvo').textContent === 'Ajustes salvos.'")
        self.assertIn('Vocabulário 2', p.inner_text('#baralho-tela h2'))
        self.assertTrue(p.evaluate("document.querySelector('.baralho-ajustes').open"))
        self.assertEqual(p.input_value('#baralho-novos'), '7')
        # mudar de novo apaga o aviso antigo
        p.fill('#baralho-novos', '8')
        self.assertEqual(p.inner_text('#baralho-salvo'), '')

    def test_ajustes_do_baralho_e_excluir(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'x', 'y')]); self.abrir_baralho(); p = self.page
        p.click('.baralho-ajustes summary')
        p.fill('#baralho-fator', '3'); p.fill('#baralho-novos', '5'); p.fill('#baralho-revisoes', '50'); p.click('#baralho-salvar')
        p.wait_for_function("window.__memdb.baralhos[0].novos_dia === 5")
        b = self.db()['baralhos'][0]
        self.assertEqual((float(b['fator']), b['revisoes_dia']), (3.0, 50))
        p.fill('#baralho-fator', '9'); p.click('#baralho-salvar')
        self.assertIn('fator', p.inner_text('#baralho-erro'))
        p.click('#baralho-excluir')
        p.wait_for_function("window.__memdb.baralhos.length === 0 && window.__memdb.flashcards.length === 0")
        self.assertTrue(p.is_visible('#flash-novo-baralho'))

    def test_trocar_invertido_por_digitar_apaga_o_lado_do_verso(self):
        self.entrar(baralhos=[BAR], flashcards=[F('i', 'perro', 'cachorro', 'invertido')],
                    flash_lados=[{'id': 'l1', 'flashcard_id': 'i', 'lado': 'frente', 'intervalo': 3, 'vence': '2026-11-20', 'introduzido_em': '2026-11-10'},
                                 {'id': 'l2', 'flashcard_id': 'i', 'lado': 'verso', 'intervalo': 3, 'vence': '2026-11-20', 'introduzido_em': '2026-11-10'}])
        self.abrir_baralho(); p = self.page
        p.click('.flash-item[data-flash="i"] .flash-editar'); p.wait_for_selector('#flash-janela')
        p.click('#flash-tipo [data-tipo=\"digitar\"]'); p.fill('#flash-resposta', 'cachorro'); p.click('#flash-salvar')
        p.wait_for_function("window.__memdb.flash_lados.length === 1")
        self.assertEqual(self.db()['flash_lados'][0]['lado'], 'frente')
        self.assertEqual(self.db()['flashcards'][0]['tipo'], 'digitar')

    def test_link_do_aviso_abre_a_tela(self):
        self.entrar(); p = self.page
        p.goto(self.base + '?tela=flashcards'); p.wait_for_selector('#tela-flashcards', state='visible')


class TestSessao(FlashBase):
    def test_acertar_grava_lado_e_resumo_do_dia(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', '**perro**', 'cachorro')]); p = self.page
        self.estudar_baralho()
        self.assertEqual(p.inner_text('#sessao-restantes'), '1 restante')
        self.assertEqual(p.inner_html('#sessao-pergunta'), '<p><strong>perro</strong></p>')
        p.click('#sessao-mostrar'); self.assertIn('cachorro', p.inner_text('#sessao-resposta'))
        p.click('#sessao-acertei')
        p.wait_for_selector('#sessao-fim', state='visible')
        self.assertEqual(p.inner_text('#sessao-fim .sessao-resumo'), '1 revisado · 100% de acerto')
        l = self.lados()[('a', 'frente')]
        self.assertEqual((l['intervalo'], l['vence'], l['introduzido_em']), (1, '2026-11-17', HOJE))
        d = self.db()['flash_dias'][0]
        self.assertEqual((d['data'], d['revisados'], d['acertos']), (HOJE, 1, 1))
        self.ir('flashcards'); self.assertTrue(p.is_hidden('#menu-flash-contador'))

    def test_errei_volta_no_fim_e_toque_duplo_conta_uma_vez(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'uno', 'um'), F('bb', 'dos', 'dois')]); p = self.page
        self.estudar_baralho()
        p.click('#sessao-mostrar'); p.dblclick('#sessao-errei')
        self.assertEqual(p.inner_text('#sessao-restantes'), '2 restantes')
        self.assertIn('dos', p.inner_text('#sessao-pergunta'))
        p.click('#sessao-mostrar'); p.click('#sessao-acertei')
        self.assertIn('uno', p.inner_text('#sessao-pergunta'))
        p.click('#sessao-mostrar'); p.click('#sessao-acertei')
        p.wait_for_selector('#sessao-fim', state='visible')
        self.assertEqual(p.inner_text('#sessao-fim .sessao-resumo'), '2 revisados · 50% de acerto')
        d = self.db()['flash_dias'][0]
        self.assertEqual((d['revisados'], d['acertos']), (2, 1))
        self.assertEqual(self.lados()[('a', 'frente')]['intervalo'], 1)

    def test_lacuna_e_digitar(self):
        self.entrar(baralhos=[BAR], flashcards=[F('l', 'Yo {{tuve}} un perro', '', 'lacuna'), F('dd', 'cachorro', 'Perro', 'digitar')]); p = self.page
        self.estudar_baralho()
        self.assertEqual(p.inner_text('#sessao-pergunta'), 'Yo [...] un perro')
        p.click('#sessao-mostrar'); self.assertEqual(p.inner_html('#sessao-resposta .sessao-texto'), '<p>Yo <mark>tuve</mark> un perro</p>')
        p.click('#sessao-acertei')
        self.assertTrue(p.is_visible('#sessao-digitado')); self.assertTrue(p.is_hidden('#sessao-mostrar'))
        p.fill('#sessao-digitado', 'perro'); p.click('#sessao-conferir')
        self.assertIn('Errou', p.inner_text('#sessao-resultado')); self.assertIn('Perro', p.inner_text('#sessao-resultado'))
        p.click('#sessao-continuar')
        p.fill('#sessao-digitado', 'Perro'); p.click('#sessao-conferir')
        self.assertIn('Acertou', p.inner_text('#sessao-resultado'))
        p.click('#sessao-continuar'); p.wait_for_selector('#sessao-fim', state='visible')

    def test_texto_com_html_aparece_literal(self):
        self.entrar(baralhos=[BAR], flashcards=[F('x', '<img src=x onerror="window.__xss=1">', 'y')]); p = self.page
        self.estudar_baralho()
        self.assertEqual(p.locator('#sessao-pergunta img').count(), 0)
        self.assertIn('<img', p.inner_text('#sessao-pergunta'))
        self.assertIsNone(p.evaluate('window.__xss || null'))


class TestFlashNoCard(FlashBase):
    def test_adicionar_estudar_e_apagar_o_card(self):
        self.entrar(lists=[{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}],
                    cards=[{'id': 'K', 'title': 'Curso', 'list_id': 'L1', 'position': 1}]); p = self.page
        self.ir('quadro'); p.click('.cartao-card[data-card="K"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        self.assertFalse(p.is_visible('#card-flash-estudar'))
        p.click('#card-flash-adicionar'); p.fill('#flash-frente', 'pergunta'); p.fill('#flash-resposta', 'resposta'); p.click('#flash-salvar')
        p.wait_for_function("window.__memdb.flashcards.length === 1")
        f = self.db()['flashcards'][0]
        self.assertEqual((f['card_id'], f['baralho_id']), ('K', None))
        self.assertIn('Estudar (1)', p.inner_text('#card-flash-estudar'))
        self.assertEqual(p.inner_text('#menu-flash-contador'), '1')
        p.click('#card-flash-estudar'); p.wait_for_selector('#tela-flash-sessao', state='visible')
        p.fill('#sessao-digitado', 'resposta'); p.click('#sessao-conferir'); p.click('#sessao-continuar'); p.wait_for_selector('#sessao-fim', state='visible')
        self.assertEqual(len(self.db()['flash_lados']), 1)
        self.ir('quadro'); p.click('.cartao-card[data-card="K"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        p.click('#card-excluir')
        p.wait_for_function("window.__memdb.cards.length === 0")
        self.assertEqual(self.db()['flashcards'], []); self.assertEqual(self.db()['flash_lados'], [])


class TestSessaoRobusta(FlashBase):
    def test_falha_no_resumo_do_dia_nao_trava_nem_dobra_o_intervalo(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'uno', 'um')],
                    flash_lados=[{'id': 'l1', 'flashcard_id': 'a', 'lado': 'frente', 'intervalo': 4, 'vence': HOJE, 'introduzido_em': '2026-11-01'}]); p = self.page
        self.estudar_baralho()
        p.evaluate("window.__memFalharSempre = 'rpc'")
        p.click('#sessao-mostrar'); p.click('#sessao-acertei')
        p.wait_for_selector('#sessao-fim', state='visible')
        self.assertEqual(self.lados()[('a', 'frente')]['intervalo'], 10)

    def test_enter_com_resposta_vazia_nao_conta(self):
        self.entrar(baralhos=[BAR], flashcards=[F('d', 'cachorro', 'Perro', 'digitar')]); p = self.page
        self.estudar_baralho()
        p.press('#sessao-digitado', 'Enter')
        self.assertTrue(p.is_hidden('#sessao-resultado'))
        self.assertEqual(self.db()['flash_lados'], [])

    def test_estudar_pelo_card_volta_para_o_card(self):
        self.entrar(lists=[{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}],
                    cards=[{'id': 'K', 'title': 'Curso', 'list_id': 'L1', 'position': 1}],
                    flashcards=[F('a', 'p', 'r', baralho_id=None, card_id='K')]); p = self.page
        self.ir('quadro'); p.click('.cartao-card[data-card="K"] .cartao-titulo'); p.wait_for_selector('#folha-card', state='visible')
        p.click('#card-flash-estudar'); p.wait_for_selector('#tela-flash-sessao', state='visible')
        p.click('#sessao-sair')
        p.wait_for_selector('#folha-card', state='visible')

    def test_flashcards_de_cards_aparecem_na_tela_e_contador_tem_nome_legivel(self):
        self.entrar(lists=[{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}],
                    cards=[{'id': 'K', 'title': 'Curso de Python', 'list_id': 'L1', 'position': 1}],
                    flashcards=[F('a', 'p', 'r', baralho_id=None, card_id='K')]); p = self.page
        self.ir('flashcards')
        item = p.locator('#flash-dos-cards .flash-card-item[data-card="K"]')
        self.assertIn('Curso de Python', item.inner_text())
        item.locator('.flash-card-estudar').click()
        p.wait_for_selector('#tela-flash-sessao', state='visible')
        self.assertEqual(p.get_attribute('#menu-flash-contador', 'aria-label'), '1 para hoje')


    def test_secao_lista_todos_os_cards_com_flashcard_em_ordem_alfabetica(self):
        hoje_feito = {'id': 'lx', 'flashcard_id': 'c', 'lado': 'frente', 'intervalo': 5, 'vence': '2026-12-20', 'introduzido_em': '2026-11-01', 'revisado_em': '2026-11-15', 'errado_em': None}
        self.entrar(lists=[{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}],
                    cards=[{'id': 'K1', 'title': 'Zoologia', 'list_id': 'L1', 'position': 1},
                           {'id': 'K2', 'title': 'Árvores', 'list_id': 'L1', 'position': 2},
                           {'id': 'K3', 'title': 'Leitura de Gênesis', 'list_id': 'L1', 'position': 3}],
                    flashcards=[F('a', 'p', 'r', baralho_id=None, card_id='K1'), F('b', 'p', 'r', baralho_id=None, card_id='K2'),
                                F('c', 'p', 'r', baralho_id=None, card_id='K3')],
                    flash_lados=[hoje_feito]); p = self.page
        self.ir('flashcards')
        self.assertEqual(p.inner_text('#flash-dos-cards h3'), 'Flashcards dos cards')
        nomes = p.eval_on_selector_all('#flash-dos-cards .flash-card-item b', 'es => es.map(e => e.textContent)')
        self.assertEqual(nomes, ['Árvores', 'Leitura de Gênesis', 'Zoologia'])
        # Sem nada pendente: só o botão Estudar (apagado), sem texto de contagem.
        em_dia = p.locator('#flash-dos-cards .flash-card-item[data-card="K3"]')
        self.assertTrue(em_dia.locator('.flash-card-estudar').is_disabled())
        self.assertEqual(em_dia.locator('.baralho-contagem').count(), 0)
        self.assertNotIn('para hoje', p.inner_text('#flash-dos-cards'))
        self.assertIn('1 novo', p.inner_text('#flash-dos-cards .flash-card-item[data-card="K1"]'))

    def test_tocar_no_nome_abre_o_card(self):
        self.entrar(lists=[{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}],
                    cards=[{'id': 'K', 'title': 'Curso de Python', 'list_id': 'L1', 'position': 1}],
                    flashcards=[F('a', 'p', 'r', baralho_id=None, card_id='K')]); p = self.page
        self.ir('flashcards')
        p.click('#flash-dos-cards .flash-card-item[data-card="K"] .flash-card-abrir')
        p.wait_for_selector('#folha-card', state='visible')
        self.assertEqual(p.input_value('#card-titulo'), 'Curso de Python')

class TestAlternativas(FlashBase):
    PERG = 'Em que lado do Jardim do Éden ficavam os querubins?'

    def novo(self):
        self.entrar(baralhos=[BAR]); self.abrir_baralho(); p = self.page
        p.click('#flash-adicionar'); p.wait_for_selector('#flash-janela')
        p.click('#flash-tipo [data-tipo="alternativas"]')
        return p

    def test_criar_com_alternativas_grava_a_certa_no_verso_e_as_erradas_na_lista(self):
        p = self.novo()
        self.assertTrue(p.is_hidden('#flash-resposta'))
        self.assertEqual(p.locator('#flash-alternativas .alt-linha').count(), 4)
        p.fill('#flash-frente', self.PERG)
        campos = p.locator('#flash-alternativas .alt-texto')
        for i, t in enumerate(['Oeste', 'Leste', 'Norte', '']): campos.nth(i).fill(t)
        p.locator('#flash-alternativas .alt-certa').nth(1).click()   # a certa é Leste
        self.assertEqual(p.locator('#flash-alternativas .alt-certa[aria-checked="true"]').count(), 1)
        p.click('#flash-salvar'); p.wait_for_selector('#flash-janela', state='detached')
        f = self.db()['flashcards'][0]
        self.assertEqual((f['tipo'], f['verso'], f['alternativas']), ('alternativas', 'Leste', ['Oeste', 'Norte']))
        self.assertIn('Escolher alternativa', p.inner_text('#baralho-tela .flash-item'))

    def test_valida_certa_errada_e_repetida(self):
        p = self.novo(); p.fill('#flash-frente', self.PERG)
        p.click('#flash-salvar'); self.assertEqual(p.inner_text('#flash-erro'), 'Escreva a alternativa certa.')
        p.locator('#flash-alternativas .alt-texto').nth(0).fill('Leste')
        p.click('#flash-salvar'); self.assertEqual(p.inner_text('#flash-erro'), 'Escreva pelo menos uma alternativa errada.')
        p.locator('#flash-alternativas .alt-texto').nth(1).fill('leste')
        p.click('#flash-salvar'); self.assertEqual(p.inner_text('#flash-erro'), 'Há alternativas repetidas.')
        self.assertEqual(self.db()['flashcards'], [])

    def test_adicionar_ate_6_e_tirar_ate_2(self):
        p = self.novo()
        p.click('#flash-alt-mais'); p.click('#flash-alt-mais')
        self.assertEqual(p.locator('#flash-alternativas .alt-linha').count(), 6)
        self.assertTrue(p.is_hidden('#flash-alt-mais'))
        # Tirar a certa passa a marca para a primeira que sobrou.
        for _ in range(4): p.locator('#flash-alternativas .alt-tirar').nth(0).click()
        self.assertEqual(p.locator('#flash-alternativas .alt-linha').count(), 2)
        self.assertTrue(p.locator('#flash-alternativas .alt-tirar').nth(0).is_disabled())
        self.assertEqual(p.locator('#flash-alternativas .alt-certa[aria-checked="true"]').count(), 1)

    def test_editar_abre_com_as_alternativas_e_a_certa_marcada(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', self.PERG, 'Leste', 'alternativas', alternativas=['Oeste', 'Sul'])])
        self.abrir_baralho(); p = self.page
        p.click('.flash-item[data-flash="a"] .flash-editar'); p.wait_for_selector('#flash-janela')
        self.assertEqual(p.get_attribute('#flash-tipo [data-tipo="alternativas"]', 'aria-checked'), 'true')
        textos = p.eval_on_selector_all('#flash-alternativas .alt-texto', 'es => es.map(e => e.value)')
        self.assertEqual(textos, ['Leste', 'Oeste', 'Sul'])
        self.assertEqual(p.get_attribute('#flash-alternativas .alt-certa >> nth=0', 'aria-checked'), 'true')

    def estudar_alt(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', self.PERG, 'Leste', 'alternativas', alternativas=['Oeste', 'Norte', 'Sul'])])
        self.estudar_baralho(); p = self.page
        p.wait_for_selector('#sessao-alternativas .sessao-alt')
        return p

    def test_estudar_errando_mostra_a_certa_e_volta_para_a_fila(self):
        p = self.estudar_alt()
        self.assertEqual(p.locator('#sessao-alternativas .sessao-alt').count(), 4)
        self.assertTrue(p.is_hidden('#sessao-mostrar')); self.assertTrue(p.is_hidden('#sessao-digitado'))
        letras = p.eval_on_selector_all('.sessao-alt-letra', 'es => es.map(e => e.textContent)')
        self.assertEqual(letras, ['A', 'B', 'C', 'D'])
        p.click('#sessao-alternativas .sessao-alt[data-certa="false"] >> nth=0')
        self.assertEqual(p.locator('.sessao-alt.certa').count(), 1)
        self.assertEqual(p.locator('.sessao-alt.errada').count(), 1)
        self.assertEqual(p.locator('.sessao-alt.apagada').count(), 2)
        self.assertIn('Leste', p.inner_text('.sessao-alt.certa'))
        self.assertIn('Errou', p.inner_text('#sessao-resultado')); self.assertIn('Certa: Leste', p.inner_text('#sessao-resultado'))
        p.click('#sessao-continuar')
        p.wait_for_function("window.__memdb.flash_lados.length === 1 && window.__memdb.flash_lados[0].intervalo === 0")
        p.wait_for_selector('#sessao-alternativas .sessao-alt:not(:disabled)')  # o cartão errado volta
        self.assertEqual(p.inner_text('#sessao-restantes'), '1 restante')

    def test_estudar_acertando_grava_o_acerto(self):
        p = self.estudar_alt()
        p.click('#sessao-alternativas .sessao-alt[data-certa="true"]')
        self.assertEqual(p.locator('.sessao-alt.errada').count(), 0)
        self.assertEqual(p.inner_text('#sessao-resultado').strip(), 'Acertou')
        p.click('#sessao-continuar')
        p.wait_for_function("window.__memdb.flash_lados.length === 1 && window.__memdb.flash_lados[0].intervalo === 1")
        p.wait_for_selector('#sessao-fim', state='visible')

def BG(id, nome, pai=None, grupo=False):
    return {'id': id, 'nome': nome, 'fator': 2.5, 'novos_dia': 20, 'revisoes_dia': 200, 'e_grupo': grupo, 'pai_id': pai}


class TestGrupos(FlashBase):
    def test_mesmo_nome_em_grupos_diferentes_pode_no_mesmo_grupo_nao(self):
        self.entrar(baralhos=[BG('esp', 'Espanhol', grupo=True), BG('ing', 'Inglês', grupo=True), BG('v1', 'Verbos', pai='esp')]); p = self.page
        self.ir('flashcards')
        p.click('#flash-novo-grupo'); p.fill('#grupo-nome', 'Verbos'); self.escolher_grupo('#grupo-pai', 'ing'); p.click('#grupo-salvar')
        p.wait_for_function("window.__memdb.baralhos.filter(b => b.nome === 'Verbos').length === 2")
        p.click('#flash-novo-baralho'); p.fill('#baralho-novo-nome', 'verbos '); self.escolher_grupo('#baralho-novo-pai', 'esp'); p.click('#baralho-criar')
        self.assertEqual(p.inner_text('#baralho-janela .erro'), 'Já existe um baralho ou grupo com esse nome neste grupo.')

    def test_criar_grupo_e_colocar_baralho_dentro(self):
        self.entrar(baralhos=[BAR]); p = self.page
        self.ir('flashcards')
        p.click('#flash-novo-grupo'); p.fill('#grupo-nome', 'Idiomas'); p.click('#grupo-salvar')
        p.wait_for_function("window.__memdb.baralhos.some(b => b.e_grupo && b.nome === 'Idiomas')")
        gid = next(b['id'] for b in self.db()['baralhos'] if b['e_grupo'])
        self.abrir_baralho()
        p.click('.baralho-ajustes summary')
        self.assertEqual(self.destinos('#baralho-pai'), ['Nenhum (grupo raiz)', 'Idiomas'])
        self.escolher_grupo('#baralho-pai', gid); p.click('#baralho-salvar')
        p.wait_for_function(f"window.__memdb.baralhos.find(b => b.id === 'B').pai_id === '{gid}'")
        self.ir('flashcards')
        self.assertEqual(p.locator(f'.baralho-grupo[data-baralho="{gid}"] .baralho-filhos .baralho-item[data-baralho="B"]').count(), 1)

    def test_grupo_soma_e_estuda_os_baralhos_de_dentro(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True), BG('A', 'Alemão', 'G'), BG('X', 'Basco', 'G'), BG('F', 'Fora')],
                    flashcards=[F('a1', 'eins', baralho_id='A'), F('x1', 'bat', baralho_id='X'), F('f1', 'fora', baralho_id='F')]); p = self.page
        self.ir('flashcards')
        self.assertIn('2 novos', p.inner_text('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha'))
        p.click('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha .grupo-estudar')
        p.wait_for_selector('#tela-flash-sessao', state='visible')
        vistos = []
        for _ in range(2):
            vistos.append(p.inner_text('#sessao-pergunta'))
            p.click('#sessao-mostrar'); p.click('#sessao-acertei')
        p.wait_for_selector('#sessao-fim', state='visible')
        self.assertEqual(sorted(vistos), ['bat', 'eins'])

    def test_abrir_e_fechar_o_grupo_fica_lembrado(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True), BG('A', 'Alemão', 'G')]); p = self.page
        self.ir('flashcards')
        filhos = '.baralho-grupo[data-baralho="G"] .baralho-filhos'
        self.assertTrue(p.is_visible(filhos))
        p.click('.baralho-grupo[data-baralho="G"] .grupo-abrir')
        self.assertFalse(p.is_visible(filhos))
        self.assertTrue(p.evaluate("document.activeElement.matches('.baralho-grupo[data-baralho=\"G\"] .grupo-abrir')"))
        self.assertEqual(p.get_attribute('.baralho-grupo[data-baralho="G"] .grupo-abrir', 'aria-expanded'), 'false')
        p.reload(); p.wait_for_selector('#app', state='visible'); self.ir('flashcards')
        self.assertFalse(p.is_visible(filhos))

    def test_grupo_dentro_de_grupo_e_destinos_sem_ciclo(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True), BG('E', 'Espanhol', 'G', grupo=True), BG('V', 'Verbos', 'E')]); p = self.page
        self.ir('flashcards')
        self.assertEqual(p.locator('.baralho-grupo[data-baralho="G"] .baralho-grupo[data-baralho="E"] .baralho-item[data-baralho="V"]').count(), 1)
        p.click('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha .grupo-nome')
        p.wait_for_selector('#grupo-janela')
        self.assertEqual(self.destinos('#grupo-pai'), ['Nenhum (grupo raiz)', 'Idiomas este grupo'])
        p.fill('#grupo-nome', 'Línguas'); p.click('#grupo-salvar')
        p.wait_for_function("window.__memdb.baralhos.find(b => b.id === 'G').nome === 'Línguas'")

    def test_seletor_mostra_caminho_busca_e_esconde_o_que_esta_dentro(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True), BG('E', 'Espanhol', 'G', grupo=True), BG('X', 'Verbos', 'E', grupo=True), BG('O', 'Outro', grupo=True)]); p = self.page
        self.ir('flashcards')
        p.click('.baralho-grupo[data-baralho="E"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        self.assertEqual(p.inner_text('#grupo-pai-botao').strip(), 'Idiomas')
        self.assertEqual(self.destinos('#grupo-pai'), ['Nenhum (grupo raiz)', 'Idiomas', 'Espanhol este grupo', 'Outro'])
        p.click('#grupo-pai-botao'); p.fill('#grupo-pai .sg-busca', 'out')
        self.assertEqual(p.locator('#grupo-pai .sg-linha').count(), 1)
        p.click('#grupo-pai [data-grupo="O"]')
        self.assertEqual(p.inner_text('#grupo-pai-botao').strip(), 'Outro')
        p.click('#grupo-salvar')
        p.wait_for_function("window.__memdb.baralhos.find(b => b.id === 'E').pai_id === 'O'")

    def test_excluir_grupo_sobe_o_que_estava_dentro(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True), BG('E', 'Espanhol', 'G', grupo=True), BG('V', 'Verbos', 'E')]); p = self.page
        self.ir('flashcards')
        p.click('.baralho-grupo[data-baralho="E"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        p.click('#grupo-excluir'); p.click('#grupo-excluir-so')
        p.wait_for_function("!window.__memdb.baralhos.some(b => b.id === 'E')")
        self.assertEqual(next(b for b in self.db()['baralhos'] if b['id'] == 'V')['pai_id'], 'G')


class TestLimitesDoGrupo(FlashBase):
    def test_novo_baralho_ja_escolhe_o_grupo(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True)]); p = self.page
        self.ir('flashcards')
        p.click('#flash-novo-baralho')
        self.assertEqual(self.destinos('#baralho-novo-pai'), ['Nenhum (grupo raiz)', 'Idiomas'])
        p.fill('#baralho-novo-nome', 'Verbos'); self.escolher_grupo('#baralho-novo-pai', 'G'); p.click('#baralho-criar')
        p.wait_for_function("window.__memdb.baralhos.some(b => b.nome === 'Verbos' && b.pai_id === 'G')")

    def test_limites_do_grupo_valem_e_travam_o_baralho(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True), BG('A', 'Alemão', 'G')],
                    flashcards=[F(f'a{i}', f'p{i}', baralho_id='A') for i in range(1, 6)]); p = self.page
        self.ir('flashcards')
        self.assertIn('5 novos', p.inner_text('.baralho-item[data-baralho="A"] .baralho-contagem'))
        p.click('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        self.assertFalse(p.is_visible('#grupo-novos'))
        p.check('#grupo-limites'); p.fill('#grupo-novos', '2'); p.fill('#grupo-revisoes', '50'); p.click('#grupo-salvar')
        p.wait_for_function("window.__memdb.baralhos.find(b => b.id === 'G').limites_do_grupo === true")
        g = next(b for b in self.db()['baralhos'] if b['id'] == 'G')
        self.assertEqual((g['novos_dia'], g['revisoes_dia']), (2, 50))
        p.wait_for_selector('#grupo-janela', state='detached')
        self.assertIn('2 novos', p.inner_text('.baralho-item[data-baralho="A"] .baralho-contagem'))
        self.abrir_baralho('A')
        p.click('.baralho-ajustes summary')
        self.assertTrue(p.is_disabled('#baralho-novos')); self.assertTrue(p.is_disabled('#baralho-revisoes'))
        self.assertIn('Definido pelo grupo Idiomas: 2 novos e 50 revisões por dia', p.inner_text('#baralho-sobreposto'))
        # salvar o baralho não apaga os números próprios dele
        p.fill('#baralho-fator', '3'); p.click('#baralho-salvar')
        p.wait_for_function("Number(window.__memdb.baralhos.find(b => b.id === 'A').fator) === 3")
        a = next(b for b in self.db()['baralhos'] if b['id'] == 'A')
        self.assertEqual((a['novos_dia'], a['revisoes_dia']), (20, 200))

    def test_baralho_sem_grupo_com_limites_nao_tem_aviso(self):
        self.entrar(baralhos=[BAR]); self.abrir_baralho(); p = self.page
        p.click('.baralho-ajustes summary')
        self.assertFalse(p.is_disabled('#baralho-novos'))
        self.assertEqual(p.locator('#baralho-sobreposto:visible').count(), 0)

    def test_campo_vazio_nao_vira_zero(self):
        self.entrar(baralhos=[BG('G', 'Idiomas', grupo=True)]); p = self.page
        self.ir('flashcards')
        p.click('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        p.check('#grupo-limites'); p.fill('#grupo-novos', ''); p.click('#grupo-salvar')
        self.assertIn('Use de 0 a 999', p.inner_text('#grupo-erro'))
        self.assertFalse(next(b for b in self.db()['baralhos'] if b['id'] == 'G')['limites_do_grupo'])

    def test_grupo_de_dentro_avisa_que_o_de_cima_manda(self):
        g = dict(BG('G', 'Idiomas', grupo=True), limites_do_grupo=True, novos_dia=5)
        self.entrar(baralhos=[g, BG('E', 'Espanhol', 'G', grupo=True)]); p = self.page
        self.ir('flashcards')
        p.click('.baralho-grupo[data-baralho="E"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        self.assertIn('Os limites são definidos pelo grupo Idiomas', p.inner_text('#grupo-janela'))
        self.assertEqual(p.locator('#grupo-limites, #grupo-novos, #grupo-revisoes').count(), 0)

    def test_trocar_o_grupo_no_baralho_atualiza_a_trava_na_hora(self):
        g = dict(BG('G', 'Idiomas', grupo=True), limites_do_grupo=True, novos_dia=5, revisoes_dia=50)
        self.entrar(baralhos=[g, BG('A', 'Alemão')]); p = self.page
        self.abrir_baralho('A'); p.click('.baralho-ajustes summary')
        self.assertFalse(p.is_disabled('#baralho-novos'))
        self.escolher_grupo('#baralho-pai', 'G')
        self.assertTrue(p.is_disabled('#baralho-novos'))
        self.assertIn('Definido pelo grupo Idiomas', p.inner_text('#baralho-sobreposto'))
        self.assertEqual(p.get_attribute('#baralho-novos', 'aria-describedby'), 'baralho-sobreposto')
        self.escolher_grupo('#baralho-pai', '')
        self.assertFalse(p.is_disabled('#baralho-novos'))
        self.assertFalse(p.is_visible('#baralho-sobreposto'))


class TestDigitarVariasRespostas(FlashBase):
    def test_criar_com_tres_respostas_e_tirar_uma(self):
        self.entrar(baralhos=[BAR]); p = self.page
        self.abrir_baralho(); p.click('#flash-adicionar'); p.wait_for_selector('#flash-janela')
        self.assertEqual(p.locator('#flash-respostas .resp-texto').count(), 1)
        self.assertTrue(p.locator('#flash-respostas .alt-tirar').first.is_disabled())
        p.fill('#flash-frente', 'tener (yo)'); p.fill('#flash-resposta', 'tengo')
        p.click('#flash-resp-mais'); p.keyboard.type('tuve')
        p.click('#flash-resp-mais'); p.keyboard.type('xx')
        p.click('#flash-resp-mais'); p.keyboard.type('tendré')
        p.locator('#flash-respostas .alt-tirar').nth(2).click()
        self.assertEqual(p.eval_on_selector_all('#flash-respostas .resp-texto', 'es => es.map(e => e.value)'), ['tengo', 'tuve', 'tendré'])
        p.click('#flash-salvar'); p.wait_for_selector('#flash-janela', state='detached')
        f = self.db()['flashcards'][0]
        self.assertEqual((f['tipo'], f['verso'], f['alternativas']), ('digitar', 'tengo', ['tuve', 'tendré']))

    def test_ate_seis_respostas(self):
        self.entrar(baralhos=[BAR]); p = self.page
        self.abrir_baralho(); p.click('#flash-adicionar'); p.wait_for_selector('#flash-janela')
        for _ in range(5): p.click('#flash-resp-mais')
        self.assertEqual(p.locator('#flash-respostas .resp-texto').count(), 6)
        self.assertTrue(p.is_hidden('#flash-resp-mais'))

    def test_editar_mostra_as_respostas_e_trocar_para_alternativas_limpa(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'tener', 'tengo', tipo='digitar', alternativas=['tuve'])]); p = self.page
        self.abrir_baralho(); p.click('.flash-item[data-flash="a"] .flash-editar'); p.wait_for_selector('#flash-janela')
        self.assertEqual(p.eval_on_selector_all('#flash-respostas .resp-texto', 'es => es.map(e => e.value)'), ['tengo', 'tuve'])
        p.locator('#flash-respostas .alt-tirar').nth(1).click()
        p.click('#flash-salvar'); p.wait_for_selector('#flash-janela', state='detached')
        self.assertEqual(self.db()['flashcards'][0]['alternativas'], [])

    def test_estudar_confere_cada_campo_na_ordem(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'tener', 'tengo', tipo='digitar', alternativas=['tuve', 'tendré'])]); p = self.page
        self.estudar_baralho()
        self.assertEqual(p.locator('.sessao-digitado').count(), 3)
        p.click('#sessao-digitado'); p.keyboard.type('tengo'); p.keyboard.press('Enter')
        p.keyboard.type('tube'); p.keyboard.press('Enter')
        self.assertTrue(p.is_hidden('#sessao-resultado'))
        p.keyboard.type('tendré'); p.keyboard.press('Enter')
        p.wait_for_selector('#sessao-resultado', state='visible')
        self.assertIn('Errou · 2 de 3', p.inner_text('#sessao-resultado'))
        self.assertEqual(p.locator('#sessao-resultado .sessao-resp-linha').count(), 3)
        self.assertIn('tuve', p.inner_text('#sessao-resultado .sessao-resp-linha >> nth=1'))
        p.click('#sessao-continuar')
        self.assertEqual(self.lados()[('a', 'frente')]['errado_em'], HOJE)

    def test_estudar_todas_certas_acerta(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'tener', 'tengo', tipo='digitar', alternativas=['tuve'])]); p = self.page
        self.estudar_baralho()
        p.fill('.sessao-digitado >> nth=0', 'tengo'); p.fill('.sessao-digitado >> nth=1', 'tuve'); p.click('#sessao-conferir')
        self.assertIn('Acertou', p.inner_text('#sessao-resultado'))

    def test_uma_resposta_continua_como_antes(self):
        self.entrar(baralhos=[BAR], flashcards=[F('a', 'cachorro', 'Perro', tipo='digitar')]); p = self.page
        self.estudar_baralho()
        self.assertEqual(p.locator('.sessao-digitado').count(), 1)
        p.fill('#sessao-digitado', 'Perro'); p.keyboard.press('Enter')
        self.assertIn('Acertou', p.inner_text('#sessao-resultado'))
        self.assertIn('Certa: Perro', p.inner_text('#sessao-resultado'))


class TestCardNoGrupo(FlashBase):
    LISTA = [{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}]

    def montar(self, grupo_do_card=None):
        card = {'id': 'K', 'title': 'Leitura de Gênesis', 'list_id': 'L1', 'position': 1}
        if grupo_do_card: card['flash_grupo_id'] = grupo_do_card
        self.entrar(lists=self.LISTA, baralhos=[BG('G', 'Idiomas', grupo=True), BG('E', 'Espanhol', 'G', grupo=True), BG('A', 'Alemão', 'G')],
                    cards=[card], flashcards=[F('a', 'p', 'r', baralho_id=None, card_id='K'), F('b', 'q', 's', baralho_id='A')])
        self.ir('flashcards')

    def test_mover_o_card_para_um_grupo(self):
        self.montar(); p = self.page
        p.click('#flash-dos-cards .flash-card-item[data-card="K"] .flash-card-mover')
        p.wait_for_selector('#card-grupo-janela')
        p.click('#card-grupo-botao'); p.fill('#card-grupo .sg-busca', 'Espanhol'); p.click('#card-grupo [data-grupo="E"]')
        p.click('#card-grupo-salvar'); p.wait_for_selector('#card-grupo-janela', state='detached')
        self.assertEqual(self.db()['cards'][0]['flash_grupo_id'], 'E')
        self.assertEqual(p.locator('#flash-dos-cards').count(), 0)
        dentro = p.locator('.baralho-grupo[data-baralho="E"] .flash-card-item[data-card="K"]')
        self.assertIn('Leitura de Gênesis', dentro.inner_text())
        # O grupo de cima e o de dentro contam o card.
        self.assertIn('2 novos', p.inner_text('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha'))
        self.assertIn('1 novo', p.inner_text('.baralho-grupo[data-baralho="E"] > .baralho-grupo-linha'))

    def test_estudar_o_grupo_inclui_o_card(self):
        self.montar('E'); p = self.page
        p.click('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha .grupo-estudar')
        p.wait_for_selector('#tela-flash-sessao', state='visible')
        self.assertEqual(p.inner_text('#sessao-restantes'), '2 restantes')

    def test_tirar_do_grupo(self):
        self.montar('E'); p = self.page
        p.click('.baralho-grupo[data-baralho="E"] .flash-card-item[data-card="K"] .flash-card-mover')
        p.wait_for_selector('#card-grupo-janela')
        self.escolher_grupo('#card-grupo', '')
        p.click('#card-grupo-salvar'); p.wait_for_selector('#card-grupo-janela', state='detached')
        self.assertIsNone(self.db()['cards'][0].get('flash_grupo_id'))
        self.assertEqual(p.locator('#flash-dos-cards .flash-card-item[data-card="K"]').count(), 1)

    def test_excluir_o_grupo_sobe_o_card(self):
        self.montar('E'); p = self.page
        p.click('.baralho-grupo[data-baralho="E"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        p.click('#grupo-excluir'); p.click('#grupo-excluir-so')
        p.wait_for_function("window.__memdb.cards[0].flash_grupo_id === 'G' && !window.__memdb.baralhos.some(b => b.id === 'E')")
        self.assertEqual(p.locator('.baralho-grupo[data-baralho="G"] .flash-card-item[data-card="K"]').count(), 1)


class TestExcluirGrupoComTudo(FlashBase):
    def montar(self):
        L = [{'id': 'L1', 'name': 'Em andamento', 'position': 1, 'is_active': True}]
        self.entrar(lists=L, baralhos=[BG('G', 'Idiomas', grupo=True), BG('E', 'Espanhol', 'G', grupo=True), BG('V', 'Verbos', 'E'), BG('A', 'Alemão', 'G'), BG('F', 'Fora')],
                    cards=[{'id': 'K', 'title': 'Gênesis', 'list_id': 'L1', 'position': 1, 'flash_grupo_id': 'E'}],
                    flashcards=[F('v', 'p', 'r', baralho_id='V'), F('a', 'p', 'r', baralho_id='A'), F('f', 'p', 'r', baralho_id='F'), F('k', 'p', 'r', baralho_id=None, card_id='K')])
        self.ir('flashcards')
        p = self.page
        p.click('.baralho-grupo[data-baralho="G"] > .baralho-grupo-linha .grupo-nome'); p.wait_for_selector('#grupo-janela')
        p.click('#grupo-excluir')

    def test_escolha_mostra_o_que_sera_apagado(self):
        self.montar(); p = self.page
        self.assertIn('1 grupo, 2 baralhos e 2 flashcards', p.inner_text('#grupo-excluir-escolha'))
        self.assertIn('Gênesis', p.inner_text('#grupo-excluir-escolha'))
        # Cancelar não apaga nada.
        p.click('#grupo-excluir-cancelar')
        self.assertTrue(p.is_hidden('#grupo-excluir-escolha'))
        self.assertEqual(len(self.db()['baralhos']), 5)

    def test_excluir_com_tudo(self):
        self.montar(); p = self.page
        p.click('#grupo-excluir-tudo')
        p.wait_for_selector('#grupo-janela', state='detached')
        d = self.db()
        self.assertEqual([b['id'] for b in d['baralhos']], ['F'])
        self.assertEqual(sorted(f['id'] for f in d['flashcards']), ['f', 'k'])
        self.assertIsNone(d['cards'][0]['flash_grupo_id'])
        self.assertEqual(p.locator('#flash-dos-cards .flash-card-item[data-card="K"]').count(), 1)

    def test_grupo_vazio_so_pede_confirmacao(self):
        self.entrar(baralhos=[BG('G', 'Vazio', grupo=True)]); p = self.page
        self.ir('flashcards')
        p.click('.baralho-grupo[data-baralho="G"] .grupo-nome'); p.click('#grupo-excluir')
        self.assertEqual(p.locator('#grupo-excluir-tudo').count(), 0)
        p.click('#grupo-excluir-so'); p.wait_for_selector('#grupo-janela', state='detached')
        self.assertEqual(self.db()['baralhos'], [])
