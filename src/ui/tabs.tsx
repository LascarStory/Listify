"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

export type Tab<T extends string> = {
  id: T;
  label: ReactNode;
  icon: ReactNode;
  panel: ReactNode;
};

/**
 * Tabs that follow the WAI-ARIA pattern: arrow keys move, the panel follows focus.
 * On phones they sit at the bottom edge, within reach of a thumb.
 */
export function Tabs<T extends string>({
  label,
  tabs,
  active,
  onChange,
}: {
  label: string;
  tabs: readonly Tab<T>[];
  active: T;
  onChange: (id: T) => void;
}) {
  const baseId = useId();
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0]!;

  const onKeyDown = (event: KeyboardEvent) => {
    const index = tabs.indexOf(current);
    const target = {
      ArrowRight: tabs[(index + 1) % tabs.length],
      ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length],
      Home: tabs[0],
      End: tabs[tabs.length - 1],
    }[event.key];
    if (!target) return;
    event.preventDefault();
    onChange(target.id);
    buttons.current.get(target.id)?.focus();
  };

  return (
    <>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:sticky sm:top-0 sm:bottom-auto sm:border-t-0 sm:border-b sm:bg-canvas sm:pb-0"
      >
        {tabs.map((tab) => {
          const selected = tab.id === current.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                if (node) buttons.current.set(tab.id, node);
                else buttons.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-xs font-semibold sm:-mb-px sm:min-h-12 sm:border-b-2 sm:px-2 sm:text-base ${
                selected
                  ? "text-accent sm:border-accent-solid sm:text-ink"
                  : "border-transparent text-ink-muted"
              }`}
            >
              <span className="sm:hidden">{tab.icon}</span>
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel-${current.id}`}
        aria-labelledby={`${baseId}-tab-${current.id}`}
        tabIndex={0}
        className="py-6 pb-28 sm:pb-6"
      >
        {current.panel}
      </div>
    </>
  );
}
