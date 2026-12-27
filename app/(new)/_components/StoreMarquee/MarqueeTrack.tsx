"use client";

import { useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import { Pause, Play } from "lucide-react";
import { trackEvent } from "@/firebase/client";
import { cn } from "@/lib/utils";
import type { MarqueeItem } from "@/utils/marquee";
import styles from "./StoreMarquee.module.css";

/** The page the row is on, sent with `marquee_store_click`. */
export type MarqueePage = "home" | "store_list" | "digital_assets";

const PIXELS_PER_SECOND = 45;

/**
 * The cards of the 跑馬燈. The server HTML is a still row; once mounted it
 * scrolls, but only when the cards are wider than the space.
 */
export default function MarqueeTrack({
  items,
  page,
}: {
  items: MarqueeItem[];
  page: MarqueePage;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLUListElement>(null);
  // * seconds per loop; null = everything fits, so it stands still
  const [duration, setDuration] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [keyboardFocus, setKeyboardFocus] = useState(false);

  useEffect(() => {
    const viewport = viewportRef.current;
    const group = groupRef.current;
    if (!viewport || !group) return;

    // * less motion: starts paused, the button still plays it
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setPaused(true);

    // * also fires when a web font loads and changes the cards' width
    const observer = new ResizeObserver(() => {
      const width = group.offsetWidth;
      setDuration(
        width > viewport.clientWidth ? width / PIXELS_PER_SECOND : null,
      );
    });
    observer.observe(viewport);
    observer.observe(group);
    return () => observer.disconnect();
  }, []);

  const resetScroll = () => viewportRef.current?.scrollTo({ left: 0 });

  // * Tab: back to the start position and bring the focused card into view (a
  // * card that has already scrolled past can't be reached otherwise). Not on
  // * mouse focus — the row would jump away under the click.
  const handleFocus = (event: React.FocusEvent<HTMLElement>) => {
    const card = event.target;
    if (!card.matches(":focus-visible")) return;
    setKeyboardFocus(true);
    requestAnimationFrame(() =>
      card.scrollIntoView({ block: "nearest", inline: "nearest" }),
    );
  };

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setKeyboardFocus(false);
    if (keyboardFocus) resetScroll();
  };

  const moves = duration !== null;

  return (
    <>
      <div
        ref={viewportRef}
        className={cn(styles.viewport, moves && paused && styles.scrollable)}
        onFocus={handleFocus}
        onBlur={handleBlur}
      >
        <div
          className={cn(
            styles.track,
            moves && !keyboardFocus && styles.moving,
            paused && styles.paused,
          )}
          style={moves ? { animationDuration: `${duration}s` } : undefined}
        >
          <ul ref={groupRef} className={styles.group}>
            <Cards items={items} page={page} />
          </ul>
          {/* the same cards again, so the loop has no gap */}
          {moves && (
            <ul className={styles.group} aria-hidden>
              <Cards items={items} page={page} copy />
            </ul>
          )}
        </div>
      </div>
      {moves && (
        <button
          type="button"
          className={styles.toggle}
          aria-label={paused ? "播放跑馬燈" : "暫停跑馬燈"}
          onClick={() => {
            setPaused(!paused);
            resetScroll();
          }}
        >
          {paused ? (
            <Play size={14} fill="currentColor" aria-hidden />
          ) : (
            <Pause size={14} fill="currentColor" aria-hidden />
          )}
        </button>
      )}
    </>
  );
}

// * prefetch off: scrolling would otherwise request every store page in turn
function Cards({
  items,
  page,
  copy = false,
}: {
  items: MarqueeItem[];
  page: MarqueePage;
  copy?: boolean;
}) {
  const tabIndex = copy ? -1 : undefined;
  return (
    <>
      {items.map(({ id, name, place, price }) => (
        <li key={id}>
          <NextLink
            href={`/store/${id}`}
            prefetch={false}
            tabIndex={tabIndex}
            className={styles.ticket}
            onClick={() =>
              trackEvent("marquee_store_click", { store_id: id, page })
            }
          >
            {place && <span className={styles.place}>{place}</span>}
            <b className={styles.name}>{name}</b>
            <span className={styles.price}>{price}</span>
          </NextLink>
        </li>
      ))}
      <li>
        <NextLink
          href="/acceleration"
          prefetch={false}
          tabIndex={tabIndex}
          className={styles.slot}
          onClick={() =>
            trackEvent("acceleration_cta_click", { plan: "marquee" })
          }
        >
          讓你的店出現在這裡 →
        </NextLink>
      </li>
    </>
  );
}
