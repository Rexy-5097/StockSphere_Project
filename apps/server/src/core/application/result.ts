export type ResultType =
  'SUCCESS' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION' | 'UNAUTHORIZED' | 'SYSTEM';

export class Result<T, E = Error> {
  private constructor(
    private readonly type: ResultType,
    private readonly isSuccessVal: boolean,
    private readonly value?: T,
    private readonly error?: E
  ) {}

  public static ok<T>(value: T): Result<T, never> {
    return new Result<T, never>('SUCCESS', true, value);
  }

  public static fail<E>(type: ResultType, error: E): Result<never, E> {
    return new Result<never, E>(type, false, undefined, error);
  }

  public static notFound<E = Error>(error: E): Result<never, E> {
    return Result.fail('NOT_FOUND', error);
  }

  public static conflict<E = Error>(error: E): Result<never, E> {
    return Result.fail('CONFLICT', error);
  }

  public static validation<E = Error>(error: E): Result<never, E> {
    return Result.fail('VALIDATION', error);
  }

  public static unauthorized<E = Error>(error: E): Result<never, E> {
    return Result.fail('UNAUTHORIZED', error);
  }

  public isSuccess(): boolean {
    return this.isSuccessVal;
  }

  public isFailure(): boolean {
    return !this.isSuccessVal;
  }

  public getType(): ResultType {
    return this.type;
  }

  public getValue(): T {
    if (!this.isSuccessVal) {
      throw new Error('Cannot retrieve value from a failed result object.');
    }
    return this.value!;
  }

  public getError(): E {
    if (this.isSuccessVal) {
      throw new Error('Cannot retrieve error from a successful result object.');
    }
    return this.error!;
  }
}
