import { describe, expect, it } from "vitest";
import dados from "../../../data/dados.json";
import {
  calcularCotacao,
  dividirArredondando,
  normalizar,
  somarDias,
  type ConfigMotor,
  type EntradaCotacao,
  type ResultadoOk,
} from "./index";

const cfg = dados as unknown as ConfigMotor;

type Caso = {
  id: string;
  titulo: string;
  entrada: EntradaCotacao;
  esperado: Record<string, unknown> & { status: string; planos?: Record<string, unknown>[] };
};
const casos = (dados as unknown as { casos_de_conferencia: { casos: Caso[] } }).casos_de_conferencia.casos;

const base: EntradaCotacao = {
  data: "2026-12-14",
  base: "ligados-internos",
  uf: "SP",
  tipo: "carro",
  marca: "Hyundai",
  modelo: "Creta Attitude 1.6 16V Flex Aut.",
  ano_modelo: 2018,
  valor_fipe_centavos: 7782900,
};
const cotar = (parcial: Partial<EntradaCotacao>) => calcularCotacao({ ...base, ...parcial }, cfg);
const ok = (r: ReturnType<typeof calcularCotacao>) => {
  if (r.status !== "ok") throw new Error(`esperava ok, veio ${JSON.stringify(r)}`);
  return r as ResultadoOk;
};

describe("casos de conferência (dados.json)", () => {
  it.each(casos.map((c) => [c.id, c] as const))("%s bate ao centavo", (_id, caso) => {
    const r = calcularCotacao(caso.entrada, cfg) as unknown as Record<string, unknown>;
    const { planos: planosEsperados, ...topo } = caso.esperado;

    for (const [campo, valor] of Object.entries(topo)) {
      expect(r[campo], `${caso.id}.${campo}`).toEqual(valor);
    }
    if (planosEsperados) {
      const planos = r.planos as Record<string, unknown>[];
      expect(planos.map((p) => p.plano)).toEqual(planosEsperados.map((p) => p.plano));
      planosEsperados.forEach((pe, i) => {
        for (const [campo, valor] of Object.entries(pe)) {
          expect(planos[i][campo], `${caso.id}.${pe.plano}.${campo}`).toEqual(valor);
        }
      });
    }
  });
});

describe("utilitários", () => {
  it("R7 normaliza marca e modelo", () => {
    expect(normalizar("VW - VolksWagen")).toBe("VWVOLKSWAGEN");
    expect(normalizar("Toro Freedom 2.0 16V")).toBe("TOROFREEDOM2016V");
    expect(normalizar("CITROËN")).toBe("CITROEN");
  });
  it("R17 meio centavo arredonda pra cima", () => {
    expect(dividirArredondando(2580150 * 700, 10000)).toBe(180611); // 1.806,105 → 1.806,11
    expect(dividirArredondando(26467 * 90, 100)).toBe(23820); // 238,203 → 238,20
    expect(dividirArredondando(15, 10)).toBe(2); // 1,5 → 2
    expect(dividirArredondando(14, 10)).toBe(1);
  });
  it("R25 validade de 7 dias, virando mês e ano", () => {
    expect(somarDias("2026-12-28", 7)).toBe("2027-01-04");
    expect(somarDias("2026-09-25", 7)).toBe("2026-10-02");
  });
});

describe("regional (R1–R3)", () => {
  it("uf em minúscula funciona", () => {
    expect(ok(cotar({ uf: "sp" })).regional).toBe("sudeste");
  });
  it("uf sem regional", () => {
    expect(cotar({ uf: "XX" })).toMatchObject({ status: "erro", codigo: "uf_sem_regional" });
  });
  it("sem uf e base com várias regionais", () => {
    expect(cotar({ uf: "" })).toMatchObject({ status: "erro", codigo: "uf_obrigatoria" });
  });
  it("sem uf e base com uma regional só: vale ela", () => {
    const c: ConfigMotor = { ...cfg, bases: [...cfg.bases, { id: "so-sul", nome: "Só Sul", regionais: ["sul"] }] };
    const r = calcularCotacao({ ...base, base: "so-sul", uf: null }, c);
    expect(ok(r).regional).toBe("sul");
  });
  it("base sem a regional", () => {
    const c: ConfigMotor = { ...cfg, bases: [...cfg.bases, { id: "so-sul", nome: "Só Sul", regionais: ["sul"] }] };
    expect(calcularCotacao({ ...base, base: "so-sul" }, c)).toMatchObject({ codigo: "regional_fora_da_base" });
  });
  it("prévia ignorando a base: mesmos preços da regional, regra oficial continua recusando", () => {
    const c: ConfigMotor = { ...cfg, bases: [...cfg.bases, { id: "so-sul", nome: "Só Sul", regionais: ["sul"] }] };
    const e = { ...base, base: "so-sul" };
    expect(calcularCotacao(e, c)).toMatchObject({
      codigo: "regional_fora_da_base",
      mensagem: "A base Só Sul não atende a regional Sudeste (estado SP).",
    });
    const previa = ok(calcularCotacao(e, c, { ignorarBase: true }));
    expect(previa.planos.map((p) => p.mensalidade_final_centavos)).toEqual(
      ok(calcularCotacao(base, cfg)).planos.map((p) => p.mensalidade_final_centavos),
    );
  });
  it("base inexistente", () => {
    expect(cotar({ base: "nao-existe" })).toMatchObject({ codigo: "base_inexistente" });
  });
});

describe("tabela (R4)", () => {
  it("bordas de vigência do Sudeste", () => {
    expect(ok(cotar({ data: "2026-09-29" })).tabela).toBe("sudeste-2026-09-18");
    expect(ok(cotar({ data: "2026-09-30" })).tabela).toBe("sudeste-2026-09-30");
    expect(ok(cotar({ data: "2026-09-18" })).tabela).toBe("sudeste-2026-09-18");
  });
  it("antes de qualquer tabela", () => {
    expect(cotar({ data: "2026-09-17" })).toMatchObject({ codigo: "sem_tabela_vigente" });
    expect(cotar({ data: "2026-01-01", uf: "PR" })).toMatchObject({ codigo: "sem_tabela_vigente" });
  });
});

describe("categoria (R5–R9)", () => {
  const vw = { marca: "VW - VolksWagen", valor_fipe_centavos: 5000000 };
  it("família: T-Cross cai em caminhonete, Gol em carro", () => {
    expect(ok(cotar({ ...vw, modelo: "T-Cross Sense 200 TSI 1.0 Flex Aut." })).categoria).toBe("caminhonete_especial");
    expect(ok(cotar({ ...vw, modelo: "Gol City (Trend) 1.0 Mi Total Flex 8V 4p" })).categoria).toBe("carro");
  });
  it("família mais longa vence (GOLF x GOL)", () => {
    // GOLF está na família de carro; GOL também — vence a mais longa, mas ambas são carro
    expect(ok(cotar({ ...vw, modelo: "Golf Comfortline 1.4 TSI" })).categoria).toBe("carro");
  });
  it("marca fora da lista: sem plano", () => {
    expect(cotar({ marca: "Marca Inventada", modelo: "X" })).toMatchObject({
      status: "fora_da_tabela",
      motivo: "nao_coberto",
      categoria: null,
    });
  });
  it("ano mínimo da marca", () => {
    const r = cotar({ marca: "Ford", modelo: "Fiesta 1.0", ano_modelo: 1990, valor_fipe_centavos: 1000000 });
    expect(r).toMatchObject({ status: "fora_da_tabela", motivo: "ano_nao_coberto", cobre_desde: 1993 });
    expect(ok(cotar({ marca: "Ford", modelo: "Fiesta 1.0", ano_modelo: 1993, valor_fipe_centavos: 1000000 })).categoria).toBe("carro");
    expect(ok(cotar({ marca: "Ford", modelo: "Fiesta 1.0", ano_modelo: null, valor_fipe_centavos: 1000000 })).categoria).toBe("carro");
  });
  it("van e caminhão não têm faixa", () => {
    expect(cotar({ marca: "Citroën", modelo: "Jumper 2.3 Furgão" })).toMatchObject({ motivo: "sem_faixa", categoria: "van" });
    expect(cotar({ tipo: "caminhao", marca: "Volvo", modelo: "FH 540" })).toMatchObject({ motivo: "sem_faixa", categoria: "caminhao" });
  });
});

describe("faixa, teto e planos (R10–R13)", () => {
  it("exatamente no teto ainda cota; um centavo acima não", () => {
    expect(ok(cotar({ valor_fipe_centavos: 15000000 })).faixa[1]).toBe(15000000);
    expect(cotar({ valor_fipe_centavos: 15000001 })).toMatchObject({ motivo: "acima_do_teto", teto_centavos: 15000000 });
  });
  it("plano indisponível", () => {
    expect(cotar({ plano: "motocicleta" })).toMatchObject({ codigo: "plano_indisponivel" });
  });
  it("sem plano escolhido, adesão da cotação é a de tabela", () => {
    expect(ok(cotar({})).adesao_final_centavos).toBe(24999);
  });
});

describe("adicionais, cupom e adesão (R19–R24)", () => {
  it("adicional fora da composição é ignorado", () => {
    const r = ok(cotar({ adicionais: { essencial: ["nao_existe"] } }));
    expect(r.planos[0].adicionais_centavos).toBe(0);
  });
  it("cupom incide sobre tabela + adicionais, só na mensalidade", () => {
    const r = ok(cotar({ plano: "essencial", adicionais: { essencial: ["vidros_75"] }, cupom_pct: 15 }));
    const p = r.planos[0];
    expect(p.mensalidade_final_centavos).toBe(dividirArredondando((p.mensalidade_original_centavos + 6000) * 85, 100));
    expect(p.adesao_final_centavos).toBe(24999);
    expect(r.participacao.valor_centavos).toBe(544803);
  });
  it("cupom inválido", () => {
    expect(cotar({ cupom_pct: 7 })).toMatchObject({ codigo: "entrada_invalida" });
  });
  it("adesão combinada por plano (inclusive zero)", () => {
    const r = ok(cotar({ plano: "principal", adesoes: { principal: 0, essencial: 10000 } }));
    expect(r.planos.map((p) => p.adesao_final_centavos)).toEqual([10000, 0]);
    expect(r.planos.map((p) => p.adesao_original_centavos)).toEqual([24999, 24999]);
    expect(r.adesao_final_centavos).toBe(0);
    expect(r.adesao_original_centavos).toBe(24999);
  });
  it("adesão negativa é inválida", () => {
    expect(cotar({ adesoes: { essencial: -1 } })).toMatchObject({ codigo: "entrada_invalida" });
  });
  it("adicionais conflitantes", () => {
    const c: ConfigMotor = {
      ...cfg,
      adicionais: cfg.adicionais.map((a) =>
        a.id === "carro_reserva_mais_15_dias" ? { ...a, conflita_com: ["carro_reserva_mais_30_dias"] } : a,
      ),
    };
    const r = calcularCotacao(
      { ...base, adicionais: { essencial: ["carro_reserva_mais_30_dias", "carro_reserva_mais_15_dias"] } },
      c,
    );
    expect(r).toMatchObject({ status: "erro", codigo: "adicionais_conflitantes" });
  });
  it("prévia com conflito: calcula e lista o conflito, sem mudar a regra oficial", () => {
    const c: ConfigMotor = {
      ...cfg,
      adicionais: cfg.adicionais.map((a) =>
        a.id === "carro_reserva_mais_15_dias" ? { ...a, conflita_com: ["carro_reserva_mais_30_dias"] } : a,
      ),
    };
    const e = { ...base, adicionais: { essencial: ["carro_reserva_mais_30_dias", "carro_reserva_mais_15_dias"] } };
    expect(calcularCotacao(e, c)).toMatchObject({ status: "erro", codigo: "adicionais_conflitantes" });
    const previa = ok(calcularCotacao(e, c, { ignorarConflitos: true }));
    expect(previa.conflitos).toEqual([
      {
        plano: "essencial",
        adicionais: ["carro_reserva_mais_15_dias", "carro_reserva_mais_30_dias"],
        mensagem: expect.stringContaining("não podem ser contratados juntos"),
      },
    ]);
    expect(previa.planos[0].adicionais_centavos).toBe(5000 + 9000);
    expect(ok(calcularCotacao(base, cfg, { ignorarConflitos: true })).conflitos).toBeUndefined();
  });
  it("serviços com detalhe", () => {
    const r = ok(cotar({}));
    expect(r.planos[0].servicos.some((s) => s.includes(" — 200km de ida e 200km de volta"))).toBe(true);
  });
});
