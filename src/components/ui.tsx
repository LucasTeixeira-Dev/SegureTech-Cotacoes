import Link from "next/link";

export function Pagina({
  titulo,
  subtitulo,
  acoes,
  voltar,
  children,
}: {
  titulo: string;
  subtitulo?: React.ReactNode;
  acoes?: React.ReactNode;
  voltar?: { href: string; rotulo: string };
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {voltar && (
        <Link href={voltar.href} className="mb-3 inline-flex text-sm font-medium text-azul hover:text-marinho">
          ← {voltar.rotulo}
        </Link>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-marinho sm:text-[28px]">{titulo}</h1>
          {subtitulo && <p className="mt-1 text-sm text-cinza">{subtitulo}</p>}
        </div>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </div>
      {children}
    </div>
  );
}

export function Etiqueta({
  children,
  cor = "cinza",
}: {
  children: React.ReactNode;
  cor?: "cinza" | "azul" | "ambar" | "verde" | "vermelho" | "marinho";
}) {
  const cores = {
    cinza: "bg-nevoa text-cinza border-linha",
    azul: "bg-azul-claro text-azul border-azul/20",
    ambar: "bg-ambar-claro text-[#8a5a0b] border-ambar/30",
    verde: "bg-sucesso/10 text-sucesso border-sucesso/20",
    vermelho: "bg-perigo/10 text-perigo border-perigo/20",
    marinho: "bg-marinho text-white border-marinho",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${cores[cor]}`}>
      {children}
    </span>
  );
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: React.ReactNode }) {
  return (
    <div className="cartao flex flex-col items-center gap-2 px-6 py-12 text-center">
      <p className="font-display text-lg font-bold text-marinho">{titulo}</p>
      {texto && <p className="max-w-md text-sm text-cinza">{texto}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}

export function Aviso({
  children,
  tipo = "info",
}: {
  children: React.ReactNode;
  tipo?: "info" | "alerta" | "erro" | "ok";
}) {
  const estilos = {
    info: "border-azul/20 bg-azul-claro text-marinho",
    alerta: "border-ambar/40 bg-ambar-claro text-[#7a4f08]",
    erro: "border-perigo/30 bg-perigo/10 text-perigo",
    ok: "border-sucesso/30 bg-sucesso/10 text-sucesso",
  };
  return <div className={`rounded-xl border px-4 py-3 text-sm ${estilos[tipo]}`}>{children}</div>;
}
