"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef } from "react";

export type EstadoAcao = { ok?: string; erro?: string; codigo?: string; em?: number } | null;
export type Acao = (anterior: EstadoAcao, dados: FormData) => Promise<EstadoAcao>;

const Enviando = createContext(false);

/**
 * Formulário ligado a uma server action, com retorno de sucesso/erro na tela.
 *
 * Com JavaScript, o envio é feito à mão (onSubmit): quando o React 19 envia pelo `action`,
 * ele limpa os campos não controlados ao terminar — e numa validação com erro a pessoa perderia
 * o que digitou. Assim os valores ficam; só `limparAoSalvar` limpa, e só no sucesso.
 * O `action` continua no <form> para o caso de o JavaScript ainda não ter carregado: aí o
 * navegador envia direto para a server action (POST), nunca com os campos na URL.
 */
export function FormAcao({
  action,
  children,
  className,
  limparAoSalvar = false,
  confirmar,
}: {
  action: Acao;
  children: React.ReactNode;
  className?: string;
  limparAoSalvar?: boolean;
  confirmar?: string;
}) {
  const [estado, despachar, enviando] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (limparAoSalvar && estado?.ok) ref.current?.reset();
  }, [estado, limparAoSalvar]);

  return (
    <form
      ref={ref}
      action={despachar}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (enviando) return;
        if (confirmar && !window.confirm(confirmar)) return;
        // inclui o botão clicado (name/value), como num envio normal
        const botao = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        const dados = new FormData(e.currentTarget, botao);
        startTransition(() => despachar(dados));
      }}
    >
      <Enviando.Provider value={enviando}>{children}</Enviando.Provider>
      <Mensagem estado={estado} />
    </form>
  );
}

export function Mensagem({ estado }: { estado: EstadoAcao }) {
  if (!estado?.ok && !estado?.erro) return null;
  return (
    <p
      role={estado.erro ? "alert" : "status"}
      className={`order-last col-span-full mt-2 w-full basis-full rounded-lg px-3 py-2 text-sm ${
        estado.erro ? "bg-perigo/10 text-perigo" : "bg-sucesso/10 text-sucesso"
      }`}
    >
      {estado.erro ?? estado.ok}
      {estado.codigo && <span className="mt-1 block text-xs opacity-80">Código: {estado.codigo}</span>}
    </p>
  );
}

export function BotaoEnviar({
  children,
  className = "botao-primario",
  pendente = "Salvando…",
  name,
  value,
}: {
  children: React.ReactNode;
  className?: string;
  pendente?: string;
  name?: string;
  value?: string;
}) {
  const enviando = useContext(Enviando);
  return (
    <button type="submit" className={className} disabled={enviando} name={name} value={value}>
      {enviando ? pendente : children}
    </button>
  );
}
