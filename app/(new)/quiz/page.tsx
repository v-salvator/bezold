import type { Metadata } from "next";
import { pageMetadata } from "@/utils/seo";
import { parseResultType } from "@/utils/quiz";
import LaunchBanner from "../_components/LaunchBanner";
import SiteNav from "../_components/SiteNav";
import SiteFooter from "../_components/SiteFooter";
import QuizApp from "./_components/QuizApp";

export const metadata: Metadata = pageMetadata({
  title: "你適合接哪種店？開店人格測驗",
  description:
    "10 個情境題，測出你的開店人格、最適合的店型，還有你這型最容易踩的雷。測完看看現在有哪些符合你的店正在頂讓。",
  path: "/quiz",
});

export default function QuizPage({
  searchParams,
}: {
  searchParams: { r?: string | string[] };
}) {
  const initialType = parseResultType(searchParams.r);
  return (
    <>
      <LaunchBanner />
      <SiteNav activeLink="開店測驗" />
      <div className="flex-1">
        <QuizApp initialType={initialType} />
      </div>
      <SiteFooter />
    </>
  );
}
