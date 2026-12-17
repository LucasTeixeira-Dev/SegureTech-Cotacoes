// Marca SegureTech: escudo (proteção) com uma estrada que sobe até o sol do amanhecer (tranquilidade).

export function Simbolo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        d="M24 3 6 9.5v13.2C6 34.4 13.8 42.6 24 45c10.2-2.4 18-10.6 18-22.3V9.5L24 3Z"
        fill="#17375e"
      />
      <path
        d="M24 6.4 9.2 11.8v10.9c0 9.8 6.3 16.6 14.8 18.9 8.5-2.3 14.8-9.1 14.8-18.9V11.8L24 6.4Z"
        fill="#2b7bbf"
      />
      <circle cx="24" cy="20" r="6.2" fill="#e8a83a" />
      <path d="M9.4 24.6h29.2v2.6H9.4z" fill="#17375e" opacity=".35" />
      <path d="M21.2 41 23 27h2l1.8 14c-.9.3-1.8.5-2.8.6-1-.1-1.9-.3-2.8-.6Z" fill="#f5f7fa" />
      <path d="M23.6 30h.8v2.2h-.8zM23.5 34.4h1v2.6h-1z" fill="#17375e" />
    </svg>
  );
}

export function Marca({ claro = false, compacta = false }: { claro?: boolean; compacta?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Simbolo />
      {!compacta && (
        <span className="leading-none">
          <span className={`font-display text-lg font-extrabold ${claro ? "text-white" : "text-marinho"}`}>
            Segure<span className="text-ambar">Tech</span>
          </span>
          <span className={`block text-[10px] font-semibold uppercase tracking-[0.18em] ${claro ? "text-white/70" : "text-cinza"}`}>
            Proteção veicular
          </span>
        </span>
      )}
    </span>
  );
}
