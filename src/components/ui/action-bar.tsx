"use client";

import type { ReactNode } from "react";
import { Button, Menu, type MenuEntry } from "glisse";

export interface SecondaryAction {
  label: string;
  onSelect: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

export interface ActionBarProps {
  /** Keep this to at most two actions on phones, per the design brief. */
  primaryActions: ReactNode;
  secondaryActions?: readonly SecondaryAction[];
}

/**
 * Primary actions stay inline; secondary ones collapse into a glass menu on
 * phones and tablets and sit inline only from `lg` up.
 */
export function ActionBar({ primaryActions, secondaryActions = [] }: ActionBarProps) {
  const menuItems: MenuEntry[] = secondaryActions.map((action) => ({
    label: action.label,
    onSelect: action.onSelect,
    destructive: action.destructive,
    disabled: action.disabled,
  }));

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">{primaryActions}</div>

      {secondaryActions.length > 0 ? (
        <>
          <div className="hidden items-center gap-2 lg:flex">
            {secondaryActions.map((action) => (
              <Button
                key={action.label}
                variant="glass"
                size="lg"
                disabled={action.disabled}
                onClick={action.onSelect}
              >
                {action.label}
              </Button>
            ))}
          </div>
          <div className="lg:hidden">
            <Menu aria-label="عملیات بیشتر" items={menuItems} />
          </div>
        </>
      ) : null}
    </div>
  );
}
