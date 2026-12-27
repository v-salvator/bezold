import Logo from "./Logo";
import Link from "@/components/refactored/Link";
import SellButton from "./SellButton";
import NavAuthStatus from "./NavAuthStatus";
import NavLaunchBadge from "./NavLaunchBadge";
import NavScrollRow from "./NavScrollRow";
import { isDigitalAssetsLaunched } from "@/utils/digitalAsset";
import { cn } from "@/lib/utils";

const navLinks = [
  { label: "我要找店", href: "/store-list" },
  { label: "數位資產", href: "/digital-assets" },
  { label: "我要頂出", href: "/sell" },
  { label: "開店測驗", href: "/quiz" },
  { label: "頂讓指南", href: "/store-guide" },
  { label: "部落格", href: "/blog" },
  { label: "常見問題", href: "/faq" },
];

export default function SiteNav({
  activeLink,
  narrowGutter = false,
}: {
  activeLink?: string;
  /** Phones: 16px side padding, to line up with the home page's sections. */
  narrowGutter?: boolean;
}) {
  const digitalAssetsLaunched = isDigitalAssetsLaunched();

  return (
    <nav
      className={cn(
        "border-b-[1.5px] border-solid border-[var(--ink)]",
        narrowGutter ? "px-4 sm:px-7 py-3.5" : "px-7 py-3.5",
        "bg-[var(--paper)]",
      )}
    >
      <div className="flex items-center justify-between">
        <Logo />
        <ul
          className={cn(
            "text-sm font-[var(--hand)]",
            "hidden lg:flex gap-[22px]",
            "m-0 p-0",
            "list-none",
          )}
        >
          {navLinks.map(({ label, href }) => (
            <Link href={href} key={label} active={label === activeLink}>
              {label}
              {/* desktop row only — the mobile row has no room for it */}
              {href === "/digital-assets" && (
                <NavLaunchBadge serverLaunched={digitalAssetsLaunched} />
              )}
            </Link>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <NavAuthStatus />
          <SellButton />
        </div>
      </div>

      {/* Second nav row below lg — the links don't fit beside the logo and
          the auth buttons. It scrolls sideways when they don't fit either
          (seven links at 375px) and is centred when they do. On phones the
          -mx-3 / px-3 pair lets links scroll under the nav's side padding.
          The pb-2 / -mb-2 pair keeps the row from clipping the active link's
          wavy underline, without making the nav taller. */}
      <NavScrollRow
        className={cn(
          "lg:hidden -mx-3 sm:mx-0 mt-2.5 pt-2.5 -mb-2 pb-2",
          "border-t border-dashed border-[var(--ink-2)]",
        )}
      >
        <ul
          className={cn(
            "flex w-max mx-auto my-0 gap-5 sm:gap-8 px-3 sm:px-0 list-none",
            "whitespace-nowrap text-[13px] sm:text-sm",
          )}
        >
          {navLinks.map(({ label, href }) => (
            <li key={label}>
              <Link href={href} active={label === activeLink}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </NavScrollRow>
    </nav>
  );
}
