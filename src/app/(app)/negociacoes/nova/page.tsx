import type { Metadata } from "next";
import { exigirUsuario } from "@/lib/auth";
import { Pagina, Aviso } from "@/components/ui";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { CamposNegociacao } from "@/components/campos-negociacao";
import { criarNegociacao } from "../actions";
import { criarSupabase } from "@/lib/supabase/server";
import { ufsDaBase } from "@/lib/config-motor";

export const metadata: Metadata = { title: "Nova negociação" };

export default async function NovaNegociacao() {
  const usuario = await exigirUsuario();
  const ufsPermitidas = await ufsDaBase(await criarSupabase(), usuario.base_id);
  return (
    <Pagina
      titulo="Nova negociação"
      subtitulo="Cadastre o cliente e o veículo. No próximo passo você vê os planos com o preço da tabela vigente."
      voltar={{ href: "/negociacoes", rotulo: "Funil" }}
    >
      {usuario.base_id && ufsPermitidas.length === 0 && (
        <div className="mb-4">
          <Aviso tipo="alerta">A sua base ainda não atende nenhuma regional. Peça ao administrador para marcar as regionais em Configuração → Bases.</Aviso>
        </div>
      )}
      {!usuario.base_id && (
        <div className="mb-4">
          <Aviso tipo="alerta">Seu usuário ainda não tem base de vendas. Peça ao administrador para definir em Configuração → Usuários.</Aviso>
        </div>
      )}
      <FormAcao action={criarNegociacao} className="max-w-4xl">
        <CamposNegociacao ufsPermitidas={ufsPermitidas} />
        <div className="mt-6 flex justify-end">
          <BotaoEnviar className="botao-destaque px-6 py-2.5" pendente="Salvando…">
            Salvar e cotar →
          </BotaoEnviar>
        </div>
      </FormAcao>
    </Pagina>
  );
}
