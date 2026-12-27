"use client";

import { useEffect, useMemo, useState } from "react";
import NextLink from "next/link";
import { Pause, Play } from "lucide-react";
import { trackEvent } from "@/firebase/client";
import useDigitalAssetsLaunched from "@/hooks/useDigitalAssetsLaunched";
import { digitalAssetsLaunchLabels } from "@/utils/digitalAsset";
import type { MarqueeItem, MarqueePage } from "@/utils/marquee";
import { cn } from "@/lib/utils";
import styles from "./LaunchBanner.module.css";

type BannerMessage = {
  key: string;
  tag: string;
  /** Narrow-screen versions (≤ 720px) — one line has to fit at 360px. */
  shortTag?: string;
  text: string;
  shortText: string;
  linkLabel: string;
  href: string;
  highlightTag?: boolean;
  /** Fires `sell_cta_click` with this location when set. */
  ctaLocation?: string;
};

const ROTATE_MS = 4000;
// * matches the CSS transition — the leaving message then waits below again
const TRANSITION_MS = 450;

function bannerMessages(launched: boolean): BannerMessage[] {
  const { date, weekday, time } = digitalAssetsLaunchLabels();
  return [
    launched
      ? {
          key: "digital-assets",
          tag: "NEW",
          text: "數位資產頂讓 正式上線",
          shortText: "數位資產頂讓 正式上線",
          linkLabel: "去看看 →",
          href: "/digital-assets",
          highlightTag: true,
        }
      : {
          key: "digital-assets",
          tag: `COMING ${date}`,
          shortTag: `${date} ${time}`,
          text: `數位資產頂讓 ${date}（${weekday}）${time}上線`,
          shortText: "數位資產頂讓上線",
          linkLabel: "搶先刊登 →",
          href: "/sell?type=digital",
          highlightTag: true,
          ctaLocation: "launch_banner",
        },
  ];
}

// * a new [] on every render would restart the memo
const NO_STORES: MarqueeItem[] = [];

export default function LaunchBannerRotator({
  serverLaunched,
  stores = NO_STORES,
  page,
  sticky = false,
}: {
  serverLaunched: boolean;
  /** 跑馬燈 stores, shown one by one after the announcement. */
  stores?: MarqueeItem[];
  /** Sent with `marquee_store_click`. */
  page?: MarqueePage;
  /** Stays at the top of the screen while the page scrolls. */
  sticky?: boolean;
}) {
  const launched = useDigitalAssetsLaunched(serverLaunched);
  const messages = useMemo(() => bannerMessages(launched), [launched]);
  const slideCount = messages.length + stores.length;

  // * active and leaving change together, so the old slide moves out in the
  // * same frame the new one moves in
  const [slide, setSlide] = useState<{
    activeIndex: number;
    leavingIndex: number | null;
  }>({ activeIndex: 0, leavingIndex: null });
  const { leavingIndex } = slide;
  // * a refresh can bring fewer stores than before
  const activeIndex = slide.activeIndex % slideCount;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);

  // * less motion: starts paused, the button still plays it
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setPaused(true);
  }, []);

  // * a lone slide must not rotate — 0 → 0 would mark it leaving and slide
  // * it out
  const rotates = slideCount > 1;
  const holds = paused || hovered || focused;
  useEffect(() => {
    if (holds || !rotates) return;
    const timer = setInterval(
      () =>
        setSlide((current) => {
          const currentIndex = current.activeIndex % slideCount;
          return {
            activeIndex: (currentIndex + 1) % slideCount,
            leavingIndex: currentIndex,
          };
        }),
      ROTATE_MS,
    );
    return () => clearInterval(timer);
  }, [holds, rotates, slideCount]);

  useEffect(() => {
    if (leavingIndex === null) return;
    const timer = setTimeout(
      () => setSlide((current) => ({ ...current, leavingIndex: null })),
      TRANSITION_MS,
    );
    return () => clearTimeout(timer);
  }, [leavingIndex]);

  const slideProps = (index: number) => {
    const isActive = index === activeIndex;
    return {
      className: cn(
        styles.item,
        isActive && styles.active,
        index === leavingIndex && !isActive && styles.leaving,
      ),
      "aria-hidden": !isActive,
      tabIndex: isActive ? undefined : -1,
    };
  };

  return (
    <div
      className={cn(
        styles.launch,
        rotates && styles.withControls,
        sticky && styles.sticky,
      )}
      role={stores.length > 0 ? "region" : undefined}
      aria-label={stores.length > 0 ? "熱門頂讓" : undefined}
    >
      {/* the pause button is outside: hovering it must not hold the slides */}
      <div
        className={styles.stage}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        {messages.map((message, index) => (
          <NextLink
            key={message.key}
            href={message.href}
            {...slideProps(index)}
            onClick={() => {
              if (message.ctaLocation)
                trackEvent("sell_cta_click", {
                  cta_location: message.ctaLocation,
                });
            }}
          >
            <span
              className={cn(styles.tag, message.highlightTag && styles.tagMus)}
            >
              <span className={styles.long}>{message.tag}</span>
              <span className={styles.short}>
                {message.shortTag ?? message.tag}
              </span>
            </span>
            <b className={styles.text}>
              <span className={styles.long}>{message.text}</span>
              <span className={styles.short}>{message.shortText}</span>
            </b>
            <span className={styles.cta}>
              <span className={styles.long}>{message.linkLabel}</span>
              <span className={styles.short}>→</span>
            </span>
          </NextLink>
        ))}
        {/* prefetch off: rotating would otherwise request every store page */}
        {stores.map(({ id, name, place, price }, index) => (
          <NextLink
            key={id}
            href={`/store/${id}`}
            prefetch={false}
            {...slideProps(messages.length + index)}
            onClick={() =>
              trackEvent("marquee_store_click", { store_id: id, page })
            }
          >
            <span className={cn(styles.tag, styles.tagMus)}>熱門頂讓</span>
            {place && <span className={styles.place}>{place}</span>}
            <b className={cn(styles.text, styles.name)}>{name}</b>
            <span className={styles.price}>{price}</span>
            <span className={cn(styles.cta, styles.long)}>看店家 →</span>
          </NextLink>
        ))}
      </div>

      {rotates && (
        <div className={styles.controls}>
          <span className={styles.position} aria-hidden>
            {activeIndex + 1}/{slideCount}
          </span>
          <button
            type="button"
            className={styles.toggle}
            aria-label={paused ? "播放跑馬燈" : "暫停跑馬燈"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? (
              <Play size={12} fill="currentColor" aria-hidden />
            ) : (
              <Pause size={12} fill="currentColor" aria-hidden />
            )}
          </button>
        </div>
      )}
    </div>
  );
}
