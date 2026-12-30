import type { ServerQuestionV2 } from "@/lib/dawiaQcmEngine";
import type { QcmModeV2 } from "@/types/quiz";

export type TraversalOrder = "progressive" | "reverse" | "random";

export type QcmTrackSessionKind =
  | "inedite"
  | "rattrapage_erreurs"
  | "mixte_demande"
  | "concours";

export interface QcmPartTrackRecord {
  id: string;
  user_id: string;
  course_hash: string;
  segment_id: string;
  segment_index: number;
  part_title: string;
  start_unit: number;
  end_unit: number;
  source_kind: "slide" | "page" | "section";
  total_atoms: number;
  total_units: number;
  evaluable_unit_indices: number[];
  active_cycle_number: number;
  traversal_order: TraversalOrder;
  active_covered_atom_ids: string[];
  active_covered_unit_indices: number[];
  active_coverage_pct: number;
  active_cycle_completed: boolean;
  completed_cycles_count: number;
  mastered_atom_ids: string[];
  failed_atom_ids: string[];
  failed_question_snapshots: ServerQuestionV2[];
  next_session_seq: number;
  created_at: string;
  updated_at: string;
}

export interface QcmCoverageCycleRecord {
  id: string;
  track_id: string;
  user_id: string;
  course_hash: string;
  segment_id: string;
  cycle_number: number;
  traversal_order: TraversalOrder;
  status: "in_progress" | "completed";
  coverage_pct: number;
  covered_atoms_count: number;
  total_atoms_count: number;
  covered_units_count: number;
  total_units_count: number;
  sessions_count: number;
  avg_score_out_of_20: number | null;
  started_at: string;
  completed_at: string | null;
  updated_at: string;
}

export interface QcmTrackSessionSummary {
  id: string;
  track_id: string | null;
  segment_id: string;
  cycle_number: number;
  session_number: number;
  custom_title: string;
  mode: QcmModeV2;
  session_kind: QcmTrackSessionKind;
  covered_unit_indices: number[];
  injected_missed_count: number;
  score_out_of_20: number | null;
  answered_count: number;
  total_questions: number;
  avg_rigor_score: number | null;
  status: "in_progress" | "completed";
  created_at: string;
  completed_at: string | null;
}

export interface QcmTrackSessionFull extends QcmTrackSessionSummary {
  course_hash: string;
  target_atom_ids: string[];
  questions: ServerQuestionV2[];
  user_answers: Record<string, unknown>;
}

export interface CycleCoverageSnapshot {
  totalAtoms: number;
  coveredAtoms: number;
  totalUnits: number;
  coveredUnits: number;
  coveragePct: number;
  isFullyCovered: boolean;
  remainingAtomsCount: number;
  remainingUnitIndices: number[];
}

export interface CourseTrackOverview {
  courseHash: string;
  tracks: QcmPartTrackRecord[];
  cycles: QcmCoverageCycleRecord[];
  sessions: QcmTrackSessionSummary[];
}

export interface PartTrackViewModel {
  segmentId: string;
  segmentIndex: number;
  partTitle: string;
  sourceKind: "slide" | "page" | "section";
  startUnit: number;
  endUnit: number;
  track: QcmPartTrackRecord | null;
  activeCycleNumber: number;
  traversalOrder: TraversalOrder;
  coveragePct: number;
  coveredAtomsCount: number;
  totalAtomsCount: number;
  coveredUnitsCount: number;
  totalUnitsCount: number;
  isActiveCycleCompleted: boolean;
  completedCyclesCount: number;
  pendingMissedCount: number;
  /** Cycles archivés + actif, triés C1 -> CN pour le rail de pastilles cliquables */
  cycles: QcmCoverageCycleRecord[];
  /** Sessions regroupées par numéro de cycle (cycleNumber -> sessions décroissantes) */
  sessionsByCycle: Record<number, QcmTrackSessionSummary[]>;
  allSessionsCount: number;
}
