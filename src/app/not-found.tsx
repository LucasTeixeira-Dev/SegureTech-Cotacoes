import Link from "next/link";
import { Marca } from "@/components/marca";

export default function NaoEncontrado() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <Marca />
      <h1 className="text-2xl font-bold text-marinho">Página não encontrada</h1>
      <p className="max-w-sm text-sm text-cinza">
        O endereço pode estar incompleto. Se você recebeu uma proposta, confira o link enviado pelo seu consultor.
      </p>
      <Link href="/" className="botao-primario">Ir para o início</Link>
    </main>
  );
}
