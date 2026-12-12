import type { Metadata } from "next";
import { pageMetadata } from "@/utils/seo";
import { QUIZ_RESULTS } from "@/constant/quiz";
import { parseResultType } from "@/utils/quiz";
import LaunchBanner from "../_components/LaunchBanner";
import SiteNav from "../_components/SiteNav";
import SiteFooter from "../_components/SiteFooter";
import QuizApp from "./_components/QuizApp";

const INTRO_TITLE = "你適合接哪種店？開店人格測驗";
const INTRO_DESCRIPTION =
  "10 個情境題，測出你的開店人格、最適合的店型，還有你這型最容易踩的雷。測完看看現在有哪些符合你的店正在頂讓。";

// * a shared ?r=<type> link previews that result's card; canonical stays
// * /quiz so search engines index one page
export function generateMetadata({
  searchParams,
}: {
  searchParams: { r?: string | string[] };
}): Metadata {
  const resultType = parseResultType(searchParams.r);
  const result = resultType ? QUIZ_RESULTS[resultType] : null;
  const image = resultType ? `/quiz/og-${resultType}.png` : "/quiz/og.png";
  const metadata = pageMetadata({
    title: result
      ? `我是「${result.name}」老闆｜你適合接哪種店？`
      : INTRO_TITLE,
    description: result?.tagline ?? INTRO_DESCRIPTION,
    path: "/quiz",
    images: [image],
  });
  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      url: resultType ? `/quiz?r=${resultType}` : "/quiz",
    },
    twitter: { card: "summary_large_image", images: [image] },
  };
}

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
