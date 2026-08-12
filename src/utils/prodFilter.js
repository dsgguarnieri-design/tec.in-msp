// Filtro para excluir registros de demonstração.
// A versão mobile não possui modo demonstração — sempre mostra apenas produção.
// { is_demo: { $ne: true } } casa com registros onde is_demo é false OU indefinido.
export const PROD_FILTER = { is_demo: { $ne: true } };