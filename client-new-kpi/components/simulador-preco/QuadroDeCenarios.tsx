"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatarPercentualLivre } from "@/lib/formato";
import {
  CENARIOS,
  CREDITO_SIMPLES_PADRAO,
  icmsSobreCbsDoCenario,
  icmsSobreCbsVale,
  parametrosDoCenario,
  type IcmsSobreCbsPorCenario,
  type IdCenario,
  type IdCenarioEditavel,
  type MudancasDoCenario,
  type MudancasDosCenarios,
} from "@/lib/cenariosReforma";
import { lerPercentual } from "@/lib/simuladorPreco";
import { SeloDoCenario } from "@/components/simulador-preco/SeloDoCenario";
import type { AliquotaRtc, ParametrosDoCenario, TributoRtc } from "@/types/simulador-preco";

/**
 * O quadro "Parâmetros" dos cenários da Reforma (spec 2026-11-27-simulador-calculadora-rtc,
 * seção 3, D9 e D10): a tabela dos 5 cenários. O 2026 é só leitura, com as alíquotas que vieram
 * da calculadora; os outros 4 são editáveis, com "Voltar ao padrão" por cenário. O % de crédito do
 * fornecedor do Simples é um valor só, para os 5.
 *
 * Cada mudança vale na hora na grade e vai às preferências (só o que difere do padrão). Os campos
 * de número gravam ao sair do campo ou no Enter, não a cada tecla: cada gravação é um `POST`.
 */

const FOCO = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)]";
const TH =
  "px-2 py-1.5 text-left text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]";
const BOTAO_PEQUENO = cn(
  "h-8 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)] whitespace-nowrap",
  "hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40",
  FOCO,
);

/** As dicas da flag "ICMS sobre a CBS (lei MG)", palavra por palavra (spec 2026-12-17). */
const DICA_ICMS_SOBRE_CBS =
  "Lei MG a partir de 2027: a CBS entra na base do ICMS e do ST. Desmarque para calcular sem o ICMS sobre a CBS (como se o PLP 16/2025 fosse aprovado).";
const DICA_ICMS_SOBRE_CBS_NAO_VALE =
  "Não vale neste cenário: com o Fator ICMS/ST em 0 não há ICMS, e sem ICMS não há ICMS sobre a CBS. Suba o fator para usar a lei.";
const DICA_ICMS_SOBRE_CBS_2026 = "Não vale no 2026: a lei MG começa em 2027.";
/** Lembrete de que a flag não é gravada (Gabriel, 18/12/2026: "até segunda ordem"). */
const SEM_GRAVAR = " Não fica gravada: a tela abre sempre com a lei ligada.";

/** Número para dentro de um campo: vírgula decimal. */
const paraCampo = (valor: number) => String(valor).replace(".", ",");

export function QuadroDeCenarios({
  cenario,
  mudancas,
  creditoSimples,
  lembra,
  naAlteracao = false,
  aliquotas,
  onAlterar,
  onAlterarCreditoSimples,
  onVoltarAoPadrao,
  icmsSobreCbsPorCenario,
  onIcmsSobreCbs,
  onFechar,
}: {
  cenario: IdCenario;
  mudancas: MudancasDosCenarios;
  creditoSimples: number;
  /** `false`: a base não guarda preferências (ou a leitura falhou) — o quadro avisa. */
  lembra: boolean;
  /** Na alteração do pré-pedido nada daqui é salvo: o quadro diz (spec 2026-12-29, T10). */
  naAlteracao?: boolean;
  /** As alíquotas da página: de onde vêm as do 2026. */
  aliquotas: ReadonlyMap<string, AliquotaRtc>;
  onAlterar: (id: IdCenarioEditavel, parcial: MudancasDoCenario) => void;
  onAlterarCreditoSimples: (valor: number) => void;
  onVoltarAoPadrao: (alvo: IdCenarioEditavel | "creditoSimples") => void;
  /**
   * A flag "ICMS sobre a CBS (lei MG)" de cada cenário (spec 2026-12-17; uma coluna daqui, depois do
   * Fator ICMS/ST, desde 18/12/2026). Só na memória: não vai ao banco.
   */
  icmsSobreCbsPorCenario: IcmsSobreCbsPorCenario;
  onIcmsSobreCbs: (id: IdCenarioEditavel, ligada: boolean) => void;
  onFechar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  const oficiais = aliquotasDoOficial(aliquotas);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        onFechar();
      }}
      // Sem barra de rolagem sempre que a tela comporta (Gabriel, 27/11/2026): 72rem cabem a
      // tabela inteira (os 56rem de antes faziam rolar para o lado). O overflow fica de reserva.
      className="m-auto w-[min(72rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-auto rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-0 text-[var(--text-primary)] shadow-[var(--shadow-modal)] backdrop:bg-black/50"
    >
      <header className="flex items-start gap-3 border-b border-[var(--border)] px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 id={idTitulo} className="text-[length:var(--fs-base)] font-semibold">
            Parâmetros dos cenários da Reforma
          </h2>
          <p className="mt-0.5 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Alíquotas nominais em %. A redução de cada produto vem sempre da calculadora da Receita e
            é aplicada por cima: efetiva = nominal × (1 − redução).
          </p>
        </div>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar"
          className={cn(FOCO, "grid size-8 place-items-center rounded-[var(--radius-md)] text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]")}
        >
          ✕
        </button>
      </header>

      <div className="flex flex-col gap-4 p-5">
        {naAlteracao && (
          <p className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
            Na alteração do pré-pedido, o que você mudar aqui vale só até gravar ou desistir. Os seus Parâmetros salvos não mudam.
          </p>
        )}
        {!lembra && (
          <p className="rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--warning)]">
            Esta base não guarda preferências: o que você mudar aqui vale só enquanto a tela estiver
            aberta.
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[length:var(--fs-base)]">
            <thead>
              <tr className="border-b border-[var(--border-strong)]">
                <th className={TH}>Cenário</th>
                <th className={TH}>CBS</th>
                <th className={TH}>IBS UF</th>
                <th className={TH}>IBS Mun</th>
                <th className={TH}>PIS/COFINS ativo</th>
                <th className={TH}>Fator ICMS/ST</th>
                <th className={TH}>ICMS sobre a CBS (lei MG)</th>
                <th className={TH}>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {CENARIOS.map((c) => {
                const escolhido = c.id === cenario;
                const linha = cn("border-b border-[var(--border)]", escolhido && "bg-[var(--primary-dim)]");
                if (c.id === "2026") {
                  return (
                    <tr key={c.id} className={linha}>
                      <td className="px-2 py-2 font-medium">
                        {c.rotulo}
                        <span className="mt-1 block">
                          <SeloDoCenario natureza={c.natureza} curto className="inline-block whitespace-nowrap" />
                        </span>
                      </td>
                      <td className="px-2 py-2 tabular">{oficiais.cbs}</td>
                      <td className="px-2 py-2 tabular">{oficiais.ibsUf}</td>
                      <td className="px-2 py-2 tabular">{oficiais.ibsMun}</td>
                      <td className="px-2 py-2">sim</td>
                      <td className="px-2 py-2 tabular">1</td>
                      <td className="px-2 py-2 text-[var(--text-muted)]" title={DICA_ICMS_SOBRE_CBS_2026}>
                        não
                      </td>
                      <td className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                        da calculadora · não editável
                      </td>
                    </tr>
                  );
                }
                const id = c.id;
                const p = parametrosDoCenario(id, mudancas, SEM_ALIQUOTA);
                // A lei MG do cenário: a caixinha guarda o valor mesmo quando não vale (fator 0).
                const ligada = icmsSobreCbsDoCenario(id, icmsSobreCbsPorCenario);
                const vale = icmsSobreCbsVale(id, p);
                const mudou = mudancas[id] !== undefined || !ligada;
                const padrao = c.padrao as ParametrosDoCenario;
                return (
                  <tr key={id} className={linha}>
                    <td className="px-2 py-2 font-medium">
                      {c.rotulo}
                      {/* Só o 2027 tem selo aqui (Referência TCU, 30/11/2026); os estimados já
                          trazem a faixa no topo da tela. */}
                      {c.natureza === "referencia" && (
                        <span className="mt-1 block">
                          <SeloDoCenario natureza={c.natureza} curto className="inline-block whitespace-nowrap" />
                        </span>
                      )}
                    </td>
                    {(["cbs", "ibsUf", "ibsMun"] as const).map((campo) => (
                      <td key={campo} className="px-2 py-2">
                        <CampoNumero
                          rotulo={`${campo === "cbs" ? "CBS" : campo === "ibsUf" ? "IBS UF" : "IBS Mun"} do cenário ${c.rotulo} (%)`}
                          valor={p[campo]}
                          padrao={padrao[campo]}
                          min={0}
                          max={100}
                          sufixo="%"
                          onGravar={(v) => onAlterar(id, { [campo]: v })}
                        />
                      </td>
                    ))}
                    <td className="px-2 py-2">
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={p.pisCofinsAtivo}
                          onChange={(e) => onAlterar(id, { pisCofinsAtivo: e.target.checked })}
                          className={cn("size-4 accent-[var(--primary)]", FOCO)}
                        />
                        <span className={p.pisCofinsAtivo !== padrao.pisCofinsAtivo ? "text-[var(--primary)]" : undefined}>
                          {p.pisCofinsAtivo ? "sim" : "não"}
                        </span>
                      </label>
                    </td>
                    <td className="px-2 py-2">
                      <CampoNumero
                        rotulo={`Fator ICMS/ST do cenário ${c.rotulo} (de 0 a 1)`}
                        valor={p.fatorIcmsSt}
                        padrao={padrao.fatorIcmsSt}
                        min={0}
                        max={1}
                        onGravar={(v) => onAlterar(id, { fatorIcmsSt: v })}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <label
                        title={(vale ? DICA_ICMS_SOBRE_CBS : DICA_ICMS_SOBRE_CBS_NAO_VALE) + SEM_GRAVAR}
                        className={cn("inline-flex items-center gap-2", vale ? "cursor-pointer" : "cursor-not-allowed opacity-50")}
                      >
                        <input
                          type="checkbox"
                          checked={ligada}
                          disabled={!vale}
                          onChange={(e) => onIcmsSobreCbs(id, e.target.checked)}
                          aria-label={`ICMS sobre a CBS (lei MG) no cenário ${c.rotulo}`}
                          className={cn("size-4 accent-[var(--primary)]", FOCO)}
                        />
                        {/* Desligada é a diferença do padrão: em destaque, como o PIS/COFINS. */}
                        <span className={!ligada ? "text-[var(--primary)]" : undefined}>
                          {!vale ? "não se aplica" : ligada ? "sim" : "não"}
                        </span>
                      </label>
                    </td>
                    <td className="px-2 py-2 text-right">
                      <button
                        type="button"
                        disabled={!mudou}
                        onClick={() => onVoltarAoPadrao(id)}
                        title={mudou ? `Voltar ao padrão: o ${c.rotulo} volta aos valores da planilha v3` : "Já está no padrão"}
                        aria-label={`Voltar o ${c.rotulo} ao padrão`}
                        // Só o ↺ (30/11/2026: o texto alargava a tabela e criava rolagem lateral).
                        className={cn(BOTAO_PEQUENO, "px-2.5 text-[length:var(--fs-base)]")}
                      >
                        ↺
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[length:var(--fs-rotulo)] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Crédito do fornecedor do Simples (%)
            </span>
            <span className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
              Um valor só, para os 5 cenários — inclusive o 2026. Não é alíquota da Receita: é uma
              estimativa nossa, como na planilha.
            </span>
          </div>
          <CampoNumero
            rotulo="Crédito do fornecedor do Simples (%)"
            valor={creditoSimples}
            padrao={CREDITO_SIMPLES_PADRAO}
            min={0}
            max={100}
            sufixo="%"
            onGravar={onAlterarCreditoSimples}
          />
          <button
            type="button"
            disabled={creditoSimples === CREDITO_SIMPLES_PADRAO}
            onClick={() => onVoltarAoPadrao("creditoSimples")}
            title={`Volta a ${CREDITO_SIMPLES_PADRAO}%`}
            className={BOTAO_PEQUENO}
          >
            Voltar ao padrão
          </button>
        </div>
      </div>

      <footer className="flex justify-end border-t border-[var(--border)] px-5 py-3">
        <button
          type="button"
          onClick={onFechar}
          className={cn(FOCO, "h-[var(--altura-controle)] rounded-[var(--radius-md)] bg-[var(--primary)] px-5 font-medium text-white hover:brightness-110")}
        >
          Fechar
        </button>
      </footer>
    </dialog>
  );
}

/** Um `AliquotaRtc` vazio: só para pedir os parâmetros de um cenário estimado, que não a usam. */
const SEM_ALIQUOTA: AliquotaRtc = {
  ncm: "",
  cst: "",
  cClassTrib: "",
  estado: "CALCULADO",
  cbs: null,
  ibsUf: null,
  ibsMun: null,
  fundamento: null,
  erro: null,
};

/**
 * As alíquotas NOMINAIS do 2026 que vieram para a página, tributo a tributo: um valor quando
 * todas as combinações concordam, a lista quando não, "da calculadora" sem resposta ainda.
 */
function aliquotasDoOficial(aliquotas: ReadonlyMap<string, AliquotaRtc>): Record<"cbs" | "ibsUf" | "ibsMun", string> {
  const descrever = (pegar: (a: AliquotaRtc) => TributoRtc | null) => {
    const valores = new Set<number>();
    for (const a of aliquotas.values()) {
      const t = pegar(a);
      if (t) valores.add(t.aliquota);
    }
    if (valores.size === 0) return "da calculadora";
    return [...valores]
      .sort((x, y) => x - y)
      .map((v) => `${formatarPercentualLivre(v)}%`)
      .join(" · ");
  };
  return { cbs: descrever((a) => a.cbs), ibsUf: descrever((a) => a.ibsUf), ibsMun: descrever((a) => a.ibsMun) };
}

/**
 * Um número editável que grava ao sair do campo ou no Enter. Enquanto a pessoa digita, o texto é
 * só dela (`rascunho`); sem rascunho, o campo mostra o valor que vale — e por isso o "Voltar ao
 * padrão" aparece aqui sem efeito nenhum. Fora da faixa ou ilegível: borda vermelha, nada gravado.
 */
function CampoNumero({
  rotulo,
  valor,
  padrao,
  min,
  max,
  sufixo,
  onGravar,
}: {
  rotulo: string;
  valor: number;
  padrao: number;
  min: number;
  max: number;
  sufixo?: string;
  onGravar: (valor: number) => void;
}) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const texto = rascunho ?? paraCampo(valor);
  const lido = rascunho === null ? valor : lerPercentual(rascunho);
  const invalido = lido === null || Number.isNaN(lido) || lido < min || lido > max;
  const alterado = !invalido && lido !== padrao;

  const gravar = () => {
    if (rascunho === null) return;
    if (invalido) return;
    if (lido !== valor) onGravar(lido);
    setRascunho(null);
  };

  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className="inline-flex items-center gap-1">
        <input
          aria-label={rotulo}
          aria-invalid={invalido}
          inputMode="decimal"
          value={texto}
          onChange={(e) => setRascunho(e.target.value)}
          onBlur={gravar}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              gravar();
            }
          }}
          title={`Padrão: ${paraCampo(padrao)}${sufixo ?? ""} · de ${paraCampo(min)} a ${paraCampo(max)}`}
          className={cn(
            "tabular h-8 w-[5em] rounded-[var(--radius-sm)] border bg-[var(--surface-1)] px-2 text-right",
            "focus:outline-none focus:ring-2 focus:ring-[var(--primary-ring)]",
            invalido
              ? "border-[var(--negative)] text-[var(--negative)]"
              : alterado
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-[var(--border-strong)] text-[var(--text-primary)]",
          )}
        />
        {sufixo && <span className="text-[var(--text-muted)]">{sufixo}</span>}
      </span>
      {invalido && (
        <span className="text-[length:var(--fs-apoio)] text-[var(--negative)]">
          De {paraCampo(min)} a {paraCampo(max)}.
        </span>
      )}
    </span>
  );
}
