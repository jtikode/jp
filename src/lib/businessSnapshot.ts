import { db } from "@/lib/db";

// The owner's written business picture shown on the admin dashboard. All of it
// (text and figures) is kept in the database, never in this repository.
//
// Text may use {outstanding}, {over60}, {over90} and {profitTimes}; they are
// filled with live figures when the page is drawn.
export interface BusinessSnapshotContent {
  asOf: string;
  headline: string;
  intro: string;
  flow: { from: FlowBox; me: FlowBox; to: FlowBox[] };
  /** Extra note under a business line in the outstanding table, by line key. */
  lineNotes: Record<string, string>;
  /** A year's profit in rupees, for {profitTimes}. */
  yearlyProfit: number;
  numbers: { value: string; label: string }[];
  split: { title: string; parts: { amount: number; label: string }[]; note: string };
  goal: string;
  monthly: { title: string; labels: string[]; series: { name: string; values: number[] }[]; note: string };
  good: { title: string; text: string }[];
  problems: { title: string; text: string; why: string }[];
  tasksNote: string;
  tasks: { when: string; items: { task: string; who: string; done: string }[] }[];
  scripts: { to: string; text: string }[];
  questions: { q: string; a: string }[];
  sources: string[];
}

interface FlowBox {
  title: string;
  text: string;
}

export async function loadBusinessSnapshot(orgId: string): Promise<BusinessSnapshotContent | null> {
  const row = await db.businessSnapshot.findUnique({ where: { orgId } });
  return (row?.content as unknown as BusinessSnapshotContent) ?? null;
}
