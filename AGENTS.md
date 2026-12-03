# Arquitetura do frontend

Este app é uma **SPA em Vite + React 19 + react-router v7** (HashRouter) — **não é mais Next.js**.
Foi migrado de Next.js: não há SSR, server components, server actions nem roteamento por arquivos.

- Dados vêm do backend NestJS via REST (`src/lib/*-api.ts` → `src/lib/api.ts`, JWT no localStorage).
- Roteamento: rotas declaradas em `src/main.tsx`; páginas em `src/app/**/page.tsx`.
- Compat da migração: `src/lib/navigation.ts` (hooks estilo `next/navigation`) e
  `src/components/link.tsx` (`Link` com `href`). Use-os no lugar de `next/*`.
- Tailwind v4 via `@tailwindcss/vite`. Fontes via `@fontsource-variable/*`.
- Desktop (Electron): `electron/main.js` carrega o build estático (`dist/`) via `file://`.

**Runtime do frontend: Bun.** O Vite (dev e build) roda no **Bun** — `bun run dev` /
`bun run build` — que é ~18% mais rápido no build (benchmark em Windows; 1º build frio
é lento porque o Bun cacheia as deps do Vite). O **backend continua no Node** (NestJS +
Prisma não roda bem no Bun) e a **instalação continua no `npm`** (`bun install` foi mais
lento no Windows por causa do postinstall do Prisma). Ou seja: `npm install` para deps,
`bun run` para rodar o Vite, `node` para o backend. Os scripts em `package.json` não mudam
— o que decide o runtime é invocar com `bun run` (frontend) vs `node`/`npm` (backend/CI).

Não reintroduza dependências do Next (`next`, `eslint-config-next`) nem Prisma/auth
de servidor — essa lógica vive no `backend/` (NestJS).

---

# Vault, PARA e Zettelkasten

- Ao criar ou revisar flashcards e notas, use blocos Markdown cercados por três crases em linhas próprias para código com várias linhas. Após as crases de abertura, indique a linguagem, por exemplo `python`, `javascript`, `typescript` ou `sql`. Preserve os recuos e as quebras de linha do código original. Use crases simples para identificadores e trechos curtos no meio do texto. Ao encontrar código em texto simples no conteúdo que estiver editando, formate o trecho sem alterar seu comportamento. Se a linguagem for incerta, deixe o bloco sem rótulo.

- Ao criar ou revisar flashcards e notas, escreva fórmulas em LaTeX no Markdown. Use `$...$` no texto (por exemplo, `$f(x)=a^x$, com $a>0$ e $a\ne 1$`) e delimitadores `$$` em linhas próprias para equações em bloco. Ao encontrar uma fórmula em texto simples no conteúdo que estiver editando, converta apenas o trecho matemático e preserve o significado, as condições e o texto ao redor. Mantenha fórmulas já válidas e escape cifrões literais com `\$`.

- O vault é uma interface de acesso para agentes externos. Garanta que a descoberta, a leitura e a citação do acervo funcionem diretamente na pasta compartilhada, independentemente do Electron, do backend e do chat interno.
- Grafos novos e grafos baixados pela primeira vez usam um único PARA na raiz do vault. Use `Projects/`, `Areas/`, `Resources/` e `Archives/` compartilhados. Guarde os novos metadados em `.neuralabs/graphs/<id>/` e os novos registros de estudo em `.neuralabs/study/`. Preserve a leitura das pastas `<slug>--<id>/` e dos registros existentes durante a transição.
- Cada entidade tem um único Markdown canônico por ID estável, incluindo notas, conceitos, flashcards, baralhos, questões e provas. Preserve o nome `<id>.md` ao alterar o título. Use `[[id|Título]]` para links navegáveis no Obsidian.
- Preserve os papéis Zettelkasten `PASSAGEIRA`, `LITERATURA`, `PERMANENTE` e `ESTRUTURA`, independentes do subtipo de conteúdo. Uma nota permanente desenvolve uma ideia e pode vincular ideias relacionadas e fontes.
- O índice em `Projects/` lista os membros do grafo. Preserve o texto escrito pelo usuário ao atualizar o trecho gerenciado pelo app. O conteúdo canônico é compartilhado. Pertencimento e relações da vista ficam nos metadados do grafo. Desvincular um item preserva o arquivo canônico e seus outros vínculos.
- Mantenha o formato legado legível. Uma migração deve preservar os arquivos originais e apresentar divergências entre cópias para resolução antes de unificá-las. Ao mudar o formato, atualize também `docs/graph.md` e o guia local gerado por `src/lib/vault-guide.ts`.

---

# Regras de engenharia (obrigatórias)

Valem para humanos E agentes. Violá-las = PR rejeitado. Onde há ferramenta, o CI
enforça o **gate estrito** em dois escopos: `backend/src/modules/**` (NestJS) e
`src/modules/**` (frontend Vite/React). Fora desses escopos é report-only/revisão.

> **Backend e frontend compartilham o MESMO espírito, mas com gates diferentes** —
> o frontend tem variações pela natureza do React (JSX verboso, sem DI container).
> As seções abaixo descrevem a regra geral; as duas tabelas **Enforce automático**
> no fim (uma por stack) são a fonte da verdade sobre o que cada gate cobra.

## Code style
- Funções: **4–20 linhas**. Maior que isso, divida.
  - **Exceção frontend:** componentes React (`.tsx`) NÃO têm cap por função (JSX é
    verboso). O god-component é contido por `max-lines` (arquivo) + `complexity`.
    A lógica em `.ts` (domain/application/infra/hooks) segue o cap de 20 linhas.
- Arquivos: **< 500 linhas**. Divida por responsabilidade.
- Uma coisa por função; **uma responsabilidade por módulo (SRP)**.
- Nomes específicos e únicos. Evite `data`, `handler`, `Manager`, `service` genérico.
  Prefira nomes que retornem **< 5 hits no grep**. Use a linguagem ubíqua do domínio.
- Tipos **explícitos**. Sem `any`, sem função sem tipo de retorno/fronteira.
- **Sem duplicação** — extraia lógica compartilhada para função/módulo.
- **Early return** em vez de ifs aninhados. **Máx. 2 níveis de indentação.**
- Mensagens de exceção incluem **o valor ofensor e o formato esperado**.
  Ex.: `` throw new Error(`invalid grade: "${g}". Expected: again|hard|good|easy`) ``.

## Idioma
- **Código-fonte em inglês.** Identificadores (variáveis, funções, classes, tipos),
  nomes de arquivos, comentários e mensagens de erro internas/de log. Inclui os
  **testes** — descrições de `describe`/`it` também em inglês.
- **Português APENAS no que o usuário final vê:** textos de UI, e mensagens/campos
  de resposta da API destinados a ser exibidos ao usuário.
- Mensagens de exceção de domínio/internas são **inglês** (não chegam ao usuário
  cru — a camada de interface as traduz para a resposta voltada ao usuário).
- Vale para **código novo**. Nomes em português pré-existentes (ex.: schema Prisma,
  `aprendizadoFlashcard`, `sessaoEstudo`) são legado — não renomeie em massa; ao
  tocar um módulo, migre de forma incremental quando seguro.

## Comentários
- **Preserve** os comentários existentes no refactor — carregam intenção/proveniência.
- Escreva o **PORQUÊ**, não o O QUÊ. Nada de `// incrementa contador` sobre `i++`.
- Funções/use-cases públicos: docstring com **intenção + um exemplo de uso**.
- Referencie **issue/commit SHA** quando a linha existe por um bug ou restrição específica.

## Tests
- Comando único por suíte:
  - backend unidade — `npm test` (em `backend/`)
  - backend integração — `npm run test:integration`
  - backend mutação — `npm run test:mutation`
  - frontend — `npm test` (na raiz)
- **Toda função nova tem teste. Todo bug-fix tem teste de regressão.**
- I/O externo (DB, API, filesystem) é mockado por **classes fake nomeadas** que
  implementam os *ports* (ex.: `FakeFlashcardRepository`), nunca stub inline.
- Testes **F.I.R.S.T**: rápidos, independentes, repetíveis, auto-validáveis, no tempo certo.
- **Convenção de arquivos (frontend):** `*.spec.ts` → lógica pura (vitest `node`);
  `*.test.tsx` → componentes/hooks React (vitest `jsdom` + `@testing-library/react`
  + `jest-dom`, setup em `test/setup-dom.ts`). No backend é tudo `*.spec.ts` (`node`).

## Dependencies
- Injete dependências por **construtor/parâmetro** (NestJS DI), nunca por global/import direto.
- Envolva libs de terceiros (**Prisma, OpenAI**) atrás de uma **interface fina (port)**
  deste projeto — só o adapter conhece a lib (Anti-Corruption Layer).
- **Frontend:** não há DI container. Injete por **parâmetro/factory/props** (ex.: um
  use-case recebe o *port* por argumento). A borda HTTP (`src/lib/*-api.ts`) é o
  adapter — só a camada `infra/` de cada módulo a importa; `presentation/` chama
  use-cases, nunca `@/lib/*-api` direto.

## Structure
- Siga a convenção do framework: **NestJS** no backend, **Vite/React** no frontend.
- Módulos pequenos e focados, não "god files".
- Caminhos previsíveis, por bounded context / feature em `src/modules/<nome>/`:
  - **Backend:** `domain/ application/ infrastructure/ interface/`.
  - **Frontend:** `domain/ application/ infra/ presentation/` (nomes diferentes:
    `infra` no lugar de `infrastructure`; `presentation` — components/hooks/controllers —
    no lugar de `interface`).

## Formatting
- **Backend:** use o formatter padrão — **Prettier** (`npm run format`, aspas simples).
  Não discuta estilo além disso.
- **Frontend:** ainda **sem Prettier** (só eslint; estilo atual usa aspas duplas). Não
  reformate em massa; siga o estilo do arquivo ao redor. (Adotar Prettier no frontend
  é um passo futuro, fora do escopo do refactor atual.)

## Logging
- **JSON estruturado** para debug/observabilidade (NestJS `Logger`).
- Texto plano só para saída de CLI voltada ao usuário.

## TDD
- Regra de domínio/use-case nova **começa por um teste que falha** (Red→Green→Refactor).
- PR sem teste correspondente é rejeitado.

## Enforce automático — backend (escopo `backend/src/modules/**`, em `backend/`)
| Regra | Gate |
|---|---|
| Funções ≤20 linhas, ≤2 indentação, complexidade | `lint:strict` (`max-lines-per-function`, `max-depth`, `complexity`) |
| Arquivos <500 linhas | `lint:strict` (`max-lines`) |
| Sem `any` / tipos explícitos | `lint:strict` (`no-explicit-any`, `explicit-*-types`) |
| Nomes | `lint:strict` (`naming-convention`) + revisão |
| Fronteiras hexagonais / DI por ports | `arch:check` (dependency-cruiser) |
| Formatação | `format:check` (Prettier) |
| Qualidade de teste | `test:mutation` (Stryker, break 70) |

## Enforce automático — frontend (escopo `src/modules/**`, na raiz)
Mesmo espírito, adaptado ao React. Gates atuais: `npm run lint:strict`, `npm run arch:check`.

| Regra | Gate | Diferença vs backend |
|---|---|---|
| Funções ≤20 linhas | `lint:strict` (só `.ts`) | **`.tsx` (componentes) isentos** do cap por função (JSX); contidos por `max-lines` + `complexity` |
| Arquivos <500 linhas | `lint:strict` (`max-lines`) | igual (vale p/ `.ts` e `.tsx`) |
| Sem `any` / tipos | `lint:strict` (`no-explicit-any`) | `explicit-*-types` só em `.ts` (em `.tsx` infere `JSX.Element`) |
| Nomes | `lint:strict` (`naming-convention`) | igual |
| Fronteiras hexagonais | `arch:check` (dependency-cruiser) | camadas `domain/application/infra/presentation`; **`@/lib/*-api` só via `infra/`**. Regras de pureza de domain e ACL de api **endurecem na Fase 1a** (hoje só: sem ciclos, domain sem outras camadas, sem cruzar domínio de outro módulo) |
| Formatação | — | **sem Prettier ainda** |
| Qualidade de teste | — | **sem `test:mutation` ainda** |

- **Ratchet:** `STRICT_DEBT` em `eslint.config.mjs` lista os arquivos legados de
  `src/modules` (graph/vr, extraídos numa passada anterior) isentos do gate estrito;
  cada arquivo sai da lista ao ser refatorado ao padrão. **Arquivo novo já nasce estrito.**

<!-- ai-memory:start -->
## Long-term memory (ai-memory)

This project uses [ai-memory](https://github.com/akitaonrails/ai-memory)
for cross-session continuity.

**Default to the current project — always.** Every ai-memory tool
auto-scopes to the project resolved from your session's working
directory. **Do NOT pass `project`, `workspace`, or `cwd` arguments unless the user
explicitly references a *different* project by name** (e.g. "what did we
decide in the `other-app` project?"). Phrases like "this project",
"here", "we", "our work", "where did we leave off" all mean the *current*
project — call the tool with no scoping args. If the user asks about a
handoff and the SessionStart auto-fetched block is already in your
context, just answer from it; do not re-call the tool to "find it again"
in another project.

**Lifecycle hooks already capture every prompt + tool call
automatically.** You never need to manually write routine notes; the
SessionStart hook auto-fetches pending handoffs, and on session end
ai-memory writes a session-summary page and a handoff.
LLM consolidation (compiling observations into topical wiki pages) runs
on PreCompact, on demand via `memory_consolidate`, and at session end
only when the server sets `AI_MEMORY_CONSOLIDATE_ON_SESSION_END`. Only
write a durable wiki page when the user explicitly asks to remember or
annotate something permanently.

### When to reach for each tool

The user can express any of the intents below in plain English —
match the intent to the tool. They do not need to name the tool.

| User says / situation | Tool |
|---|---|
| "have we discussed X?" / "search memory for Y" / before proposing architecture | `memory_query` (current project; `scopes` for named siblings; `global=true` to search every project) |
| "what's been going on" / "show recent activity" (light) | `memory_recent` |
| "is ai-memory healthy?" / "how big is the wiki?" | `memory_status` |
| "give me the stats" / structured snapshot for the agent to consume | `memory_briefing` (read-only; never creates handoffs) |
| "catch me up" / "I've been away" / "what's important right now?" / open-ended exploration | `memory_explore` |
| "where did we leave off?" — and you see a `📥 ai-memory: pending handoff` block in your context | already done — answer from that block; do NOT re-call `memory_handoff_accept` |
| "where did we leave off?" — and no such block is visible | `memory_handoff_accept` (rare; the SessionStart hook usually got there first; pass `workspace` + `project` together only for a named sibling workspace/project) |
| "save context for the next session" / wrapping up / ending this session | `memory_handoff_begin` (session-end only; do **not** use for status/briefing; single-use handoff; terse summary; put detail in `open_questions` + `next_steps` bullets; pass `workspace` + `project` together only for a named sibling workspace/project) |
| "discard that handoff" / "I created a handoff by mistake" | `memory_handoff_cancel` (requires exact `handoff_id` from `memory_handoff_begin`; marks it expired before the next session sees it) |
| "consolidate this session" / "compile what we learned" (also runs on PreCompact; at session end only if `AI_MEMORY_CONSOLIDATE_ON_SESSION_END` is set) | `memory_consolidate` |
| "what did we learn from this session?" / "what memory should we add?" / explicit wrap-up learning review | `memory_auto_improve` (manual learning review for a completed session; omit `session_id` for latest completed session; the server also schedules background review for newly completed sessions in every project when configured) |
| "remember this permanently" / "save a note" / "add an annotation" / durable project knowledge | `memory_write_page` (write a wiki page; do **not** use handoff for permanent notes; put the title as a `# H1` on the first line of `body` and omit the `title` arg — ai-memory derives it from the H1) |
| "read the page about X" / "show me the full content of Y" / "open the page on Z" | `memory_read_page` (full body; pass a query to search or `path` for a direct lookup; pass `workspace` + `project` together only for a named sibling workspace/project) |
| "delete the page X" / "remove that note" | `memory_delete_page` (by exact `path`; idempotent; pass `workspace` + `project` together only for a named sibling workspace/project) |
| "audit the wiki" / "find contradictions" / "what rules should we add?" | `memory_lint` |
| "prune old pages" / "memory cleanup" | `memory_forget_sweep` |

`memory_explore` is the right default for the "I want to know what's
going on" use case — it returns a prose digest whose verbosity
scales automatically to how long it's been since the last activity
(< 1 h → one line; > 30 days → full catchup).

### When the current project comes up empty — broaden the search

`memory_query` searches only the **current** project by default. If a
search comes back empty or thin, the knowledge may live in a **sibling
project** — shared `infra`, `ops`, or a related app. Don't conclude
"we never recorded it" after a single project misses; broaden instead:

- **Know which projects to check?** Re-run with explicit `scopes`, e.g.
  `scopes: [{ "workspace": "default", "project": "infra" }]`.
- **Don't know where it lives?** Pass `global=true` to search every
  project in every workspace at once. Each hit is annotated with its
  workspace + project so you can tell where it came from. `global=true`
  cannot be combined with `scopes`/`project`/`workspace`.

`memory_query` returns **snippets, not full page bodies** — an empty or
short snippet does **not** mean the page is empty (a large page can
match outside the snippet window). To read the whole page, use
`memory_read_page` (by `path`, or pass a `query` to fetch the top hit's
full body; add `workspace` + `project` together only when the user names
a sibling workspace/project).

### Use Retrieved Memory As Operating Guidance

When `memory_query` or `memory_recent` returns `_rules/`, `gotchas/`,
`procedures/`, or `decisions/` pages that match the current task, treat
them as actionable context, not trivia:

- Read full pages with `memory_read_page` when the snippet looks relevant.
- Apply `_rules/` as constraints.
- Check `gotchas/` as preflight warnings before editing the same subsystem.
- Follow `procedures/` as checklists for releases, PR reviews, deploys,
  migrations, and other repeatable workflows.
- Use `decisions/` as prior architecture unless the user explicitly asks
  to revisit them.

Before non-trivial coding, debugging, deployment, release, auth, scope,
migration, PR-review, or data-preservation work, search memory for the
subsystem and task type first. If the first query is thin, broaden or
query specific error/subsystem terms before designing a fix.

### Learning Review

The server schedules background auto-improvement for newly completed sessions in
every project when an LLM provider is configured. `memory_auto_improve` is the manual version:
use it when the user asks what durable lessons this session suggests, or at
explicit wrap-up when reviewing proposed memory would be useful. Scheduled and
manual runs apply or stage validated edits through the auto-improvement approval
path. Admins can turn off scheduling with `[auto_improve.scheduler] enabled =
false`, or opt into manual proposal approval with `[auto_improve]
require_approval = true`, in which case scheduled and manual proposals stay in
pending-writes until approved.

### When you write a project rule, write it here

If you're about to write a durable project rule ("always X", "never
Y", "all PRs must …"), write it in the project's canonical agent
instruction file. Many projects use CLAUDE.md for Claude Code and
AGENTS.md for Codex / OpenCode / Cursor / Gemini CLI, but if the
project says one file is canonical, use that file. ai-memory's lint
pass surfaces the same hint automatically when a `kind: rule` page
lands in `_rules/`.

### Refreshing this snippet

This block is maintained by ai-memory. Two ways to refresh it with
the latest binary's recommended copy:

- **From the agent** (no terminal needed): ask "refresh the ai-memory
  routing in this project" — the agent calls
  `memory_install_self_routing`, picks the right filename for itself
  (Claude Code → `CLAUDE.md`; Codex / OpenCode / Cursor / Gemini →
  `AGENTS.md`), and uses its Write / Edit tool to land the block.
- **From the CLI**: `ai-memory install-instructions` (defaults to
  `CLAUDE.md`; pass `--target AGENTS.md` for non-Claude agents or
  projects that use `AGENTS.md` as the canonical instruction file).

Both are idempotent: re-runs replace the block bracketed by
`<!-- ai-memory:start -->` / `<!-- ai-memory:end -->` markers
without disturbing the rest of the file.
<!-- ai-memory:end -->
