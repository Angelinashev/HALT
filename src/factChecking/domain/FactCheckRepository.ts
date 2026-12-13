import type { FactCheck, FactCheckId } from "./FactCheck";

/** Репозиторій агрегату FactCheck. Інтерфейс у домені, реалізація в infrastructure. */
export interface FactCheckRepository {
  save(check: FactCheck): Promise<void>;
  findById(id: FactCheckId): Promise<FactCheck | null>;
  /** Останні перевірки, від найновішої. */
  findRecent(limit: number): Promise<FactCheck[]>;
}
