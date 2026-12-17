"use client";

import { useEffect, useMemo, useState } from "react";
import { UFS, TIPOS_VEICULO, reaisParaCampo, lerReais } from "@/lib/formato";

// Consulta FIPE pública (sem chave, com limite de uso). Se falhar, o vendedor digita à mão.
const FIPE = "https://fipe.parallelum.com.br/api/v2";
const TIPO_FIPE: Record<string, string> = { carro: "cars", moto: "motorcycles", caminhao: "trucks" };

type Opcao = { code: string; name: string };

async function buscar<T>(caminho: string): Promise<T> {
  const r = await fetch(`${FIPE}${caminho}`);
  if (r.status === 429) throw new Error("limite");
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}

export interface ValoresNegociacao {
  id?: string;
  cliente_nome?: string;
  cliente_celular?: string;
  cliente_email?: string | null;
  placa?: string | null;
  tipo_veiculo?: string;
  marca?: string;
  modelo?: string;
  ano_modelo?: number | null;
  valor_fipe_centavos?: number;
  uf?: string | null;
  codigo_fipe?: string | null;
}

function mascaraCelular(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function CamposNegociacao({
  v = {},
  ufPadrao,
  ufsPermitidas,
}: {
  v?: ValoresNegociacao;
  ufPadrao?: string;
  /** Estados que a base atende; os demais aparecem desabilitados. Sem a lista, todos ficam livres. */
  ufsPermitidas?: string[];
}) {
  const [tipo, setTipo] = useState(v.tipo_veiculo ?? "carro");
  const [marca, setMarca] = useState(v.marca ?? "");
  const [modelo, setModelo] = useState(v.modelo ?? "");
  const [ano, setAno] = useState(v.ano_modelo ? String(v.ano_modelo) : "");
  const [valor, setValor] = useState(reaisParaCampo(v.valor_fipe_centavos));
  const [codigoFipe, setCodigoFipe] = useState(v.codigo_fipe ?? "");
  const [celular, setCelular] = useState(mascaraCelular(v.cliente_celular ?? ""));

  // estado da busca FIPE
  const [marcas, setMarcas] = useState<Opcao[]>([]);
  const [modelos, setModelos] = useState<Opcao[]>([]);
  const [anos, setAnos] = useState<Opcao[]>([]);
  const [marcaFipe, setMarcaFipe] = useState("");
  const [modeloFipe, setModeloFipe] = useState("");
  const [anoFipe, setAnoFipe] = useState("");
  const [filtro, setFiltro] = useState("");
  const [carregando, setCarregando] = useState<string | null>("marcas");
  const [avisoFipe, setAvisoFipe] = useState<string | null>(null);
  const [referencia, setReferencia] = useState<string | null>(null);

  const falhou = (e: unknown) =>
    setAvisoFipe(
      e instanceof Error && e.message === "limite"
        ? "A consulta FIPE atingiu o limite de uso agora. Preencha marca, modelo, ano e valor à mão."
        : "Não foi possível consultar a FIPE. Preencha os dados do veículo à mão.",
    );

  function trocarTipo(novo: string) {
    if (novo === tipo) return;
    setTipo(novo);
    setMarcas([]);
    setModelos([]);
    setAnos([]);
    setMarcaFipe("");
    setModeloFipe("");
    setAnoFipe("");
    setAvisoFipe(null);
    setCarregando("marcas");
  }

  useEffect(() => {
    let vivo = true;
    buscar<Opcao[]>(`/${TIPO_FIPE[tipo]}/brands`)
      .then((r) => vivo && setMarcas(r))
      .catch((e) => vivo && falhou(e))
      .finally(() => vivo && setCarregando(null));
    return () => {
      vivo = false;
    };
  }, [tipo]);

  async function escolherMarca(code: string) {
    setMarcaFipe(code);
    setModelos([]);
    setAnos([]);
    setModeloFipe("");
    setAnoFipe("");
    setFiltro("");
    if (!code) return;
    setCarregando("modelos");
    try {
      setModelos(await buscar<Opcao[]>(`/${TIPO_FIPE[tipo]}/brands/${code}/models`));
    } catch (e) {
      falhou(e);
    } finally {
      setCarregando(null);
    }
  }

  async function escolherModelo(code: string) {
    setModeloFipe(code);
    setAnos([]);
    setAnoFipe("");
    if (!code) return;
    setCarregando("anos");
    try {
      setAnos(await buscar<Opcao[]>(`/${TIPO_FIPE[tipo]}/brands/${marcaFipe}/models/${code}/years`));
    } catch (e) {
      falhou(e);
    } finally {
      setCarregando(null);
    }
  }

  async function escolherAno(code: string) {
    setAnoFipe(code);
    if (!code) return;
    setCarregando("valor");
    try {
      const info = await buscar<{
        brand: string;
        model: string;
        modelYear: number;
        price: string;
        codeFipe: string;
        referenceMonth: string;
      }>(`/${TIPO_FIPE[tipo]}/brands/${marcaFipe}/models/${modeloFipe}/years/${code}`);
      setMarca(info.brand);
      setModelo(info.model);
      setAno(info.modelYear && info.modelYear < 3000 ? String(info.modelYear) : "");
      const centavos = lerReais(info.price);
      setValor(centavos != null ? reaisParaCampo(centavos) : "");
      setCodigoFipe(info.codeFipe ?? "");
      setReferencia(info.referenceMonth ?? null);
      setAvisoFipe(null);
    } catch (e) {
      falhou(e);
    } finally {
      setCarregando(null);
    }
  }

  const modelosFiltrados = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    return f ? modelos.filter((m) => m.name.toLowerCase().includes(f)) : modelos;
  }, [modelos, filtro]);

  return (
    <div className="space-y-6">
      {v.id && <input type="hidden" name="id" value={v.id} />}

      <fieldset className="cartao p-5">
        <legend className="px-1 font-display text-base font-bold text-marinho">Cliente</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="rotulo" htmlFor="cliente_nome">Nome completo</label>
            <input id="cliente_nome" name="cliente_nome" defaultValue={v.cliente_nome} required className="campo" autoComplete="off" />
          </div>
          <div>
            <label className="rotulo" htmlFor="cliente_celular">Celular (WhatsApp)</label>
            <input
              id="cliente_celular"
              name="cliente_celular"
              inputMode="tel"
              value={celular}
              onChange={(e) => setCelular(mascaraCelular(e.target.value))}
              placeholder="(11) 98765-4321"
              required
              className="campo"
            />
          </div>
          <div>
            <label className="rotulo" htmlFor="cliente_email">E-mail</label>
            <input id="cliente_email" name="cliente_email" type="email" defaultValue={v.cliente_email ?? ""} className="campo" placeholder="opcional" />
          </div>
        </div>
      </fieldset>

      <fieldset className="cartao p-5">
        <legend className="px-1 font-display text-base font-bold text-marinho">Veículo</legend>

        <div className="mb-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo do veículo">
          {TIPOS_VEICULO.map((t) => (
            <label
              key={t.id}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                tipo === t.id ? "border-azul bg-azul text-white" : "border-linha bg-white text-marinho hover:border-azul"
              }`}
            >
              <input
                type="radio"
                name="tipo_veiculo"
                value={t.id}
                checked={tipo === t.id}
                onChange={() => trocarTipo(t.id)}
                className="sr-only"
              />
              {t.nome}
            </label>
          ))}
        </div>

        <div className="mb-5 rounded-xl border border-dashed border-azul/40 bg-azul-claro/50 p-4">
          <p className="mb-3 text-sm font-semibold text-marinho">
            Buscar na tabela FIPE{" "}
            {carregando && <span className="font-normal text-cinza">· carregando {carregando}…</span>}
          </p>
          <div className="grid gap-3 md:grid-cols-3">
            <select className="campo" value={marcaFipe} onChange={(e) => escolherMarca(e.target.value)} aria-label="Marca FIPE" disabled={!marcas.length}>
              <option value="">Marca…</option>
              {marcas.map((m) => (
                <option key={m.code} value={m.code}>{m.name}</option>
              ))}
            </select>
            <div className="space-y-1">
              {modelos.length > 20 && (
                <input className="campo" placeholder="Filtrar modelo…" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar modelo" />
              )}
              <select className="campo" value={modeloFipe} onChange={(e) => escolherModelo(e.target.value)} aria-label="Modelo FIPE" disabled={!modelos.length}>
                <option value="">Modelo… {modelos.length ? `(${modelosFiltrados.length})` : ""}</option>
                {modelosFiltrados.map((m) => (
                  <option key={m.code} value={m.code}>{m.name}</option>
                ))}
              </select>
            </div>
            <select className="campo" value={anoFipe} onChange={(e) => escolherAno(e.target.value)} aria-label="Ano FIPE" disabled={!anos.length}>
              <option value="">Ano…</option>
              {anos.map((a) => (
                <option key={a.code} value={a.code}>{a.name.replace("32000", "Zero KM")}</option>
              ))}
            </select>
          </div>
          {avisoFipe && <p className="mt-2 text-sm text-[#7a4f08]">{avisoFipe}</p>}
          {referencia && !avisoFipe && (
            <p className="mt-2 text-xs text-cinza">Valor preenchido pela FIPE de {referencia}. Confira abaixo.</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="rotulo" htmlFor="marca">Marca</label>
            <input id="marca" name="marca" value={marca} onChange={(e) => setMarca(e.target.value)} required className="campo" />
          </div>
          <div className="lg:col-span-2">
            <label className="rotulo" htmlFor="modelo">Modelo (como na FIPE)</label>
            <input id="modelo" name="modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="ano_modelo">Ano modelo</label>
            <input id="ano_modelo" name="ano_modelo" inputMode="numeric" value={ano} onChange={(e) => setAno(e.target.value.replace(/\D/g, "").slice(0, 4))} className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="valor_fipe">Valor FIPE (R$)</label>
            <input id="valor_fipe" name="valor_fipe" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="77.829,00" required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="uf">Estado onde circula</label>
            <select id="uf" name="uf" defaultValue={v.uf ?? ufPadrao ?? ""} required className="campo">
              <option value="">Escolha…</option>
              {UFS.map((u) => {
                const fora = ufsPermitidas != null && !ufsPermitidas.includes(u.uf) && u.uf !== v.uf;
                return (
                  <option key={u.uf} value={u.uf} disabled={fora}>
                    {u.uf} · {u.nome}
                    {fora ? " (fora da sua base)" : ""}
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="rotulo" htmlFor="placa">Placa</label>
            <input id="placa" name="placa" defaultValue={v.placa ?? ""} placeholder="ABC1D23" className="campo uppercase" maxLength={8} />
          </div>
          <div>
            <label className="rotulo" htmlFor="codigo_fipe">Código FIPE</label>
            <input id="codigo_fipe" name="codigo_fipe" value={codigoFipe} onChange={(e) => setCodigoFipe(e.target.value)} className="campo" placeholder="opcional" />
          </div>
        </div>
      </fieldset>
    </div>
  );
}
