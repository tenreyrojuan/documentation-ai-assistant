import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../../../shared/components/Button";
import { hasNonWhitespaceText } from "../../../shared/utils/formatters";

export interface ChatComposerFormProps {
  selectedSourcesCount: number;
  isStreaming: boolean;
  onSend: (question: string) => Promise<void>;
  onCancelStream: () => void;
}

export function ChatComposerForm({
  selectedSourcesCount,
  isStreaming,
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

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-200 bg-white px-4 py-3.5 sm:px-8"
    >
      <div className="mx-auto max-w-4xl">
        <div className="flex items-end gap-2.5 rounded-2xl border border-slate-300 bg-slate-50 p-2 focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/20">
          <label htmlFor="rag-question-input" className="sr-only">
            Escribí tu pregunta sobre los documentos seleccionados
          </label>
          <textarea
            id="rag-question-input"
            rows={2}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={handleKeyDown}
            disabled={selectedSourcesCount === 0 || isStreaming}
            placeholder={
              selectedSourcesCount === 0
                ? "Seleccioná al menos un PDF listo en la biblioteca para consultar..."
                : "Preguntá sobre los documentos seleccionados (Enter para enviar)..."
            }
            className="max-h-36 min-h-11 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
          />

          {isStreaming ? (
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={onCancelStream}
            >
              Detener
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!canSend}
            >
              Enviar
            </Button>
          )}
        </div>

        <p className="mt-1.5 text-right text-[11px] text-slate-400">
          {selectedSourcesCount > 0
            ? `Búsqueda acotada a ${selectedSourcesCount} documento(s) seleccionado(s)`
            : "Sin fuentes seleccionadas"}
        </p>
      </div>
    </form>
  );
}
