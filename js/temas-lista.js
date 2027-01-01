// Temas do app: nome e cores (cada cor com três amostras para o botão). As cores de verdade ficam em css/temas-cores.css.
export const TEMAS = [
  { id: 'azulejo', nome: 'Azulejos', cores: [
    ['petroleo', 'Petróleo', ['#016374', '#6AC2C6', '#D8B260']],
    ['cobalto', 'Cobalto', ['#254EB4', '#67BAF3', '#DCB22A']],
    ['noite', 'Noite', ['#2E3165', '#C4AF83', '#D7B07B']],
    ['lavanda', 'Lavanda', ['#624497', '#CB9FD5', '#D9B15A']],
    ['ameixa', 'Ameixa', ['#7D3A79', '#DB9BB9', '#E1AD63']],
    ['pitanga', 'Pitanga', ['#991B5D', '#F19393', '#15D2CA']],
    ['rose', 'Rosé', ['#8F344B', '#E29C9B', '#87BAFD']],
    ['barro', 'Barro', ['#8F3A14', '#D7A677', '#54C9E3']],
    ['acafrao', 'Açafrão', ['#755000', '#C2B171', '#80BDFB']],
    ['oliva', 'Oliva', ['#575E00', '#BDB376', '#F1A084']],
    ['jade', 'Jade', ['#006850', '#6DC3B8', '#EBA66D']],
    ['grafite', 'Grafite', ['#525960', '#ACB2B7', '#BBB7AE']],
  ] },
  { id: 'castelo', nome: 'Castelo', cores: [
    ['ametista', 'Ametista', ['#4B346F', '#644492', '#E1D9F4']],
    ['rubi', 'Rubi', ['#6D2734', '#903445', '#F6D4D7']],
    ['safira', 'Safira', ['#203F7C', '#2A54A4', '#CFDFFB']],
    ['esmeralda', 'Esmeralda', ['#005034', '#016946', '#CBE6D7']],
    ['corvo', 'Corvo', ['#3F424C', '#545765', '#DCDEE3']],
  ] },
  { id: 'reino', nome: 'Reino dos dragões', cores: [
    ['aurora', 'Aurora', ['#373E6C', '#49528F', '#D8DDF3']],
    ['vulcao', 'Vulcão', ['#66302A', '#873F37', '#F2D7D3']],
    ['floresta', 'Floresta', ['#0B4F38', '#09684B', '#CEE4D9']],
    ['gelo', 'Gelo', ['#00486A', '#005F8A', '#CBE2F1']],
    ['ouro', 'Ouro', ['#583C10', '#745014', '#E9DCCB']],
  ] },
  { id: 'biblioteca', nome: 'Biblioteca do mago', cores: [
    ['safira', 'Safira', ['#224271', '#2D5796', '#D0DFF5']],
    ['ametista', 'Ametista', ['#4E3468', '#67458A', '#E3D9F1']],
    ['esmeralda', 'Esmeralda', ['#074F35', '#036946', '#CDE5D8']],
    ['rubi', 'Rubi', ['#692B37', '#8B394A', '#F4D5D9']],
    ['ambar', 'Âmbar', ['#5E3905', '#7C4B02', '#ECDBC9']],
  ] },
  { id: 'formas', nome: 'Formas', cores: [
    ['terra', 'Terra', ['#D2693A', '#8A5A40', '#B3A06C']],
    ['salvia', 'Sálvia', ['#CC8A55', '#5F7A63', '#A9BDA0']],
    ['oceano', 'Oceano', ['#E2A15C', '#3F6784', '#9DBCCB']],
    ['lavanda', 'Lavanda', ['#E08E79', '#75608F', '#BFAED0']],
    ['rosa', 'Rosa', ['#C9564F', '#8E4A55', '#DDA79F']],
    ['grafite', 'Grafite', ['#5A5B60', '#8C8D90', '#C6C6C4']],
  ] },
  { id: 'sumi', nome: 'Sumi-ê', cores: [
    ['sumi', 'Sumi', ['#26241F', '#C2402F', '#DFDDD7']],
    ['indigo', 'Índigo', ['#22305A', '#D9775F', '#D5DCE6']],
    ['matcha', 'Matcha', ['#2C3A21', '#C46A4A', '#DADDCD']],
    ['sakura', 'Sakura', ['#472B39', '#DF7F9C', '#E7D8DC']],
    ['momiji', 'Momiji', ['#4A2E1F', '#D45F2A', '#E7D8CD']],
    ['ume', 'Ume', ['#3A2547', '#B0457F', '#E1D7E2']],
  ] },
];

// As letras de cada tema (css/temas.css), para buscá-las antes de trocar. Nos Azulejos, por desenho.
export const LETRAS = { cafe: ['Inter', 'Fraunces'], castelo: ['Grenze', 'Grenze Gotisch', 'Jersey 10'], reino: ['Alegreya Sans', 'Jersey 10'], biblioteca: ['Bitter', 'Jersey 10'],
  formas: ['Outfit'], sumi: ['Zen Kaku Gothic New', 'Shippori Mincho'], petala: ['Nunito', 'Young Serif'], estrela: ['Nunito', 'El Messiri'], escama: ['Nunito', 'Gabriela'], ladrilho: ['Jost'] };

// Os quatro desenhos do tema Azulejos.
export const DESENHOS = [['petala', 'Pétala'], ['estrela', 'Estrela'], ['escama', 'Escama'], ['ladrilho', 'Ladrilho']];
