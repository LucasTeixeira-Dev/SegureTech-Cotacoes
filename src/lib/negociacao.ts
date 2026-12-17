// Vocabulário do funil, compartilhado entre servidor e cliente.

export const ETAPAS = [
  { id: "novo_lead", nome: "Novo lead", cor: "cinza" },
  { id: "cotacao", nome: "Cotação", cor: "azul" },
  { id: "em_negociacao", nome: "Em negociação", cor: "ambar" },
  { id: "venda", nome: "Venda", cor: "verde" },
  { id: "perdida", nome: "Perdida", cor: "vermelho" },
] as const;

export type Etapa = (typeof ETAPAS)[number]["id"];

export const nomeEtapa = (id: string) => ETAPAS.find((e) => e.id === id)?.nome ?? id;
export const corEtapa = (id: string) => ETAPAS.find((e) => e.id === id)?.cor ?? "cinza";
export const etapaValida = (id: string): id is Etapa => ETAPAS.some((e) => e.id === id);

export const MOTIVOS_PERDA = [
  "Achou mais barato",
  "Desistiu da proteção",
  "Sem retorno do cliente",
  "Veículo fora da tabela",
  "Fechou com outra empresa",
  "Outro",
];

export interface Negociacao {
  id: string;
  numero: number;
  vendedor_id: string;
  base_id: string;
  etapa: Etapa;
  motivo_perda: string | null;
  cliente_nome: string;
  cliente_celular: string;
  cliente_email: string | null;
  placa: string | null;
  tipo_veiculo: "carro" | "moto" | "caminhao";
  marca: string;
  modelo: string;
  ano_modelo: number | null;
  valor_fipe_centavos: number;
  uf: string | null;
  codigo_fipe: string | null;
  criado_em: string;
  atualizado_em: string;
}

export const MOTIVOS_FORA_TEXTO: Record<string, string> = {
  nao_coberto: "Sem plano disponível para esse veículo",
  ano_nao_coberto: "Ano do veículo não coberto",
  sem_faixa: "Sem faixa de preço para a categoria",
  acima_do_teto: "Valor FIPE acima do teto",
};
