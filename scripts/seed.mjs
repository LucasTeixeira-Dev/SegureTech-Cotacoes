// Carrega o dados.json no Supabase e cria os usuários de teste.
// Uso:  npm run seed
// Lê do .env.local (nunca commitado):
//   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   SEED_ADMIN_EMAIL, SEED_ADMIN_SENHA, SEED_VENDEDOR_EMAIL, SEED_VENDEDOR_SENHA
// Pode rodar mais de uma vez: só insere o que falta (não sobrescreve edições da Configuração).

import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// .env.local simples, sem dependência extra
const envPath = path.join(raiz, ".env.local");
if (existsSync(envPath)) {
  for (const linha of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=(.*)$/);
    // corta espaços nas pontas (um espaço sobrando viraria parte da senha) e depois as aspas
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !chave) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local");
  process.exit(1);
}
const sb = createClient(url, chave, { auth: { persistSession: false } });
const dados = JSON.parse(readFileSync(path.join(raiz, "data/dados.json"), "utf8"));

async function inserir(tabela, linhas, conflito) {
  for (let i = 0; i < linhas.length; i += 500) {
    const lote = linhas.slice(i, i + 500);
    const { error } = await sb.from(tabela).upsert(lote, { onConflict: conflito, ignoreDuplicates: true });
    if (error) throw new Error(`${tabela}: ${error.message}`);
  }
  console.log(`✓ ${tabela}: ${linhas.length}`);
}

async function carregarConfiguracao() {
  // a região (IBGE) das 5 regionais do dados.json é o próprio id
  await inserir("regionais", dados.regionais.map(({ id, nome, ufs }) => ({ id, nome, ufs, regiao: id })), "id");
  await inserir(
    "bases",
    dados.bases.map(({ id, nome, publico, regionais }) => ({ id, nome, publico: publico ? [publico] : ["externo"], regionais })),
    "id",
  );
  await inserir(
    "categorias",
    dados.categorias.map(({ id, nome, tipo_veiculo, desempate }) => ({ id, nome, tipo_veiculo, desempate })),
    "id",
  );
  await inserir(
    "servicos",
    dados.servicos.map(({ id, nome, tipo, descricao }) => ({ id, nome, tipo, descricao: descricao ?? null })),
    "id",
  );
  await inserir(
    "adicionais",
    dados.adicionais.map(({ id, nome, preco_centavos, conflita_com }) => ({ id, nome, preco_centavos, conflita_com })),
    "id",
  );
  await inserir(
    "planos",
    dados.planos.map(({ id, nome, descricao, tipo_veiculo, ordem, regionais }) => ({
      id, nome, descricao, tipo_veiculo, ordem, regionais,
    })),
    "id",
  );
  await inserir(
    "plano_composicao",
    dados.planos.flatMap((p) =>
      Object.entries(p.composicao).map(([regional_id, c]) => ({
        plano_id: p.id, regional_id, servicos: c.servicos, adicionais: c.adicionais,
      })),
    ),
    "plano_id,regional_id",
  );
  await inserir(
    "tabelas",
    dados.tabelas.map((t) => ({
      id: t.id,
      regional_id: t.regional,
      nome: t.nome,
      vigente_de: t.vigente_de,
      vigente_ate: t.vigente_ate,
      adesao_padrao_centavos: t.adesao_padrao_centavos,
      lista_de_veiculos: t.lista_de_veiculos,
    })),
    "id",
  );

  // faixas não têm chave natural: só carrega as tabelas que ainda não têm nenhuma
  const { data: existentes, error } = await sb.from("faixas").select("tabela_id");
  if (error) throw error;
  const comFaixa = new Set(existentes.map((f) => f.tabela_id));
  const faixas = dados.tabelas
    .filter((t) => !comFaixa.has(t.id))
    .flatMap((t) =>
      t.faixas.map((f) => ({
        tabela_id: t.id,
        categoria_id: f.categoria,
        fipe_de_centavos: f.fipe_de_centavos,
        fipe_ate_centavos: f.fipe_ate_centavos,
        adesao_centavos: f.adesao_centavos,
        participacao_tipo: f.participacao.tipo,
        participacao_valor: f.participacao.tipo === "fixa" ? f.participacao.centavos : f.participacao.bps,
        cobra_rastreador: f.cobra_rastreador,
        mensalidades: f.mensalidades,
      })),
    );
  if (faixas.length) {
    const { error: e } = await sb.from("faixas").insert(faixas);
    if (e) throw new Error(`faixas: ${e.message}`);
  }
  console.log(`✓ faixas: ${faixas.length} novas`);

  await inserir(
    "listas_veiculos",
    Object.entries(dados.listas_de_veiculos).flatMap(([lista_id, cats]) =>
      Object.entries(cats).flatMap(([categoria_id, marcas]) =>
        marcas.map((m) => ({
          lista_id, categoria_id, marca: m.marca, ano_minimo: m.ano_minimo, familias: m.familias, versoes: m.versoes,
        })),
      ),
    ),
    "lista_id,categoria_id,marca",
  );
}

async function criarUsuario({ email, senha, nome, papel, base_id, whatsapp }) {
  if (!email || !senha) {
    console.log(`– pulando usuário ${papel} (defina SEED_${papel.toUpperCase()}_EMAIL/SENHA)`);
    return;
  }
  let id;
  let acao = "criado";
  const { data, error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error) {
    // já existe: reaplica a senha do .env.local, que é a referência dos acessos de teste
    const { data: lista } = await sb.auth.admin.listUsers({ perPage: 1000 });
    id = lista?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
    if (!id) throw new Error(`usuário ${email}: ${error.message}`);
    const { error: e2 } = await sb.auth.admin.updateUserById(id, { password: senha, email_confirm: true });
    if (e2) throw new Error(`senha de ${email}: ${e2.message}`);
    acao = "atualizado (senha reaplicada)";
  } else {
    id = data.user.id;
  }
  const { error: e } = await sb.from("perfis").upsert({ id, nome, papel, base_id, whatsapp }, { onConflict: "id" });
  if (e) throw new Error(`perfil ${email}: ${e.message}`);
  console.log(`✓ usuário ${papel} ${acao}: ${email}`);
}

await carregarConfiguracao();
await criarUsuario({
  email: process.env.SEED_ADMIN_EMAIL,
  senha: process.env.SEED_ADMIN_SENHA,
  nome: "Administrador SegureTech",
  papel: "admin",
  base_id: "ligados-internos",
  whatsapp: process.env.SEED_ADMIN_WHATSAPP || null,
});
await criarUsuario({
  email: process.env.SEED_VENDEDOR_EMAIL,
  senha: process.env.SEED_VENDEDOR_SENHA,
  nome: "Vendedor SegureTech",
  papel: "vendedor",
  base_id: "ligados-internos",
  whatsapp: process.env.SEED_VENDEDOR_WHATSAPP || null,
});
console.log("Pronto.");
