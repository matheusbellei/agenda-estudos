from test_flashcards import FlashBase, BG, F

# Espanhol (limites próprios) › Animales › Vocabulario | Casa › Frases, Vocabulario | Verbos (baralho direto no grupo).
# Inglês: grupo vazio. Fora dos grupos: um baralho solto e um flashcard de card.
def GRUPOS():
    esp = dict(BG('esp', 'Espanhol', grupo=True), limites_do_grupo=True, novos_dia=15, revisoes_dia=150)
    voc = dict(BG('c1', 'Vocabulario', 'cas'), fator=2.3, novos_dia=10, revisoes_dia=100)
    return [esp, BG('ing', 'Inglês', grupo=True), BG('cas', 'Casa', 'esp', grupo=True), BG('ani', 'Animales', 'esp', grupo=True),
            voc, BG('c2', 'Frases', 'cas'), BG('a1', 'Vocabulario', 'ani'), BG('solto', 'Verbos', 'esp'), BG('B', 'Solto na raiz')]


def FLASH():
    return [F('f1', 'casa', 'house', baralho_id='c1'),
            F('f2', 'mesa', 'table', tipo='alternativas', baralho_id='c1', alternativas=['chair', 'bed']),
            F('f3', 'perro', 'dog', tipo='digitar', baralho_id='a1'),
            F('fk', 'do card', '', baralho_id=None, card_id='K')]


MODELO = {'id': 'mf1', 'nome': 'Idioma', 'com_flashcards': True, 'estrutura': {
    'limites_do_grupo': True, 'novos_dia': 15, 'revisoes_dia': 150,
    'filhos': [
        {'nome': 'Casa', 'grupo': True, 'limites_do_grupo': False, 'novos_dia': 20, 'revisoes_dia': 200, 'filhos': [
            {'nome': 'Vocabulario', 'grupo': False, 'fator': 2.3, 'novos_dia': 10, 'revisoes_dia': 100,
             'flashcards': [{'tipo': 'basico', 'frente': 'casa', 'verso': 'house', 'alternativas': []}]}]},
        {'nome': 'Verbos', 'grupo': False, 'fator': 2.5, 'novos_dia': 20, 'revisoes_dia': 200, 'flashcards': []},
    ]}}


class OrgBase(FlashBase):
    def abrir_org(self, fechados=(), **seeds):
        seeds.setdefault('baralhos', GRUPOS()); seeds.setdefault('flashcards', FLASH())
        self.login(); p = self.page
        for t, linhas in seeds.items(): self.seed(t, linhas)
        # Grupos fechados neste aparelho (a lista lê ao abrir o app).
        p.evaluate("(ids) => localStorage.setItem('agenda-baralhos-fechados', JSON.stringify(ids))", list(fechados))
        p.reload(); p.wait_for_selector('#app', state='visible')
        self.ir('flashcards')
        p.click('#flash-organizar'); p.wait_for_selector('#flash-org-janela')
        return p

    def aba(self, nome):
        self.page.click(f'#flash-org-aba-{nome}')
        self.page.wait_for_selector(f'#flash-org-painel-{nome}:not([hidden])')

    def linhas(self, arvore):
        """[(nome, estado, info)] das linhas visíveis; estado: tudo | parte | nada."""
        return self.page.eval_on_selector_all(f'#{arvore} .org-arvore-linha', '''ls => ls.map((l) => {
          const c = l.querySelector('input[type=checkbox]');
          return [l.querySelector('.org-arvore-nome').textContent, c.indeterminate ? 'parte' : c.checked ? 'tudo' : 'nada', l.querySelector('.org-arvore-info').textContent];
        })''')

    def marcar(self, arvore, no):
        self.page.click(f'#{arvore} .org-arvore-linha[data-no="{no}"] input[type=checkbox]')

    def abrir_no(self, arvore, no):
        self.page.click(f'#{arvore} .org-arvore-linha[data-no="{no}"] .org-arvore-seta')

    def escolher_subgrupo(self, seletor, gid, nome):
        """Subgrupo fica dentro da pasta fechada: escolhe pela busca."""
        p = self.page
        p.click(f'{seletor}-botao'); p.fill(f'{seletor} .sg-busca', nome); p.click(f'{seletor} [data-grupo="{gid}"]')

    def fechados(self):
        return set(self.page.evaluate("JSON.parse(localStorage.getItem('agenda-baralhos-fechados') || '[]')"))

    def aberto_na_lista(self, gid):
        return self.page.get_attribute(f'.baralho-grupo[data-baralho="{gid}"] > .baralho-grupo-linha .grupo-abrir', 'aria-expanded') == 'true'

    def baralhos_em(self, pai):
        return sorted((b['nome'], b['e_grupo']) for b in self.db()['baralhos'] if b.get('pai_id') == pai)


class TestOrganizarFlash(OrgBase):
    def test_botao_ao_lado_de_novo_grupo_abre_tres_abas_sem_descricoes(self):
        p = self.abrir_org()
        self.assertEqual(p.eval_on_selector('#flash-organizar', 'b => b.parentElement.contains(document.querySelector("#flash-novo-grupo"))'), True)
        self.assertEqual(p.eval_on_selector_all('#flash-org-janela .org-aba', 'bs => bs.map(b => [b.textContent.trim(), b.getAttribute("aria-selected")])'),
                         [['Modelos', 'true'], ['Salvar', 'false'], ['Duplicar', 'false']])
        self.assertEqual(p.inner_text('#flash-org-painel-modelos .org-vazio'), 'Nenhum modelo ainda. Salve um grupo na aba Salvar.')
        self.assertTrue(p.is_hidden('#flash-org-criar'))
        for aba in ['salvar', 'duplicar']:
            self.aba(aba)
            self.assertEqual(p.locator(f'#flash-org-painel-{aba} .org-ajuda').count(), 0)
        self.assertFalse(p.is_visible('.flash-rodape'))   # no computador o botão fica em cima

    def test_salvar_leva_so_o_que_esta_marcado_sem_flashcards(self):
        p = self.abrir_org(); self.aba('salvar')
        # "Qual grupo" não tem a raiz e começa no primeiro grupo; a árvore começa toda marcada e fechada.
        self.assertIn('Espanhol', p.inner_text('#flash-org-salvar-grupo-botao'))
        p.click('#flash-org-salvar-grupo-botao')
        self.assertEqual(p.locator('#flash-org-salvar-grupo .sg-linha[data-grupo=""]').count(), 0)
        p.click('#flash-org-salvar-grupo-botao')
        self.assertEqual(self.linhas('flash-org-salvar-arvore'),
                         [['Animales', 'tudo', '1 baralho'], ['Casa', 'tudo', '2 baralhos'], ['Verbos', 'tudo', '0 flashcards']])
        self.assertEqual(p.input_value('#flash-org-salvar-nome'), 'Espanhol')
        self.assertEqual(p.inner_text('label[for="flash-org-salvar-com"]').strip(), 'Incluir os flashcards (3)')
        self.assertFalse(p.is_checked('#flash-org-salvar-com'))
        # Abre Casa, tira Frases (Casa fica pela metade) e tira Animales inteiro (fica apagado).
        self.abrir_no('flash-org-salvar-arvore', 'cas')
        self.assertEqual(p.get_attribute('#flash-org-salvar-arvore .org-arvore-linha[data-no="cas"] .org-arvore-seta', 'aria-expanded'), 'true')
        self.marcar('flash-org-salvar-arvore', 'c2')
        self.marcar('flash-org-salvar-arvore', 'ani')
        self.assertEqual(self.linhas('flash-org-salvar-arvore'),
                         [['Animales', 'nada', '1 baralho'], ['Casa', 'parte', '1 de 2 baralhos'], ['Frases', 'nada', '0 flashcards'],
                          ['Vocabulario', 'tudo', '2 flashcards'], ['Verbos', 'tudo', '0 flashcards']])
        self.assertIn('fora', p.get_attribute('#flash-org-salvar-arvore .org-arvore-linha[data-no="ani"]', 'class'))
        self.assertEqual(p.inner_text('label[for="flash-org-salvar-com"]').strip(), 'Incluir os flashcards (2)')
        # O foco fica na caixinha tocada, mesmo com a árvore redesenhada.
        self.assertEqual(p.evaluate("document.activeElement.closest('.org-arvore-linha')?.dataset.no"), 'ani')
        p.fill('#flash-org-salvar-nome', 'Idioma básico')
        p.click('#flash-org-salvar')
        p.wait_for_function("window.__memdb.modelos_flash.length === 1")
        m = self.db()['modelos_flash'][0]
        self.assertEqual((m['nome'], m['com_flashcards']), ('Idioma básico', False))
        self.assertEqual(m['estrutura'], {
            'limites_do_grupo': True, 'novos_dia': 15, 'revisoes_dia': 150,
            'filhos': [
                {'nome': 'Casa', 'grupo': True, 'limites_do_grupo': False, 'novos_dia': 20, 'revisoes_dia': 200,
                 'filhos': [{'nome': 'Vocabulario', 'grupo': False, 'fator': 2.3, 'novos_dia': 10, 'revisoes_dia': 100}]},
                {'nome': 'Verbos', 'grupo': False, 'fator': 2.5, 'novos_dia': 20, 'revisoes_dia': 200},
            ]})
        # Depois de salvar, vai para Modelos com ele escolhido.
        p.wait_for_selector('#flash-org-painel-modelos:not([hidden])')
        self.assertEqual(p.inner_text('#flash-org-modelos .modelo-item.escolhido b'), 'Idioma básico')
        self.assertEqual(p.inner_text('#flash-org-modelos .modelo-item.escolhido .suave'), '1 grupo · 2 baralhos')

    def test_tocar_no_nome_marca_e_marcar_todos(self):
        p = self.abrir_org(); self.aba('salvar')
        p.click('#flash-org-salvar-arvore .org-arvore-linha[data-no="cas"] .org-arvore-nome')
        self.assertEqual(self.linhas('flash-org-salvar-arvore')[1][1], 'nada')
        self.assertEqual(p.inner_text('#flash-org-salvar-arvore-todos'), 'Marcar todos')
        p.click('#flash-org-salvar-arvore-todos')
        self.assertTrue(all(e == 'tudo' for _, e, _ in self.linhas('flash-org-salvar-arvore')))
        self.assertEqual(p.inner_text('#flash-org-salvar-arvore-todos'), 'Desmarcar todos')
        p.click('#flash-org-salvar-arvore-todos')
        self.assertTrue(all(e == 'nada' for _, e, _ in self.linhas('flash-org-salvar-arvore')))
        self.assertTrue(p.is_disabled('#flash-org-salvar-com'))
        self.assertEqual(p.inner_text('label[for="flash-org-salvar-com"]').strip(), 'Incluir os flashcards (0)')
        p.click('#flash-org-salvar')
        p.wait_for_function("window.__memdb.modelos_flash.length === 1")
        self.assertEqual(self.db()['modelos_flash'][0]['estrutura']['filhos'], [])

    def test_trocar_o_grupo_troca_a_arvore_e_o_nome_sugerido(self):
        p = self.abrir_org(); self.aba('salvar')
        self.escolher_grupo('#flash-org-salvar-grupo', 'ing')
        self.assertEqual(p.inner_text('#flash-org-salvar-arvore-vazio'), 'Este grupo está vazio.')
        self.assertEqual(p.input_value('#flash-org-salvar-nome'), 'Inglês')
        # Nome digitado pela pessoa não é trocado ao mudar de grupo.
        p.fill('#flash-org-salvar-nome', 'Meu modelo')
        self.escolher_subgrupo('#flash-org-salvar-grupo', 'cas', 'Casa')
        self.assertEqual(p.input_value('#flash-org-salvar-nome'), 'Meu modelo')
        self.assertEqual(self.linhas('flash-org-salvar-arvore'), [['Frases', 'tudo', '0 flashcards'], ['Vocabulario', 'tudo', '2 flashcards']])

    def test_salvar_com_flashcards_e_substituir_modelo_de_mesmo_nome(self):
        p = self.abrir_org(modelos_flash=[dict(MODELO)]); self.aba('salvar')
        p.check('#flash-org-salvar-com')
        p.fill('#flash-org-salvar-nome', ' idioma ')
        # O harness aceita tudo: aqui a resposta é "não" e a pergunta fica guardada.
        p.evaluate("() => { window.__perguntas = []; window.confirm = (m) => { window.__perguntas.push(m); return false; }; }")
        p.click('#flash-org-salvar')
        p.wait_for_timeout(200)
        self.assertEqual(p.evaluate('window.__perguntas'), ['Já existe um modelo com esse nome. Substituir?'])
        self.assertEqual(self.db()['modelos_flash'][0]['estrutura'], MODELO['estrutura'])
        p.evaluate("() => { window.confirm = () => true; }")
        p.click('#flash-org-salvar')
        p.wait_for_function("window.__memdb.modelos_flash[0].estrutura.filhos.length === 3")
        m = self.db()['modelos_flash']
        self.assertEqual(len(m), 1)
        self.assertTrue(m[0]['com_flashcards'])
        voc = next(n for n in next(n for n in m[0]['estrutura']['filhos'] if n['nome'] == 'Casa')['filhos'] if n['nome'] == 'Vocabulario')
        self.assertEqual([f['frente'] for f in voc['flashcards']], ['casa', 'mesa'])
        self.assertEqual(voc['flashcards'][1]['alternativas'], ['chair', 'bed'])

    def test_criar_grupo_a_partir_do_modelo_dentro_de_outro_grupo(self):
        p = self.abrir_org(fechados=['ing'], modelos_flash=[dict(MODELO)], flash_lados=[{'id': 'l1', 'flashcard_id': 'f1', 'lado': 'frente', 'intervalo': 4, 'vence': '2026-11-20'}])
        # Um modelo só: já vem escolhido; o nome sugerido é o do modelo.
        self.assertEqual(p.inner_text('#flash-org-modelos .modelo-item.escolhido .suave'), '1 grupo · 2 baralhos · com flashcards')
        self.assertEqual(p.input_value('#flash-org-modelo-nome'), 'Idioma')
        self.escolher_grupo('#flash-org-modelo-pai', 'ing')
        p.fill('#flash-org-modelo-nome', 'Francês')
        p.click('#flash-org-criar')
        p.wait_for_selector('#flash-org-janela', state='detached')
        db = self.db()
        novo = next(b for b in db['baralhos'] if b['nome'] == 'Francês')
        self.assertEqual((novo['e_grupo'], novo['pai_id'], novo['limites_do_grupo'], novo['novos_dia'], novo['revisoes_dia']), (True, 'ing', True, 15, 150))
        self.assertEqual(self.baralhos_em(novo['id']), [('Casa', True), ('Verbos', False)])
        casa = next(b for b in db['baralhos'] if b['pai_id'] == novo['id'] and b['nome'] == 'Casa')
        voc = next(b for b in db['baralhos'] if b['pai_id'] == casa['id'])
        self.assertEqual((voc['nome'], voc['fator'], voc['novos_dia'], voc['revisoes_dia']), ('Vocabulario', 2.3, 10, 100))
        self.assertEqual([(f['frente'], f['verso'], f['card_id']) for f in db['flashcards'] if f['baralho_id'] == voc['id']], [('casa', 'house', None)])
        self.assertEqual(len(db['flash_lados']), 1)   # sem progresso: os novos entram como novos
        # O grupo novo aparece na lista todo fechado (ele e os grupos de dentro); o grupo de cima abre para ele aparecer.
        p.wait_for_selector(f'.baralho-grupo[data-baralho="{novo["id"]}"]', state='visible')
        self.assertTrue(self.aberto_na_lista('ing'))
        self.assertFalse(self.aberto_na_lista(novo['id']))
        self.assertTrue({novo['id'], casa['id']} <= self.fechados())
        self.assertNotIn('ing', self.fechados())

    def test_nome_do_grupo_novo_nao_repete_no_destino(self):
        modelo = dict(MODELO, nome='Espanhol')
        p = self.abrir_org(modelos_flash=[modelo])
        self.assertEqual(p.input_value('#flash-org-modelo-nome'), 'Espanhol 2')   # "Espanhol" já existe na raiz
        self.escolher_grupo('#flash-org-modelo-pai', 'ing')
        self.assertEqual(p.input_value('#flash-org-modelo-nome'), 'Espanhol')     # no Inglês está livre
        self.escolher_grupo('#flash-org-modelo-pai', '')
        p.fill('#flash-org-modelo-nome', ' espanhol ')
        p.click('#flash-org-criar')
        self.assertEqual(p.inner_text('#flash-org-erro'), 'Já existe um baralho ou grupo com esse nome neste grupo.')
        p.fill('#flash-org-modelo-nome', '  ')
        p.click('#flash-org-criar')
        self.assertEqual(p.inner_text('#flash-org-erro'), 'Dê um nome ao grupo.')
        self.assertEqual(len(self.db()['baralhos']), len(GRUPOS()))

    def test_nome_sugerido_longo_demais_avisa_em_vez_de_falhar_no_banco(self):
        longo = 'Gramática da língua espanhola para a prova de proficiência'   # 59 letras: "(cópia)" passa de 60
        baralhos = [dict(BG('g', longo, grupo=True)), BG('d', 'Verbos', 'g')]
        p = self.abrir_org(baralhos=baralhos, flashcards=[]); self.aba('duplicar')
        self.assertEqual(p.input_value('#flash-org-dup-nome'), f'{longo} (cópia)')
        p.click('#flash-org-duplicar')
        self.assertEqual(p.inner_text('#flash-org-erro'), 'O nome pode ter até 60 letras.')
        self.assertEqual(len(self.db()['baralhos']), 2)
        p.fill('#flash-org-dup-nome', 'Gramática (cópia)')
        p.click('#flash-org-duplicar')
        p.wait_for_selector('#flash-org-janela', state='detached')
        self.assertEqual(len(self.db()['baralhos']), 4)

    def test_sem_a_migracao_salvar_diz_o_que_fazer_e_duplicar_funciona(self):
        p = self.abrir_org(); self.aba('salvar')
        p.evaluate("""() => { const original = window.__TEST_STORE__.insert;
          window.__TEST_STORE__.insert = (t, l) => (t === 'modelos_flash'
            ? Promise.reject(new Error("Algo deu errado: Could not find the table 'public.modelos_flash' in the schema cache")) : original(t, l)); }""")
        p.click('#flash-org-salvar')
        self.assertEqual(p.inner_text('#flash-org-erro'), 'Os modelos de grupo ainda não estão no banco: rode a migração no Supabase.')
        self.aba('duplicar')
        p.click('#flash-org-duplicar')
        p.wait_for_selector('#flash-org-janela', state='detached')
        self.assertTrue(any(b['nome'] == 'Espanhol (cópia)' for b in self.db()['baralhos']))

    def test_excluir_modelo(self):
        p = self.abrir_org(modelos_flash=[dict(MODELO), dict(MODELO, id='mf2', nome='Outro')])
        self.assertEqual(p.locator('#flash-org-modelos .modelo-item.escolhido').count(), 0)
        self.assertTrue(p.is_disabled('#flash-org-criar'))
        p.click('#flash-org-modelos .modelo-item[data-modelo="mf2"] .modelo-escolher')
        self.assertFalse(p.is_disabled('#flash-org-criar'))
        self.assertEqual(p.input_value('#flash-org-modelo-nome'), 'Outro')
        p.click('#flash-org-modelos .modelo-item[data-modelo="mf2"] .modelo-excluir')
        p.wait_for_function("window.__memdb.modelos_flash.length === 1")
        self.assertEqual(p.locator('#flash-org-modelos .modelo-item').count(), 1)
        self.assertEqual(p.inner_text('#flash-org-modelos .modelo-item.escolhido b'), 'Idioma')   # sobrou um: fica escolhido

    def test_duplicar_com_flashcards_sem_o_progresso(self):
        p = self.abrir_org(flash_lados=[{'id': 'l1', 'flashcard_id': 'f1', 'lado': 'frente', 'intervalo': 4, 'vence': '2026-11-20'}])
        self.aba('duplicar')
        self.assertIn('Espanhol', p.inner_text('#flash-org-dup-grupo-botao'))
        self.assertEqual(p.input_value('#flash-org-dup-nome'), 'Espanhol (cópia)')
        self.assertIn('Nenhum', p.inner_text('#flash-org-dup-pai-botao'))
        self.assertFalse(p.is_checked('#flash-org-dup-com'))
        p.check('#flash-org-dup-com')
        p.click('#flash-org-duplicar')
        p.wait_for_selector('#flash-org-janela', state='detached')
        db = self.db()
        copia = next(b for b in db['baralhos'] if b['nome'] == 'Espanhol (cópia)')
        self.assertEqual((copia['pai_id'], copia['limites_do_grupo']), (None, True))
        self.assertEqual(self.baralhos_em(copia['id']), [('Animales', True), ('Casa', True), ('Verbos', False)])
        novos = [f for f in db['flashcards'] if f['id'] not in {'f1', 'f2', 'f3', 'fk'}]
        self.assertEqual(sorted(f['frente'] for f in novos), ['casa', 'mesa', 'perro'])
        self.assertEqual(len(db['flash_lados']), 1)
        self.assertEqual(self.baralhos_em('esp'), [('Animales', True), ('Casa', True), ('Verbos', False)])   # o original fica igual
        grupos_da_copia = {copia['id']} | {b['id'] for b in db['baralhos'] if b['pai_id'] == copia['id'] and b['e_grupo']}
        self.assertEqual(len(grupos_da_copia), 3)
        self.assertTrue(grupos_da_copia <= self.fechados())
        self.assertFalse(self.aberto_na_lista(copia['id']))
        self.assertTrue(self.aberto_na_lista('esp'))   # o original continua como estava

    def test_duplicar_subgrupo_vai_para_o_mesmo_grupo_de_cima(self):
        p = self.abrir_org(); self.aba('duplicar')
        self.escolher_subgrupo('#flash-org-dup-grupo', 'cas', 'Casa')
        self.assertEqual(p.input_value('#flash-org-dup-nome'), 'Casa (cópia)')
        self.assertIn('Espanhol', p.inner_text('#flash-org-dup-pai-botao'))
        self.marcar('flash-org-dup-arvore', 'c2')
        p.click('#flash-org-duplicar')
        p.wait_for_selector('#flash-org-janela', state='detached')
        copia = next(b for b in self.db()['baralhos'] if b['nome'] == 'Casa (cópia)')
        self.assertEqual(copia['pai_id'], 'esp')
        self.assertEqual(self.baralhos_em(copia['id']), [('Vocabulario', False)])
        self.assertEqual(len(self.db()['flashcards']), len(FLASH()))   # sem os flashcards (desmarcado)

    def test_falha_no_meio_desfaz_o_que_foi_criado(self):
        p = self.abrir_org(); self.aba('duplicar')
        p.check('#flash-org-dup-com')
        p.evaluate("window.__memFalhar = 'insert:flashcards'")
        p.click('#flash-org-duplicar')
        p.wait_for_function("document.querySelector('#flash-org-erro').textContent !== ''")
        self.assertIn('Sem conexão', p.inner_text('#flash-org-erro'))
        p.wait_for_function(f"window.__memdb.baralhos.length === {len(GRUPOS())}")
        self.assertEqual(len(self.db()['flashcards']), len(FLASH()))
        self.assertTrue(p.is_visible('#flash-org-janela'))
        self.assertFalse(p.is_disabled('#flash-org-duplicar'))

    def test_sem_grupos_salvar_e_duplicar_pedem_um_grupo(self):
        p = self.abrir_org(baralhos=[BG('B', 'Solto na raiz')], flashcards=[], modelos_flash=[dict(MODELO)])
        for aba in ['salvar', 'duplicar']:
            self.aba(aba)
            self.assertEqual(p.inner_text(f'#flash-org-painel-{aba} .org-vazio'), 'Crie um grupo primeiro.')
            self.assertEqual(p.locator(f'#flash-org-painel-{aba} .org-arvore').count(), 0)
        # Criar a partir do modelo continua valendo (na raiz).
        self.aba('modelos')
        p.click('#flash-org-criar')
        p.wait_for_selector('#flash-org-janela', state='detached')
        self.assertEqual(self.baralhos_em(next(b['id'] for b in self.db()['baralhos'] if b['nome'] == 'Idioma')), [('Casa', True), ('Verbos', False)])


class TestOrganizarFlashCelular(OrgBase):
    LARGURA = 390

    def test_no_celular_organizar_fica_no_rodape_e_sai_ao_abrir_um_baralho(self):
        self.entrar(baralhos=GRUPOS(), flashcards=FLASH()); p = self.page
        self.ir('flashcards')
        self.assertEqual(p.eval_on_selector('#flash-organizar', 'b => b.parentElement.classList.contains("flash-rodape")'), True)
        self.assertEqual(p.eval_on_selector('.flash-rodape', 'r => getComputedStyle(r).position'), 'fixed')
        self.assertEqual(p.locator('#tela-flashcards .linha-botoes #flash-organizar').count(), 0)
        p.click('.baralho-item[data-baralho="B"] .baralho-nome'); p.wait_for_selector('#baralho-tela')
        self.assertEqual(p.locator('.flash-rodape').count(), 0)
        self.ir('flashcards')
        p.click('#flash-organizar'); p.wait_for_selector('#flash-org-janela')
        self.assertEqual(p.inner_text('#flash-org-janela h3'), 'Organizar')
