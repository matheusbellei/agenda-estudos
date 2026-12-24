// Datas são texto YYYY-MM-DD no fuso do aparelho. Aqui nunca se usa toISOString (converte para UTC).

const doisDigitos = (n) => String(n).padStart(2, '0');

export function isoDe(date) {
  return `${date.getFullYear()}-${doisDigitos(date.getMonth() + 1)}-${doisDigitos(date.getDate())}`;
}

function dataDe(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, 12); // meio-dia evita problemas de horário de verão
}

export function somaDias(iso, n) {
  const d = dataDe(iso);
  d.setDate(d.getDate() + n);
  return isoDe(d);
}

export function diaDaSemana(iso) {
  const dia = dataDe(iso).getDay(); // 0 = domingo
  return dia === 0 ? 7 : dia;
}

export function inicioDaSemana(iso) {
  return somaDias(iso, 1 - diaDaSemana(iso));
}

export function diasDaSemana(iso) {
  const segunda = inicioDaSemana(iso);
  return Array.from({ length: 7 }, (_, i) => somaDias(segunda, i));
}

export function horaTexto(min) {
  return `${doisDigitos(Math.floor(min / 60))}:${doisDigitos(min % 60)}`;
}

export function minutosDe(texto) {
  const [h, m] = texto.split(':').map(Number);
  return h * 60 + m;
}

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS_LONGOS = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];
export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const partes = (iso) => iso.split('-').map(Number);

// "16 a 22 de novembro" ou "30 de novembro a 6 de dezembro".
export function rotuloSemana(dias) {
  const [, m1, d1] = partes(dias[0]);
  const [, m2, d2] = partes(dias[dias.length - 1]);
  return m1 === m2 ? `${d1} a ${d2} de ${MESES[m1 - 1]}` : `${d1} de ${MESES[m1 - 1]} a ${d2} de ${MESES[m2 - 1]}`;
}

// "segunda-feira, 16 de novembro"
export function rotuloDia(iso) {
  const [, m, d] = partes(iso);
  return `${DIAS_LONGOS[diaDaSemana(iso) - 1]}, ${d} de ${MESES[m - 1]}`;
}

// Data curta e bonita para os chips de data (card e itens): "Hoje", "Ontem", "Amanhã", "3 de dez.", "30 de nov. de 2025".
export function dataBonita(iso, hoje) {
  if (iso === hoje) return 'Hoje';
  if (iso === somaDias(hoje, -1)) return 'Ontem';
  if (iso === somaDias(hoje, 1)) return 'Amanhã';
  const [a, m, d] = partes(iso);
  const curto = `${d} de ${MESES[m - 1].slice(0, 3)}.`;
  return a === partes(hoje)[0] ? curto : `${curto} de ${a}`;
}

// Data e hora gravadas (ex.: quando um item foi concluído) → o dia no fuso do aparelho.
export function diaDoInstante(instante) {
  return instante ? isoDe(new Date(instante)) : null;
}

// Dia escolhido à mão → instante gravado. Meio-dia local, para o dia não mudar com o fuso.
// (Aqui o toISOString é de propósito: o banco guarda data e hora, e o meio-dia local volta sempre para o mesmo dia.)
export function instanteDoDia(iso) {
  return dataDe(iso).toISOString();
}

// Calendário bonito (o mesmo do controle financeiro): "dom, 20 de dez. de 2026" e a grade do mês, domingo primeiro.
const DIAS_EXT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export function dataExtensa(iso) {
  const [a, m, d] = partes(iso);
  return `${DIAS_EXT[dataDe(iso).getDay()]}, ${String(d).padStart(2, '0')} de ${MESES[m - 1].slice(0, 3)}. de ${a}`;
}
export function gradeDoMes(ano, mes) {
  const dois = (n) => String(n).padStart(2, '0');
  const total = new Date(ano, mes, 0).getDate();
  return {
    vazios: new Date(ano, mes - 1, 1).getDay(),
    dias: Array.from({ length: total }, (_, i) => `${ano}-${dois(mes)}-${dois(i + 1)}`),
  };
}
export const DIAS_DO_CALENDARIO = DIAS_EXT;

// "qua, 16/12" e "qua, 16 de dez.": o dia da semana com a data, sem o ano.
export function diaCurto(iso) {
  const [, m, d] = partes(iso);
  return `${DIAS_EXT[dataDe(iso).getDay()]}, ${d}/${m}`;
}
export function diaEMes(iso) {
  const [, m, d] = partes(iso);
  return `${DIAS_EXT[dataDe(iso).getDay()]}, ${d} de ${MESES[m - 1].slice(0, 3)}.`;
}

// Distância até hoje, em palavras: "hoje", "ontem", "há 3 dias", "amanhã", "em 3 dias".
export function haQuantoTempo(iso, hoje) {
  const dias = Math.round((dataDe(hoje) - dataDe(iso)) / 86400000);
  if (Math.abs(dias) < 2) return { 0: 'hoje', 1: 'ontem', '-1': 'amanhã' }[dias];
  return dias > 0 ? `há ${dias} dias` : `em ${-dias} dias`;
}
