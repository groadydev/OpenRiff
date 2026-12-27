/** The part of JSON Schema that the actions use. */
export interface Schema {
  type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean';
  description?: string;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  maxItems?: number;
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean;
}

/**
 * Checks what an AI sent and returns a clean copy. Throws an error the AI can learn from.
 * Numbers and switches sent as text are accepted, since smaller models often do that.
 */
export function check(schema: Schema, value: unknown, at = ''): unknown {
  const name = at || 'The input';
  const fail = (what: string): never => {
    throw new Error(`${name} ${what}.`);
  };
  switch (schema.type) {
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return fail('must be an object');
      const known = schema.properties ?? {};
      const out: Record<string, unknown> = {};
      for (const key of schema.required ?? []) if ((value as Record<string, unknown>)[key] == null) throw new Error(`"${at ? `${at}.` : ''}${key}" is missing.`);
      for (const [key, v] of Object.entries(value)) {
        // Some models fill in null for what they leave out.
        if (v == null) continue;
        if (Object.hasOwn(known, key)) out[key] = check(known[key], v, at ? `${at}.${key}` : key);
        else if (schema.additionalProperties) out[key] = v;
        else fail(`has no "${key}". Use: ${Object.keys(known).join(', ') || 'nothing'}`);
      }
      return out;
    }
    case 'array':
      if (!Array.isArray(value)) return fail('must be a list');
      if (schema.maxItems && value.length > schema.maxItems) return fail(`has more than ${schema.maxItems} items`);
      return value.map((v, i) => check(schema.items ?? {}, v, `${at}[${i}]`));
    case 'number':
    case 'integer': {
      const n = typeof value === 'string' && value.trim() ? Number(value) : value;
      if (typeof n !== 'number' || !Number.isFinite(n)) return fail('must be a number');
      if (schema.type === 'integer' && !Number.isInteger(n)) return fail('must be a whole number');
      if (n < (schema.minimum ?? -Infinity) || n > (schema.maximum ?? Infinity)) return fail(`must be from ${schema.minimum} to ${schema.maximum}, not ${n}`);
      return n;
    }
    case 'boolean':
      if (value === 'true' || value === 'false') return value === 'true';
      return typeof value === 'boolean' ? value : fail('must be true or false');
    case 'string': {
      const text = typeof value === 'number' ? String(value) : value;
      if (typeof text !== 'string') return fail('must be text');
      if (!schema.enum) return text;
      return schema.enum.find((e) => e.toLowerCase() === text.toLowerCase()) ?? fail(`can't be "${text}". Use one of: ${schema.enum.join(', ')}`);
    }
    default:
      return value;
  }
}
