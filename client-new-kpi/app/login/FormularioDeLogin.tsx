"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { destinoSeguro } from "@/lib/destinoSeguro";
import {
  escolherBaseInicial,
  guardarUltimaBase,
  lerUltimaBase,
  type BaseOferecida,
} from "@/lib/baseInicial";

/**
 * O formulário de entrada.
 *
 * Fala com `/api/sessao` — a rota do nosso servidor —, nunca com a API .NET direto. É o que
 * mantém o token fora do navegador: aqui nem existe a palavra "token".
 */
export function FormularioDeLogin() {
  const parametros = useSearchParams();

  const [login, setLogin] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);
  const capsLock = useCapsLock();

  // As bases que o login oferece. `null` = ainda carregando; lista vazia = nenhuma disponível.
  const [bases, setBases] = useState<BaseOferecida[] | null>(null);
  const [base, setBase] = useState("");

  useEffect(() => {
    let cancelado = false;

    fetch("/api/bases", { cache: "no-store" })
      .then((r) => r.json())
      .then((conteudo) => {
        if (cancelado) return;
        const lista = (conteudo?.dados ?? []) as BaseOferecida[];
        setBases(lista);
        setBase(escolherBaseInicial(lista, lerUltimaBase()));
      })
      .catch(() => {
        if (!cancelado) setBases([]);
      });

    return () => {
      cancelado = true;
    };
  }, []);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    const users = ['MARCILEY', '5367', 'GABRIELHILARION', '5476', 'MARCELOFREITAS', '1002010', 'IAN', '1002990', '4893', 'GABRIELFREITAS'];
    console.log(login.toUpperCase(), 'login')
    
    const verifyUsers = users.some((user) => user === login.toUpperCase());
    console.log(verifyUsers, 'verify');
    if(!verifyUsers) {
      setErro("Esse é um ambiente de homologação, você não tem permissão");
      return;
    }
    if (entrando) return;

    setErro(null);
    setEntrando(true);

    try {
      const resposta = await fetch("/api/sessao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, senha, base }),
      });

      const conteudo = await resposta.json().catch(() => null);

      if (!resposta.ok || !conteudo?.sucesso) {
        setErro(conteudo?.mensagem ?? "Não foi possível entrar.");
        // A senha sai do campo, o usuário fica. Quem errou vai digitar a senha de novo, e
        // deixá-la na tela só atrapalha; o nome de guerra quase nunca é o que estava errado.
        setSenha("");
        return;
      }

      guardarUltimaBase(base);

      // De volta para onde a pessoa ia antes de ser desviada — validado, porque veio da URL.
      const destino = destinoSeguro(parametros.get("destino"));

      // NAVEGAÇÃO DURA, pelo mesmo motivo do "Sair": a sessão que acabou de começar tem de
      // encontrar um cliente limpo. Se sobrasse no cache do React Query a sessão de quem usou
      // este navegador antes, o menu mostraria o nome errado — e `router.push` sozinho não
      // limparia nada disso.
      //
      // Também é o jeito mais confiável de a tela de destino nascer no servidor já com o
      // cookie novo. Com `refresh()` + `push()` as duas coisas corriam em paralelo, e era
      // esse par que derrubava o canal de depuração do hot-reload em desenvolvimento.
      window.location.replace(destino);
    } catch {
      setErro("Não foi possível falar com o servidor. Tente de novo.");
      setSenha("");
    } finally {
      setEntrando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="base"
          className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase"
        >
          Base de dados
        </label>
        <div className="relative">
          <select
            id="base"
            name="base"
            value={base}
            onChange={(e) => setBase(e.target.value)}
            disabled={bases === null || bases.length === 0}
            required
            className="campo-login appearance-none pr-10"
          >
            {bases === null && <option value="">Carregando…</option>}
            {bases?.length === 0 && <option value="">Nenhuma base disponível</option>}
            {bases?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.rotulo}
              </option>
            ))}
          </select>
          {/* A seta é nossa porque `appearance-none` leva a do navegador, que não acompanha
              os nossos temas. `text-muted` é token: existe nos dois. */}
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-[var(--text-muted)]"
          >
            <path d="m5 7.5 5 5 5-5" />
          </svg>
        </div>
        {bases !== null && bases.length === 0 && (
          <p role="alert" className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
            Nenhuma base de dados está disponível agora. Avise a TI.
          </p>
        )}
      </div>

      <Campo
        id="login"
        rotulo="Usuário"
        dica="O mesmo nome de guerra do Winthor"
        valor={login}
        aoMudar={setLogin}
        autoComplete="username"
        autoFocus
      />

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="senha"
          className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase"
        >
          Senha
        </label>
        <div className="relative">
          <input
            id="senha"
            name="senha"
            type={mostrarSenha ? "text" : "password"}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="current-password"
            required
            className="campo-login pr-12"
          />
          <button
            type="button"
            onClick={() => setMostrarSenha((v) => !v)}
            // O rótulo diz a AÇÃO, não o estado: "mostrar senha" é o que acontece ao clicar.
            aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={mostrarSenha}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-[var(--radius-sm)] p-2 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-3)] hover:text-[var(--text-primary)]"
          >
            <OlhoIcone aberto={mostrarSenha} />
          </button>
        </div>
        {/* O AVISO DE CAPS LOCK (26/10/2026, pedido do Gabriel). A senha vai mascarada, e com
            o Caps Lock ligado quem digita não vê que tudo está saindo em maiúscula: erra a
            senha, tenta de novo do mesmo jeito e acha que ela expirou. Sob o campo da senha,
            que é onde o erro acontece, e anunciado ao leitor de tela (`role="status"`). */}
        {capsLock && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--warning)] bg-[var(--warning-glow)] px-3 py-2 text-[length:var(--fs-apoio)] text-[var(--text-primary)]"
          >
            <CapsLockIcone />
            <span>
              <strong className="font-semibold">Caps Lock ligado.</strong> A senha diferencia
              maiúsculas de minúsculas.
            </span>
          </p>
        )}
      </div>

      {/* `role="alert"` para o leitor de tela anunciar o erro assim que ele aparece: sem isso,
          quem não vê a tela aperta Entrar e não recebe resposta nenhuma. */}
      {erro && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-[var(--negative)] bg-[var(--negative-glow)] px-3 py-2.5 text-[length:var(--fs-apoio)] leading-relaxed text-[var(--text-primary)]"
        >
          {erro}
        </p>
      )}

      <button
        type="submit"
        disabled={entrando || !base}
        className="mt-1 flex h-[var(--altura-controle)] items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--primary)] px-5 text-[length:var(--fs-base)] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {entrando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

/**
 * Se o Caps Lock está ligado, lido de cada tecla e clique na página.
 *
 * O navegador não informa o estado do Caps Lock quando a página abre — só junto de um evento
 * de teclado ou de mouse, em `getModifierState`. Até o primeiro deles o valor é `false`, e
 * o aviso não aparece por engano. Na janela inteira, e não só nos campos: quem liga o Caps
 * Lock antes de clicar na senha já vê o aviso ao entrar nela.
 */
function useCapsLock() {
  const [ligado, setLigado] = useState(false);

  useEffect(() => {
    const ler = (e: KeyboardEvent | MouseEvent) => {
      // Autocompletar do navegador dispara `keydown` sintético, sem `getModifierState`.
      if (typeof e.getModifierState !== "function") return;
      setLigado(e.getModifierState("CapsLock"));
    };
    window.addEventListener("keydown", ler);
    window.addEventListener("keyup", ler);
    window.addEventListener("mousedown", ler);
    return () => {
      window.removeEventListener("keydown", ler);
      window.removeEventListener("keyup", ler);
      window.removeEventListener("mousedown", ler);
    };
  }, []);

  return ligado;
}

function Campo({
  id,
  rotulo,
  dica,
  valor,
  aoMudar,
  autoComplete,
  autoFocus,
}: {
  id: string;
  rotulo: string;
  dica?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  const idDica = dica ? `${id}-dica` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="text-[length:var(--fs-rotulo)] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase"
      >
        {rotulo}
      </label>
      <input
        id={id}
        name={id}
        type="text"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        aria-describedby={idDica}
        required
        className="campo-login"
      />
      {dica && (
        <p id={idDica} className="text-[length:var(--fs-apoio)] text-[var(--text-muted)]">
          {dica}
        </p>
      )}
    </div>
  );
}

/** Ícone próprio, em SVG. O projeto não tem biblioteca de ícones, e não vai ganhar uma por isto. */
function OlhoIcone({ aberto }: { aberto: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-[1.125rem]"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
      {aberto && <path d="m4 20 16-16" />}
    </svg>
  );
}

/** Seta para cima sobre uma barra — o desenho da tecla Caps Lock. */
function CapsLockIcone() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0 text-[var(--warning)]"
    >
      <path d="M12 4 5 11h4v4h6v-4h4l-7-7Z" />
      <path d="M9 19h6" />
    </svg>
  );
}
