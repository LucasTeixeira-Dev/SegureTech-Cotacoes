"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { REGIOES } from "@/lib/formato";
import { criarRegional } from "../actions";
import { GradeUFs } from "./grade-ufs";

type RegionalResumo = { id: string; nome: string; regiao: string };

/**
 * Nova regional: escolhe UMA região, marca estados livres dela e (de preferência) copia preços e
 * planos de uma regional da mesma região, para os estados já saírem cotando.
 */
export function NovaRegional({ regionais, ocupadas }: { regionais: RegionalResumo[]; ocupadas: Record<string, string> }) {
  const [regiao, setRegiao] = useState("");
  const daRegiao = regionais.filter((r) => r.regiao === regiao);
  const livres = REGIOES.find((r) => r.id === regiao)?.ufs.filter((u) => !ocupadas[u]) ?? [];

  return (
    <details className="cartao mb-6 p-5 [&_summary]:cursor-pointer">
      <summary className="font-semibold text-marinho">+ Nova regional</summary>
      <p className="mt-2 text-sm text-cinza">
        Use para dividir uma região, por exemplo quando uma base atende só parte do Sul. Um estado fica em uma
        regional só: para levar um estado para a nova regional, desmarque-o antes na regional atual.
      </p>
      <FormAcao action={criarRegional} className="mt-4 space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-72">
            <label className="rotulo" htmlFor="nova-nome">Nome</label>
            <input id="nova-nome" name="nome" className="campo" placeholder="Ex.: Sul — Santa Catarina" required />
          </div>
          <div className="w-52">
            <label className="rotulo" htmlFor="nova-regiao">Região</label>
            <select
              id="nova-regiao"
              name="regiao"
              className="campo"
              value={regiao}
              onChange={(e) => setRegiao(e.target.value)}
              required
            >
              <option value="">Escolha…</option>
              {REGIOES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
            </select>
          </div>
        </div>

        {regiao && (
          <>
            <div>
              <p className="rotulo">Estados</p>
              {/* key: troca a grade (e limpa as marcações) quando a região muda */}
              <GradeUFs key={regiao} regiao={regiao} marcadas={[]} ocupadas={ocupadas} bloquearOcupadas />
              {livres.length === 0 && (
                <p className="mt-2 text-sm text-perigo">
                  Todos os estados desta região já estão em outra regional. Desmarque algum na regional atual primeiro.
                </p>
              )}
            </div>
            <div className="w-96 max-w-full">
              <label className="rotulo" htmlFor="nova-copiar">Copiar preços e planos de</label>
              <select key={regiao} id="nova-copiar" name="copiar_de" className="campo" defaultValue={daRegiao[0]?.id ?? "nenhuma"}>
                {daRegiao.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome}
                  </option>
                ))}
                <option value="nenhuma">Não copiar (cadastro depois a tabela e os planos)</option>
              </select>
              <p className="mt-1 text-xs text-cinza">
                Copia a tabela vigente com as faixas, o que cada plano inclui e as bases que atendem. A nova regional já
                sai cotando com os mesmos valores; depois é só ajustar a tabela dela.
              </p>
            </div>
          </>
        )}
        <BotaoEnviar>Criar regional</BotaoEnviar>
      </FormAcao>
    </details>
  );
}
