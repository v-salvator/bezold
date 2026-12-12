"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// The nav's link row below lg: it scrolls sideways when the links don't fit
// (no wrapping, no visible scrollbar) and stays centred when they do. On load
// the current page's link is scrolled into view, so a tab past the right edge
// is never hidden on its own page.
export default function NavScrollRow({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const row = rowRef.current;
    const active = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !active) return;
    // * centre the active link without scrolling the page itself
    row.scrollLeft =
      active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, []);

  return (
    <div
      ref={rowRef}
      className={cn(
        "overflow-x-auto overscroll-x-contain",
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}
