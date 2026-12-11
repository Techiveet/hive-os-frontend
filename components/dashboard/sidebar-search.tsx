"use client";

import { useRef } from "react";
import Link from "next/link";
import { FileType, Mail, MessageCircle, RefreshCcw, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SidebarNavItem } from "./nav";
import { getModuleById } from "@/modules";

type Translate = (key: string, fallback: string) => string;
type SearchResult = { item: SidebarNavItem; label: string; section: string; score: number };

const normalize = (value: string) =>
  value.normalize("NFKD").toLowerCase().replace(/\p{Mark}/gu, "").replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();

export function sidebarAppItems(converter: boolean, mail: boolean, chat: boolean): SidebarNavItem[] {
  const apps = [
    ...(converter ? [
      { href: "/dashboard/tools/converters", translationKey: "nav.tools_converters", fallbackLabel: "Converters", icon: RefreshCcw },
      { href: "/dashboard/tools/converter", translationKey: "nav.tools_converter", fallbackLabel: "HTML to PDF", icon: FileType },
    ] : []),
    ...(mail ? [{ href: "/dashboard/mail", translationKey: "nav.mail", fallbackLabel: "Internal Mail", icon: Mail }] : []),
    ...(chat ? [{ href: "/dashboard/chat", translationKey: "nav.chat", fallbackLabel: "Real-time Chat", icon: MessageCircle }] : []),
  ];

  return apps.map((app) => ({ ...app, moduleId: "core", placement: "primary", sidebarApp: true }));
}

export function findSidebarResults(items: SidebarNavItem[], query: string, t: Translate): SearchResult[] {
  const phrase = normalize(query);
  if (!phrase) return [];
  const words = phrase.split(" ");
  const results = new Map<string, SearchResult>();

  for (const item of items) {
    const label = t(item.translationKey, item.fallbackLabel);
    const module = getModuleById(item.moduleId);
    const section = item.sidebarApp
      ? t("nav.apps_tools", "Apps & Tools")
      : module?.name ?? "";
    const name = normalize(label + " " + item.fallbackLabel);
    const terms = normalize([label, item.fallbackLabel, section, item.href.split("?")[0].split("/").slice(2).join(" ")].join(" "));
    if (!words.every((word) => terms.includes(word))) continue;
    const score = normalize(label) === phrase ? 0 : name.includes(phrase) ? 1
      : words.every((word) => name.includes(word)) ? 2 : 3;
    const existing = results.get(item.href);
    if (!existing || score < existing.score) results.set(item.href, { item, label, section, score });
  }

  return [...results.values()].sort((a, b) => a.score - b.score);
}

export function SidebarSearchInput({ query, onChange, nav, label, placeholder }: {
  query: string;
  onChange: (value: string) => void;
  nav: React.RefObject<HTMLElement | null>;
  label: string;
  placeholder: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div id="tour-sidebar-search" className="relative mt-3 shrink-0 px-1">
      <label>
        <span className="sr-only">{label}</span>
        <input
          ref={input}
          type="search"
          placeholder={placeholder}
          value={query}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape" && query) {
              event.preventDefault();
              event.stopPropagation();
              onChange("");
            } else if (query.trim() && (event.key === "ArrowDown" || event.key === "Enter")) {
              const first = nav.current?.querySelector<HTMLAnchorElement>('[data-sidebar-search-result]');
              if (!first) return;
              event.preventDefault();
              if (event.key === "Enter") first.click();
              else first.focus();
            }
          }}
          className="hive-sidebar-search min-h-10 w-full rounded-xl py-2 pl-8 pr-11 text-[13px] font-semibold text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300 [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      {query && (
        <button
          type="button"
          onClick={() => { onChange(""); input.current?.focus(); }}
          className="absolute inset-y-0 right-1 grid w-10 place-items-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300"
          aria-label="Clear menu search"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export function SidebarSearchResults({ results, activeHref, onSelect, emptyLabel }: {
  results: SearchResult[];
  activeHref?: string;
  onSelect: (href: string) => void;
  emptyLabel: string;
}) {
  return results.length ? results.map(({ item, label, section }) => {
    const Icon = item.icon;
    const active = item.href === activeHref;
    return (
      <Link
        key={item.href}
        href={item.href}
        scroll={false}
        onNavigate={() => onSelect(item.href)}
        aria-current={active ? "page" : undefined}
        data-sidebar-search-result
        className={cn(
          "flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 dark:focus-visible:outline-blue-300",
          active ? "hive-sidebar-nav-active" : "hive-sidebar-nav-idle",
        )}
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 break-words">
          <span className="block">{label}</span>
          {section && section !== label && (
            <span className={cn("block text-xs", !active && "text-slate-600 dark:text-slate-300")}>{section}</span>
          )}
        </span>
      </Link>
    );
  }) : <p role="status" className="py-5 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">{emptyLabel}</p>;
}
