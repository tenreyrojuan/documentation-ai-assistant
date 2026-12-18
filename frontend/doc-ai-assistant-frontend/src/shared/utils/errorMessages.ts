import { AppRequestError } from "../api/errors";

const ERROR_CODE_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS:
    "El email o la contraseña no coinciden. Verificá los datos e intentá nuevamente.",
  EMAIL_ALREADY_REGISTERED:
    "Ya existe una cuenta registrada con ese correo electrónico.",
  UNAUTHORIZED:
    "Tu sesión venció o no es válida. Iniciá sesión nuevamente para continuar.",
  INVALID_PDF_FILE:
    "El archivo seleccionado no es un PDF válido. Elegí otro documento con extensión .pdf.",
  FILE_TOO_LARGE:
    "El archivo supera el tamaño máximo permitido de 4.5 MB. Reducí su peso e intentá nuevamente.",
  DOCUMENT_LIMIT_REACHED:
    "Alcanzaste el límite de documentos permitidos en tu biblioteca. Eliminá alguno antes de subir otro.",
  RATE_LIMIT_EXCEEDED:
    "Realizaste demasiadas solicitudes seguidas. Esperá unos segundos e intentá nuevamente.",
  INVALID_INVITE_CODE:
    "El código de invitación no es válido o es obligatorio para crear una cuenta.",
  DOCUMENT_ALREADY_EXISTS: "Este documento ya está cargado en tu biblioteca.",
  DOCUMENT_NOT_FOUND:
    "El documento ya no existe o fue eliminado de tu biblioteca.",
  EMPTY_DOCUMENT_TEXT:
    "No se encontró texto legible en este PDF. Si es un archivo escaneado, convertilo a PDF con texto seleccionable.",
  CHAT_SESSION_NOT_FOUND: "La conversación seleccionada ya no está disponible.",
  AI_PROVIDER_ERROR:
    "No se pudo generar una respuesta en este momento. Intentá nuevamente en unos segundos.",
  VALIDATION_ERROR:
    "Algunos datos ingresados no son válidos. Revisá el formulario e intentá nuevamente.",
  NETWORK_ERROR:
    "No pudimos conectarnos con el servicio. Verificá tu conexión e intentá nuevamente.",
  STREAM_UNAVAILABLE:
    "Se interrumpió la recepción de la respuesta. Intentá enviar tu consulta nuevamente.",
  INTERNAL_ERROR:
    "Ocurrió un inconveniente inesperado al procesar la solicitud. Intentá nuevamente.",
};

function messageForHttpStatus(status: number): string | null {
  if (status === 400) {
    return "La solicitud no pudo procesarse. Revisá los datos ingresados.";
  }
  if (status === 401) {
    return ERROR_CODE_MESSAGES.UNAUTHORIZED;
  }
  if (status === 403) {
    return "No tenés permisos para realizar esta acción.";
  }
  if (status === 404) {
    return "El recurso solicitado no se encontró.";
  }
  if (status === 409) {
    return "Ya existe un elemento con esos mismos datos.";
  }
  if (status === 413) {
    return ERROR_CODE_MESSAGES.FILE_TOO_LARGE;
  }
  if (status === 422) {
    return ERROR_CODE_MESSAGES.VALIDATION_ERROR;
  }
  if (status === 429) {
    return "Realizaste demasiadas consultas seguidas. Esperá unos segundos e intentá nuevamente.";
  }
  if (status >= 500) {
    return "El servicio no está disponible temporalmente. Intentá nuevamente en unos instantes.";
  }
  return null;
}

const TECHNICAL_LEAK_PATTERN =
  /\b(postgres|postgresql|pgvector|sqlalchemy|fastapi|uvicorn|pydantic|traceback|exception|http\s+\d{3}|sse|vector|embedding|openai|gemini|ollama|backend|api key|timeout|econnrefused|sql)\b/i;

export function toFriendlyErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof AppRequestError) {
    const mappedByCode = ERROR_CODE_MESSAGES[error.code];
    if (mappedByCode) {
      return mappedByCode;
    }

    const mappedByStatus = messageForHttpStatus(error.status);
    if (mappedByStatus) {
      return mappedByStatus;
    }

    if (error.detail && !TECHNICAL_LEAK_PATTERN.test(error.detail)) {
      return error.detail;
    }
    return fallback;
  }

  if (
    error instanceof Error &&
    error.message &&
    !TECHNICAL_LEAK_PATTERN.test(error.message)
  ) {
    return error.message;
  }

  return fallback;
}

export function sanitizeDocumentFailureMessage(
  rawMessage: string | null
): string {
  if (!rawMessage) {
    return "No se pudo procesar este archivo. Eliminá el documento e intentá subirlo nuevamente.";
  }
  if (/empty|no text|vacío|sin texto/i.test(rawMessage)) {
    return ERROR_CODE_MESSAGES.EMPTY_DOCUMENT_TEXT;
  }
  if (/size|large|4\.5\s*mb|20\s*mb|tamaño/i.test(rawMessage)) {
    return ERROR_CODE_MESSAGES.FILE_TOO_LARGE;
  }
  if (/pdf|corrupt|invalid|dañado/i.test(rawMessage)) {
    return ERROR_CODE_MESSAGES.INVALID_PDF_FILE;
  }
  if (TECHNICAL_LEAK_PATTERN.test(rawMessage)) {
    return "No se pudo procesar este PDF en este momento. Eliminá el archivo e intentá subirlo nuevamente.";
  }
  return rawMessage;
}
