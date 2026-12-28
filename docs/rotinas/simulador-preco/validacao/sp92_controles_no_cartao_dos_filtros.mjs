/**
 * sp92: o modo e o link dos pré-pedidos no cartão dos filtros do simulador (Gabriel, 22/12/2026).
 * Saíram da barra do topo do app, que fica só com aparência e sessão. O modo é um campo depois do
 * "Parâmetros", com o Segmentado do Regime do DRE; o "Consultar pré-pedidos existentes" fica ao lado
 * do Consultar. Sem banco e sem rede.
 *
 *   node docs/rotinas/simulador-preco/validacao/sp92_controles_no_cartao_dos_filtros.mjs
 */
import { existsSync, readFileSync } from "node:fs";

let conferencias = 0;
let falhas = 0;
function ok(condicao, descricao) {
  conferencias++;
  if (!condicao) {
    falhas++;
    console.log(`FALHOU: ${descricao}`);
  }
}
const ler = (caminho) => (existsSync(`client-new-kpi/${caminho}`) ? readFileSync(`client-new-kpi/${caminho}`, "utf8").replace(/\r\n/g, "\n") : "");
const pagina = ler("app/simulador-preco/page.tsx");
const filtros = ler("components/simulador-preco/FiltrosSimulador.tsx");
const filtrosDre = ler("components/dre-gerencial/FiltrosDre.tsx");
const segmentado = ler("components/ui/Segmentado.tsx");
const link = ler("components/ui/LinkDeNavegacao.tsx");
const botao = (marca) => filtros.slice(filtros.indexOf(marca)).match(/className=\{cn\([\s\S]*?\n\s*\)\}/)?.[0] ?? "";

// ── 1. Fora da barra do topo ──
const casca = pagina.match(/<AppShell\b[\s\S]*?\n    >/)?.[0] ?? "";
const usoDosFiltros = pagina.match(/<FiltrosSimulador\b[\s\S]*?\n          \/>/)?.[0] ?? "";
ok(casca !== "" && !/controles=/.test(casca), "a barra do topo não tem os controles do simulador");
// A volta, na tela dos pré-pedidos: no cartão dos filtros dela também (Gabriel, 22/12/2026).
const prePedidos = ler("app/simulador-preco/pre-pedidos/page.tsx");
const cartaoDosPrePedidos = prePedidos.match(/<form onSubmit=\{consultar\}[\s\S]*?<\/form>/)?.[0] ?? "";
ok(!/controles=/.test(prePedidos), "pré-pedidos: a barra do topo não tem o Voltar");
ok(/ml-auto[\s\S]*<LinkDeNavegacao href="\/simulador-preco" sentido="voltar">\s*Voltar ao simulador/.test(cartaoDosPrePedidos), "pré-pedidos: o Voltar fica no canto direito do cartão dos filtros");

// ── 2. O modo: um campo, depois do Parâmetros ──
const campoDoModo = filtros.match(/<Campo rotulo="Modo"[\s\S]*?<\/Campo>/)?.[0] ?? "";
ok(/<Segmentado/.test(campoDoModo) && /opcoes=\{MODOS\}/.test(campoDoModo), "o modo é um campo com as duas opções à vista");
ok(/rotulo: "Simulação"/.test(filtros) && /rotulo: "Compra"/.test(filtros), "as opções: Simulação e Compra");
ok(/onMudarModo && \(\s*<Campo rotulo="Modo"/.test(filtros) && /onMudarModo=\{modoAlteracao \? undefined : trocarModo\}/.test(usoDosFiltros), "na alteração o modo não aparece (spec 6.2)");
ok(/import \{ Segmentado \} from "@\/components\/ui\/Segmentado"/.test(filtrosDre) && !/function Segmentado/.test(filtrosDre), "o Regime do DRE usa o mesmo componente");
ok(/role="group"/.test(segmentado) && /aria-pressed=/.test(segmentado), "o leitor de tela sabe qual opção está escolhida");
// O modo escolhido em azul (Gabriel, 22/12/2026); o Regime do DRE segue no cinza.
ok(/<Segmentado\s+destaque\b/.test(campoDoModo) && !/<Segmentado\s[^>]*destaque/.test(filtrosDre), "só o Modo pede o destaque");
ok(/destaque\s*\?\s*"bg-\[var\(--primary-ring\)\] text-\[var\(--text-primary\)\] shadow-\[inset_0_0_0_1px_var\(--primary\)\]"\s*:\s*"bg-\[var\(--surface-hover\)\] text-\[var\(--text-primary\)\]"/.test(segmentado), "o destaque: fundo e contorno azuis, texto na cor normal");

// ── 3. O link, ao lado do Consultar ──
ok(/<LinkDeNavegacao emDuasLinhas href="\/simulador-preco\/pre-pedidos" sentido="ir">/.test(filtros), "o link dos pré-pedidos está no cartão");
ok(/Consultar pré-pedidos\s*<br \/>\s*existentes/.test(filtros), "o nome: Consultar pré-pedidos existentes, em duas linhas");
// A mesma altura do Consultar (Gabriel, 22/12/2026): do topo dos rótulos ao pé dos campos.
const ALTURA = "sm:h-[calc(var(--altura-controle)+1.75rem)]";
ok((link.match(/emDuasLinhas\s*\? "([^"]*)"/)?.[1] ?? "").includes(ALTURA) && filtros.slice(filtros.indexOf('type="submit"')).includes(ALTURA), "o link tem a altura do Consultar");
ok(/: "h-\[var\(--altura-controle\)\] text-\[length:var\(--fs-base\)\]/.test(link), "em uma linha (o Voltar), a altura e a letra dos campos");

const ordem = ["onClick={onParametros}", '<Campo rotulo="Modo"', "onClick={onNovoProduto}", "<LinkDeNavegacao", 'type="submit"'].map((t) => filtros.indexOf(t));
ok(ordem.every((p, i) => p > 0 && (i === 0 || p > ordem[i - 1])), "ordem: Parâmetros, Modo, Novo produto, pré-pedidos, Consultar");
// Sem espaço, quem desce é o Novo produto, não o Modo (Gabriel, 22/12/2026): ele é o último da linha dos campos.
const iDireita = filtros.indexOf('className="flex shrink-0 flex-wrap items-end justify-end gap-2"');
const iNovo = filtros.indexOf("onClick={onNovoProduto}");
ok(iNovo > filtros.indexOf('<Campo rotulo="Modo"') && iNovo < iDireita, "o Novo produto fecha a linha dos campos: sem espaço, só ele vai para a linha de baixo");
// O "Limpar simulação", ao lado do Novo produto (Gabriel, 22/12/2026): o mesmo quadro do "⋯", com confirmação.
const blocoDaSimulacao = filtros.slice(filtros.indexOf("{onNovoProduto && ("), iDireita);
ok(/<div ref=\{refBotoes\} className="flex gap-2">/.test(blocoDaSimulacao) && blocoDaSimulacao.indexOf("onClick={onLimparSimulacao}") > blocoDaSimulacao.indexOf("onClick={onNovoProduto}"), "o Limpar vem depois do Novo produto, e os dois descem juntos");
ok(/Limpar\s*<br \/>\s*simulação/.test(blocoDaSimulacao) && /disabled=\{!temAlgoParaLimpar\}/.test(blocoDaSimulacao), "o nome: Limpar simulação; sem nada para limpar, apagado");
ok(/onLimparSimulacao=\{\(\) => setLimpando\("simulacao"\)\}/.test(usoDosFiltros) && /temAlgoParaLimpar=\{temAlgoParaLimpar\}/.test(usoDosFiltros), "ele abre o quadro com confirmação: nunca apaga direto");
ok(/limpando === "simulacao" && \{ titulo: "Limpar simulação", verbo: "Limpar" \}/.test(pagina), "aberto por ele, o quadro se chama Limpar simulação");
ok(/onLimpar=\{\(\) => setLimpando\("edicoes"\)\}/.test(pagina) && /titulo = "Descartar edições"/.test(ler("components/simulador-preco/QuadroLimpar.tsx")), "pelo ⋯, segue Descartar edições");
// Embaixo, o Novo produto tem a largura da Filial, e o Limpar, a da Região (Gabriel, 22/12/2026); em cima, a deles.
const { larguraDosBotoes } = existsSync("client-new-kpi/lib/larguraDosBotoes.ts")
  ? await import("../../../../client-new-kpi/lib/larguraDosBotoes.ts")
  : { larguraDosBotoes: () => "não existe" };
const caixa = (left, top, width, altura = 68) => ({ left, top, width, bottom: top + altura });
const filialNaTela = caixa(97, 94, 150.5);
const regiaoNaTela = caixa(255.5, 94, 180.25);
const larguraEmbaixo = larguraDosBotoes(filialNaTela, regiaoNaTela, caixa(97, 174, 234, 40));
ok(larguraEmbaixo?.filial === 150.5 && larguraEmbaixo?.regiao === 180.25, "sozinhos na linha de baixo: as larguras da Filial e da Região");
ok(larguraDosBotoes(filialNaTela, regiaoNaTela, caixa(1343, 122, 234, 40)) === null, "em cima, na mesma linha: a largura deles");
ok(larguraDosBotoes(filialNaTela, regiaoNaTela, caixa(281, 174, 234, 40)) === null, "embaixo, mas depois do Modo: a largura deles");
ok(larguraDosBotoes(caixa(20, 94, 335), caixa(20, 174, 335), caixa(20, 560, 234, 40)) === null, "no celular, com a Região embaixo da Filial: a largura deles");
ok(/w-\[var\(--largura-filial,auto\)\]/.test(botao("onClick={onNovoProduto}")) && /w-\[var\(--largura-regiao,auto\)\]/.test(botao("onClick={onLimparSimulacao}")), "os botões usam as larguras medidas");
ok(/<IconeMais className="size-4 shrink-0" \/>/.test(filtros) && /<IconeLixeira className="size-4 shrink-0" \/>/.test(filtros), "os ícones não encolhem quando a Filial está no mínimo");

// ── 4. Uma linha só, até em 1920 (Gabriel, 22/12/2026) ──
// Cada campo tem o mínimo que decide a quebra e o máximo das telas largas. O que sobra vai primeiro ao
// Custo médio e à Região, que têm os textos longos.
const larguras = [
];
for (const [rotulo, cresce, minimo, maximo] of larguras) {
  const campo = filtros.match(new RegExp(`rotulo="${rotulo}"\\s+className="([^"]*)"`))?.[1] ?? "";
  ok(campo === `w-full sm:max-w-[${maximo}] sm:flex-[${cresce}_1_${minimo}]`, `${rotulo}: de ${minimo} a ${maximo}`);
}
// Na ampliada, os nomes curtos do custo médio liberam espaço, e a Região mostra "Escolha a filial" inteiro.
for (const [rotulo, ampliada, normal] of [
  // Na ampliada, 1rem do Fornecedor vai para a Filial: o "Novo produto" copia a largura dela ao descer.
  ["Filial", "sm:max-w-[12rem] sm:flex-[1_1_9rem]", "sm:max-w-[12rem] sm:flex-[1_1_8rem]"],
  ["Região", "sm:max-w-[12rem] sm:flex-[8_1_calc(var(--fs-base)*6.7+2.3rem)]", "sm:max-w-[12rem] sm:flex-[8_1_7.5rem]"],
  ["Custo médio", "sm:max-w-[12rem] sm:flex-[1_1_calc(var(--fs-base)*7.6+2.3rem)]", "sm:max-w-[18rem] sm:flex-[10_1_calc(var(--fs-base)*11.2+2.3rem)]"],
]) {
  const campo = filtros.slice(filtros.indexOf(`rotulo="${rotulo}"`)).match(/className=\{([\s\S]*?)\}\s/)?.[1].replace(/\s+/g, " ").trim() ?? "";
  ok(campo === `ampliada ? "w-full ${ampliada}" : "w-full ${normal}"`, `${rotulo}: uma largura para cada leitura`);
}
// O campo só mostra o código ou "3 forn."; na alteração ele traz o nome do fornecedor.
ok(/fornecedorTravado\s*\? "w-full sm:w-\[17rem\]"\s*: ampliada\s*\? "w-full sm:max-w-\[12rem\] sm:flex-\[1_1_7rem\]"\s*: "w-full sm:max-w-\[12rem\] sm:flex-\[1_1_8rem\]"/.test(filtros), "Fornecedor: estreito, e largo só com o nome (alteração)");

// ── 5. O espaçamento ──
// 8px de folga nos campos e botões do cartão, por uma variável que só ele define: Filial e Fornecedor
// são os mesmos componentes do DRE, que segue com 12px. O Consultar é a exceção: igual ao Apurar.
ok(/<form[\s\S]*?className="[^"]*\[--campo-x:0\.5rem\]/.test(filtros), "o cartão define a folga de 8px");
ok(!/--campo-x:/.test(filtrosDre), "o DRE não define: continua com 12px");
for (const [nome, texto] of [["Filial", ler("components/ui/SeletorFiliais.tsx")], ["Fornecedor", ler("components/dre-gerencial/SelecaoDeFornecedores.tsx")], ["os selects", filtros]]) {
  ok(/bg-\[var\(--surface-2\)\] px-\[var\(--campo-x,0\.75rem\)\] /.test(texto), `${nome}: a folga vem da variável, com 12px de padrão`);
}
for (const [nome, marca] of [["Parâmetros", "onClick={onParametros}"], ["Novo produto", "onClick={onNovoProduto}"]]) {
  ok(/ px-2[ "]/.test(botao(marca)) && / gap-1\.5[ "]/.test(botao(marca)), `${nome}: px-2 e gap-1.5`);
}
ok(botao("onClick={onNovoProduto}") !== "" && !/ml-auto/.test(botao("onClick={onNovoProduto}")), "na linha de baixo, o Novo produto começa à esquerda");

// ── 6. Na leitura normal, os dois modos com as mesmas medidas (Gabriel, 22/12/2026) ──
ok(/<Campo rotulo="Modo" className=\{ampliada \? "w-full sm:w-auto" : "w-full sm:w-\[11rem\]"\}>/.test(filtros), "leitura normal: Simulação e Compra com a mesma largura");
ok(/!ampliada && onMudarModo && !onNovoProduto && \(\s*<div\s+aria-hidden\s+className=\{cn\(\s*"-ml-2 hidden max-w-\[15\.125rem\] flex-\[1000_1_0%\]",\s*icmsSobreCbsLigada \? "min-\[1838px\]:block" : "min-\[1770px\]:block",?\s*\)\}\s*\/>/.test(filtros), "leitura normal: no modo Compra, o lugar do Novo produto e do Limpar fica guardado");

const FORMA = /items-center justify-center gap-1\.5 rounded-\[var\(--radius-md\)\] px-6 text-\[length:var\(--fs-base\)\] font-medium whitespace-nowrap/;
ok(FORMA.test(botao('type="submit"')) && FORMA.test(filtrosDre), "o Consultar tem a forma do Apurar do DRE");

// ── 7. O selo do cenário, uma vez só (Gabriel, 22/12/2026) ──
// O cenário escolhido já diz o que é; o selo inteiro fica junto dos preços, no cabeçalho da grade (D17).
ok(!/SeloDoCenario/.test(filtros), "sem o selo em cima do Parâmetros");
ok(/<div className="col-span-2 flex min-h-5 items-center">\s*<label htmlFor=\{idCenario\}/.test(filtros), "o rótulo do cenário tem a altura dos outros rótulos: o Consultar termina na linha dos campos");
ok(/natureza=\{temConsulta \|\| novos\.length > 0 \? definicaoDoCenario\.natureza : null\}/.test(pagina), "o selo da grade aparece sempre que há preço, também só com produto novo");

console.log(`${conferencias - falhas}/${conferencias} conferências`);
process.exit(falhas ? 1 : 0);
