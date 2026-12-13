import type { DomainEvent } from "../../shared/domain/DomainEvent";

export interface VerdictSummary {
  supported: number;
  contradicted: number;
  uncertain: number;
}

export interface FactCheckStarted extends DomainEvent {
  type: "FactCheckStarted";
}
export interface ClaimsExtracted extends DomainEvent {
  type: "ClaimsExtracted";
  claimCount: number;
}
export interface EvidenceCollected extends DomainEvent {
  type: "EvidenceCollected";
  withKnowledge: number;
}
export interface FactCheckCompleted extends DomainEvent {
  type: "FactCheckCompleted";
  summary: VerdictSummary;
}
export interface FactCheckFailed extends DomainEvent {
  type: "FactCheckFailed";
  reason: string;
}

export type FactCheckEvent =
  FactCheckStarted | ClaimsExtracted | EvidenceCollected | FactCheckCompleted | FactCheckFailed;
