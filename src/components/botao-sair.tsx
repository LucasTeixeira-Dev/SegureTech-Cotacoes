// Botão "Sair": um formulário simples para a rota /sair, que funciona até sem JavaScript.
export function BotaoSair({ variante = "claro", rotulo = "Sair" }: { variante?: "claro" | "escuro" | "texto"; rotulo?: string }) {
  const estilos = {
    claro: "botao w-full border border-white/20 bg-white/10 text-white hover:bg-white/20",
    escuro: "botao-secundario",
    texto: "inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-marinho hover:bg-nevoa",
  };
  return (
    <form action="/sair" method="post">
      <button type="submit" className={estilos[variante]}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
        </svg>
        {rotulo}
      </button>
    </form>
  );
}
