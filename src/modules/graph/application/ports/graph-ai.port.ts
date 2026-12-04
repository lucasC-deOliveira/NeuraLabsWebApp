// Port (application boundary) for the graph AI features over the HTTP edge.
// Only infra/ implements it (ACL over @/lib/ai-api). No React, no @/lib here.

export interface LearningStep {
  nodeId: string;
  nome: string;
  tipo: string;
  motivo: string;
  provaFreq?: number; // nº de questões que já testaram o conceito (prioridade)
}

// Melhorias que a IA pode aplicar a um flashcard/questão (o usuário escolhe quais).
export type ImproveFlashcardOperation = "format" | "markdown" | "content";

export interface QuestaoAlternativa {
  letra: string;
  texto: string;
}
export interface ImproveQuestaoInput {
  tipo: string;
  enunciado: string;
  alternativas: QuestaoAlternativa[];
  gabarito: string;
  explicacao: string;
  operations: ImproveFlashcardOperation[];
  resolutionOnly?: boolean;
}
export interface ImprovedQuestao {
  enunciado: string;
  alternativas: QuestaoAlternativa[];
  explicacao: string;
}

export interface NotaRelationSuggestion {
  nodeId: string;
  nodeTipo: "ASSUNTO" | "TOPICO" | "CONCEITO";
  nodeNome: string;
  relacao: string;
  motivo: string;
}

export interface AutoLinkSuggestion {
  sourceId: string;
  targetId: string;
  sourceNome: string;
  targetNome: string;
  relacao: string;
  motivo: string;
}

// Ponte: conceitos próximos em grafos DIFERENTES, ainda sem aresta entre eles.
// É uma AutoLinkSuggestion com a origem de cada ponta e a força da aproximação.
export interface BridgeSuggestion extends AutoLinkSuggestion {
  sourceGrafoNome: string;
  targetGrafoNome: string;
  similaridade: number;
}

export interface AppliedEdge {
  sourceId: string;
  targetId: string;
  relacao: string;
}

export interface DuplicateNode {
  id: string;
  nome: string;
  tipo: string;
}
export interface DuplicateGroup {
  nodes: DuplicateNode[];
  sugestao: string;
}

export interface CompletenessAssessment {
  assuntoId: string;
  assuntoNome: string;
  score: number;
  wellCovered: string[];
  shallow: string[];
  missing: string[];
}
export interface GapItem {
  nome: string;
  tipo: "missing" | "shallow";
  assuntoId: string;
  assuntoNome: string;
}
export interface GeneratedContentCount {
  topicos: number;
  conceitos: number;
  notas: number;
  flashcards: number;
}
export interface MissingPrereq {
  nome: string;
  tipo: string;
  motivo: string;
  shouldConnectTo: Array<{ id: string; nome: string }>;
}
export interface NodeInsight {
  categoria: string;
  titulo: string;
  descricao: string;
  tipoNo: string;
  relacao: string;
}
export interface NodeInsightsResult {
  nodeNome: string;
  nodeTipo: string;
  insights: NodeInsight[];
}
export interface InsightToAdd {
  tipoNo: string;
  relacao: string;
  titulo: string;
  descricao?: string;
}
export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}
export interface ChatReferencedNode {
  id: string;
  nome: string;
  tipo: string;
}
export interface GenerateGraphResult {
  assunto: string;
  topicos: number;
  conceitos: number;
  notas: number;
  flashcards: number;
  baralho: string | null;
}
export interface BaralhoItem {
  id: string;
  titulo: string;
  flashcardCount: number;
}
export interface PopulateFromBaralhoResult {
  assuntos: number;
  topicos: number;
  conceitos: number;
  baralhoNome: string;
}
export interface ClassifyFlashcardResult {
  conceitos: number;
  linked: number;
}
// Classificação do acervo em lotes (Fase 6): o plano de um lote é revisável
// (opt-out por conceito) antes de ser persistido pelo apply.
export interface ClassificationConcept {
  nome: string;
  topico: string;
  descricao: string;
  flashcardIds: string[];
}
export interface ClassificationPlan {
  assuntos: Array<{ nome: string; descricao: string }>;
  topicos: Array<{ nome: string; assunto: string; descricao: string }>;
  conceitos: ClassificationConcept[];
}
export interface DeckClassificationChunk {
  baralhoNome: string;
  totalCards: number;
  classifiedCards: number;
  chunkCards: Array<{ id: string; pergunta: string; resposta: string }>;
  plan: ClassificationPlan | null; // null = baralho todo classificado
}
export interface ApplyClassificationResult {
  assuntos: number;
  topicos: number;
  conceitos: number;
  linkedCards: number;
}
export interface EditalBuildResult {
  assuntos: number;
  topicos: number;
  conceitos: number;
  conceitoNodeIds: string[];
}
export interface RankedConceitoView {
  conceitoId: string;
  nome: string;
  importancia: number;
  provaFreq: number;
  editalPeso: number;
}
export interface TokenUsageView {
  prompt: number;
  completion: number;
  total: number;
  calls: number;
}

// Persisted, incremental study roadmap. Modes: 'ai' (LLM-ordered), and the
// deterministic 'prova' | 'edital' | 'prova_edital'.
export type RoadmapMode = "ai" | "prova" | "edital" | "prova_edital";
export interface RoadmapStep {
  nodeId: string;
  nome: string;
  tipo: string;
  motivo: string;
  provaFreq?: number;
}
export interface RoadmapBuildResult {
  itens: RoadmapStep[];
  dataGeracao: string; // ISO
  novos: number; // how many new nodes were slotted since the last generation
}

export interface GraphAiPort {
  generateLearningPath(grafoId: string): Promise<{ steps: LearningStep[] }>;
  suggestNotaRelations(grafoId: string, titulo: string, conteudo: string): Promise<NotaRelationSuggestion[]>;
  autoLinkGraph(grafoId: string): Promise<{ suggestions: AutoLinkSuggestion[] }>;
  applyAutoLink(grafoId: string, edges: AppliedEdge[]): Promise<{ added: number }>;
  suggestBridges(grafoId: string): Promise<{ suggestions: BridgeSuggestion[] }>;
  detectDuplicates(grafoId: string): Promise<{ groups: DuplicateGroup[] }>;
  detectDuplicatesBySimilarity(grafoId: string, threshold?: number): Promise<{ groups: DuplicateGroup[] }>;
  improveFlashcard(input: {
    pergunta: string;
    resposta: string;
    operations: ImproveFlashcardOperation[];
    correctionNote?: string;
  }): Promise<{ pergunta: string; resposta: string }>;
  improveQuestao(input: ImproveQuestaoInput): Promise<ImprovedQuestao>;
  improveNota(input: {
    titulo: string;
    conteudo: string;
    operations: ImproveFlashcardOperation[];
  }): Promise<{ titulo: string; conteudo: string }>;
  mergeDuplicates(grafoId: string, keepId: string, deleteIds: string[]): Promise<{ merged: number; edgesMoved: number }>;
  assessCompleteness(grafoId: string): Promise<{ assessments: CompletenessAssessment[] }>;
  fillKnowledgeGaps(grafoId: string, gaps: GapItem[]): Promise<GeneratedContentCount>;
  detectMissingPrerequisites(grafoId: string): Promise<{ prerequisites: MissingPrereq[] }>;
  addMissingPrerequisite(grafoId: string, nome: string, tipo: string, connectToIds: string[]): Promise<{ nodeId: string }>;
  generateNodeInsights(grafoId: string, nodeId: string, refresh?: boolean): Promise<NodeInsightsResult>;
  addInsightsToGraph(grafoId: string, sourceNodeId: string, insights: InsightToAdd[]): Promise<{ added: number }>;
  generateCommunitySummary(grafoId: string, nodeIds: string[]): Promise<{ titulo: string; resumo: string }>;
  chatWithGraph(
    grafoId: string,
    question: string,
    history: ChatHistoryItem[],
  ): Promise<{ answer: string; referencedNodes: ChatReferencedNode[] }>;
  suggestGapFill(
    grafoId: string,
    body: { labelsA: string[]; labelsB: string[]; bridgeA: string; bridgeB: string },
  ): Promise<{ insights: NodeInsight[] }>;
  // The plan is an opaque AI artifact produced by planGraphFromText and fed back into
  // buildGraphFromPlan — presentation never inspects it, so it stays `unknown` here.
  planGraphFromText(grafoId: string, rawText: string): Promise<{ plan: unknown }>;
  buildGraphFromPlan(
    grafoId: string,
    rawText: string,
    plan: unknown,
    saveBruto: boolean,
  ): Promise<GenerateGraphResult>;
  listBaralhosInGrafo(grafoId: string): Promise<BaralhoItem[]>;
  populateGraphFromBaralho(grafoId: string, baralhoId: string): Promise<PopulateFromBaralhoResult>;
  expandNode(grafoId: string, nodeId: string): Promise<{ topicos: number; conceitos: number; notas: number; flashcards: number }>;
  classifyFlashcard(grafoId: string, nodeId: string): Promise<ClassifyFlashcardResult>;
  planDeckClassificationChunk(grafoId: string, baralhoId: string, chunkSize?: number): Promise<DeckClassificationChunk>;
  applyDeckClassificationChunk(grafoId: string, baralhoId: string, plan: ClassificationPlan): Promise<ApplyClassificationResult>;
  // Edital-driven completion: upload the notice PDF → plan (mirrors its hierarchy,
  // reuses existing nodes) → build persists the missing ones.
  planGraphFromEdital(grafoId: string, edital: File): Promise<{ plan: unknown; programa: string }>;
  buildGraphFromEdital(grafoId: string, plan: unknown): Promise<EditalBuildResult>;
  rankGraphImportance(grafoId: string, provaWeight?: number): Promise<{ conceitos: RankedConceitoView[] }>;
  // Builds/persists the study roadmap for a mode, recomputing only the delta. provaId
  // and editalId scope the prova/edital modes to one of the graph's provas/editais
  // (persisted per scope), since a graph may have several.
  buildRoadmap(
    grafoId: string,
    modo: RoadmapMode,
    opts?: { regenerate?: boolean; provaId?: string; editalId?: string },
  ): Promise<RoadmapBuildResult>;
  // Total de tokens de IA gastos na sessão (todas as features).
  getTokenUsage(): Promise<TokenUsageView>;
}
