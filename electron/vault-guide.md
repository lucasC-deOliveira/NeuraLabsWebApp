# NeuraLabs — PARA compartilhado

## Consultar o acervo de fora do app

Abra a raiz do vault como espaço de trabalho. Os arquivos Markdown são suficientes para buscar, ler e citar o conteúdo sem abrir o NeuraLabs nem consultar o backend.

- Ao criar ou revisar flashcards e notas, use blocos Markdown cercados por três crases em linhas próprias para código com várias linhas. Após as crases de abertura, indique a linguagem, por exemplo `python`, `javascript`, `typescript` ou `sql`. Preserve os recuos e as quebras de linha do código original. Use crases simples para identificadores e trechos curtos no meio do texto. Ao encontrar código em texto simples no conteúdo que estiver editando, formate o trecho sem alterar seu comportamento. Se a linguagem for incerta, deixe o bloco sem rótulo.

- Ao criar ou revisar flashcards e notas, escreva fórmulas em LaTeX no Markdown. Use `$...$` no texto (por exemplo, `$f(x)=a^x$, com $a>0$ e $a\ne 1$`) e delimitadores `$$` em linhas próprias para equações em bloco. Ao encontrar uma fórmula em texto simples no conteúdo que estiver editando, converta apenas o trecho matemático e preserve o significado, as condições e o texto ao redor. Mantenha fórmulas já válidas e escape cifrões literais com `\$`.

1. Para um grafo específico, localize o índice pelo título em `Projects/neuralabs-graph-*.md`. Os wikilinks do índice indicam quais notas pertencem àquele grafo.
2. Para uma busca geral, procure por título e conteúdo nas quatro pastas PARA da raiz. Use o frontmatter `tipo` para filtrar a entidade e `tipoNota` para filtrar o papel Zettelkasten.
3. Siga os wikilinks para abrir os arquivos `<id>.md`. Em `[[id|Título]]`, use o ID para localizar o arquivo e o título para exibir a referência. Um mesmo ID pode aparecer em vários índices.
4. Ao responder ou reaproveitar conteúdo, cite os arquivos realmente consultados pelo caminho relativo ao vault ou por wikilink.

Use `.neuralabs-legacy/` como backup. Priorize os arquivos do PARA da raiz para evitar recuperar cópias antigas.

## Organizar e editar

- `Projects/` contém provas, baralhos e os índices dos grafos. `Areas/` contém áreas de estudo.
- `Resources/` reúne conceitos, notas, questões, flashcards e fontes. `Archives/` pode guardar material arquivado.
- Cada entidade tem um arquivo `<id>.md`. Mantenha o ID estável ao editar o título. Use `[[id|Título]]` para criar links.
- Em uma nota permanente, desenvolva uma ideia por arquivo e faça links para ideias relacionadas e suas fontes.
- Os papéis das notas são `PASSAGEIRA`, `LITERATURA`, `PERMANENTE` e `ESTRUTURA`.
- Edite os vínculos e as relações pelo grafo no NeuraLabs. O índice em `Projects/` lista seus membros.
- Para retirar um item de um grafo, desvincule-o no app para preservar o arquivo compartilhado.
- A pasta `.neuralabs/` guarda o estado interno do app. Para consultar o acervo, use os índices em `Projects/` e o Markdown do PARA.

## Bibliografia

- Os anexos de nós ficam em `Resources/Anexos/<id-do-nó>/`. Abra `Anexos.md` nessa pasta para ver as imagens e os vídeos e voltar ao Markdown canônico do nó. O mesmo ID mantém os anexos acessíveis nos grafos que compartilham o nó.

- Guarde livros, artigos e outros documentos bibliográficos em `Resources/Bibliografia/Arquivos/`. Mantenha provas, simulados e gabaritos em `Resources/provas/`.
- Para provas importadas pelo app, consulte `Resources/provas/<id-da-prova>/`. A pasta contém os documentos originais e o índice `.sources.json`, com as páginas do PDF localizadas por ID de questão.
- Crie uma ficha Markdown por obra em `Resources/Bibliografia/Fichas/`, com o título, os dados bibliográficos disponíveis e um link para o arquivo original.
- Nas notas de literatura, aponte para a ficha e indique a página, seção ou capítulo usado. Nas notas permanentes, aponte para as notas de literatura ou fichas que sustentam a ideia.
- Ao consultar uma referência, siga o percurso do índice do grafo até a nota, a ficha e o documento original. Reutilize a ficha e o arquivo existentes quando a obra servir a mais de um grafo.
