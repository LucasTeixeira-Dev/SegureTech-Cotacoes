# SegureTech Cotações

Sistema de cotação de proteção veicular. O vendedor cadastra o cliente e o veículo, vê os planos com o
preço da tabela vigente, ajusta (plano, adicionais, cupom, adesão), gera a cotação e manda uma proposta
pública pelo WhatsApp. A negociação anda num funil até a venda ou a perda.

Teste prático — Desenvolvedor(a) Full Stack Júnior (Pancore). Construído com o Claude (commits com o
Claude como coautor).

| | |
|---|---|
| **App publicado** | https://segure-tech-cotacoes-4265.vercel.app |
| **Manual de como cotar** | [docs/manual-como-cotar.pdf](docs/manual-como-cotar.pdf) |
| **Acessos de teste** | um admin e um vendedor, enviados na página de entrega do teste |

## Stack

- **Next.js 16** (App Router, Server Actions) + **TypeScript** + **Tailwind CSS 4**
- **Supabase** (Postgres, Auth e RLS)
- **Vitest** para o motor de cálculo (48 testes)

## Como rodar

Requer Node 20 ou mais novo e um projeto no Supabase.

```bash
npm install
cp .env.example .env.local   # preencha as variáveis (veja abaixo)
```

1. **Banco:** rode os arquivos de `supabase/migrations/` em ordem (0001 a 0013) no SQL Editor do
   Supabase, ou com `supabase db push`.
2. **Dados:** `npm run seed` carrega o `data/dados.json` (regionais, bases, serviços, adicionais, planos,
   tabelas, faixas e listas de veículos) e cria os usuários de teste. Pode rodar de novo sem duplicar nada;
   ele também reaplica as senhas do `.env.local`.
3. **App:** `npm run dev` e abra http://localhost:3000.
4. **Testes:** `npm test` roda os 10 casos de conferência e as regras de borda do motor.

### Variáveis de ambiente

| Variável | Onde | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | app e Vercel | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | app e Vercel | chave pública (quem protege os dados é o RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **só** no `.env.local`, para o seed | nunca vai para o app nem para a Vercel |
| `SEED_*` | só no `.env.local` | e-mail, senha e WhatsApp dos usuários de teste |

### Deploy (Vercel)

Importe o repositório na Vercel e cadastre só as duas variáveis `NEXT_PUBLIC_*`. Nenhuma chave secreta
vai para o servidor: o app só fala com o banco como o usuário logado.

## Como está organizado

```
src/lib/motor/          motor de cálculo puro (regras R1–R26), sem banco — testado com Vitest
src/lib/config-motor.ts carrega as tabelas do banco no formato do motor
src/app/(app)/          telas logadas: Início, Funil, Nova negociação, Cotador, Cotações, Configuração
src/app/p/[token]/      proposta pública (sem login)
src/proxy.ts            sessão do Supabase e bloqueio de rotas sem login
supabase/migrations/    schema, RLS, grants, funções e travas
scripts/seed.mjs        carga do dados.json + usuários de teste
docs/                   manual de como cotar
```

## Fluxo de quem vende

1. **Nova negociação** — cliente (nome, celular, e-mail) e veículo. A busca FIPE preenche marca, modelo,
   ano, valor e código; se a API recusar (limite de uso), tudo pode ser digitado à mão.
2. **Cotador** — os planos disponíveis lado a lado, com mensalidade, serviços, adicionais, adesão e
   participação. Cupom (5/10/15%), adicionais e adesão combinada recalculam na hora, sempre no servidor.
3. **Gerar cotação** — ganha número sequencial e vira um retrato que não muda mais.
4. **Proposta** — link público com a marca, pronto para o WhatsApp (mensagem já escrita), abre bem no
   celular e pode ser salva em PDF.
5. **Funil** — Novo lead → Cotação → Em negociação → Venda | Perdida (com motivo). Gerar a primeira
   cotação já move a negociação para "Cotação".

Veículo **fora da tabela** (acima do teto, sem cobertura, ano não coberto, sem faixa) também é registrado,
sem planos e com o motivo, para o time saber por que não houve proposta.

## Decisões

- **Motor separado do banco.** `calcularCotacao(entrada, config)` é uma função pura; o app só monta a
  `config` a partir das tabelas. Os mesmos testes valem para o arquivo e para o banco (`npm test` roda os
  10 casos e as regras de borda, lendo a config nos dois formatos).
- **Dinheiro em centavos inteiros** do banco à tela; meio centavo arredonda para cima só onde há divisão
  (participação percentual e cupom).
- **O servidor recalcula tudo.** O navegador manda só os ajustes (plano, adicionais, cupom, adesões); o
  valor gravado nunca vem do cliente.
- **Cotação imutável**: um trigger no banco bloqueia update/delete. A cotação guarda a entrada, o
  resultado completo do motor e um retrato (cliente, veículo, vendedor, nomes da tabela/regional). A
  proposta lê só daí, então mudar a tabela depois não altera propostas enviadas.
- **Link público por token aleatório** (não pelo número), servido por uma função `proposta_publica` no
  banco: quem não está logado não lê nenhuma tabela.
- **Segurança em duas camadas**: o app esconde a Configuração de quem não é admin, e o RLS garante o mesmo
  no banco (vendedor lê a configuração, mas só admin altera; cada vendedor vê só as próprias negociações).
- **Usuários criados pela tela** via função `admin_criar_usuario` (só roda para admin), sem colocar a
  service role no app. Usuário inativo não entra.
- **Erros com código.** Quando o motor recusa uma cotação, o aviso mostra a mensagem e o código do
  playbook (`regional_fora_da_base`, `adicionais_conflitantes`, `acima_do_teto`…), para o vendedor e o
  suporte falarem a mesma língua.
- **Base × estado já no cadastro.** A negociação não salva num estado que a base do vendedor não atende;
  o select de estado marca esses estados como "fora da sua base". Assim o vendedor não descobre o problema
  só na hora de cotar.
- **Prévia quando há erro de ajuste.** Com adicionais conflitantes ou base fora da regional, o cotador
  continua mostrando os planos (para o vendedor corrigir) com o aviso e o código, mas o botão Gerar fica
  desabilitado.
- **Regionais por região.** Cada regional só oferece os estados da sua região do IBGE, e um estado só
  pode estar em uma regional (R1). Uma região pode ser dividida: a nova regional escolhe a região e os
  estados dela (o estado que estava em outra regional sai de lá, na mesma transação) e copia de outra regional a tabela vigente, as faixas, os planos e as bases que
  atendem, numa transação só. Ela já nasce cotando. Caso real: uma base que atende só Santa Catarina e
  outra só Paraná e RS, com o Sul dividido em duas regionais. Regional com tabela de preço ou base ligada não
  pode ser excluída (trigger no banco); o que os planos incluíam nela sai junto.
- **Público da base é uma lista** (interno, externo ou os dois), com pelo menos um.
- **Não se exclui o que está em uso.** Serviço ou adicional usado em algum plano não pode ser excluído: o
  app avisa onde ele é usado e um trigger no banco garante o mesmo.
- **Teto calculado** das faixas (maior "FIPE até" da categoria), não guardado: editar faixas não deixa
  teto desatualizado. A tela da tabela avisa sobre sobreposição e buracos entre faixas.
- **Nova versão de tabela** (reajuste) copia as faixas de uma tabela para uma nova vigência e encerra a
  anterior na véspera. É como a operação muda preço sem perder o histórico.
- **Placa única**: uma placa identifica um veículo, então só pode estar em uma negociação, em qualquer
  etapa. Cliente que volta depois de uma perda reabre a negociação existente (o histórico fica junto).
  O banco garante com um índice único, e o app avisa em qual negociação a placa já está, mesmo quando é
  de outro vendedor, sem mostrar os dados do cliente dele.
- **Data e base da cotação** são as do dia e do vendedor. Só o admin pode escolher outra data/base no
  cotador, para conferir casos como o P08 (tabela antiga do Sudeste).

## O que ficou de fora

- Recuperação de senha por e-mail (o admin redefine a senha em Configuração → Usuários).
- Tela de edição da lista de veículos (é importada, como o enunciado permite).
- Arrastar e soltar no funil: os cartões têm botões de avançar etapa, que funcionam melhor no celular.
- Regional com estados de regiões diferentes (ex.: SP e SC juntos): uma regional fica dentro de uma região
  do IBGE. Uma equipe que vende em várias regiões é uma base que atende várias regionais.
- A busca FIPE usa a API pública (parallelum), que devolve o valor do mês atual. Para os casos do teste,
  com valores de outra referência, o valor FIPE é digitado à mão.
