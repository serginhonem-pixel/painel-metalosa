// Substitui os JSONs pesados de faturamento (migrado para o Sankhya) para que o bundle
// de manutencao nao carregue ~85 MB de dados. Os dados originais seguem em
// src/data/*.json e no HTML de arquivo; para religar, volte os imports no App.jsx.
export const faturamentoData = [];
export const devolucaoData = [];
export const clientesData = { clientes: [] };
export const produtosData = [];
