// Motor de cotação — implementa as regras R1..R26 do playbook.md.
// Função pura: recebe a entrada e a configuração (tabelas), devolve o resultado.
// Não acessa banco nem relógio, por isso dá pra testar com os casos de conferência.

import type {
  AdicionalCotado,
  ConflitoAdicionais,
  Base,
  Categoria,
  CodigoErro,
  ConfigMotor,
  EntradaCotacao,
  Faixa,
  MotivoFora,
  OpcoesCalculo,
  PlanoCotado,
  Regional,
  ResultadoCotacao,
  ResultadoErro,
  ResultadoFora,
  Tabela,
} from "./tipos";

export const CUPONS_VALIDOS = [5, 10, 15] as const;
export const DIAS_VALIDADE_PROPOSTA = 7;

const MENSAGENS_ERRO: Record<CodigoErro, string> = {
  entrada_invalida: "Dados da cotação inválidos.",
  base_inexistente: "Base não encontrada.",
  uf_obrigatoria: "Escolha o estado de circulação.",
  uf_sem_regional: "Esse estado não pertence a nenhuma regional.",
  regional_fora_da_base: "A sua base não atende a regional desse estado.",
  sem_tabela_vigente: "Não há tabela de preços vigente nessa data para a regional.",
  sem_plano_na_faixa: "Nenhum plano tem preço nessa faixa.",
  plano_indisponivel: "O plano escolhido não está disponível para esse veículo.",
  adicionais_conflitantes: "Há adicionais que não podem ser contratados juntos.",
};

export const MENSAGENS_FORA: Record<MotivoFora, string> = {
  nao_coberto: "Sem plano disponível para esse veículo.",
  ano_nao_coberto: "Ano do veículo não coberto.",
  sem_faixa: "Não há faixa de preço para essa categoria de veículo.",
  acima_do_teto: "Valor FIPE acima do teto da tabela.",
};

// ---------------------------------------------------------------- utilitários

/** R7: tira acento, passa pra maiúscula e apaga tudo que não for letra ou número. */
export function normalizar(texto: string): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** R17: divisão inteira com meio centavo arredondando pra cima (valores ≥ 0). */
export function dividirArredondando(numerador: number, denominador: number): number {
  return Math.floor((2 * numerador + denominador) / (2 * denominador));
}

/** R25: soma dias numa data 'AAAA-MM-DD' (em UTC, sem fuso). */
export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Teto da categoria na tabela (R11): o maior fipe_ate_centavos das faixas dela. */
export function tetoDaCategoria(tabela: Tabela, categoria: string): number | null {
  const faixas = tabela.faixas.filter((f) => f.categoria === categoria);
  if (faixas.length === 0) return null;
  return Math.max(...faixas.map((f) => f.fipe_ate_centavos));
}

function erro(codigo: CodigoErro, mensagem?: string): ResultadoErro {
  return { status: "erro", codigo, mensagem: mensagem ?? MENSAGENS_ERRO[codigo] };
}

function dataValida(data: unknown): data is string {
  if (typeof data !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const d = new Date(`${data}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === data;
}

function inteiroNaoNegativo(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0;
}

// ---------------------------------------------------------------- etapas

function validarEntrada(e: EntradaCotacao): ResultadoErro | null {
  if (!e || typeof e !== "object") return erro("entrada_invalida");
  if (!dataValida(e.data)) return erro("entrada_invalida", "Data da cotação inválida.");
  if (!["carro", "moto", "caminhao"].includes(e.tipo))
    return erro("entrada_invalida", "Tipo de veículo inválido.");
  if (typeof e.marca !== "string" || typeof e.modelo !== "string")
    return erro("entrada_invalida", "Informe marca e modelo.");
  if (!inteiroNaoNegativo(e.valor_fipe_centavos))
    return erro("entrada_invalida", "Valor FIPE inválido.");
  if (e.ano_modelo != null && !(Number.isInteger(e.ano_modelo) && e.ano_modelo > 0))
    return erro("entrada_invalida", "Ano do modelo inválido.");
  if (e.cupom_pct != null && !(CUPONS_VALIDOS as readonly number[]).includes(e.cupom_pct))
    return erro("entrada_invalida", "Cupom inválido: use 5, 10 ou 15%.");
  if (e.adesoes) {
    for (const v of Object.values(e.adesoes)) {
      if (!inteiroNaoNegativo(v))
        return erro("entrada_invalida", "Adesão combinada precisa ser um valor de zero pra cima.");
    }
  }
  return null;
}

/** R1, R2, R3 */
function resolverRegional(
  e: EntradaCotacao,
  cfg: ConfigMotor,
  ignorarBase = false,
): { base: Base; regional: Regional } | ResultadoErro {
  const base = cfg.bases.find((b) => b.id === e.base);
  if (!base) return erro("base_inexistente");

  const uf = (e.uf ?? "").trim().toUpperCase();
  let regional: Regional | undefined;
  if (!uf) {
    if (base.regionais.length !== 1) return erro("uf_obrigatoria");
    regional = cfg.regionais.find((r) => r.id === base.regionais[0]);
    if (!regional) return erro("uf_obrigatoria");
  } else {
    regional = cfg.regionais.find((r) => r.ufs.some((u) => u.toUpperCase() === uf));
    if (!regional) return erro("uf_sem_regional");
  }

  if (!base.regionais.includes(regional.id) && !ignorarBase) {
    return erro(
      "regional_fora_da_base",
      `A base ${base.nome} não atende a regional ${regional.nome}${uf ? ` (estado ${uf})` : ""}.`,
    );
  }
  return { base, regional };
}

/** R4 */
export function tabelaVigente(cfg: ConfigMotor, regionalId: string, data: string): Tabela | null {
  const candidatas = cfg.tabelas.filter(
    (t) =>
      t.regional === regionalId &&
      t.vigente_de <= data &&
      (t.vigente_ate == null || t.vigente_ate === "" || data <= t.vigente_ate),
  );
  if (candidatas.length === 0) return null;
  return candidatas.sort((a, b) => (a.vigente_de < b.vigente_de ? 1 : -1))[0];
}

/** R5: categorias possíveis por tipo de veículo. */
function categoriasDoTipo(cfg: ConfigMotor, tipo: string): Categoria[] {
  return cfg.categorias.filter((c) => c.tipo_veiculo === tipo);
}

/** R6, R7, R8, R9: encontra a categoria do veículo na lista da tabela. */
function classificarVeiculo(
  e: EntradaCotacao,
  cfg: ConfigMotor,
  tabela: Tabela,
): { categoria: string; ano_minimo: number | null } | null {
  // caminhão vai direto, sem consultar lista
  if (e.tipo === "caminhao") {
    const cat = categoriasDoTipo(cfg, "caminhao")[0];
    return cat ? { categoria: cat.id, ano_minimo: null } : null;
  }

  const lista = cfg.listas_de_veiculos[tabela.lista_de_veiculos] ?? {};
  const marca = normalizar(e.marca);
  const modelo = normalizar(e.modelo);
  if (!marca || !modelo) return null;

  type Candidato = {
    categoria: Categoria;
    ano_minimo: number | null;
    tipo: "versao" | "familia";
    tamanho: number;
  };
  const candidatos: Candidato[] = [];

  for (const categoria of categoriasDoTipo(cfg, e.tipo)) {
    for (const m of lista[categoria.id] ?? []) {
      if (normalizar(m.marca) !== marca) continue;
      if (m.versoes.some((v) => normalizar(v) === modelo)) {
        candidatos.push({ categoria, ano_minimo: m.ano_minimo, tipo: "versao", tamanho: Infinity });
      }
      for (const f of m.familias) {
        const fam = normalizar(f);
        if (fam && modelo.startsWith(fam)) {
          candidatos.push({ categoria, ano_minimo: m.ano_minimo, tipo: "familia", tamanho: fam.length });
        }
      }
    }
  }
  if (candidatos.length === 0) return null;

  // 1) versão vence família; 2) família mais longa; 3) menor desempate
  candidatos.sort((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === "versao" ? -1 : 1;
    if (a.tamanho !== b.tamanho) return b.tamanho - a.tamanho;
    return a.categoria.desempate - b.categoria.desempate;
  });
  const vencedor = candidatos[0];
  return { categoria: vencedor.categoria.id, ano_minimo: vencedor.ano_minimo };
}

function participacaoDaFaixa(faixa: Faixa, valorFipe: number) {
  if (faixa.participacao.tipo === "fixa") {
    return { tipo: "fixa" as const, bps: null, valor_centavos: faixa.participacao.centavos };
  }
  const bps = faixa.participacao.bps;
  return {
    tipo: "percentual" as const,
    bps,
    valor_centavos: dividirArredondando(valorFipe * bps, 10000),
  };
}

// ---------------------------------------------------------------- motor

export function calcularCotacao(
  entrada: EntradaCotacao,
  cfg: ConfigMotor,
  opcoes: OpcoesCalculo = {},
): ResultadoCotacao {
  const invalida = validarEntrada(entrada);
  if (invalida) return invalida;

  // R1–R3
  const reg = resolverRegional(entrada, cfg, opcoes.ignorarBase);
  if ("status" in reg) return reg;
  const { regional } = reg;

  // R4
  const tabela = tabelaVigente(cfg, regional.id, entrada.data);
  if (!tabela) return erro("sem_tabela_vigente");

  const fora = (
    motivo: MotivoFora,
    categoria: string | null,
    extra: { teto_centavos?: number | null; cobre_desde?: number | null } = {},
  ): ResultadoFora => ({
    status: "fora_da_tabela",
    regional: regional.id,
    tabela: tabela.id,
    categoria,
    motivo,
    mensagem:
      motivo === "ano_nao_coberto" && extra.cobre_desde
        ? `Ano não coberto: cobre a partir de ${extra.cobre_desde}.`
        : motivo === "acima_do_teto" && extra.teto_centavos
          ? `Valor FIPE acima do teto de ${formatarReais(extra.teto_centavos)}.`
          : MENSAGENS_FORA[motivo],
    teto_centavos: extra.teto_centavos ?? null,
    cobre_desde: extra.cobre_desde ?? null,
  });

  // R5–R8
  const classe = classificarVeiculo(entrada, cfg, tabela);
  if (!classe) return fora("nao_coberto", null);
  const { categoria } = classe;

  // R9
  if (classe.ano_minimo != null && entrada.ano_modelo != null && entrada.ano_modelo < classe.ano_minimo) {
    return fora("ano_nao_coberto", categoria, { cobre_desde: classe.ano_minimo });
  }

  // R10, R11
  const faixasCat = tabela.faixas.filter((f) => f.categoria === categoria);
  if (faixasCat.length === 0) return fora("sem_faixa", categoria);
  const teto = Math.max(...faixasCat.map((f) => f.fipe_ate_centavos));
  const valor = entrada.valor_fipe_centavos;
  if (valor > teto) return fora("acima_do_teto", categoria, { teto_centavos: teto });
  const faixa = faixasCat.find((f) => f.fipe_de_centavos <= valor && valor <= f.fipe_ate_centavos);
  if (!faixa) return fora("sem_faixa", categoria);

  // R12
  const planos = cfg.planos
    .filter((p) => faixa.mensalidades[p.id] != null && p.regionais.includes(regional.id))
    .sort((a, b) => a.ordem - b.ordem);

  // R13
  if (planos.length === 0) return erro("sem_plano_na_faixa");
  const escolhido = entrada.plano || null;
  if (escolhido && !planos.some((p) => p.id === escolhido)) return erro("plano_indisponivel");

  // R14, R15, R16
  const adesaoTabela = faixa.adesao_centavos ?? tabela.adesao_padrao_centavos;
  const participacao = participacaoDaFaixa(faixa, valor);
  const cupom = entrada.cupom_pct ?? null;

  const servicoPorId = new Map(cfg.servicos.map((s) => [s.id, s]));
  const adicionalPorId = new Map(cfg.adicionais.map((a) => [a.id, a]));

  const planosCotados: PlanoCotado[] = [];
  const listaConflitos: ConflitoAdicionais[] = [];
  for (const plano of planos) {
    const comp = plano.composicao[regional.id] ?? { servicos: [], adicionais: [] };

    // R18
    const servicos = comp.servicos.map((item) => {
      const nome = servicoPorId.get(item.servico)?.nome ?? item.servico;
      return item.detalhe ? `${nome} — ${item.detalhe}` : nome;
    });

    // R19: só os adicionais da composição; marcar um que não existe é ignorado
    const pedidos = new Set(entrada.adicionais?.[plano.id] ?? []);
    const adicionais: AdicionalCotado[] = comp.adicionais.map((item) => ({
      id: item.adicional,
      nome: adicionalPorId.get(item.adicional)?.nome ?? item.adicional,
      preco_centavos: item.preco_centavos,
      marcado: pedidos.has(item.adicional),
    }));
    const marcados = adicionais.filter((a) => a.marcado);

    // R21
    for (const a of marcados) {
      const conflitos = new Set(adicionalPorId.get(a.id)?.conflita_com ?? []);
      for (const b of marcados) {
        if (a.id === b.id) continue;
        const reverso = adicionalPorId.get(b.id)?.conflita_com ?? [];
        if (conflitos.has(b.id) || reverso.includes(a.id)) {
          const mensagem = `"${a.nome}" e "${b.nome}" não podem ser contratados juntos (${plano.nome}).`;
          if (!opcoes.ignorarConflitos) return erro("adicionais_conflitantes", mensagem);
          if (a.id < b.id) listaConflitos.push({ plano: plano.id, adicionais: [a.id, b.id], mensagem });
        }
      }
    }

    // R20, R22, R24
    const mensalidadeOriginal = faixa.mensalidades[plano.id];
    const adicionaisCentavos = marcados.reduce((s, a) => s + a.preco_centavos, 0);
    const bruto = mensalidadeOriginal + adicionaisCentavos;
    const mensalidadeFinal = cupom ? dividirArredondando(bruto * (100 - cupom), 100) : bruto;

    // R23
    const combinada = entrada.adesoes?.[plano.id];
    const adesaoFinal = combinada != null ? combinada : adesaoTabela;

    planosCotados.push({
      plano: plano.id,
      nome: plano.nome,
      descricao: plano.descricao ?? "",
      selecionado: plano.id === escolhido,
      servicos,
      qtd_servicos: servicos.length,
      adicionais,
      adicionais_marcados: marcados.map((a) => a.id),
      mensalidade_original_centavos: mensalidadeOriginal,
      adicionais_centavos: adicionaisCentavos,
      cupom_pct: cupom,
      mensalidade_final_centavos: mensalidadeFinal,
      adesao_original_centavos: adesaoTabela,
      adesao_final_centavos: adesaoFinal,
    });
  }

  // R23: a adesão da cotação é a do plano escolhido; sem plano, a de tabela
  const planoEscolhido = planosCotados.find((p) => p.selecionado);

  return {
    status: "ok",
    regional: regional.id,
    tabela: tabela.id,
    categoria,
    faixa: [faixa.fipe_de_centavos, faixa.fipe_ate_centavos],
    participacao,
    cobra_rastreador: faixa.cobra_rastreador,
    adesao_original_centavos: adesaoTabela,
    adesao_final_centavos: planoEscolhido ? planoEscolhido.adesao_final_centavos : adesaoTabela,
    planos: planosCotados,
    valida_ate: somarDias(entrada.data, DIAS_VALIDADE_PROPOSTA), // R25
    ...(listaConflitos.length ? { conflitos: listaConflitos } : {}),
  };
}

export function formatarReais(centavos: number): string {
  const negativo = centavos < 0;
  const abs = Math.abs(centavos);
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cent = (abs % 100).toString().padStart(2, "0");
  return `${negativo ? "-" : ""}R$ ${reais},${cent}`;
}
