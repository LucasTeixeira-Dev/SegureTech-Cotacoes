// Formatação para a tela. Dinheiro sempre chega em centavos inteiros.
import { formatarReais } from "@/lib/motor/calcular";

export const reais = (centavos: number | null | undefined) =>
  centavos == null ? "—" : formatarReais(Number(centavos));

/** "77.829,00" | "77829" | "R$ 77.829,5" → centavos. Inválido → null. */
export function lerReais(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  const limpo = String(texto).replace(/[R$\s]/g, "").replace(/\./g, "").replace(",", ".");
  if (!limpo) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(limpo)) return null;
  const [inteiro, frac = ""] = limpo.split(".");
  return Number(inteiro) * 100 + Number(frac.padEnd(2, "0"));
}

/** centavos → "77.829,00" (sem R$), para preencher campos. */
export function reaisParaCampo(centavos: number | null | undefined): string {
  if (centavos == null) return "";
  return formatarReais(Number(centavos)).replace("R$ ", "");
}

export function dataBR(data: string | null | undefined): string {
  if (!data) return "—";
  const [a, m, d] = data.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export function dataHoraBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

/** Hoje no fuso de São Paulo, 'AAAA-MM-DD'. */
export function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export function somenteDigitos(s: string | null | undefined) {
  return (s ?? "").replace(/\D/g, "");
}

export function celularBR(s: string | null | undefined): string {
  const d = somenteDigitos(s).replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return s ?? "";
}

/** Link wa.me com DDI 55 quando faltar. */
export function linkWhatsApp(numero: string | null | undefined, texto?: string): string | null {
  let d = somenteDigitos(numero);
  if (!d) return null;
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

export function numeroCotacao(n: number | string) {
  return String(n).padStart(6, "0");
}

export const UFS: { uf: string; nome: string }[] = [
  ["AC", "Acre"], ["AL", "Alagoas"], ["AP", "Amapá"], ["AM", "Amazonas"], ["BA", "Bahia"],
  ["CE", "Ceará"], ["DF", "Distrito Federal"], ["ES", "Espírito Santo"], ["GO", "Goiás"],
  ["MA", "Maranhão"], ["MT", "Mato Grosso"], ["MS", "Mato Grosso do Sul"], ["MG", "Minas Gerais"],
  ["PA", "Pará"], ["PB", "Paraíba"], ["PR", "Paraná"], ["PE", "Pernambuco"], ["PI", "Piauí"],
  ["RJ", "Rio de Janeiro"], ["RN", "Rio Grande do Norte"], ["RS", "Rio Grande do Sul"],
  ["RO", "Rondônia"], ["RR", "Roraima"], ["SC", "Santa Catarina"], ["SP", "São Paulo"],
  ["SE", "Sergipe"], ["TO", "Tocantins"],
].map(([uf, nome]) => ({ uf, nome }));

/** Regiões do IBGE: cada regional pertence a uma e só pode ter estados dela. */
export const REGIOES = [
  { id: "norte", nome: "Norte", ufs: ["AC", "AM", "AP", "PA", "RO", "RR", "TO"] },
  { id: "nordeste", nome: "Nordeste", ufs: ["AL", "BA", "CE", "MA", "PB", "PE", "PI", "RN", "SE"] },
  { id: "centro_oeste", nome: "Centro-Oeste", ufs: ["DF", "GO", "MS", "MT"] },
  { id: "sudeste", nome: "Sudeste", ufs: ["ES", "MG", "RJ", "SP"] },
  { id: "sul", nome: "Sul", ufs: ["PR", "RS", "SC"] },
] as const;

export const regiaoDe = (id: string | null | undefined) => REGIOES.find((r) => r.id === id);

export const nomeUF = (uf: string | null | undefined) => UFS.find((u) => u.uf === uf)?.nome ?? uf ?? "—";

export const TIPOS_VEICULO = [
  { id: "carro", nome: "Carro" },
  { id: "moto", nome: "Moto" },
  { id: "caminhao", nome: "Caminhão" },
] as const;

export const nomeTipo = (t: string) => TIPOS_VEICULO.find((x) => x.id === t)?.nome ?? t;
