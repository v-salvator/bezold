import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./ListingShelf.module.css";

/**
 * Cards in a three-column grid that becomes a sideways-swiping row on phones.
 * Each child must be an `<li>`.
 */
export default function ListingShelf({
  label,
  twoRows = false,
  end,
  children,
}: {
  /** Read out by screen readers; use the section's title. */
  label: string;
  /** Phones: stack two short cards per column. */
  twoRows?: boolean;
  /** Phones: a last card linking to the full list. */
  end?: { label: string; href: string };
  children: React.ReactNode;
}) {
  return (
    <ul
      className={cn(styles.shelf, twoRows && styles.twoRows)}
      aria-label={label}
    >
      {children}
      {end && (
        <li className={styles.end}>
          <a href={end.href} className={styles.endLink}>
            {end.label}
            <span className={styles.endIcon}>
              <ArrowRight size={22} aria-hidden />
            </span>
          </a>
        </li>
      )}
    </ul>
  );
}
