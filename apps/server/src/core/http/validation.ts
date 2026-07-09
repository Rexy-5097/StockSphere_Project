import { z } from 'zod';
import { ApiErrorDetail } from './response.js';

export class RequestValidator {
  public static validateBody<T>(
    schema: z.Schema<T>,
    data: unknown
  ): { success: true; data: T } | { success: false; details: ApiErrorDetail[] } {
    const parse = schema.safeParse(data);
    if (parse.success) {
      return { success: true, data: parse.data };
    }

    const details: ApiErrorDetail[] = parse.error.errors.map((err) => ({
      path: err.path.join('.'),
      message: err.message,
    }));

    return { success: false, details };
  }
}
