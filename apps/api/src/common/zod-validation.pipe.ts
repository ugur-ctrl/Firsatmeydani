import { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { ProblemException } from './problem';

// Zod hata mesajları Türkçe (arayüz dili). Özel kurallar kendi Türkçe mesajlarını taşır.
z.config(z.locales.tr());

export function validationProblem(error: z.ZodError): ProblemException {
  return new ProblemException(
    422,
    'VALIDATION_ERROR',
    'İstek doğrulanamadı',
    'Gönderilen alanlardan bazıları geçersiz.',
    {
      errors: error.issues.map((i) => ({
        path: i.path.map(String).join('.') || '(gövde)',
        message: i.message,
      })),
    },
  );
}

/** İstek gövdesini/parametresini zod şemasıyla doğrular; hata RFC 9457 422 olarak döner. */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S | (() => S)) {}

  transform(value: unknown): z.infer<S> {
    const schema = typeof this.schema === 'function' ? (this.schema as () => S)() : this.schema;
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw validationProblem(parsed.error);
    return parsed.data;
  }
}

/** Şemayı çağrı anında kurmak gerektiğinde (ör. "bugün"e bağlı kurallar) doğrudan doğrulama. */
export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw validationProblem(parsed.error);
  return parsed.data;
}
