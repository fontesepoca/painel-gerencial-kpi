"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { LinkDeNavegacao } from "@/components/ui/LinkDeNavegacao";
import { AvisoDeCancelado, CancelarPrePedido } from "@/components/simulador-preco/CancelarPrePedido";
import { ConfirmarExportacao } from "@/components/simulador-preco/ConfirmarExportacao";
import { ItensDoPrePedido } from "@/components/simulador-preco/ItensDoPrePedido";
import { ListaDePrePedidos } from "@/components/simulador-preco/ListaDePrePedidos";
import { MenuImprimirPrePedido } from "@/components/simulador-preco/MenuImprimirPrePedido";
import { useCancelarPrePedido } from "@/hooks/useCancelarPrePedido";
import { useExportarPrePedido } from "@/hooks/useExportarPrePedido";
import { useItensDoPrePedido } from "@/hooks/useItensDoPrePedido";
import { usePrePedido } from "@/hooks/usePrePedido";
import { usePrePedidos } from "@/hooks/usePrePedidos";
import { useSessao } from "@/hooks/useSessao";
import { responderOutrasAbas } from "@/lib/abaDeOrigem";
import { cn } from "@/lib/cn";
import {
  avisoDeCancelado,
  filtrosDaUrl,
  mensagemDaExportacao,
  mensagemDeFalha,
  motivoSemAlterar,
  motivoSemCancelar,
  motivoSemExportar,
  totaisPorFilial,
  urlDosFiltros,
} from "@/lib/prePedido";
import { ApiError } from "@/services/apiClient";
import type { FiltrosDaLista } from "@/types/pre-pedido";

/**
 * A lista de pré-pedidos e a exportação para o WinThor (etapa 3 da pré-compra, spec
 * docs/superpowers/specs/2026-12-11-simulador-exportar-pre-pedido-design.md). Página própria (D1), com
 * os filtros na URL (D14): recarregar ou mandar o link mostra a mesma lista. O portão é o layout do
 * simulador; as filiais são as do token, na API.
 */
export default function PaginaDePrePedidos() {
  // useSearchParams pede um Suspense em volta, senão a página inteira deixa de ser pré-renderizada.
  return (
    <Suspense fallback={null}>
      <PrePedidos />
    </Suspense>
  );
}

const CAMPO =
  "h-[var(--altura-controle)] rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none";
const BOTAO =
  "inline-flex h-[var(--altura-controle)] items-center gap-2 rounded-[var(--radius-md)] px-4 font-semibold whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--primary-ring)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40";
const CARTAO = "rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-1)] shadow-[var(--shadow-card)]";

type Faixa = { tipo: "ok" | "aviso" | "erro"; texto: string };

function PrePedidos() {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [hoje] = useState(() => new Date());
  const filtros = filtrosDaUrl(new URLSearchParams(params.toString()), hoje);

  const { data: usuario } = useSessao();
  // A folha do pré-pedido pergunta se esta tela ainda está aberta antes de o "Voltar" dela fechar a aba.
  useEffect(responderOutrasAbas, []);
  const baseId = usuario?.base.id ?? null;

  const lista = usePrePedidos(baseId, filtros);
  const [selecionado, setSelecionado] = useState<number | null>(filtros.numero);
  // Só o selecionado que ESTÁ na lista mostra itens: o número da URL fora do período (D18) não abre
  // um quadro de itens de um pré-pedido que a lista diz não existir (conferido na tela, 11/12/2026).
  const linha = lista.data?.itens.find((l) => l.codPrePedido === selecionado) ?? null;
  const itens = useItensDoPrePedido(baseId, linha?.codPrePedido ?? null);
  // Os impedimentos de alterar (D17, D18) só a API sabe: busca só para o Liberado selecionado.
  const completo = usePrePedido(baseId, linha?.posicao === "L" ? linha.codPrePedido : null);

  const exportar = useExportarPrePedido();
  const enviado = useRef(false);
  const [confirmando, setConfirmando] = useState(false);
  const [faixa, setFaixa] = useState<Faixa | null>(null);

  const cancelar = useCancelarPrePedido();
  const cancelado = useRef(false);
  const [cancelando, setCancelando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  // O rascunho dos campos: só vai à URL no Consultar.
  const [rascunho, setRascunho] = useState({ de: filtros.de, ate: filtros.ate, numero: filtros.numero?.toString() ?? "" });

  const irPara = (f: FiltrosDaLista) => router.replace(`${caminho}?${urlDosFiltros(f)}`);

  const consultar = (e: React.FormEvent) => {
    e.preventDefault();
    const numero = /^\d+$/.test(rascunho.numero.trim()) ? Number(rascunho.numero.trim()) : null;
    setFaixa(null);
    setSelecionado(numero);
    irPara({ de: rascunho.de, ate: rascunho.ate, numero, pagina: 1 });
  };

  const motivo = linha ? motivoSemExportar(linha) : null;
  const semItens = !itens.data || itens.data.length === 0;
  const desligado = !linha || motivo !== null || semItens || exportar.isPending;

  const confirmar = () => {
    if (!linha || enviado.current) return;
    enviado.current = true;
    exportar.mutate(linha.codPrePedido, {
      onSuccess: (r) => {
        setConfirmando(false);
        setFaixa({ tipo: r.tipo === "exportado" ? "ok" : "aviso", texto: mensagemDaExportacao(r, linha.codPrePedido) });
      },
      onError: (erro) => {
        setConfirmando(false);
        const status = erro instanceof ApiError ? erro.status : 0;
        setFaixa({ tipo: "erro", texto: mensagemDeFalha(status, erro.message, "exportacao") });
      },
      onSettled: () => {
        enviado.current = false;
      },
    });
  };

  // Alterar (spec 6.1): só o Liberado sem impedimento; enquanto os impedimentos chegam, fica desligado.
  const motivoDeAlterar = !linha
    ? null
    : linha.posicao === "L" && !completo.data
      ? completo.isError
        ? completo.error.message
        : "Conferindo o pré-pedido…"
      : motivoSemAlterar(linha, completo.data?.impedimentosDeAlterar ?? []);
  const motivoDeCancelar = linha ? motivoSemCancelar(linha) : null;

  const confirmarCancelamento = (motivoDigitado: string) => {
    if (!linha || cancelado.current) return;
    cancelado.current = true;
    const numero = linha.codPrePedido;
    cancelar.mutate(
      { numero, motivo: motivoDigitado },
      {
        onSuccess: () => {
          setCancelando(false);
          setAviso(avisoDeCancelado(numero));
        },
        onError: (erro) => {
          setCancelando(false);
          const status = erro instanceof ApiError ? erro.status : 0;
          setFaixa({ tipo: "erro", texto: mensagemDeFalha(status, erro.message, "cancelamento") });
        },
        onSettled: () => {
          cancelado.current = false;
        },
      },
    );
  };

  const pagina = lista.data;

  return (
    <AppShell trilha={["Época Analytics", "Simulador de Preço", "Pré-pedidos"]}>
      <div className="flex h-full min-h-0 w-full flex-col gap-2">
        <section className={cn(CARTAO, "px-4 py-3")}>
          <form onSubmit={consultar} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
              Período de emissão
              <span className="flex items-center gap-2">
                <input
                  type="date"
                  required
                  value={rascunho.de}
                  onChange={(e) => setRascunho((r) => ({ ...r, de: e.target.value }))}
                  className={CAMPO}
                />
                <span>a</span>
                <input
                  type="date"
                  required
                  min={rascunho.de}
                  value={rascunho.ate}
                  onChange={(e) => setRascunho((r) => ({ ...r, ate: e.target.value }))}
                  className={CAMPO}
                />
              </span>
            </label>
            <label className="flex flex-col gap-1 text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">
              Nº pré-pedido
              <input
                inputMode="numeric"
                value={rascunho.numero}
                onChange={(e) => setRascunho((r) => ({ ...r, numero: e.target.value.replace(/\D/g, "") }))}
                className={cn(CAMPO, "w-32 tabular")}
              />
            </label>
            <button type="submit" disabled={lista.isFetching} className={cn(BOTAO, "bg-[var(--primary)] text-white hover:brightness-110")}>
              {lista.isFetching ? "Consultando…" : "Consultar"}
            </button>
            {/* A volta no canto direito, o mesmo do link que traz do simulador para cá (Gabriel, 22/12/2026). */}
            <div className="ml-auto flex items-center gap-4">
              <span className="text-[length:var(--fs-apoio)] text-[var(--text-secondary)]">Base: {usuario?.base.rotulo ?? "—"}</span>
              <LinkDeNavegacao href="/simulador-preco" sentido="voltar">
                Voltar ao simulador
              </LinkDeNavegacao>
            </div>
          </form>
        </section>

        {faixa && (
          <p
            role={faixa.tipo === "erro" ? "alert" : "status"}
            className={cn(
              "flex items-start gap-2 rounded-[var(--radius-md)] border px-3 py-2",
              faixa.tipo === "ok" && "border-[var(--positive)] bg-[var(--positive-glow)]",
              faixa.tipo === "aviso" && "border-[var(--warning)] bg-[var(--warning-glow)]",
              faixa.tipo === "erro" && "border-[var(--negative)] bg-[var(--negative-glow)]",
            )}
          >
            <span className="flex-1">{faixa.texto}</span>
            <button type="button" onClick={() => setFaixa(null)} className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]" title="Fechar o aviso">
              ✕
            </button>
          </p>
        )}

        <section className={cn(CARTAO, "flex min-h-0 flex-1 flex-col overflow-hidden")}>
          <div className="min-h-0 flex-1 overflow-auto">
            {lista.isError ? (
              <p role="alert" className="px-4 py-6 text-[var(--negative)]">
                {lista.error.message}
              </p>
            ) : !pagina ? (
              <p className="px-4 py-6 text-[var(--text-secondary)]">Carregando os pré-pedidos…</p>
            ) : pagina.itens.length === 0 ? (
              <p className="px-4 py-6 text-[var(--text-secondary)]">
                Nenhum pré-pedido das suas filiais neste período
                {filtros.numero !== null
                  ? ` com o número ${filtros.numero}. O número filtra junto com o período: se ele for de outra data, amplie as datas.`
                  : "."}
              </p>
            ) : (
              <ListaDePrePedidos
                linhas={pagina.itens}
                selecionado={selecionado}
                onSelecionar={(n) => {
                  setSelecionado(n);
                  setFaixa(null);
                }}
              />
            )}
          </div>
          {pagina && pagina.totalPaginas > 1 && (
            <nav aria-label="Páginas" className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-4 py-2 text-[length:var(--fs-apoio)]">
              <button
                type="button"
                disabled={pagina.pagina <= 1}
                onClick={() => irPara({ ...filtros, pagina: pagina.pagina - 1 })}
                className={cn(BOTAO, "h-auto px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--surface-2)]")}
              >
                ‹ Anterior
              </button>
              <span className="tabular text-[var(--text-secondary)]">
                Página {pagina.pagina} de {pagina.totalPaginas} · {pagina.totalItens} pré-pedidos (50 por página)
              </span>
              <button
                type="button"
                disabled={pagina.pagina >= pagina.totalPaginas}
                onClick={() => irPara({ ...filtros, pagina: pagina.pagina + 1 })}
                className={cn(BOTAO, "h-auto px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--surface-2)]")}
              >
                Próxima ›
              </button>
            </nav>
          )}
        </section>

        {linha && (
          <section aria-label={`Itens do ${linha.codPrePedido}`} className={cn(CARTAO, "flex max-h-[45%] min-h-0 flex-col")}>
            <header className="flex flex-wrap items-center gap-3 border-b border-[var(--border)] px-4 py-2">
              <h2 className="font-semibold">Itens do {linha.codPrePedido}</h2>
              <span className="text-[var(--text-secondary)]">
                {linha.codFornec} {linha.fornecedor}
              </span>
              <span className="ml-auto">
                <MenuImprimirPrePedido numero={linha.codPrePedido} />
              </span>
              <span title={motivoDeAlterar ?? undefined}>
                {motivoDeAlterar === null ? (
                  <Link
                    href={`/simulador-preco?alterar=${linha.codPrePedido}`}
                    className={cn(BOTAO, "border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--surface-2)]")}
                  >
                    Alterar
                  </Link>
                ) : (
                  <button type="button" disabled className={cn(BOTAO, "border border-[var(--border-strong)] text-[var(--text-primary)]")}>
                    Alterar
                  </button>
                )}
              </span>
              <span title={motivoDeCancelar ?? undefined}>
                <button
                  type="button"
                  disabled={!linha || motivoDeCancelar !== null || cancelar.isPending}
                  onClick={() => setCancelando(true)}
                  className={cn(BOTAO, "bg-[var(--negative)] text-white hover:brightness-110")}
                >
                  Cancelar pré-pedido
                </button>
              </span>
              <span title={motivo ?? undefined}>
                <button
                  type="button"
                  disabled={desligado}
                  onClick={() => setConfirmando(true)}
                  className={cn(BOTAO, "bg-[var(--primary)] text-white hover:brightness-110")}
                >
                  Exportar para o WinThor · {usuario?.base.rotulo ?? ""}
                </button>
              </span>
            </header>
            {/* Sem overflow-hidden no cartão, para o menu "Imprimir ▾" não ser cortado; a rolagem e o
                canto arredondado ficam nesta caixa. */}
            <div className="min-h-0 flex-1 overflow-auto rounded-b-[var(--radius-lg)]">
              {itens.isError ? (
                <p role="alert" className="px-4 py-4 text-[var(--negative)]">
                  {itens.error.message}
                </p>
              ) : itens.isPending ? (
                <p className="px-4 py-4 text-[var(--text-secondary)]">Carregando os itens…</p>
              ) : (
                <ItensDoPrePedido itens={itens.data} />
              )}
            </div>
          </section>
        )}
      </div>

      {confirmando && linha && itens.data && (
        <ConfirmarExportacao
          numero={linha.codPrePedido}
          fornecedor={`${linha.codFornec} ${linha.fornecedor}`}
          filiais={totaisPorFilial(itens.data).length}
          base={usuario?.base.rotulo ?? ""}
          enviando={exportar.isPending}
          onExportar={confirmar}
          onVoltar={() => setConfirmando(false)}
        />
      )}
      {cancelando && linha && (
        <CancelarPrePedido
          numero={linha.codPrePedido}
          fornecedor={`${linha.codFornec} ${linha.fornecedor}`}
          filiais={itens.data ? totaisPorFilial(itens.data).length : 1}
          exportado={linha.posicao === "E"}
          enviando={cancelar.isPending}
          onCancelar={confirmarCancelamento}
          onVoltar={() => setCancelando(false)}
        />
      )}
      {aviso && <AvisoDeCancelado texto={aviso} onOk={() => setAviso(null)} />}
    </AppShell>
  );
}
