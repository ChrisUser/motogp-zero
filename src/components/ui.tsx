"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export function IconButton({ icon, label, onClick, pressed }: {
  icon: IconName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={`flex size-9 items-center justify-center rounded bg-surface-elevated transition-colors hover:bg-border-subtle hover:text-text-primary lg:size-8 ${
        pressed === false ? "text-text-secondary/70" : "text-text-secondary"
      }`}
    >
      <Icon name={icon} />
    </button>
  );
}

export interface Tab<T extends string> {
  id: T;
  label: string;
}

/** Tab list with roving focus; the caller renders the panel */
export function Tabs<T extends string>({ tabs, active, onChange, label, panelId, large }: {
  tabs: readonly Tab<T>[];
  active: T;
  onChange: (id: T) => void;
  label: string;
  panelId: string;
  large?: boolean;
}) {
  const list = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: React.KeyboardEvent) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    const index = (tabs.findIndex((t) => t.id === active) + step + tabs.length) % tabs.length;
    onChange(tabs[index].id);
    (list.current?.children[index] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={list} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={large ? "flex w-full" : "flex gap-3"}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${panelId}-${tab.id}`}
          aria-selected={tab.id === active}
          aria-controls={panelId}
          tabIndex={tab.id === active ? 0 : -1}
          onClick={() => onChange(tab.id)}
          className={`focus-inset font-semibold transition-colors ${large ? "h-12 flex-1 text-sm" : "h-9 text-xs"} ${
            tab.id === active
              ? "text-text-primary shadow-[inset_0_-2px_0_var(--accent-fill)]"
              : "text-text-secondary hover:text-text-primary"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="mx-auto max-w-xs px-4 py-8 text-center text-sm text-text-secondary">{children}</p>;
}

/** Native modal dialog: focus trap, Escape and inert background for free */
export function Dialog({ title, onClose, children, wide }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className={`m-auto max-h-[85dvh] w-[calc(100%-2rem)] overflow-hidden rounded-lg border border-border-subtle bg-surface text-text-primary ${
        wide ? "max-w-3xl" : "max-w-sm"
      }`}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between border-b border-border-subtle py-2 pr-2 pl-4">
          <h2 className="font-semibold">{title}</h2>
          <IconButton icon="close" label="Close" onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
