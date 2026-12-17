import type { Metadata } from "next";
import { exigirAdmin } from "@/lib/auth";
import { criarSupabase } from "@/lib/supabase/server";
import { Pagina, Etiqueta } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dataHoraBR } from "@/lib/formato";
import { criarUsuario, salvarUsuario } from "../actions";

export const metadata: Metadata = { title: "Usuários" };

type Linha = {
  id: string; email: string; nome: string; papel: string; base_id: string | null;
  whatsapp: string | null; ativo: boolean; ultimo_acesso: string | null;
};

function SelectBase({ valor, bases }: { valor?: string | null; bases: { id: string; nome: string }[] }) {
  return (
    <select name="base_id" defaultValue={valor ?? ""} className="campo">
      <option value="">Sem base</option>
      {bases.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
    </select>
  );
}

export default async function UsuariosPage() {
  const eu = await exigirAdmin();
  const sb = await criarSupabase();
  const [{ data, error }, { data: bases }] = await Promise.all([
    sb.rpc("admin_listar_usuarios"),
    sb.from("bases").select("id, nome").order("nome"),
  ]);

  const usuarios = (data ?? []) as Linha[];

  return (
    <Pagina titulo="Usuários" subtitulo="Vendedor cota e acompanha as próprias negociações. Administrador vê tudo e mexe na Configuração.">
      {error && <p className="mb-4 text-perigo">{error.message}</p>}
      <div className="space-y-3">
        {usuarios.map((u) => (
          <div key={u.id} className={`cartao p-4 ${u.ativo ? "" : "opacity-70"}`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <strong className="text-marinho">{u.email}</strong>
              <Etiqueta cor={u.papel === "admin" ? "marinho" : "azul"}>{u.papel === "admin" ? "Administrador" : "Vendedor"}</Etiqueta>
              {!u.ativo && <Etiqueta cor="vermelho">Inativo</Etiqueta>}
              {u.id === eu.id && <Etiqueta>Você</Etiqueta>}
              <span className="ml-auto text-xs text-cinza">Último acesso: {dataHoraBR(u.ultimo_acesso)}</span>
            </div>
            <FormAcao action={salvarUsuario} className="grid gap-3 md:grid-cols-[1.3fr_140px_1fr_1fr_1fr_110px_auto] md:items-end">
              <input type="hidden" name="id" value={u.id} />
              <div><label className="rotulo">Nome</label><input name="nome" defaultValue={u.nome} className="campo" required /></div>
              <div>
                <label className="rotulo">Perfil</label>
                <select name="papel" defaultValue={u.papel} className="campo">
                  <option value="vendedor">Vendedor</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>
              <div><label className="rotulo">Base</label><SelectBase valor={u.base_id} bases={bases ?? []} /></div>
              <div><label className="rotulo">WhatsApp</label><input name="whatsapp" defaultValue={u.whatsapp ?? ""} className="campo" inputMode="tel" placeholder="5519999999999" /></div>
              <div><label className="rotulo">Nova senha</label><input name="senha" type="password" autoComplete="new-password" className="campo" placeholder="manter atual" minLength={8} /></div>
              <div>
                <label className="rotulo">Situação</label>
                <select name="ativo" defaultValue={u.ativo ? "1" : "0"} className="campo">
                  <option value="1">Ativo</option>
                  <option value="0">Inativo</option>
                </select>
              </div>
              <BotaoEnviar>Salvar</BotaoEnviar>
            </FormAcao>
          </div>
        ))}
      </div>

      <div className="cartao mt-6 border-dashed p-5">
        <h2 className="mb-3 font-bold text-marinho">Novo usuário</h2>
        <FormAcao action={criarUsuario} limparAoSalvar className="grid gap-3 md:grid-cols-3 md:items-end">
          <div><label className="rotulo">Nome</label><input name="nome" className="campo" required /></div>
          <div><label className="rotulo">E-mail</label><input name="email" type="email" className="campo" required autoComplete="off" /></div>
          <div><label className="rotulo">Senha inicial</label><input name="senha" type="password" className="campo" required minLength={8} autoComplete="new-password" /></div>
          <div>
            <label className="rotulo">Perfil</label>
            <select name="papel" className="campo"><option value="vendedor">Vendedor</option><option value="admin">Administrador</option></select>
          </div>
          <div><label className="rotulo">Base</label><SelectBase bases={bases ?? []} /></div>
          <div><label className="rotulo">WhatsApp</label><input name="whatsapp" className="campo" inputMode="tel" placeholder="5519999999999" /></div>
          <div className="md:col-span-3"><BotaoEnviar>Criar usuário</BotaoEnviar></div>
        </FormAcao>
        <p className="mt-2 text-xs text-cinza">Usuário inativo não consegue mais entrar no sistema. As negociações dele continuam visíveis para o administrador.</p>
      </div>
    </Pagina>
  );
}
