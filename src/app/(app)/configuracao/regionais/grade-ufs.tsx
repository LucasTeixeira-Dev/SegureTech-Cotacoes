import { nomeUF, REGIOES } from "@/lib/formato";

/**
 * Caixas dos estados de UMA região. `ocupadas` diz em qual outra regional o estado já está.
 * Com `bloquearOcupadas` (tela de criar), estado de outra regional aparece desabilitado.
 */
export function GradeUFs({
  regiao,
  marcadas,
  ocupadas,
  bloquearOcupadas = false,
}: {
  regiao: string;
  marcadas: string[];
  ocupadas: Record<string, string>;
  bloquearOcupadas?: boolean;
}) {
  const ufs = REGIOES.find((r) => r.id === regiao)?.ufs ?? [];
  return (
    <div className="flex flex-wrap gap-1.5">
      {ufs.map((uf) => {
        const dono = ocupadas[uf];
        const bloqueada = bloquearOcupadas && !!dono;
        return (
          <label
            key={uf}
            title={dono ? `${nomeUF(uf)} · hoje na regional ${dono}` : nomeUF(uf)}
            className={`flex min-w-16 items-center gap-1.5 rounded-md border border-linha px-2 py-1 text-sm has-[:checked]:border-azul has-[:checked]:bg-azul-claro ${
              bloqueada ? "cursor-not-allowed bg-nevoa" : "cursor-pointer"
            }`}
          >
            <input
              type="checkbox"
              name="ufs"
              value={uf}
              defaultChecked={marcadas.includes(uf)}
              disabled={bloqueada}
              className="accent-azul"
            />
            <span className={dono ? "text-cinza/60" : ""}>{uf}</span>
            {bloqueada && <span className="text-xs text-cinza/70">(está em {dono})</span>}
          </label>
        );
      })}
    </div>
  );
}
