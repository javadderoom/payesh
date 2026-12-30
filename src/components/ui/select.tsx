"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { normalizeDigits, normalizePersianText } from "@/core/normalization";

export interface SelectItem {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  /** Options in display order; an item with an empty value reads as the placeholder. */
  items: readonly SelectItem[];
  /** Form field name: a hidden input carries the value into GET and action forms. */
  name?: string;
  /** Selected value when controlled. */
  value?: string;
  /** Initial value when uncontrolled; the first item when omitted. */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Enable in-dropdown search (defaults to true when there are more than 12 items). */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Optional quick-add handler shown at the bottom of the dropdown for admins. */
  onQuickAdd?: (initialLabel: string) => void;
  quickAddLabel?: string;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  id?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "h-7 gap-1.5 px-2.5 text-xs",
  md: "h-8 gap-2 px-3 text-[13px]",
  lg: "h-10 gap-2 px-3.5 text-sm",
};

interface Placement {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  side: "top" | "bottom";
  maxHeight: number;
}

/**
 * A glass pop-up choice of our own design instead of the browser's list.
 * The trigger is a combobox button and the panel is an ARIA listbox, so the
 * keyboard, screen readers and forms (through the hidden input) keep working
 * while the open list gets the app's frosted look.
 */
export function Select({
  items,
  name,
  value: valueProp,
  defaultValue,
  onValueChange,
  searchable,
  searchPlaceholder = "جستجو…",
  onQuickAdd,
  quickAddLabel = "افزودن مورد جدید",
  size = "md",
  disabled = false,
  id,
  className = "",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: SelectProps) {
  const baseId = useId();
  const triggerId = id ?? `${baseId}-trigger`;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const initialValue = defaultValue ?? items[0]?.value ?? "";
  const initialRef = useRef(initialValue);
  initialRef.current = initialValue;

  const [innerValue, setInnerValue] = useState(initialValue);
  const isControlled = valueProp !== undefined;
  const value = isControlled ? valueProp : innerValue;

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const [placement, setPlacement] = useState<Placement | null>(null);
  // Inside a native dialog (the phone filter sheet) a fixed popover would be
  // painted under the dialog's top layer, so the list opens inline instead.
  const [inline, setInline] = useState(false);

  const showSearch = searchable ?? items.length > 12;
  const normalizedQuery = showSearch
    ? normalizeDigits(normalizePersianText(searchQuery)).toLowerCase()
    : "";
  const visibleItems = normalizedQuery
    ? items.filter((item) => {
        const haystack = normalizeDigits(
          normalizePersianText(item.label)
        ).toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : items;

  const selectedIndex = items.findIndex((item) => item.value === value);
  const selectedItem =
    selectedIndex >= 0 ? items[selectedIndex] : value === "" ? items[0] : undefined;

  const setValue = useCallback(
    (next: string) => {
      if (!isControlled) setInnerValue(next);
      onValueChange?.(next);
    },
    [isControlled, onValueChange]
  );

  const measure = useCallback((): Placement | null => {
    const trigger = triggerRef.current;
    if (!trigger) return null;

    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const side: Placement["side"] =
      spaceBelow >= 220 || spaceBelow >= spaceAbove ? "bottom" : "top";
    const room = side === "bottom" ? spaceBelow : spaceAbove;
    const maxHeight = Math.max(140, Math.min(340, room));
    const width = Math.min(
      Math.max(rect.width, 220),
      viewportWidth - margin * 2
    );
    const left = Math.min(
      Math.max(rect.left, margin),
      viewportWidth - margin - width
    );

    return {
      left,
      width,
      side,
      maxHeight,
      top: side === "bottom" ? rect.bottom + gap : undefined,
      bottom: side === "top" ? viewportHeight - rect.top + gap : undefined,
    };
  }, []);

  const openPanel = useCallback(() => {
    setSearchQuery("");
    const selected = items.findIndex((item) => item.value === value);
    const firstEnabled = items.findIndex((item) => !item.disabled);
    setActiveIndex(
      selected >= 0 && !items[selected]?.disabled ? selected : firstEnabled
    );
    setInline(Boolean(triggerRef.current?.closest("dialog")));
    setPlacement(measure());
    setOpen(true);
  }, [items, measure, value]);

  const choose = useCallback(
    (index: number) => {
      const item = visibleItems[index];
      if (!item || item.disabled) return;
      if (item.value !== value) setValue(item.value);
      setOpen(false);
      setSearchQuery("");
      triggerRef.current?.focus();
    },
    [setValue, value, visibleItems]
  );

  // A form reset (after a successful save, for example) must also reset the
  // value we show, not only the hidden input the browser knows about.
  useEffect(() => {
    if (isControlled) return;
    const form = triggerRef.current?.form;
    if (!form) return;
    const onReset = () =>
      window.setTimeout(() => setInnerValue(initialRef.current), 0);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, [isControlled]);

  // Close on a press outside the trigger and the panel.
  useEffect(() => {
    if (!open) return;
    if (showSearch) {
      window.setTimeout(() => searchRef.current?.focus(), 0);
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, showSearch]);

  // Keep the fixed panel glued to the trigger while a page or sheet scrolls.
  useEffect(() => {
    if (!open) return;
    const update = () => setPlacement(measure());
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, measure]);

  // The keyboard moves a highlight, not the focus, so follow it in the list.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    document
      .getElementById(optionId(activeIndex))
      ?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex, baseId]);

  const moveActive = (step: 1 | -1) => {
    if (!visibleItems.length) return;
    let cursor =
      activeIndex >= 0 ? activeIndex : step === 1 ? -1 : visibleItems.length;
    for (let count = 0; count < visibleItems.length; count += 1) {
      cursor = (cursor + step + visibleItems.length) % visibleItems.length;
      if (!visibleItems[cursor].disabled) {
        setActiveIndex(cursor);
        return;
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (disabled) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (open) moveActive(1);
        else openPanel();
        break;
      case "ArrowUp":
        event.preventDefault();
        if (open) moveActive(-1);
        else openPanel();
        break;
      case "Home":
        if (open && event.target !== searchRef.current) {
          event.preventDefault();
          setActiveIndex(visibleItems.findIndex((item) => !item.disabled));
        }
        break;
      case "End":
        if (open && event.target !== searchRef.current) {
          event.preventDefault();
          const last = [...visibleItems]
            .reverse()
            .findIndex((item) => !item.disabled);
          if (last >= 0) setActiveIndex(visibleItems.length - 1 - last);
        }
        break;
      case "Enter":
      case " ":
        if (open && event.target === searchRef.current && event.key === " ") {
          return;
        }
        if (open) {
          event.preventDefault();
          choose(activeIndex);
        } else if (event.key === " ") {
          event.preventDefault();
          openPanel();
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          triggerRef.current?.focus();
        }
        break;
      case "Tab":
        if (open) setOpen(false);
        break;
      default: {
        // Jump to the next option that starts with the typed letter.
        if (
          !open ||
          event.target === searchRef.current ||
          event.key.length !== 1 ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey
        ) {
          return;
        }
        const char = event.key.toLocaleLowerCase("fa");
        const start = activeIndex >= 0 ? activeIndex + 1 : 0;
        for (let offset = 0; offset < visibleItems.length; offset += 1) {
          const index = (start + offset) % visibleItems.length;
          const item = visibleItems[index];
          if (
            !item.disabled &&
            item.label.toLocaleLowerCase("fa").startsWith(char)
          ) {
            setActiveIndex(index);
            return;
          }
        }
      }
    }
  };

  const hasValue = selectedItem !== undefined && selectedItem.value !== "";

  const listMaxHeight = Math.max(
    96,
    (inline ? 260 : (placement?.maxHeight ?? 320)) -
      (showSearch ? 48 : 0) -
      (onQuickAdd ? 44 : 0) -
      12
  );

  const optionsList = (
    <>
      {showSearch ? (
        <div className="border-b border-slate-200/60 p-1.5">
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-slate-400"
            />
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              onClick={(event) => event.preventDefault()}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-8 w-full rounded-xl border border-slate-200/70 bg-white/80 pe-2.5 ps-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/20"
            />
          </div>
        </div>
      ) : null}

      <ul
        id={listboxId}
        role="listbox"
        aria-labelledby={triggerId}
        className="overflow-y-auto p-1.5"
        style={{ maxHeight: listMaxHeight }}
      >
        {visibleItems.length === 0 ? (
          <li className="px-3 py-2 text-xs text-slate-500">
            گزینه‌ای پیدا نشد
          </li>
        ) : (
          visibleItems.map((item, index) => {
            const isActive = index === activeIndex;
            const isSelected = item.value === value;
            return (
              <li
                key={item.value}
                id={optionId(index)}
                role="option"
                aria-selected={isSelected}
                aria-disabled={item.disabled || undefined}
                data-active={isActive || undefined}
                data-selected={isSelected || undefined}
                onPointerEnter={() => {
                  if (!item.disabled) setActiveIndex(index);
                }}
                onClick={(event) => {
                  // The inline panel sits inside a <label>: stop the label from
                  // re-activating the trigger after the option is chosen.
                  event.preventDefault();
                  choose(index);
                }}
                className={[
                  "flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors max-sm:py-2.5",
                  item.disabled
                    ? "cursor-not-allowed opacity-40"
                    : "cursor-pointer",
                  isActive
                    ? "bg-sky-500/15 text-slate-900"
                    : isSelected
                      ? "bg-sky-500/10 text-sky-900"
                      : "text-slate-700",
                  isSelected ? "font-medium" : "",
                ].join(" ")}
              >
                <span className="min-w-0 flex-1 leading-6 break-words">
                  {item.label}
                </span>
                {isSelected ? (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-sky-600"
                  />
                ) : null}
              </li>
            );
          })
        )}
      </ul>

      {onQuickAdd ? (
        <div className="border-t border-slate-200/60 p-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              const initial = searchQuery.trim();
              setOpen(false);
              setSearchQuery("");
              onQuickAdd(initial);
            }}
            className="flex w-full items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-sky-800 transition-colors hover:bg-sky-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="truncate">
              {searchQuery.trim()
                ? `افزودن «${searchQuery.trim()}»`
                : quickAddLabel}
            </span>
          </button>
        </div>
      ) : null}
    </>
  );

  const panelClasses = [
    "select-panel flex flex-col overflow-hidden rounded-2xl",
    "border border-white/70 bg-white/80",
    "shadow-[0_24px_60px_-24px_rgb(2_32_71/0.5),inset_0_1px_0_rgb(255_255_255/0.9)]",
    "backdrop-blur-2xl",
  ].join(" ");

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={
          open && activeIndex >= 0 ? optionId(activeIndex) : undefined
        }
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        onKeyDown={handleKeyDown}
        className={[
          "group relative flex w-full items-center justify-between rounded-full border text-start",
          "border-white/60 bg-white/50 text-slate-700",
          "shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_1px_3px_rgb(2_32_71/0.06)] backdrop-blur-md",
          "transition-[background-color,border-color,box-shadow] duration-200",
          "hover:bg-white/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/40",
          "disabled:cursor-not-allowed disabled:opacity-45",
          open
            ? "border-sky-300/80 bg-white/70 ring-2 ring-sky-400/25"
            : "",
          SIZE_CLASSES[size],
          className,
        ].join(" ")}
      >
        <span
          className={[
            "min-w-0 flex-1 truncate",
            hasValue ? "text-slate-800" : "text-slate-500",
          ].join(" ")}
        >
          {selectedItem?.label ?? "گزینه‌ای نیست"}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={[
            "h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200",
            open ? "rotate-180" : "",
          ].join(" ")}
        />
      </button>

      {name && !disabled ? (
        <input type="hidden" name={name} value={value} />
      ) : null}

      {open && inline ? (
        <div
          ref={panelRef}
          dir="rtl"
          className={`relative z-10 mt-1.5 w-full ${panelClasses}`}
        >
          {optionsList}
        </div>
      ) : null}

      {open && !inline && placement
        ? createPortal(
            <div
              ref={panelRef}
              dir="rtl"
              data-side={placement.side}
              className={`fixed z-[80] ${panelClasses}`}
              style={{
                left: placement.left,
                width: placement.width,
                top: placement.top,
                bottom: placement.bottom,
              }}
            >
              {optionsList}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
