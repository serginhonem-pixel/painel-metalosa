// Parâmetro da URL usado pelo Painel de OPs para abrir o app em modo "receber OPs".
export const PARAM_RECEBER_OPS = 'receber-ops';

export const pedidoDeRecebimento = () => {
  try {
    return new URLSearchParams(window.location.search).has(PARAM_RECEBER_OPS);
  } catch {
    return false;
  }
};
