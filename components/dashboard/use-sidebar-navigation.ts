"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useUser } from "@/hooks/use-user";
import { getWorkspaceScopeKey } from "@/lib/runtime-context";

export function useSidebarNavigation(mode: "desktop" | "mobile") {
  const { user, isLoaded } = useUser();
  const key = isLoaded ? 'hive-sidebar:' + getWorkspaceScopeKey() + ':' + (user?.id ?? 'guest') + ':' + mode : null;
  const [preferences, setPreferences] = useState<{ key: string; groups: string[] } | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const [navElement, setNavElement] = useState<HTMLElement | null>(null);
  const attachNav = useCallback((node: HTMLElement | null) => {
    navRef.current = node;
    setNavElement(node);
  }, []);
  const treeScroll = useRef(0);
  const searchQuery = useRef("");
  const currentNav = useRef<HTMLElement | null>(null);
  const lastReveal = useRef("");
  const selectedResult = useRef<{ route: string; href: string } | null>(null);
  const restore = useRef(true);
  const [query, setQuery] = useState("");

  useLayoutEffect(() => {
    if (!key) return;
    let groups: string[] = [];
    treeScroll.current = 0;
    try {
      const expanded: unknown = JSON.parse(window.localStorage.getItem(key + ':groups') ?? '[]');
      if (Array.isArray(expanded)) groups = expanded.filter((value): value is string => typeof value === "string");
      treeScroll.current = Math.max(0, Number(window.localStorage.getItem(key + ':scroll')) || 0);
    } catch {
      // Sidebar state still works in memory if storage is unavailable.
    }
    restore.current = true;
    lastReveal.current = "";
    setPreferences({ key, groups });
  }, [key]);

  useEffect(() => {
    if (!key || preferences?.key !== key) return;
    try {
      window.localStorage.setItem(key + ':groups', JSON.stringify(preferences.groups));
    } catch {}
  }, [key, preferences]);

  const search = useCallback((value: string) => {
    const next = value.trim();
    const nav = navRef.current;
    if (nav && !searchQuery.current && next) treeScroll.current = nav.scrollTop;
    if (!next && searchQuery.current) restore.current = true;
    if (next && next !== searchQuery.current && nav) nav.scrollTop = 0;
    searchQuery.current = next;
    setQuery(value);
  }, []);

  const selectResult = (route: string, href: string) => {
    selectedResult.current = { route, href };
    lastReveal.current = "";
    search("");
  };

  const groups = preferences?.key === key ? preferences?.groups ?? [] : [];
  const ready = key !== null && preferences?.key === key;

  const openGroups = useCallback((keys: string[]) => setPreferences((current) => {
    if (!current || current.key !== key || keys.every((group) => current.groups.includes(group))) return current;
    return { ...current, groups: [...new Set([...current.groups, ...keys])] };
  }), [key]);

  const setGroup = (group: string, value: boolean | ((current: boolean) => boolean)) => setPreferences((current) => {
    if (!current || current.key !== key) return current;
    const open = current.groups.includes(group);
    const next = typeof value === "function" ? value(open) : value;
    if (next === open) return current;
    return { ...current, groups: next ? [...current.groups, group] : current.groups.filter((item) => item !== group) };
  });

  const rememberScroll = () => {
    if (!ready || !navRef.current || searchQuery.current || restore.current) return;
    treeScroll.current = navRef.current.scrollTop;
    try {
      window.localStorage.setItem(key + ':scroll', String(treeScroll.current));
    } catch {}
  };

  function syncMenu(route: string, activeHref: string | undefined, visible = true) {
    if (!visible) {
      currentNav.current = null;
      restore.current = true;
      return;
    }
    const nav = navElement;
    if (!ready || !nav || nav.clientHeight === 0) return;
    if (nav !== currentNav.current) {
      currentNav.current = nav;
      restore.current = true;
      lastReveal.current = "";
    }
    if (searchQuery.current) return;
    if (restore.current) {
      nav.scrollTop = treeScroll.current;
      restore.current = false;
    }

    const result = selectedResult.current;
    if (result?.route === route && result.href !== activeHref) return;
    selectedResult.current = null;
    const revealKey = route + '|' + (activeHref ?? '');
    if (!activeHref || lastReveal.current === revealKey) return;
    const active = [...nav.querySelectorAll<HTMLAnchorElement>('a[aria-current="page"]')]
      .find((link) => link.getAttribute('href') === activeHref);
    if (!active) return;
    lastReveal.current = revealKey;
    try {
      if (window.localStorage.getItem("hive_tour_running") === "true") return;
    } catch {}
    if (document.querySelector(".react-joyride__spotlight, .react-joyride__tooltip")) return;

    // Keep the scroll container stationary when the destination is already visible.
    const viewport = nav.getBoundingClientRect();
    const link = active.getBoundingClientRect();
    if (link.top < viewport.top) nav.scrollTop += link.top - viewport.top - 4;
    else if (link.bottom > viewport.bottom) nav.scrollTop += link.bottom - viewport.bottom + 4;
  }

  return { groups, ready, openGroups, setGroup, navRef, attachNav, rememberScroll, syncMenu, query, search, selectResult };
}
