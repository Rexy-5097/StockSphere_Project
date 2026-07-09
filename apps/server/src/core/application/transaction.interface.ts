export interface ITransactionManager {
  execute<T>(work: () => Promise<T>): Promise<T>;
}
