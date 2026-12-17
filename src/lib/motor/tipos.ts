// Tipos do motor de cotação. Espelham o formato do dados.json, para que o motor
// funcione igual lendo o arquivo (testes) ou o banco (app).
// Dinheiro: sempre inteiro, em centavos. Datas: 'AAAA-MM-DD'.

export type TipoVeiculo = "carro" | "moto" | "caminhao";

export interface Regional {
  id: string;
  nome: string;
  ufs: string[];
}

export interface Base {
  id: string;
  nome: string;
  /** Classificação da equipe (interno/externo). Não entra no cálculo. */
  publico?: string | string[];
  regionais: string[];
}

export interface Categoria {
  id: string;
  nome: string;
  tipo_veiculo: TipoVeiculo;
  desempate: number;
}

export interface Servico {
  id: string;
  nome: string;
  tipo?: string;
  descricao?: string | null;
}

export interface Adicional {
  id: string;
  nome: string;
  preco_centavos: number;
  conflita_com: string[];
}

export interface ItemServicoComposicao {
  servico: string;
  detalhe?: string | null;
}

export interface ItemAdicionalComposicao {
  adicional: string;
  preco_centavos: number;
}

export interface ComposicaoRegional {
  servicos: ItemServicoComposicao[];
  adicionais: ItemAdicionalComposicao[];
}

export interface Plano {
  id: string;
  nome: string;
  descricao?: string;
  tipo_veiculo: TipoVeiculo;
  ordem: number;
  regionais: string[];
  composicao: Record<string, ComposicaoRegional>;
}

export type Participacao =
  | { tipo: "fixa"; centavos: number }
  | { tipo: "percentual"; bps: number };

export interface Faixa {
  categoria: string;
  fipe_de_centavos: number;
  fipe_ate_centavos: number;
  adesao_centavos: number | null;
  participacao: Participacao;
  cobra_rastreador: boolean;
  mensalidades: Record<string, number>;
}

export interface Tabela {
  id: string;
  regional: string;
  nome: string;
  vigente_de: string;
  vigente_ate: string | null;
  adesao_padrao_centavos: number;
  lista_de_veiculos: string;
  faixas: Faixa[];
}

export interface MarcaNaLista {
  marca: string;
  ano_minimo: number | null;
  familias: string[];
  versoes: string[];
}

/** lista_id -> categoria -> marcas */
export type ListasDeVeiculos = Record<string, Record<string, MarcaNaLista[]>>;

export interface ConfigMotor {
  regionais: Regional[];
  bases: Base[];
  categorias: Categoria[];
  servicos: Servico[];
  adicionais: Adicional[];
  planos: Plano[];
  tabelas: Tabela[];
  listas_de_veiculos: ListasDeVeiculos;
}

export interface EntradaCotacao {
  data: string;
  base: string;
  uf?: string | null;
  tipo: TipoVeiculo;
  marca: string;
  modelo: string;
  ano_modelo?: number | null;
  valor_fipe_centavos: number;
  plano?: string | null;
  adicionais?: Record<string, string[]>;
  adesoes?: Record<string, number>;
  cupom_pct?: number | null;
}

export type CodigoErro =
  | "entrada_invalida"
  | "base_inexistente"
  | "uf_obrigatoria"
  | "uf_sem_regional"
  | "regional_fora_da_base"
  | "sem_tabela_vigente"
  | "sem_plano_na_faixa"
  | "plano_indisponivel"
  | "adicionais_conflitantes";

export type MotivoFora = "nao_coberto" | "ano_nao_coberto" | "sem_faixa" | "acima_do_teto";

export interface ResultadoErro {
  status: "erro";
  codigo: CodigoErro;
  mensagem: string;
}

export interface ResultadoFora {
  status: "fora_da_tabela";
  regional: string;
  tabela: string;
  categoria: string | null;
  motivo: MotivoFora;
  mensagem: string;
  teto_centavos: number | null;
  cobre_desde: number | null;
}

export interface AdicionalCotado {
  id: string;
  nome: string;
  preco_centavos: number;
  marcado: boolean;
}

export interface PlanoCotado {
  plano: string;
  nome: string;
  descricao: string;
  selecionado: boolean;
  servicos: string[];
  qtd_servicos: number;
  adicionais: AdicionalCotado[];
  adicionais_marcados: string[];
  mensalidade_original_centavos: number;
  adicionais_centavos: number;
  cupom_pct: number | null;
  mensalidade_final_centavos: number;
  adesao_original_centavos: number;
  adesao_final_centavos: number;
}

export interface ResultadoOk {
  status: "ok";
  regional: string;
  tabela: string;
  categoria: string;
  faixa: [number, number];
  participacao: { tipo: "fixa" | "percentual"; bps: number | null; valor_centavos: number };
  cobra_rastreador: boolean;
  adesao_original_centavos: number;
  adesao_final_centavos: number;
  planos: PlanoCotado[];
  valida_ate: string;
  /** Só na prévia (opção `ignorarConflitos`): pares de adicionais marcados que não podem ir juntos. */
  conflitos?: ConflitoAdicionais[];
}

export interface ConflitoAdicionais {
  plano: string;
  adicionais: [string, string];
  mensagem: string;
}

export interface OpcoesCalculo {
  /**
   * Prévia para a tela: em vez de recusar com `adicionais_conflitantes` (R21), calcula assim mesmo
   * e lista os conflitos em `conflitos`. Uma prévia nunca deve ser gravada como cotação.
   */
  ignorarConflitos?: boolean;
  /**
   * Prévia para a tela: calcula mesmo que a base não atenda a regional do estado (R3).
   * Os preços são da regional, não da base, então a prévia mostra os valores certos daquele estado;
   * só a venda é que não é permitida. Uma prévia nunca deve ser gravada como cotação.
   */
  ignorarBase?: boolean;
}

export type ResultadoCotacao = ResultadoErro | ResultadoFora | ResultadoOk;
