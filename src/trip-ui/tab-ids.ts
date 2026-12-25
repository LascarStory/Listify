export const TAB_IDS = ["checklist", "schedule", "expenses", "settle", "group"] as const;
export type TabId = (typeof TAB_IDS)[number];

export const isTabId = (value: unknown): value is TabId => TAB_IDS.includes(value as TabId);
