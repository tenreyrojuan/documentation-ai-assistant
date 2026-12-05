import { useRef, useState, type ChangeEvent, type DragEvent } from "react";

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
      ? `Subiendo PDF (${uploadProgress}%)...`
      : "Subiendo y validando PDF...";

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-xl border-2 border-dashed p-3.5 text-center transition-colors ${
        isDragging
          ? "border-indigo-500 bg-indigo-50"
          : "border-slate-300 bg-white hover:border-indigo-400"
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
        className="w-full cursor-pointer text-center focus:outline-none disabled:cursor-not-allowed"
      >
        <p className="text-xs font-semibold text-indigo-700">
          {isUploading ? progressLabel : "+ Agregar fuente PDF"}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Arrastrá o hacé clic · Solo PDF hasta 20 MB
        </p>
      </button>
    </div>
  );
}
