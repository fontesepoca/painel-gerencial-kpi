"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useBuscaRentabilidade } from "@/hooks/useRentabilidade";
import { cn } from "@/lib/cn";
import { botaoAVista, posicaoDaLupa } from "@/lib/rentabilidade/painel";

/**
 * A lupa de uma dimensão: procura por código ou por pedaço do nome e acrescenta o código
 * escolhido ao filtro. Só é oferecida às dimensões com `temLupa` no catálogo — as outras dão 404
 * na API. A busca já vem restrita pelos acessos 10, 21 e 22.
 *
 * Popover, não `<dialog>`: é um auxílio do campo, e o filtro ao lado continua visível. `Esc` e
 * clique fora fecham.
 *
 * **A lista é `fixed`, posicionada pela janela** (tarefa 20c): ela mora no modal "Agrupar e
 * filtrar", cujo corpo rola, e uma lista `absolute` era cortada por ele nas últimas linhas
 * visíveis. Abre abaixo do botão quando cabe, senão acima (`posicaoDaLupa`, provada no rt20), e
 * acompanha o botão quando o corpo do modal rola, a janela muda ou a lista cresce com a resposta.
 * Quando a rolagem tira o botão da área visível do corpo, a lista **fecha** (`botaoAVista`):
 * seguindo o botão, ela flutuaria por cima do cabeçalho, do rodapé ou do fundo do modal.
 */
export function LupaDaDimensao({
  chave,
  rotulo,
  desabilitada = false,
  onEscolher,
}: {
  chave: string;
  rotulo: string;
  desabilitada?: boolean;
  onEscolher: (codigo: string) => void;
}) {
  const [aberta, setAberta] = useState(false);
  const [texto, setTexto] = useState("");
  const [termo, setTermo] = useState("");
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const idLista = useId();

  // A posição da lista, escrita direto no estilo (é medida do DOM, não estado da tela). Antes da
  // pintura: a lista nunca aparece no lugar errado. A altura máxima só é posta quando a lista não
  // cabe inteira em nenhum lado.
  useLayoutEffect(() => {
    const el = lista.current;
    const b = botao.current;
    if (!aberta || !el || !b) return;
    const posicionar = () => {
      const r = b.getBoundingClientRect();
      // A altura natural SEM soltar a altura máxima: com ela presa, `scrollHeight` continua sendo
      // a do conteúdo, e `offsetHeight - clientHeight` é a borda. Soltar para medir (como foi até
      // a correção da 20c) tirava o transbordo da lista a cada medida, e a rolagem dela voltava
      // ao topo — no meio da rolagem, e com o foco do teclado num item.
      const natural = el.scrollHeight + (el.offsetHeight - el.clientHeight);
      const p = posicaoDaLupa(
        { top: r.top, bottom: r.bottom, right: r.right },
        { largura: el.offsetWidth, altura: natural },
        { largura: document.documentElement.clientWidth, altura: document.documentElement.clientHeight },
      );
      el.style.top = p.top === null ? "auto" : `${p.top}px`;
      el.style.bottom = p.bottom === null ? "auto" : `${p.bottom}px`;
      el.style.right = `${p.right}px`;
      el.style.maxHeight = p.alturaMaxima === null ? "" : `${p.alturaMaxima}px`;
    };
    // O botão saiu da área visível do que rolou: fecha. Se o foco estava na lista, ele volta ao
    // botão sem rolar a tela de volta (a lista desmonta, e o foco cairia no <body>).
    const fechar = () => {
      const tinhaFoco = el.contains(document.activeElement);
      setAberta(false);
      if (tinhaFoco) b.focus({ preventScroll: true });
    };
    const aoRolar = (e: Event) => {
      const alvo = e.target;
      // A rolagem da própria lista (ou do <ul> dela) não move o botão: nada a refazer.
      if (alvo instanceof Node && el.contains(alvo)) return;
      if (alvo instanceof Element && alvo.contains(b) && !botaoAVista(b.getBoundingClientRect(), alvo.getBoundingClientRect())) {
        fechar();
        return;
      }
      posicionar();
    };
    posicionar();
    const observador = new ResizeObserver(posicionar);
    observador.observe(el);
    window.addEventListener("resize", posicionar);
    // Na captura: o que rola é o corpo do modal, e o `scroll` não borbulha.
    document.addEventListener("scroll", aoRolar, true);
    return () => {
      observador.disconnect();
      window.removeEventListener("resize", posicionar);
      document.removeEventListener("scroll", aoRolar, true);
    };
  }, [aberta]);

  // Debounce: a consulta sai 300 ms depois da última tecla.
  useEffect(() => {
    const t = setTimeout(() => setTermo(texto), 300);
    return () => clearTimeout(t);
  }, [texto]);

  // Clique fora fecha. (O foco que sai por Tab é o `onBlur` da caixa, abaixo.)
  useEffect(() => {
    if (!aberta) return;
    const aoClicar = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener("mousedown", aoClicar);
    return () => document.removeEventListener("mousedown", aoClicar);
  }, [aberta]);

  const busca = useBuscaRentabilidade(aberta ? chave : null, termo);
  const q = termo.trim();
  const curto = !(q.length >= 2 || /^\d+$/.test(q));

  return (
    <div
      ref={caixa}
      className="relative shrink-0"
      // `Esc` fecha e DEVOLVE o foco ao botão da lupa: o campo de busca desmonta, e sem isso o
      // foco cairia no <body> e quem navega pelo teclado recomeçaria do topo da página. O
      // `preventDefault` é o que segura o modal em volta: o `Esc` de um `<dialog>` é a ação
      // padrão da tecla, e o `stopPropagation` sozinho não a impede — fecharia a lupa E o modal.
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !aberta) return;
        e.preventDefault();
        e.stopPropagation();
        setAberta(false);
        botao.current?.focus();
      }}
      // O foco saiu da lupa por Tab (focusout): fecha. `relatedTarget` é quem recebe o foco; dentro
      // da caixa (o botão, um item da lista) não fecha.
      onBlur={(e) => {
        if (aberta && !e.currentTarget.contains(e.relatedTarget as Node | null)) setAberta(false);
      }}
    >
      <button
        ref={botao}
        type="button"
        disabled={desabilitada}
        // No Safari um clique não dá foco ao botão, e o `onBlur` acima veria `relatedTarget` nulo
        // e fecharia antes do clique; sem o foco sair do campo, o clique só alterna.
        onMouseDown={(e) => aberta && e.preventDefault()}
        onClick={() => setAberta((a) => !a)}
        aria-expanded={aberta}
        aria-label={`Procurar ${rotulo}`}
        title={`Procurar ${rotulo}`}
        className={cn(
          "grid size-8 place-items-center rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:bg-[var(--surface-3)] disabled:text-[var(--text-muted)]",
          aberta && "border-[var(--primary)] text-[var(--text-primary)]",
        )}
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
          <circle cx="7" cy="7" r="4.5" />
          <path d="m10.5 10.5 3.5 3.5" />
        </svg>
      </button>

      {aberta && (
        // `tabIndex={-1}`: clicar no que não é campo nem item (o rodapé, "Nada encontrado",
        // "Procurando…") dá o foco à própria lista, e não ao <body>. Sem isso o `onBlur` acima
        // via `relatedTarget` nulo e fechava a lista no meio do uso. Fora da ordem do Tab, então
        // sair por Tab continua fechando.
        <div
          ref={lista}
          tabIndex={-1}
          className="fixed z-30 w-[min(24rem,90vw)] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2 shadow-[var(--shadow-float)] focus:outline-none"
        >
          <input
            autoFocus
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Código ou parte do nome"
            aria-label={`Procurar ${rotulo} por código ou nome`}
            aria-controls={idLista}
            className="h-[var(--altura-controle)] w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-[length:var(--fs-base)] text-[var(--text-primary)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-ring)] focus:outline-none"
          />
          <ul id={idLista} className="mt-2 max-h-72 overflow-y-auto" aria-live="polite">
            {curto ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                Digite o código ou ao menos duas letras do nome.
              </li>
            ) : busca.isPending ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Procurando…</li>
            ) : busca.isError ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--negative)]">
                {busca.error instanceof Error ? busca.error.message : "Não foi possível procurar."}
              </li>
            ) : (busca.data ?? []).length === 0 ? (
              <li className="px-2 py-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">Nada encontrado.</li>
            ) : (
              (busca.data ?? []).map((item) => (
                <li key={item.codigo}>
                  <button
                    type="button"
                    // O foco fica no campo de busca: dá para escolher vários e seguir digitando, e
                    // o `onBlur` da caixa não fecha a lista no meio do clique (Safari).
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onEscolher(item.codigo)}
                    className="flex w-full items-baseline gap-3 rounded-[var(--radius-sm)] px-2 py-[var(--celula-y)] text-left hover:bg-[var(--surface-3)] focus-visible:bg-[var(--surface-3)] focus-visible:outline-none"
                  >
                    <span className="tabular w-16 shrink-0 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
                      {item.codigo}
                    </span>
                    <span className="truncate text-[length:var(--fs-base)] text-[var(--text-primary)]">{item.nome}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
          <p className="mt-1 border-t border-[var(--border)] px-2 pt-2 text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Clicar acrescenta o código ao filtro; a lista continua aberta para escolher mais.
          </p>
        </div>
      )}
    </div>
  );
}
