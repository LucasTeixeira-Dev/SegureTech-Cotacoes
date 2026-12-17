"use client";

import { useState } from "react";

export function BotaoCopiar({ texto, rotulo = "Copiar link" }: { texto: string; rotulo?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className="botao-secundario"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
        } catch {
          window.prompt("Copie o link:", texto);
        }
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}
    >
      {copiado ? "Copiado ✓" : rotulo}
    </button>
  );
}

export function BotaoImprimir() {
  return (
    <button type="button" className="botao-secundario" onClick={() => window.print()}>
      Salvar em PDF
    </button>
  );
}
