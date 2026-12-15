/**
 * O aviso do navegador ao recarregar (F5) ou fechar a aba com alteração não salva. O texto da janela
 * é do navegador; o daqui não aparece, mas precisa existir.
 *
 * Os dois jeitos juntos (Gabriel, 15/12/2026: "Atualizando a página ele só deu reload"): só o
 * `preventDefault()` com o `returnValue` vazio não abria a janela no Chrome dele; com um texto não
 * vazio (o jeito antigo), abriu. O `preventDefault()` fica para os navegadores que seguem o padrão. sp61.
 */
export const TEXTO_DO_AVISO_DE_SAIDA = "Há alterações não salvas. Sair mesmo assim?";

export function pedirAvisoDeSaida(e: Pick<BeforeUnloadEvent, "preventDefault" | "returnValue">): string {
  e.preventDefault();
  e.returnValue = TEXTO_DO_AVISO_DE_SAIDA;
  return TEXTO_DO_AVISO_DE_SAIDA;
}
