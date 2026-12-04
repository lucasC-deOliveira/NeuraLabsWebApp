import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2Icon, PlusIcon, NetworkIcon } from "lucide-react";
import type { AvailableItem } from "@/modules/graph/application/ports/graph-data.port";
import type { ParsedQuestao } from "@/modules/graph/application/ports/graph-prova.port";
import type { ConceitoPickerEntry } from "@/modules/graph/domain/services/prova-conceitos";
import type { CreateNodeControl } from "./NodeFields";
import { RelationLinkList, type LinkRow } from "./RelationLinkList";
import { ProvaForm, type ProvaSubMode, type ProvaUploadStep } from "./ProvaForm";
import type { ProvaAiConfig } from "@/modules/graph/presentation/hooks/useProvaAiConfig";
import { EditalForm } from "./EditalForm";
import { DeckForm, type DeckFlashcard } from "./DeckForm";
import { NotaFields, NotaAiSuggestions, type NotaSuggestion } from "./NotaForm";
import { ExistingItemsPicker } from "./ExistingItemsPicker";
import { NodeTypeSelect, NameDescriptionFields, FlashcardFields } from "./NodeFields";
import { CreateNodeProcessing } from "./CreateNodeProcessing";
import type { ExamUploadProgress } from "@contracts/exam-upload-progress";
import { ExamUploadProgressNotice } from "@/components/exam-upload-progress-notice";

export interface NamedRef {
  id: string;
  nome: string;
}
export interface CreateNodeParents {
  assuntos: NamedRef[];
  topicos: NamedRef[];
  conceitos: NamedRef[];
  textosBrutos: NamedRef[];
  flashcards: NamedRef[];
}

export type CreateTab = "create" | "existing";

interface LinkEditor {
  rows: LinkRow[];
  onChange: (rows: LinkRow[]) => void;
  options: NamedRef[];
  relations: readonly string[];
}

export interface CreateNodeVm {
  open: boolean;
  close: (open: boolean) => void;
  loading: boolean;
  submit: () => void;
  activeTab: CreateTab;
  setActiveTab: (tab: CreateTab) => void;
  selectedType: string;
  changeType: (type: string) => void;
  control: CreateNodeControl;
  availableItems: { flashcards: AvailableItem[]; notas: AvailableItem[]; provas: AvailableItem[]; conceitos: AvailableItem[] };
  filteredFlashcards: AvailableItem[];
  selectedItems: Set<string>;
  toggleItem: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  aiSuggestions: NotaSuggestion[];
  setAiSuggestions: (suggestions: NotaSuggestion[]) => void;
  aiLoading: boolean;
  suggest: () => void;
  deckFlashcards: DeckFlashcard[];
  deckLoading: boolean;
  deckSelected: Set<string>;
  toggleDeck: (id: string) => void;
  deckSearch: string;
  setDeckSearch: (search: string) => void;
  topicoAssuntos: LinkEditor;
  conceitoTopicos: LinkEditor;
  flashcardConceitos: LinkEditor;
  notaConceitos: LinkEditor;
  notaTextoBrutoId: string;
  setNotaTextoBrutoId: (id: string) => void;
  prova: {
    provas: AvailableItem[];
    subMode: ProvaSubMode;
    setSubMode: (mode: ProvaSubMode) => void;
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    selectedProvaId: string;
    setSelectedProvaId: (id: string) => void;
    uploadStep: ProvaUploadStep;
    provaFile: File | null;
    progress: ExamUploadProgress;
    importError: string | null;
    setProvaFile: (file: File | null) => void;
    gabaritoFile: File | null;
    setGabaritoFile: (file: File | null) => void;
    editalFile: File | null;
    setEditalFile: (file: File | null) => void;
    parsedTitulo: string;
    setParsedTitulo: (title: string) => void;
    parsedQuestoes: ParsedQuestao[];
    setParsedQuestaoGabarito: (index: number, value: string) => void;
    conceitosByQuestao: Record<number, ConceitoPickerEntry[]>;
    conceitosLoading: boolean;
    formatandoQuestoes: boolean;
    onToggleConceito: (numero: number, nome: string) => void;
    onAddConceito: (numero: number, nome: string) => void;
    aiConfig: ProvaAiConfig;
    onToggleAi: (key: keyof ProvaAiConfig) => void;
  };
  edital: {
    file: File | null;
    setFile: (file: File | null) => void;
    provas: { id: string; label: string }[];
    provaId: string;
    setProvaId: (id: string) => void;
    phase: "reading" | "saving";
  };
}

function submitLabel(vm: CreateNodeVm): string {
  if (vm.selectedType === "PROVA") {
    if (vm.prova.subMode === "existing") return "Vincular prova ao grafo";
    if (vm.prova.uploadStep === "review") return "Criar prova e adicionar ao grafo";
    return vm.prova.importError ? "Retomar importação" : "Processar arquivos";
  }
  if (vm.selectedType === "EDITAL") return "Importar edital e completar grafo";
  if (vm.activeTab === "create") return "Criar nó";
  return vm.selectedItems.size > 0 ? `Adicionar ${vm.selectedItems.size} item(s)` : "Selecione itens";
}

const TAB_BASE = "rounded-md px-4 py-1.5 text-sm font-medium transition-colors";
const TAB_ACTIVE = "bg-background text-foreground shadow-sm";
const TAB_IDLE = "text-muted-foreground hover:text-foreground";

const NOOP = (): void => {};

function TabBar({ vm }: { vm: CreateNodeVm }) {
  const showExisting = ["FLASHCARD", "NOTA", "CONCEITO"].includes(vm.selectedType);
  if (!showExisting) return null;
  return (
    <div className="mt-4 inline-flex shrink-0 gap-1 rounded-lg bg-muted p-1">
      <button onClick={() => vm.setActiveTab("create")} className={`${TAB_BASE} ${vm.activeTab === "create" ? TAB_ACTIVE : TAB_IDLE}`}>
        Criar novo
      </button>
      <button onClick={() => vm.setActiveTab("existing")} className={`${TAB_BASE} ${vm.activeTab === "existing" ? TAB_ACTIVE : TAB_IDLE}`}>
        Adicionar existentes
      </button>
    </div>
  );
}

export function CreateNodeDialog({ vm, parents }: { vm: CreateNodeVm; parents: CreateNodeParents }) {
  // While a create/parse/save is in flight the modal locks: no dismiss, no close
  // button, and the body becomes a progress view.
  const busy = vm.loading;
  const isProva = vm.selectedType === "PROVA";
  const provaSaving = isProva && vm.prova.uploadStep === "review";
  const isEdital = vm.selectedType === "EDITAL";
  const editalSaving = isEdital && vm.edital.phase === "saving";

  return (
    <Dialog open={vm.open} onOpenChange={busy ? NOOP : vm.close}>
      <DialogContent
        showCloseButton={!busy}
        className="flex max-h-[88dvh] w-[calc(100%-2rem)] flex-col overflow-hidden gap-0 sm:max-w-3xl"
      >
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <NetworkIcon className="size-4" />
            </span>
            Adicionar ao grafo
          </DialogTitle>
          <DialogDescription>Crie novos nós ou vincule flashcards, notas e provas já existentes.</DialogDescription>
        </DialogHeader>

        {busy ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {isProva && vm.prova.uploadStep === "reviewing" ? (
              <div className="py-4"><ExamUploadProgressNotice progress={vm.prova.progress} /></div>
            ) : <CreateNodeProcessing
              isProva={isProva}
              provaSaving={provaSaving}
              isEdital={isEdital}
              editalSaving={editalSaving}
            />}
          </div>
        ) : (
          <>
            <TabBar vm={vm} />
            <div className="min-h-0 flex-1 overflow-y-auto py-4 px-1 -mx-1">
              {vm.activeTab === "existing" && <ExistingTabBody vm={vm} parents={parents} />}
              {vm.activeTab === "create" && <CreateTabBody vm={vm} parents={parents} />}
            </div>
          </>
        )}

        <DialogFooter className="shrink-0 mt-4">
          {busy ? (
            <Button className="flex-1 gap-2" variant="secondary" disabled>
              <Loader2Icon className="size-4 animate-spin" />
              Processando...
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => vm.close(false)}>
                Cancelar
              </Button>
              <Button className="gap-1.5" onClick={vm.submit}>
                <PlusIcon className="size-4" />
                {submitLabel(vm)}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LinkEditorView({ editor, title, emptyMessage, addLabel }: { editor: LinkEditor; title: string; emptyMessage: string; addLabel: string }) {
  return (
    <RelationLinkList
      links={editor.rows}
      onChange={editor.onChange}
      options={editor.options}
      relations={editor.relations}
      title={title}
      emptyMessage={emptyMessage}
      addLabel={addLabel}
    />
  );
}

function NotaTextoBrutoSelect({ value, onChange, textosBrutos }: { value: string; onChange: (id: string) => void; textosBrutos: NamedRef[] }) {
  return (
    <div className="space-y-1.5">
      <Label>Texto bruto de origem (opcional)</Label>
      {textosBrutos.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum texto bruto no grafo para relacionar.</p>
      ) : (
        <Select value={value || "__none__"} onValueChange={(v) => onChange(v === "__none__" ? "" : v ?? "")}>
          <SelectTrigger className="flex-1 min-w-0">
            <SelectValue placeholder="Nenhum" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">Nenhum</SelectItem>
            {textosBrutos.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <p className="text-xs text-muted-foreground">O texto bruto gera esta nota. Uma nota tem no máximo um texto de origem.</p>
    </div>
  );
}

function NotaLinkEditors({ vm, parents }: { vm: CreateNodeVm; parents: CreateNodeParents }) {
  return (
    <>
      <NotaTextoBrutoSelect value={vm.notaTextoBrutoId} onChange={vm.setNotaTextoBrutoId} textosBrutos={parents.textosBrutos} />
      <LinkEditorView editor={vm.notaConceitos} title="Conceitos relacionados (opcional)" emptyMessage="Nenhum conceito no grafo para relacionar." addLabel="Adicionar conceito" />
    </>
  );
}

function ExistingTabBody({ vm, parents }: { vm: CreateNodeVm; parents: CreateNodeParents }) {
  return (
    <>
      <ExistingItemsPicker
        type={vm.selectedType as "FLASHCARD" | "NOTA" | "CONCEITO"}
        searchQuery={vm.searchQuery}
        onSearch={vm.setSearchQuery}
        flashcards={vm.availableItems.flashcards}
        filteredFlashcards={vm.filteredFlashcards}
        notas={vm.availableItems.notas}
        concepts={vm.availableItems.conceitos}
        selectedItems={vm.selectedItems}
        onToggle={vm.toggleItem}
      />
      {vm.selectedType === "CONCEITO" && (
        <p className="mt-2 text-xs text-muted-foreground">
          O mesmo conceito será vinculado a este grafo. Editar o nome ou a descrição afeta os grafos que o usam.
        </p>
      )}
      {vm.selectedType === "FLASHCARD" && (
        <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <LinkEditorView editor={vm.flashcardConceitos} title="Conceitos relacionados (opcional)" emptyMessage="Nenhum conceito no grafo para relacionar." addLabel="Adicionar conceito" />
          <p className="mt-1 text-xs text-muted-foreground">As relações escolhidas serão criadas para cada flashcard selecionado.</p>
        </div>
      )}
      {vm.selectedType === "NOTA" && (
        <div className="mt-4 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <NotaLinkEditors vm={vm} parents={parents} />
          <p className="text-xs text-muted-foreground">As relações escolhidas serão criadas para cada nota selecionada.</p>
        </div>
      )}
    </>
  );
}

function CreateTabBody({ vm, parents }: { vm: CreateNodeVm; parents: CreateNodeParents }) {
  return (
    <div className="space-y-5">
      <NodeTypeSelect value={vm.selectedType} onChange={vm.changeType} />
      {vm.selectedType === "BARALHO" && (
        <DeckForm
          control={vm.control}
          flashcards={vm.deckFlashcards}
          loading={vm.deckLoading}
          selected={vm.deckSelected}
          onToggle={vm.toggleDeck}
          search={vm.deckSearch}
          onSearch={vm.setDeckSearch}
        />
      )}
      {vm.selectedType === "PROVA" && (
        <ProvaForm
          provas={vm.prova.provas}
          subMode={vm.prova.subMode}
          onSubModeChange={vm.prova.setSubMode}
          searchQuery={vm.prova.searchQuery}
          onSearchChange={vm.prova.setSearchQuery}
          selectedProvaId={vm.prova.selectedProvaId}
          onSelectProva={vm.prova.setSelectedProvaId}
          uploadStep={vm.prova.uploadStep}
          provaFile={vm.prova.provaFile}
          importError={vm.prova.importError}
          onProvaFile={vm.prova.setProvaFile}
          gabaritoFile={vm.prova.gabaritoFile}
          onGabaritoFile={vm.prova.setGabaritoFile}
          editalFile={vm.prova.editalFile}
          onEditalFile={vm.prova.setEditalFile}
          parsedTitulo={vm.prova.parsedTitulo}
          onParsedTitulo={vm.prova.setParsedTitulo}
          parsedQuestoes={vm.prova.parsedQuestoes}
          onSetGabarito={vm.prova.setParsedQuestaoGabarito}
          conceitosByQuestao={vm.prova.conceitosByQuestao}
          conceitosLoading={vm.prova.conceitosLoading}
          formatandoQuestoes={vm.prova.formatandoQuestoes}
          onToggleConceito={vm.prova.onToggleConceito}
          onAddConceito={vm.prova.onAddConceito}
          aiConfig={vm.prova.aiConfig}
          onToggleAi={vm.prova.onToggleAi}
        />
      )}
      {vm.selectedType === "EDITAL" && (
        <EditalForm
          file={vm.edital.file}
          onFile={vm.edital.setFile}
          provas={vm.edital.provas}
          provaId={vm.edital.provaId}
          onProvaId={vm.edital.setProvaId}
        />
      )}
      {vm.selectedType === "ASSUNTO" && (
        <div className="space-y-3">
          <NameDescriptionFields control={vm.control} nomePlaceholder="Ex: Direito Constitucional" descricaoPlaceholder="Breve descrição do assunto" />
        </div>
      )}
      {vm.selectedType === "TOPICO" && (
        <div className="space-y-3">
          <NameDescriptionFields control={vm.control} nomePlaceholder="Ex: Princípios Fundamentais" descricaoPlaceholder="Breve descrição do tópico" />
          <LinkEditorView editor={vm.topicoAssuntos} title="Assuntos relacionados (opcional)" emptyMessage="Nenhum assunto no grafo para relacionar." addLabel="Adicionar assunto" />
        </div>
      )}
      {vm.selectedType === "CONCEITO" && (
        <div className="space-y-3">
          <NameDescriptionFields control={vm.control} nomePlaceholder="Ex: Habeas Corpus" descricaoPlaceholder="Breve descrição do conceito" />
          <LinkEditorView editor={vm.conceitoTopicos} title="Tópicos relacionados (opcional)" emptyMessage="Nenhum tópico no grafo para relacionar." addLabel="Adicionar tópico" />
        </div>
      )}
      {vm.selectedType === "FLASHCARD" && (
        <div className="space-y-3">
          <FlashcardFields control={vm.control} />
          <LinkEditorView editor={vm.flashcardConceitos} title="Conceitos relacionados (opcional)" emptyMessage="Nenhum conceito no grafo para relacionar." addLabel="Adicionar conceito" />
        </div>
      )}
      {vm.selectedType === "NOTA" && (
        <div className="space-y-3">
          <NotaFields control={vm.control} />
          <NotaLinkEditors vm={vm} parents={parents} />
          <NotaAiSuggestions loading={vm.aiLoading} suggestions={vm.aiSuggestions} onSuggest={vm.suggest} onChange={vm.setAiSuggestions} />
        </div>
      )}
    </div>
  );
}
