import { FactCheck, type FactCheckId, type FactCheckSnapshot } from "../../domain/FactCheck";
import type { FactCheckRepository } from "../../domain/FactCheckRepository";

/** Репозиторій у пам'яті (тести, запасний варіант). */
export class InMemoryFactCheckRepository implements FactCheckRepository {
  private readonly items = new Map<string, FactCheckSnapshot>();

  async save(check: FactCheck): Promise<void> {
    this.items.delete(check.id.value); // щоб нові були в кінці
    this.items.set(check.id.value, check.toSnapshot());
  }

  async findById(id: FactCheckId): Promise<FactCheck | null> {
    const s = this.items.get(id.value);
    return s ? FactCheck.restore(s) : null;
  }

  async findRecent(limit: number): Promise<FactCheck[]> {
    return [...this.items.values()].reverse().slice(0, limit).map(FactCheck.restore);
  }
}

/** Зберігає останні перевірки в chrome.storage.session (живе до закриття браузера). */
export class ChromeSessionFactCheckRepository implements FactCheckRepository {
  private static readonly KEY = "factChecks";

  constructor(
    private readonly area: chrome.storage.StorageArea = chrome.storage.session,
    private readonly capacity = 30,
  ) {}

  private async all(): Promise<FactCheckSnapshot[]> {
    const data = await this.area.get(ChromeSessionFactCheckRepository.KEY);
    return (data[ChromeSessionFactCheckRepository.KEY] as FactCheckSnapshot[] | undefined) ?? [];
  }

  async save(check: FactCheck): Promise<void> {
    const list = (await this.all()).filter((s) => s.id !== check.id.value);
    list.push(check.toSnapshot());
    await this.area.set({ [ChromeSessionFactCheckRepository.KEY]: list.slice(-this.capacity) });
  }

  async findById(id: FactCheckId): Promise<FactCheck | null> {
    const s = (await this.all()).find((x) => x.id === id.value);
    return s ? FactCheck.restore(s) : null;
  }

  async findRecent(limit: number): Promise<FactCheck[]> {
    return (await this.all()).reverse().slice(0, limit).map(FactCheck.restore);
  }
}
