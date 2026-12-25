/**
 * "each": every member does it for themselves (pack a passport).
 * "one": done as soon as anyone does it (book the rental car).
 */
export const ITEM_KINDS = ["each", "one"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export type ItemProgress = { done: number; needed: number; complete: boolean };

export function itemProgress(
  kind: ItemKind,
  checkedBy: readonly string[],
  memberIds: readonly string[],
): ItemProgress {
  const members = new Set(memberIds);
  const done = new Set(checkedBy.filter((id) => members.has(id))).size;
  const needed = kind === "one" ? 1 : members.size;
  return { done: Math.min(done, needed), needed, complete: needed > 0 && done >= needed };
}

/** Whether an item is still waiting for this member to act. */
export function isWaitingFor(
  item: { kind: ItemKind; checkedBy: readonly string[]; assigneeId: string | null },
  memberId: string,
): boolean {
  if (item.kind === "each") return !item.checkedBy.includes(memberId);
  if (item.checkedBy.length > 0) return false;
  return item.assigneeId === null || item.assigneeId === memberId;
}

export type DraftItem = { text: string; date: string | null };

export const MAX_ITEM_TEXT = 200;

const HEADING = /^#{1,6}\s+(.*)$/;
const LIST_ITEM = /^[-*+]\s+(?:\[[ xX]\]\s+)?(.*)$/;
const ISO_DATE = /\b(\d{4})-(\d{2})-(\d{2})\b/;

/**
 * Reads a pasted Markdown list. `- ` lines become items. A heading that
 * contains a date (2027-01-03) dates the items below it; any other heading
 * clears the date. Everything else is ignored.
 */
export function parseMarkdownChecklist(markdown: string): DraftItem[] {
  const items: DraftItem[] = [];
  let date: string | null = null;

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    const heading = HEADING.exec(line);
    if (heading) {
      date = validDate(ISO_DATE.exec(heading[1]!)?.[0]);
      continue;
    }
    const text = LIST_ITEM.exec(line)?.[1]?.trim().slice(0, MAX_ITEM_TEXT);
    if (text) items.push({ text, date });
  }
  return items;
}

function validDate(value: string | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : null;
}
