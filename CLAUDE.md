@AGENTS.md

# SegureTech Cotações — contexto do projeto

Teste prático (Full Stack Jr, Pancore / Liga Proteção Veicular). Entrega: **qui 17/12/2026 às 19h**.
Regras completas: `playbook.md` (raiz do teste) · dados reais: `data/dados.json`.
Marca da seguradora: **SegureTech** (nome e identidade nossos — é diferencial na avaliação).

## Stack
Next.js (App Router, `src/`), TypeScript, Tailwind, Supabase (`@supabase/ssr`), Vitest. Deploy na Vercel.
Todo texto da interface em **português do Brasil**.

## Regras de ouro (o que reprova)
- Os 10 casos de conferência batem ao centavo — `npm test` precisa ficar verde sempre.
- Nada de protótipo: todo botão tem ação, nenhum valor de preço escrito no código.
- Login obrigatório; Configuração só para `admin`. Nenhuma chave secreta no código.
- A service role key só existe no `.env.local` para o `npm run seed`. **Nunca** usar no app nem na Vercel.
- Commits com o Claude como coautor.

## O que já está pronto (tudo funcionando, build ok)
- `src/lib/motor/` — motor puro (R1–R26) + 48 testes (`npm test`).
- `src/lib/config-motor.ts` — carrega as tabelas do banco para o motor (só a lista de veículos necessária).
- Login (`/login`), proxy de sessão (`src/proxy.ts`), `/sair` (encerra sessão de perfil inativo).
- Início (resumo do dia), Funil (kanban com avanço rápido), Nova negociação (FIPE + manual),
  Negociação (cotações, WhatsApp, etapa, histórico, edição), Cotador (simulação ao vivo no servidor),
  Cotações (histórico com filtros), Proposta pública `/p/[token]`.
- Configuração (admin): tabelas e faixas (com nova versão/reajuste), planos e composição por regional,
  serviços, adicionais (conflitos simétricos), regionais, bases, usuários (via RPC). Sem tela de conferência: os casos ficam no `npm test`.
- Migrations 0001–0012 aplicadas no Supabase `cqzftfkqsrryzjztpnqi`.

## Decisões
Veja o README (seção Decisões). Pontos-chave: centavos inteiros; servidor recalcula tudo; cotação imutável
(trigger); link público por token + RPC `proposta_publica`; RLS em todas as tabelas; GRANTs explícitos
(projetos novos do Supabase não concedem DML automático); Tailwind 4 usa `@utility` para classes próprias.

## Pendências para a entrega
1. Deploy na Vercel (só as duas variáveis NEXT_PUBLIC_*).
2. Testar o checklist do manual numa aba anônima e no celular.
3. Manual de como cotar com prints das telas (`docs/manual-como-cotar.pdf`).
