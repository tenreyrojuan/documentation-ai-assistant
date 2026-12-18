import { useState, type FormEvent, type KeyboardEvent, type Ref } from "react";
import { Button } from "../../../shared/components/Button";
import {
  SendArrowIcon,
  StopSquareIcon,
} from "../../../shared/components/Icons";
import { hasNonWhitespaceText } from "../../../shared/utils/formatters";

export interface ChatComposerFormProps {
  selectedSourcesCount: number;
  isStreaming: boolean;
  textareaRef?: Ref<HTMLTextAreaElement>;
  onSend: (question: string) => Promise<void>;
  onCancelStream: () => void;
}

export function ChatComposerForm({
  selectedSourcesCount,
  isStreaming,
  textareaRef,
  onSend,
  onCancelStream,
}: ChatComposerFormProps) {
  const [question, setQuestion] = useState("");

  const canSend =
    selectedSourcesCount > 0 && hasNonWhitespaceText(question) && !isStreaming;

  const submitQuestion = () => {
    if (!canSend) {
      return;
    }
    const currentQuestion = question;
    setQuestion("");
    void onSend(currentQuestion);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitQuestion();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitQuestion();
    }
  };

  const sourcesSummary =
    selectedSourcesCount === 0
      ? "Sin fuentes"
      : selectedSourcesCount === 1
        ? "1 fuente"
        : `${selectedSourcesCount} fuentes`;

  return (
    <form
      onSubmit={handleSubmit}
      className="border-border bg-surface border-t px-4 pt-3 pb-3.5 sm:px-8"
    >
      <div className="mx-auto max-w-[74ch]">
        <div className="border-border bg-surface-subtle focus-within:border-accent focus-within:bg-surface focus-within:ring-accent/15 flex items-end gap-2 rounded-2xl border p-2 transition-colors duration-150 focus-within:ring-2">
          <label htmlFor="rag-question-input" className="sr-only">
            Escribí tu pregunta sobre los documentos seleccionados
          </label>
          <textarea
            ref={textareaRef}
            id="rag-question-input"
            rows={2}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={selectedSourcesCount === 0 || isStreaming}
            placeholder={
              selectedSourcesCount === 0
                ? "Seleccioná al menos un PDF listo en Fuentes para consultar..."
                : "Escribí una pregunta sobre tus documentos..."
            }
            className="text-ink placeholder:text-ink-muted disabled:text-ink-muted max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm leading-relaxed focus:outline-none sm:text-base"
          />

          <div className="flex shrink-0 items-center gap-2 pb-0.5">
            <span
              className={`hidden rounded-lg px-2 py-1 text-xs font-medium sm:inline-block ${
                selectedSourcesCount > 0
                  ? "bg-accent-soft text-accent"
                  : "bg-warning-soft text-warning"
              }`}
            >
              {sourcesSummary}
            </span>

            {isStreaming ? (
              <Button
                type="button"
                variant="danger"
                size="md"
                onClick={onCancelStream}
                aria-label="Detener"
              >
                <StopSquareIcon className="h-3.5 w-3.5" />
                <span>Detener</span>
              </Button>
            ) : (
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={!canSend}
                aria-label="Enviar"
              >
                <span>Enviar</span>
                <SendArrowIcon className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        <div className="text-ink-muted mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
          <span>
            Las respuestas se basan únicamente en tus fuentes seleccionadas.
            Verificá siempre las citas.
          </span>
          <span className="hidden sm:inline">
            Enter para enviar, Shift+Enter para salto de línea
          </span>
        </div>
      </div>
    </form>
  );
}
