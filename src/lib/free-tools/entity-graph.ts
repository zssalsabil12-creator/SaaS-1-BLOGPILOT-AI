export interface RawTriple {
  source?: string;
  sourceType?: string;
  relation?: string;
  target?: string;
  targetType?: string;
}

export function parseTriples(raw: string | undefined | null): RawTriple[] {
  if (!raw?.trim()) return [];

  const sourceText = raw.trim();
  const candidates = [sourceText];
  for (const match of sourceText.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    candidates.push(match[1].trim());
  }
  const arrayStart = sourceText.indexOf('[');
  const arrayEnd = sourceText.lastIndexOf(']');
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    candidates.push(sourceText.slice(arrayStart, arrayEnd + 1));
  }
  const objectStart = sourceText.indexOf('{');
  const objectEnd = sourceText.lastIndexOf('}');
  if (objectStart >= 0 && objectEnd > objectStart) {
    candidates.push(sourceText.slice(objectStart, objectEnd + 1));
  }

  const asText = (value: unknown): string | null => {
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      for (const key of ['name', 'text', 'value', 'label']) {
        if (typeof record[key] === 'string' && String(record[key]).trim()) return String(record[key]).trim();
      }
    }
    return null;
  };

  for (const candidate of [...new Set(candidates)]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      const arrays: unknown[][] = [];
      if (Array.isArray(parsed)) arrays.push(parsed);
      else if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        for (const key of [
          'triples', 'relations', 'relationships', 'edges', 'results',
          'entityRelations', 'connections', 'items', 'data',
        ]) {
          const value = record[key];
          if (Array.isArray(value)) arrays.push(value);
          else if (value && typeof value === 'object') {
            const nested = value as Record<string, unknown>;
            for (const nestedKey of ['triples', 'relations', 'relationships', 'edges', 'results', 'items']) {
              if (Array.isArray(nested[nestedKey])) arrays.push(nested[nestedKey] as unknown[]);
            }
          }
        }
        if (
          record.source !== undefined || record.subject !== undefined ||
          record.source_entity !== undefined || record.entity1 !== undefined
        ) arrays.push([record]);
      }

      for (const items of arrays) {
        const normalized: RawTriple[] = [];
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          const value = item as Record<string, unknown>;
          const sourceValue = value.source ?? value.subject ?? value.from ?? value.head ??
            value.source_entity ?? value.subject_entity ?? value.entity1 ?? value.entity_a;
          const targetValue = value.target ?? value.object ?? value.to ?? value.tail ??
            value.target_entity ?? value.object_entity ?? value.entity2 ?? value.entity_b;
          const source = asText(sourceValue);
          const target = asText(targetValue);
          const relation = asText(
            value.relation ?? value.predicate ?? value.label ??
            value.relationship ?? value.verb ?? value.edge,
          );
          if (!source || !target || !relation) continue;
          const sourceObject = sourceValue && typeof sourceValue === 'object'
            ? sourceValue as Record<string, unknown> : null;
          const targetObject = targetValue && typeof targetValue === 'object'
            ? targetValue as Record<string, unknown> : null;
          normalized.push({
            source,
            sourceType: asText(value.sourceType ?? value.subjectType ?? value.source_type ?? value.subject_type) ||
              asText(sourceObject?.type) || 'Other',
            relation,
            target,
            targetType: asText(value.targetType ?? value.objectType ?? value.target_type ?? value.object_type) ||
              asText(targetObject?.type) || 'Other',
          });
        }
        if (normalized.length) return normalized;
      }
    } catch {
      // Try the next JSON candidate; model responses sometimes include a short preamble.
    }
  }
  return [];
}
