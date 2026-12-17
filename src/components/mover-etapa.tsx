"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { moverEtapa } from "@/app/(app)/negociacoes/actions";
import { ETAPAS, MOTIVOS_PERDA } from "@/lib/negociacao";

export function MoverEtapa({ id, etapa, compacto = false }: { id: string; etapa: string; compacto?: boolean }) {
  const [destino, setDestino] = useState(etapa);
  return (
    <FormAcao action={moverEtapa} className={compacto ? "space-y-2" : "space-y-3"}>
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <select
          name="etapa"
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
          className="campo"
          aria-label="Etapa do funil"
        >
          {ETAPAS.map((e) => (
            <option key={e.id} value={e.id}>{e.nome}</option>
          ))}
        </select>
        <BotaoEnviar className="botao-primario shrink-0" pendente="…">
          Mover
        </BotaoEnviar>
      </div>
      {destino === "perdida" && (
        <select name="motivo_perda" required className="campo" defaultValue="" aria-label="Motivo da perda">
          <option value="" disabled>Motivo da perda…</option>
          {MOTIVOS_PERDA.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      )}
    </FormAcao>
  );
}
