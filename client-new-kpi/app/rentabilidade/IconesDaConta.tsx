import { Traco } from "@/components/layout/Icones";
import { cn } from "@/lib/cn";
import type { Aparencia, IconeDoValor } from "@/lib/rentabilidade/aparenciaDoValor";

/**
 * Os ícones das colunas calculadas, no mesmo traço dos do menu (`components/layout/Icones.tsx`). Nenhum fala sozinho: ao lado de cada um
 * há sempre o nome por escrito, e por isso o leitor de tela não os anuncia.
 */

type IconeDaJanela = "calculadora" | "mais" | "lapis" | "lixeira" | "voltar" | "certo" | "lista" | "teclado" | "lupa" | "trocar";
export type NomeDoIcone = IconeDoValor | IconeDaJanela;

const DESENHOS: Record<NomeDoIcone, React.ReactNode> = {
  // ── Os valores ──
  cedula: (
    <>
      <rect x="2.5" y="5" width="15" height="10" rx="1.6" />
      <circle cx="10" cy="10" r="2.2" />
      <path d="M5.2 10h.01M14.8 10h.01" />
    </>
  ),
  moedas: (
    <>
      <ellipse cx="10" cy="5.5" rx="5.5" ry="2.5" />
      <path d="M4.5 5.5V10c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V5.5" />
      <path d="M4.5 10v4.5c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V10" />
    </>
  ),
  subida: <path d="M3 14.5 7.5 10l3 3L17 6.5M12.5 6.5H17V11" />,
  porcento: (
    <>
      <path d="M15 5 5 15" />
      <circle cx="6.2" cy="6.2" r="1.8" />
      <circle cx="13.8" cy="13.8" r="1.8" />
    </>
  ),
  etiqueta: (
    <>
      <path d="M3.5 3.5h6.2l7 7a1.4 1.4 0 0 1 0 2l-4.2 4.2a1.4 1.4 0 0 1-2 0l-7-7z" />
      <circle cx="7" cy="7" r="1.1" />
    </>
  ),
  retorno: <path d="M7.5 4 4 7.5 7.5 11M4 7.5h7.7a4.2 4.2 0 0 1 0 8.4H7" />,
  // Um prédio público: o imposto.
  imposto: <path d="M3 7.5 10 3.4l7 4.1zM5.2 10v4M8.4 10v4M11.6 10v4M14.8 10v4M3 16.6h14" />,
  carrinho: (
    <>
      <path d="M2.5 3.5h2.1l1.9 9h8.2l1.9-6.5H5.2" />
      <circle cx="8" cy="15.8" r="1.2" />
      <circle cx="13.5" cy="15.8" r="1.2" />
    </>
  ),
  presente: (
    <>
      <path d="M3 7.5h14v3.2H3zM4.3 10.7v5.8h11.4v-5.8M10 7.5v9" />
      <path d="M10 7.5C8 7.5 5.8 6.8 5.8 5.2 5.8 3 9 3 10 7.5zM10 7.5c2 0 4.2-.7 4.2-2.3C14.2 3 11 3 10 7.5z" />
    </>
  ),
  calendario: (
    <>
      <rect x="3" y="4.5" width="14" height="12.5" rx="1.6" />
      <path d="M3 8.5h14M7 2.8v3M13 2.8v3" />
    </>
  ),
  caixas: (
    <>
      <rect x="6.5" y="3" width="7" height="6" rx="0.8" />
      <rect x="2.6" y="11" width="6.6" height="6" rx="0.8" />
      <rect x="10.8" y="11" width="6.6" height="6" rx="0.8" />
    </>
  ),
  caixa: <path d="m10 2.8 6.5 3.6v7.2L10 17.2l-6.5-3.6V6.4zM3.5 6.4 10 10l6.5-3.6M10 10v7.2" />,
  peso: (
    <>
      <circle cx="10" cy="5.2" r="2.1" />
      <path d="M6 7.6h8l2.2 9H3.8z" />
    </>
  ),
  pessoas: (
    <>
      <circle cx="7.5" cy="6.8" r="2.6" />
      <path d="M2.8 16.2c0-2.8 2-4.6 4.7-4.6s4.7 1.8 4.7 4.6M12.6 4.5a2.5 2.5 0 0 1 0 4.6M14.3 11.9c1.8.5 2.9 2.1 2.9 4.3" />
    </>
  ),
  loja: (
    <>
      <path d="M3.8 10.2v6.3h12.4v-6.3M8.3 16.5v-3.6h3.4v3.6" />
      <path d="m2.8 8 1.5-4.5h11.4L17.2 8a2.4 2.4 0 0 1-4.8 0 2.4 2.4 0 0 1-4.8 0 2.4 2.4 0 0 1-4.8 0z" />
    </>
  ),
  cracha: (
    <>
      <rect x="4" y="4.5" width="12" height="12.7" rx="1.6" />
      <path d="M8 4.5V2.9h4v1.6M6.8 14.3c.4-1.5 1.6-2.2 3.2-2.2s2.8.7 3.2 2.2" />
      <circle cx="10" cy="9.2" r="1.7" />
    </>
  ),
  caminhao: (
    <>
      <path d="M3.6 14.6H2.5V5h9v9.6H7.8M11.5 8h3.2l2.8 3.2v3.4h-1.1" />
      <circle cx="5.7" cy="14.9" r="1.8" />
      <circle cx="14.3" cy="14.9" r="1.8" />
    </>
  ),
  mapa: (
    <>
      <path d="M10 17.4c3.6-3.8 5.4-6.6 5.4-9a5.4 5.4 0 0 0-10.8 0c0 2.4 1.8 5.2 5.4 9z" />
      <circle cx="10" cy="8.4" r="1.9" />
    </>
  ),
  // Quatro formas que não se repetem: produtos diferentes.
  produtos: (
    <>
      <rect x="3" y="3" width="5.8" height="5.8" rx="1" />
      <circle cx="14.1" cy="5.9" r="3" />
      <path d="m5.9 11.2 3.2 5.6H2.7zM14.1 10.8l3.2 3.2-3.2 3.2-3.2-3.2z" />
    </>
  ),
  prateleira: (
    <>
      <rect x="3" y="3" width="14" height="14" rx="1.4" />
      <path d="M3 10h14M6.4 10V6.4M9.4 10V6.4M10.6 17v-3.6M13.6 17v-3.6" />
    </>
  ),
  fabrica: <path d="M3 16.8V9.2l4.5 2.6V9.2l4.5 2.6V3.5h3.4l1.6 13.3zM6.4 14.2h.01M9.7 14.2h.01M13 14.2h.01" />,
  cartao: (
    <>
      <rect x="2.5" y="4.7" width="15" height="10.6" rx="1.6" />
      <path d="M2.5 8.4h15M5.5 12.2h3" />
    </>
  ),
  pedido: (
    <>
      <rect x="4.2" y="4" width="11.6" height="13.2" rx="1.4" />
      <path d="M7.6 4V2.7h4.8V4M7.3 8.5h5.4M7.3 11.3h5.4M7.3 14.1h3" />
    </>
  ),
  nota: <path d="M5 2.8h10v14.4L13.3 16l-1.6 1.2L10 16l-1.7 1.2L6.7 16 5 17.2zM7.7 6.8h4.6M7.7 9.8h4.6" />,
  numero: <path d="M8 3.5 6.5 16.5M13.5 3.5 12 16.5M3.8 7.5h13M3.2 12.5h13" />,
  // ── O que se faz na janela ──
  calculadora: (
    <>
      <rect x="4" y="2.5" width="12" height="15" rx="1.8" />
      <path d="M7 6.2h6M7 10.2h.01M10 10.2h.01M13 10.2h.01M7 13.9h.01M10 13.9h.01M13 13.9h.01" />
    </>
  ),
  mais: <path d="M10 4v12M4 10h12" />,
  lapis: <path d="m4 16 .8-3.4 8.4-8.4a1.6 1.6 0 0 1 2.3 0l.3.3a1.6 1.6 0 0 1 0 2.3l-8.4 8.4zM11.8 5.6l2.6 2.6" />,
  lixeira: <path d="M3.8 5.8h12.4M8 5.8V3.6h4v2.2M5.3 5.8l.7 10.8h8l.7-10.8M8.6 9v4.6M11.4 9v4.6" />,
  voltar: <path d="M9 4.5 3.5 10 9 15.5M3.5 10h13" />,
  certo: <path d="m4 10.5 4 4 8.2-9" />,
  lista: <path d="M7.5 5h9M7.5 10h9M7.5 15h9M3.8 5h.01M3.8 10h.01M3.8 15h.01" />,
  teclado: (
    <>
      <rect x="2.5" y="5" width="15" height="10" rx="1.6" />
      <path d="M5.5 8.2h.01M8.5 8.2h.01M11.5 8.2h.01M14.5 8.2h.01M6.5 11.8h7" />
    </>
  ),
  lupa: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="m12.8 12.8 3.7 3.7" />
    </>
  ),
  trocar: <path d="M4 8a6.2 6.2 0 0 1 11.2-1.8M16 12a6.2 6.2 0 0 1-11.2 1.8M15.6 3v3.4h-3.4M4.4 17v-3.4h3.4" />,
};

/** O traço, na cor do texto. */
export const Icone = ({ nome, className }: { nome: NomeDoIcone; className?: string }) => (
  <Traco className={cn("size-[1.25em] shrink-0", className)}>{DESENHOS[nome]}</Traco>
);

/** O ícone de um valor na pastilha cheia da cor dele: o que se escolhe, e a coluna pronta. */
export const Pastilha = ({ aparencia }: { aparencia: Aparencia }) => (
  <span aria-hidden data-tom={aparencia.tom} className="pastilha">
    <Icone nome={aparencia.icone} className="size-[1.3em]" />
  </span>
);

/** O ícone de um valor sem a pastilha, onde ele já foi escolhido. */
export const IconeDoTom = ({ aparencia }: { aparencia: Aparencia }) => (
  <span aria-hidden data-tom={aparencia.tom} className="inline-flex text-[var(--tom)]">
    <Icone nome={aparencia.icone} />
  </span>
);
