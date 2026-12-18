/**
 * Sözleşme uyumu: yanıtları packages/contracts/openapi.yaml içindeki şemaya karşı ajv (JSON Schema
 * 2020-12, OpenAPI 3.1 ile uyumlu) ile doğrular. Şema ile implementasyon ayrışırsa test kırılır.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020, { ValidateFunction } from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

type Json = Record<string, unknown>;

export const openapi = parse(
  readFileSync(join(__dirname, '../../../../packages/contracts/openapi.yaml'), 'utf8'),
) as Json;

const ajv = new Ajv2020({ strict: false, allErrors: true, validateSchema: false });
addFormats(ajv);
ajv.addSchema(openapi, 'openapi');

const cache = new Map<string, ValidateFunction>();
const esc = (s: string): string => s.replace(/~/g, '~0').replace(/\//g, '~1');

function compile(pointer: string): ValidateFunction {
  let v = cache.get(pointer);
  if (!v) {
    v = ajv.compile({ $ref: `openapi#${pointer}` });
    cache.set(pointer, v);
  }
  return v;
}

function get(obj: unknown, path: string[]): unknown {
  return path.reduce<unknown>((o, k) => (o as Json | undefined)?.[k], obj);
}

/** Yanıt gövdesini ilgili operasyonun (yol + yöntem + durum) şemasıyla doğrular. */
export function expectMatchesResponse(
  method: 'get' | 'post',
  path: string,
  status: number,
  body: unknown,
  contentType = status >= 400 ? 'application/problem+json' : 'application/json',
): void {
  let base = ['paths', path, method, 'responses', String(status)];
  const resp = get(openapi, base) as Json | undefined;
  if (!resp) throw new Error(`Şemada yanıt tanımı yok: ${method.toUpperCase()} ${path} ${status}`);
  if (typeof resp.$ref === 'string') base = resp.$ref.slice(2).split('/');
  const schemaPath = [...base, 'content', contentType, 'schema'];
  if (!get(openapi, schemaPath)) throw new Error(`Şemada içerik yok: ${schemaPath.join('/')}`);
  const validate = compile('/' + schemaPath.map(esc).join('/'));
  if (!validate(body)) {
    throw new Error(
      `${method.toUpperCase()} ${path} ${status} şemaya uymuyor:\n${JSON.stringify(validate.errors?.slice(0, 8), null, 2)}`,
    );
  }
}

/** İstek gövdesini operasyonun requestBody şemasıyla doğrular. */
export function expectMatchesRequest(method: 'post', path: string, body: unknown): void {
  const p = ['paths', path, method, 'requestBody', 'content', 'application/json', 'schema'];
  const validate = compile('/' + p.map(esc).join('/'));
  if (!validate(body)) throw new Error(JSON.stringify(validate.errors, null, 2));
}
