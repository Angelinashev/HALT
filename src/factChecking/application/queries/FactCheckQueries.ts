import { DomainError } from "../../../shared/domain/DomainError";
import { FactCheckId } from "../../domain/FactCheck";
import type { FactCheckRepository } from "../../domain/FactCheckRepository";
import { projectReport, type FactCheckReport } from "./FactCheckReport";

/** Запит (читання в CQRS): звіт про конкретну перевірку. */
export class GetFactCheckReportHandler {
  constructor(private readonly repository: FactCheckRepository) {}

  async execute(query: { factCheckId: string }): Promise<FactCheckReport> {
    const check = await this.repository.findById(new FactCheckId(query.factCheckId));
    if (!check) throw new DomainError("Перевірку не знайдено.");
    return projectReport(check);
  }
}

/** Запит: історія останніх перевірок. */
export class ListRecentChecksHandler {
  constructor(private readonly repository: FactCheckRepository) {}

  async execute(query: { limit?: number } = {}): Promise<FactCheckReport[]> {
    const checks = await this.repository.findRecent(query.limit ?? 10);
    return checks.map(projectReport);
  }
}
