// src/lib/smart-flashcards/sourceFileStore.ts
// Stockage local isolé du fichier original du professeur (PDF natif, DOCX, PPTX, TXT)

import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";

export interface StoredSourceFileRecord {
  fileName: string;
  mimeType: string;
  blob: Blob;
  savedAt: number;
}

const SOURCE_BLOB_PREFIX = "dawjang_smart_source_blob_v1::";

function keyFor(userId: string, deckId: string): string {
  return `${SOURCE_BLOB_PREFIX}${userId}::${deckId}`;
}

export async function saveDeckSourceFile(
  userId: string,
  deckId: string,
  file: File
): Promise<void> {
  try {
    const record: StoredSourceFileRecord = {
      fileName: file.name,
      mimeType:
        file.type ||
        (file.name.toLowerCase().endsWith(".pdf")
          ? "application/pdf"
          : "application/octet-stream"),
      blob: file,
      savedAt: Date.now(),
    };
    await idbSet(keyFor(userId, deckId), record);
  } catch (err) {
    console.warn("[sourceFileStore] Sauvegarde blob ignorée (quota) :", err);
  }
}

export async function loadDeckSourceFile(
  userId: string,
  deckId: string
): Promise<StoredSourceFileRecord | null> {
  try {
    const rec = await idbGet<StoredSourceFileRecord>(keyFor(userId, deckId));
    return rec && rec.blob ? rec : null;
  } catch {
    return null;
  }
}

export async function deleteDeckSourceFile(
  userId: string,
  deckId: string
): Promise<void> {
  try {
    await idbDel(keyFor(userId, deckId));
  } catch {
    // ignore
  }
}
