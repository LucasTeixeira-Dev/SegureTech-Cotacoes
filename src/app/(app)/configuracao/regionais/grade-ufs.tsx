import { nomeUF, REGIOES } from "@/lib/formato";

/** Caixas dos estados de UMA região. `ocupadas` diz em qual outra regional o estado já está. */
export function GradeUFs({
  regiao,
  marcadas,
  ocupadas,
}: {
  regiao: string;
  marcadas: string[];
  ocupadas: Record<string, string>;
}) {
  const ufs = REGIOES.find((r) => r.id === regiao)?.ufs ?? [];
  return (
    <div className="flex flex-wrap gap-1.5">
      {ufs.map((uf) => {
        const dono = ocupadas[uf];
        return (
          <label
            key={uf}
            title={dono ? `${nomeUF(uf)} · hoje na regional ${dono}` : nomeUF(uf)}
            className="flex min-w-16 cursor-pointer items-center gap-1.5 rounded-md border border-linha px-2 py-1 text-sm has-[:checked]:border-azul has-[:checked]:bg-azul-claro"
          >
            <input type="checkbox" name="ufs" value={uf} defaultChecked={marcadas.includes(uf)} className="accent-azul" />
            <span className={dono ? "text-cinza/60" : ""}>{uf}</span>
          </label>
        );
      })}
    </div>
  );
}
