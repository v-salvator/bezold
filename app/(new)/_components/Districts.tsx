import Section from "./Section";
import SectionTitle from "@/components/refactored/SectionTitle";
import styles from "./Districts.module.css";

const districts = [
  { name: "臺北市", en: "TAIPEI", city: "臺北市" },
  { name: "新北市", en: "NEW-TAIPEI", city: "新北市" },
  { name: "桃園市", en: "TAOYUAN", city: "桃園市" },
  { name: "臺中市", en: "TAICHUNG", city: "臺中市" },
  { name: "臺南市", en: "TAINAN", city: "臺南市" },
  { name: "高雄市", en: "KAOHSIUNG", city: "高雄市" },
  { name: "新竹市", en: "HSINCHU", city: "新竹市" },
  { name: "基隆市", en: "KEELUNG", city: "基隆市" },
];

export default function Districts() {
  return (
    <Section variant="alt">
      <SectionTitle
        compact
        num="06"
        title="熱門城市"
        sub="— 點擊看該市所有刊登 —"
        more="看全部城市 →"
        moreHref="/store-list"
      />
      <div className={"grid gap-2 grid-cols-4"}>
        {districts.map((district) => (
          <District key={district.name} district={district} />
        ))}
      </div>
    </Section>
  );
}

type District = {
  name: string;
  en: string;
  city: string;
};

function District({ district }: { district: District }) {
  const { name, en, city } = district;
  return (
    <a
      href={`/store-list?city=${encodeURIComponent(city)}`}
      className={styles.dist}
    >
      <div className={styles.left}>
        {name}
        <small>{en}</small>
      </div>
    </a>
  );
}
