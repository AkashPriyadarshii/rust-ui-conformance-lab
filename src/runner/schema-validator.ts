import { Ajv, type ValidateFunction, type ErrorObject } from 'ajv';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ConformanceTestPlan } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveSchemaPath(): string {
  const relative = path.join('schemas', 'conformance-test-plan.schema.json');
  let dir = __dirname;
  for (;;) {
    const candidate = path.join(dir, relative);
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), relative);
}

let ajvInstance: Ajv | null = null;
let validateFunction: ValidateFunction | null = null;

export function getValidator(): ValidateFunction {
  if (!validateFunction) {
    ajvInstance = new Ajv({ allErrors: true, strict: false });
    const schemaPath = resolveSchemaPath();
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found at: ${schemaPath}`);
    }
    const schemaRaw = fs.readFileSync(schemaPath, 'utf-8');
    const schemaJson = JSON.parse(schemaRaw) as Record<string, unknown>;
    validateFunction = ajvInstance.compile(schemaJson);
  }
  return validateFunction;
}

export function validateTestPlan(plan: unknown): { valid: boolean; errors?: string[] } {
  const validate = getValidator();
  const valid = validate(plan);
  if (!valid) {
    const errors = (validate.errors as ErrorObject[] | null | undefined) ?? [];
    const errorMessages = errors.map(
      (err: ErrorObject) => `${err.instancePath || '/'} ${err.message ?? 'validation error'}`
    );
    return { valid: false, errors: errorMessages };
  }
  return { valid: true };
}

export function assertValidTestPlan(plan: unknown, sourceIdentifier?: string): asserts plan is ConformanceTestPlan {
  const { valid, errors } = validateTestPlan(plan);
  if (!valid) {
    const sourceInfo = sourceIdentifier ? ` in ${sourceIdentifier}` : '';
    throw new Error(
      `ConformanceTestPlan schema validation failed${sourceInfo}:\n${errors?.join('\n')}`
    );
  }
}
