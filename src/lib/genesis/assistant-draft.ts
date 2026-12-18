// Handoff of a draft typed/dictated on the Genesis – Asistent screen into the
// chat or intelligence composer. sessionStorage only: never persisted to the
// database, never shared, and cleared as soon as the target screen reads it.
const KEY = 'genesis-assistant-draft';

export function saveAssistantDraft(text: string) {
  try {
    if (text.trim()) sessionStorage.setItem(KEY, text.trim());
  } catch {
    /* storage unavailable (private mode etc.) — navigation still proceeds */
  }
}

export function takeAssistantDraft(): string {
  try {
    const value = sessionStorage.getItem(KEY) ?? '';
    if (value) sessionStorage.removeItem(KEY);
    return value;
  } catch {
    return '';
  }
}
