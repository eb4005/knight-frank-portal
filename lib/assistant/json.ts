/**
 * The JSON object in an AI answer, as text: without code fences or words around
 * it. If the model wrote more than one (a draft, then a corrected version), the
 * last complete one counts. null = no readable object.
 */
export function lastJsonObject(text: string): string | null {
  let found: string | null = null;
  let depth = 0;
  let start = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"' && depth) inString = true;
    else if (c === "{") {
      if (!depth++) start = i;
    } else if (c === "}" && depth && !--depth) {
      const part = text.slice(start, i + 1);
      try {
        JSON.parse(part);
        found = part;
      } catch {
        // not JSON: keep looking
      }
    }
  }
  return found;
}
