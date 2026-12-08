/**
 * Escala linear de um eixo vertical: `para(v)` devolve a posição em pixels, com o MAIOR valor em
 * cima (y = 0) e o menor embaixo (y = tamanho). O domínio é arredondado para uma marca "bonita"
 * e sempre inclui o zero, para a linha de base dos gráficos ficar onde o leitor espera.
 */
export interface EscalaLinear {
  dom: [number, number];
  para: (valor: number) => number;
  marcas: (quantidade: number) => number[];
}

function passoBonito(intervalo: number, marcas: number): number {
  const bruto = intervalo / Math.max(1, marcas);
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const f = bruto / potencia;
  const fator = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return fator * potencia;
}

export function escalaLinear(min: number, max: number, tamanho: number): EscalaLinear {
  const baixo = Math.min(min, 0);
  const alto = Math.max(max, 0);
  const intervalo = alto - baixo || 1;
  const passo = passoBonito(intervalo, 4);

  const dom: [number, number] = [
    Math.floor(baixo / passo) * passo,
    Math.ceil(alto / passo) * passo || passo,
  ];
  const largura = dom[1] - dom[0] || 1;

  return {
    dom,
    para: (v) => tamanho - ((v - dom[0]) / largura) * tamanho,
    marcas: () => {
      const lista: number[] = [];
      for (let v = dom[0]; v <= dom[1] + passo / 2; v += passo) {
        lista.push(Math.round(v * 1e6) / 1e6);
      }
      return lista;
    },
  };
}
