/**
 * O "Próx. venc." da grade (spec 2026-12-28-simulador-proximo-vencimento; Gabriel, 28/12/2026): a validade mais
 * próxima do que há em estoque, por filial e produto — o "Prox Vencimento" da 9815. A API manda a data da
 * VW_DTVALIDADE_HARPIA; aqui ficam os dias, a cor e os textos. Teste: sp102.
 */

/** Até quantos dias antes de vencer a data fica âmbar. */
export const DIAS_DO_AVISO = 90;

/** "2027-06-06T00:00:00" → [2027, 6, 6]. Lido como texto: por `Date`, o fuso poderia trocar o dia. */
function partes(iso: string | null | undefined): [number, number, number] | null {
  const achou = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return achou ? [Number(achou[1]), Number(achou[2]), Number(achou[3])] : null;
}

const dois = (n: number) => String(n).padStart(2, "0");

/** Dias de hoje até a data: 0 vence hoje, negativo já venceu, nulo sem data. A hora de `hoje` não conta. */
export function diasParaVencer(iso: string | null | undefined, hoje: Date): number | null {
  const p = partes(iso);
  if (!p) return null;
  const vence = Date.UTC(p[0], p[1] - 1, p[2]);
  return Math.round((vence - Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())) / 86_400_000);
}

/** Vermelho só depois de vencer; âmbar de hoje até `DIAS_DO_AVISO`; longe ou sem data, nenhuma cor. */
export function sinalDoVencimento(dias: number | null): "vencido" | "perto" | null {
  if (dias === null) return null;
  if (dias < 0) return "vencido";
  return dias <= DIAS_DO_AVISO ? "perto" : null;
}

/** "06/06/27", ou "—" sem data. */
export function textoDoVencimento(iso: string | null | undefined): string {
  const p = partes(iso);
  return p ? `${dois(p[2])}/${dois(p[1])}/${dois(p[0] % 100)}` : "—";
}

const emDias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

/** O hover da célula: a data inteira e quantos dias faltam, ou o que o traço quer dizer. */
export function dicaDoVencimento(iso: string | null | undefined, hoje: Date, indisponivel = false): string {
  // A busca é à parte e pode falhar sem parar a grade: aí o traço não diz nada sobre o produto.
  if (indisponivel) return "Não foi possível buscar a validade nesta consulta.";
  const p = partes(iso);
  const dias = diasParaVencer(iso, hoje);
  if (!p || dias === null) {
    return "Sem data de validade registrada para o estoque desta filial. Não quer dizer que não vence.";
  }
  const data = `${dois(p[2])}/${dois(p[1])}/${p[0]}`;
  if (dias < 0) return `O lote mais antigo venceu em ${data}, há ${emDias(-dias)}.`;
  if (dias === 0) return `O lote mais próximo vence hoje, ${data}.`;
  return `O lote mais próximo vence em ${data}, daqui a ${emDias(dias)}.`;
}
