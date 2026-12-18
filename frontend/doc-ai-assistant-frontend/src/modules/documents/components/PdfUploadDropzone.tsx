import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { PlusIcon, UploadIcon } from "../../../shared/components/Icons";

export interface PdfUploadDropzoneProps {
  isUploading: boolean;
  uploadProgress: number | null;
  onSelectFile: (file: File) => Promise<void>;
}

export function PdfUploadDropzone({
  isUploading,
  uploadProgress,
  onSelectFile,
}: PdfUploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void onSelectFile(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) {
      return;
    }
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void onSelectFile(file);
    }
  };

  const progressLabel =
    uploadProgress !== null
      ? `Subiendo documento (${uploadProgress}%)...`
      : "Subiendo documento...";

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!isUploading) {
          setIsDragging(true);
        }
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-xl border transition-colors duration-150 ${
        isDragging
          ? "border-accent bg-accent-soft"
          : "border-border bg-surface-subtle hover:border-border-strong hover:bg-surface-hover"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleFileChange}
        disabled={isUploading}
        aria-label="Subir documento PDF"
        className="sr-only"
      />
      <button
        type="button"
        disabled={isUploading}
        onClick={() => inputRef.current?.click()}
        className="flex min-h-11 w-full flex-col items-center justify-center gap-1 rounded-xl px-3 py-3 text-center"
      >
        <span className="text-ink inline-flex items-center gap-2 text-sm font-semibold">
          {isUploading ? (
            <UploadIcon className="text-accent h-4 w-4" />
          ) : (
            <PlusIcon className="text-accent h-4 w-4" />
          )}
          <span>{isUploading ? progressLabel : "Agregar fuente PDF"}</span>
        </span>
        <span className="text-ink-muted text-xs">
          Arrastrá o elegí un archivo PDF (máximo 4.5 MB)
        </span>
      </button>

      {isUploading && uploadProgress !== null && (
        <div
          role="progressbar"
          aria-valuenow={uploadProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso de subida"
          className="bg-border mx-3 mb-3 h-1.5 overflow-hidden rounded-full"
        >
          <div
            className="bg-accent h-full rounded-full transition-[width] duration-150"
            style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
          />
        </div>
      )}
    </div>
  );
}
