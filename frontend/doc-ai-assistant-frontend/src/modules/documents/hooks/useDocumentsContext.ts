import { useContext } from "react";
import {
  DocumentsContext,
  type DocumentsContextValue,
} from "../context/documentsContextDef";

export function useDocumentsContext(): DocumentsContextValue {
  const ctx = useContext(DocumentsContext);
  if (ctx === null) {
    throw new Error(
      "useDocumentsContext must be used within a DocumentsProvider."
    );
  }
  return ctx;
}
