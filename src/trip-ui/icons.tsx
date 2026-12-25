import type { ReactNode } from "react";

import type { TabId } from "./tab-ids";

function Icon({ children, className = "size-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const TAB_ICONS: Record<TabId, ReactNode> = {
  checklist: (
    <Icon>
      <path d="m4 6 1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6.5h8M12 12.5h8M12 18.5h8" />
    </Icon>
  ),
  schedule: (
    <Icon>
      <path d="M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1ZM4 10h16M8 3.5v4M16 3.5v4" />
    </Icon>
  ),
  expenses: (
    <Icon>
      <path d="M6 3.5h12V20l-3-1.8-3 1.8-3-1.8L6 20ZM9.5 8.5h5M9.5 12.5h5" />
    </Icon>
  ),
  settle: (
    <Icon>
      <path d="M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19" />
    </Icon>
  ),
  group: (
    <Icon>
      <path d="M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 19.5a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.3" />
    </Icon>
  ),
};

export const PencilIcon = () => (
  <Icon className="size-5">
    <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />
  </Icon>
);
