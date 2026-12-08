import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NOME_DO_COOKIE, lerSessaoPublica } from "@/lib/servidor/sessoes";
import { ROTINA_DRE, podeAbrir } from "@/lib/rotinas";
import { CascaDoDashboard } from "@/components/dashboard-dre/CascaDoDashboard";

/**
 * O portão do dashboard do DRE — o mesmo do `/dre-gerencial` (ver `app/dre-gerencial/layout.tsx`):
 * quem não pode abrir a rotina 9815 nunca recebe o HTML. Os números são os do DRE, então a
 * permissão também é a dele.
 */
export default async function LayoutDoDashboard({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const sessao = lerSessaoPublica(cookieStore.get(NOME_DO_COOKIE)?.value);

  if (!sessao) {
    redirect("/login?destino=%2Fdashboard-dre%2Fexecutiva");
  }

  if (!podeAbrir(sessao.usuario.rotinas, ROTINA_DRE)) {
    redirect("/");
  }

  return <CascaDoDashboard>{children}</CascaDoDashboard>;
}
