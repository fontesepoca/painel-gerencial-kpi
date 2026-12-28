/**
 * O simulador está aberto em outra aba? (spec 2026-12-22-simulador-voltar-da-impressao)
 *
 * As telas de impressão abrem numa aba nova, e o "Voltar" delas fecha a aba. Se a do simulador já não existe, fechar
 * seria fechar o navegador: por isso a tela pergunta antes. Só vai o aviso, nenhum dado; o canal é próprio, separado
 * do da troca de base (lib/trocasDeBase.ts).
 */
const CANAL = "epoca-analytics-aba-do-simulador";
const PERGUNTA = "tem-simulador-aberto";
const RESPOSTA = "simulador-aberto";

/** Responde às telas de impressão enquanto esta tela existir. Devolve a função que para de responder. */
export function responderOutrasAbas(): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const canal = new BroadcastChannel(CANAL);
  canal.onmessage = (evento: MessageEvent) => {
    if (evento.data === PERGUNTA) canal.postMessage(RESPOSTA);
  };
  return () => canal.close();
}

/** Pergunta às outras abas e espera a primeira resposta. Sem resposta no prazo, ou sem o canal no navegador: não há. */
export function haOutraAba(prazoMs = 400): Promise<boolean> {
  if (typeof BroadcastChannel === "undefined") return Promise.resolve(false);
  return new Promise((resolver) => {
    const canal = new BroadcastChannel(CANAL);
    const terminar = (ha: boolean) => {
      clearTimeout(prazo);
      canal.close();
      resolver(ha);
    };
    const prazo = setTimeout(() => terminar(false), prazoMs);
    canal.onmessage = (evento: MessageEvent) => {
      if (evento.data === RESPOSTA) terminar(true);
    };
    canal.postMessage(PERGUNTA);
  });
}
