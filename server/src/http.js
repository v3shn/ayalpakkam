/** An error with a code the client can translate. */
export class HttpError extends Error {
  constructor(status, code, fields) {
    super(code);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Validates input with a zod schema and reports which fields were wrong. */
export function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) fields[issue.path[0] ?? 'form'] ??= issue.message;
  throw new HttpError(400, 'invalid_input', fields);
}

export function idParam(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw new HttpError(404, 'not_found');
  return id;
}
