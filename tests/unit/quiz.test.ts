import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  QUIZ_QUESTIONS,
  QUIZ_RESULTS,
  QUIZ_TYPES,
  type QuizType,
} from "../../constant/quiz.ts";
import {
  answerLabel,
  isCompleteAnswers,
  parseResultType,
  pickWinner,
  quizResultUrl,
  quizShareText,
  scoreAnswers,
  scorePercentages,
  toBuyerPrefill,
  toStoreListParams,
  type QuizScores,
} from "../../utils/quiz.ts";

const questionIndexOf = (key: string) =>
  QUIZ_QUESTIONS.findIndex((question) => question.key === key);
const BUDGET = questionIndexOf("budget");
const STORE_TYPE = questionIndexOf("store_type");
const REGION = questionIndexOf("region");

const firstOptions = () => QUIZ_QUESTIONS.map(() => 0);
const withAnswer = (answers: number[], questionIndex: number, option: number) =>
  answers.map((current, index) => (index === questionIndex ? option : current));
const zeroScores = (): QuizScores =>
  Object.fromEntries(QUIZ_TYPES.map((type) => [type, 0])) as QuizScores;

// * for each question, an option that scores `type` (else option 0)
const answersLeaningTo = (type: QuizType) =>
  QUIZ_QUESTIONS.map((question) => {
    const optionIndex = question.options.findIndex((option) =>
      option.types.includes(type),
    );
    return optionIndex < 0 ? 0 : optionIndex;
  });

describe("quiz data", () => {
  it("has 10 questions with budget, store type and region at 7–9", () => {
    assert.equal(QUIZ_QUESTIONS.length, 10);
    assert.deepEqual([BUDGET, STORE_TYPE, REGION], [6, 7, 8]);
  });

  it("gives region options no types, and every other option 1–2 types", () => {
    QUIZ_QUESTIONS.forEach((question, questionIndex) => {
      question.options.forEach((option) => {
        if (questionIndex === REGION) assert.deepEqual(option.types, []);
        else assert.ok(option.types.length >= 1 && option.types.length <= 2);
        option.types.forEach((type) => assert.ok(QUIZ_TYPES.includes(type)));
      });
    });
  });

  it("has complete copy for every result", () => {
    QUIZ_TYPES.forEach((type, index) => {
      const result = QUIZ_RESULTS[type];
      assert.equal(result.number, String(index + 1).padStart(2, "0"));
      for (const field of [
        "name",
        "sign",
        "tagline",
        "description",
        "strength",
        "pitfall",
      ] as const) {
        assert.ok(result[field].length > 0, `${type}.${field}`);
      }
      assert.equal(result.fitStores.length, 5);
      assert.equal(result.askBeforeBuying.length, 2);
    });
  });

  it("can reach every result", () => {
    QUIZ_TYPES.forEach((type) => {
      assert.equal(pickWinner(scoreAnswers(answersLeaningTo(type))), type);
    });
  });
});

describe("scoreAnswers", () => {
  it("adds +1 per type of each chosen option", () => {
    // * all first options: night ×6 (Q1,3,4,5,8,10), cash ×4 (Q2,6,7,8)
    assert.deepEqual(scoreAnswers(firstOptions()), {
      night: 6,
      slow: 0,
      cash: 4,
      craft: 0,
      scale: 0,
    });
  });

  it("ignores the region answer", () => {
    const base = scoreAnswers(firstOptions());
    QUIZ_QUESTIONS[REGION].options.forEach((_, option) => {
      assert.deepEqual(
        scoreAnswers(withAnswer(firstOptions(), REGION, option)),
        base,
      );
    });
  });

  it("scores 美業 like 零售或服務, the answer it was split from", () => {
    assert.equal(
      answerLabel(withAnswer(firstOptions(), STORE_TYPE, 4), "store_type"),
      "美業：美髮、美甲、美容",
    );
    assert.deepEqual(
      scoreAnswers(withAnswer(firstOptions(), STORE_TYPE, 4)),
      scoreAnswers(withAnswer(firstOptions(), STORE_TYPE, 3)),
    );
  });

  it("ignores unanswered questions and out-of-range options", () => {
    assert.deepEqual(scoreAnswers([]), zeroScores());
    assert.deepEqual(scoreAnswers([99]), zeroScores());
  });
});

describe("pickWinner", () => {
  it("picks the highest score", () => {
    assert.equal(pickWinner({ ...zeroScores(), craft: 3, night: 2 }), "craft");
  });

  it("breaks every tie by night > slow > cash > craft > scale", () => {
    QUIZ_TYPES.forEach((earlier, earlierIndex) => {
      QUIZ_TYPES.slice(earlierIndex + 1).forEach((later) => {
        const scores = { ...zeroScores(), [earlier]: 2, [later]: 2 };
        assert.equal(pickWinner(scores), earlier, `${earlier} vs ${later}`);
      });
    });
  });

  it("returns night when nothing scored", () => {
    assert.equal(pickWinner(zeroScores()), "night");
  });
});

describe("scorePercentages", () => {
  it("rounds each score ÷ total and sorts high to low", () => {
    const rows = scorePercentages({
      night: 1,
      slow: 4,
      cash: 1,
      craft: 0,
      scale: 0,
    });
    assert.deepEqual(
      rows.map(({ type, percent }) => [type, percent]),
      [
        ["slow", 67],
        ["night", 17],
        ["cash", 17],
        ["craft", 0],
        ["scale", 0],
      ],
    );
  });

  it("gives 0% everywhere when the total is 0", () => {
    assert.ok(scorePercentages(zeroScores()).every((row) => row.percent === 0));
  });
});

describe("parseResultType", () => {
  it("accepts the 5 types only", () => {
    QUIZ_TYPES.forEach((type) => assert.equal(parseResultType(type), type));
    assert.equal(parseResultType("foo"), null);
    assert.equal(parseResultType(""), null);
    assert.equal(parseResultType("NIGHT"), null);
    assert.equal(parseResultType(["night"]), null);
    assert.equal(parseResultType(undefined), null);
    assert.equal(parseResultType(null), null);
  });
});

describe("isCompleteAnswers", () => {
  it("accepts 10 in-range option indexes only", () => {
    assert.equal(isCompleteAnswers(firstOptions()), true);
    assert.equal(isCompleteAnswers(firstOptions().slice(1)), false);
    assert.equal(isCompleteAnswers(withAnswer(firstOptions(), 0, 9)), false);
    assert.equal(isCompleteAnswers(withAnswer(firstOptions(), 0, -1)), false);
    assert.equal(isCompleteAnswers(withAnswer(firstOptions(), 0, 1.5)), false);
    assert.equal(isCompleteAnswers("0,0,0"), false);
    assert.equal(isCompleteAnswers(null), false);
  });
});

describe("answerLabel", () => {
  it("returns the chosen label for budget, store type and region", () => {
    const answers = withAnswer(
      withAnswer(withAnswer(firstOptions(), BUDGET, 1), STORE_TYPE, 2),
      REGION,
      3,
    );
    assert.equal(answerLabel(answers, "budget"), "50 到 150 萬");
    assert.equal(answerLabel(answers, "store_type"), "烘焙甜點");
    assert.equal(answerLabel(answers, "region"), "台南高雄及其他");
  });

  it("returns an empty string when unanswered", () => {
    assert.equal(answerLabel([], "budget"), "");
  });
});

describe("toBuyerPrefill and toStoreListParams", () => {
  // * [store type option, budget option] → expected prefill and params
  const storeTypeCases: [number, string][] = [
    [0, "RESTAURANT"], // 餐飲：小吃、餐廳、熱炒
    [1, "RESTAURANT"], // 飲品：咖啡、手搖
    [2, "RESTAURANT"], // 烘焙甜點
    [3, ""], // 零售或服務 spans 百貨 / 其他
    [4, "BEAUTY"], // 美業：美髮、美甲、美容
  ];
  const budgetCases: [number, string, string][] = [
    [0, "0-50", "amountMax=50"], // 50 萬以下 (min 0 is left out)
    [1, "", ""], // 50 到 150 萬 spans two ranges
    [2, "", ""], // 150 到 300 萬 spans two ranges
    [3, "200-", "amountMin=200"], // 300 萬以上 (open end is left out)
  ];

  storeTypeCases.forEach(([storeTypeOption, category]) => {
    budgetCases.forEach(([budgetOption, budgetKey, amountQuery]) => {
      it(`store type ${storeTypeOption}, budget ${budgetOption}`, () => {
        const answers = withAnswer(
          withAnswer(firstOptions(), STORE_TYPE, storeTypeOption),
          BUDGET,
          budgetOption,
        );
        assert.deepEqual(toBuyerPrefill(answers), { category, budgetKey });
        const expected = [category && `category=${category}`, amountQuery]
          .filter(Boolean)
          .join("&");
        assert.equal(toStoreListParams(answers).toString(), expected);
      });
    });
  });

  it("maps nothing without answers", () => {
    assert.deepEqual(toBuyerPrefill([]), { category: "", budgetKey: "" });
    assert.equal(toStoreListParams([]).toString(), "");
  });
});

describe("quizShareText", () => {
  it("names the result and its first 3 fit stores, as the prototype does", () => {
    assert.equal(
      quizShareText("night"),
      "我是「深夜食堂型」老闆，最適合接居酒屋、熱炒、宵夜小吃。你適合接哪種店？來測測",
    );
  });

  it("appends the link when given", () => {
    assert.equal(
      quizShareText("cash", "https://bezold.com.tw/quiz?r=cash"),
      "我是「現金流戰士型」老闆，最適合接手搖飲、早餐店、便當自助餐。你適合接哪種店？來測測 https://bezold.com.tw/quiz?r=cash",
    );
  });
});

describe("quizResultUrl", () => {
  it("builds the share link from the site URL", () => {
    assert.equal(
      quizResultUrl("slow", "https://bezold.com.tw"),
      "https://bezold.com.tw/quiz?r=slow",
    );
    assert.equal(
      quizResultUrl("slow", "https://www.bezold.com.tw/"),
      "https://www.bezold.com.tw/quiz?r=slow",
    );
  });
});
