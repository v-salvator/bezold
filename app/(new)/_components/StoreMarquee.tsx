import { getMarqueeItems } from "@/firebase/serverUtils/marquee";
import { isDigitalAssetsLaunched } from "@/utils/digitalAsset";
import type { MarqueePage } from "@/utils/marquee";
import LaunchBannerRotator from "./LaunchBannerRotator";

/**
 * 跑馬燈: the red `LaunchBanner` with the stores that paid for a 頂讓加速包
 * after the announcement, one at a time. Use it in place of `LaunchBanner`;
 * while no store is running it looks exactly the same. It also stays at the
 * top while the page scrolls, which `LaunchBanner` does not.
 */
export default async function StoreMarquee({ page }: { page: MarqueePage }) {
  return (
    <LaunchBannerRotator
      serverLaunched={isDigitalAssetsLaunched()}
      stores={await getMarqueeItems()}
      page={page}
      sticky
    />
  );
}
