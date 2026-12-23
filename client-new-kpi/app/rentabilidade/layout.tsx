import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NOME_DO_COOKIE, lerSessaoPublica } from "@/lib/servidor/sessoes";
import { ROTINA_RENTABILIDADE, podeAbrir } from "@/lib/rotinas";

/**
 * O portão da Rentabilidade — o mesmo do DRE (`app/dre-gerencial/layout.tsx`, onde está o porquê
 * de ele morar num layout de servidor e não na página nem no `proxy.ts`).
 *
 * Este é o bloqueio da PÁGINA. O da API é a política `Politicas.Rentabilidade` em
 * `/api/rentabilidade`, que exige a claim `rotina` = `9815-rentabilidade`; os dois leem a mesma
 * permissão do login.
 */
export default async function LayoutDaRentabilidade({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const sessao = lerSessaoPublica(cookieStore.get(NOME_DO_COOKIE)?.value);

  if (!sessao) {
    redirect("/login?destino=%2Frentabilidade");
  }

  // Sem a tela: volta em silêncio para a inicial, que explica o que há liberado.
  if (!podeAbrir(sessao.usuario.rotinas, ROTINA_RENTABILIDADE)) {
    redirect("/");
  }

  return <>{children}</>;
}
