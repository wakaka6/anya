import { expect, test } from "bun:test";
import { transform } from "./inline.js";

test("drops leading and mid-sentence Chinese hesitation fillers", () => {
  expect(transform("呃，明天三点开会，嗯，记得带周报。", {})).toBe("明天三点开会，记得带周报。");
  expect(transform("饿，我想一下。", {})).toBe("我想一下。");
  expect(transform("额……我觉得可以。", {})).toBe("我觉得可以。");
  expect(transform("那个，就是说，我们改到周五。", {})).toBe("我们改到周五。");
  expect(transform("明天三点开会，饿，记得带周报。", {})).toBe("明天三点开会，记得带周报。");
  expect(transform("开会，呃，嗯，记得带周报。", {})).toBe("开会，记得带周报。");
  expect(transform("嗯、呃、明天开会", {})).toBe("明天开会");
  expect(transform("呃——我觉得可以", {})).toBe("我觉得可以");
  expect(transform("嗯 好的", {})).toBe("好的");
});

test("drops fillers after sentence ends, line breaks, and opening brackets", () => {
  expect(transform("第一句。呃，第二句。", {})).toBe("第一句。第二句。");
  expect(transform("第一句。呃。第二句。", {})).toBe("第一句。第二句。");
  expect(transform("第一行。\n呃，第二行。", {})).toBe("第一行。\n第二行。");
  expect(transform("开会（呃，三点）", {})).toBe("开会（三点）");
  expect(transform("他说“呃，明天见”", {})).toBe("他说“明天见”");
  expect(transform("他说：呃，明天来", {})).toBe("他说：明天来");
});

test("drops trailing fillers without leaving dangling commas", () => {
  expect(transform("我们明天，呃。", {})).toBe("我们明天。");
  expect(transform("我们明天，呃？", {})).toBe("我们明天？");
  expect(transform("我们明天，呃", {})).toBe("我们明天");
  expect(transform("第一句，呃，嗯，", {})).toBe("第一句");
  expect(transform("我们明天 呃。", {})).toBe("我们明天。");
  expect(transform("我们明天 呃", {})).toBe("我们明天");
  expect(transform("我们明天 呃，记得", {})).toBe("我们明天，记得");
});

test("drops standalone fillers completely", () => {
  expect(transform("呃", {})).toBe("");
  expect(transform("呃。", {})).toBe("");
  expect(transform("饿，", {})).toBe("");
  expect(transform("嗯，呃。", {})).toBe("");
  expect(transform("Um.", {})).toBe("");
});

test("drops English hesitation fillers without cutting real words", () => {
  expect(transform("Um, let's start.", {})).toBe("let's start.");
  expect(transform("Erm, let's start.", {})).toBe("let's start.");
  expect(transform("I think, um, we should wait.", {})).toBe("I think, we should wait.");
  expect(transform("I think um we should wait.", {})).toBe("I think we should wait.");
  expect(transform("First. Um. Second.", {})).toBe("First. Second.");
  expect(transform("First. Um.", {})).toBe("First.");
  expect(transform("hello um, world", {})).toBe("hello, world");
  expect(transform("Check the umbrella summary and server error ahead.", {})).toBe(
    "Check the umbrella summary and server error ahead.",
  );
});

test("drops trailing modal particles before punctuation or end of line", () => {
  expect(transform("今天好热啊。", {})).toBe("今天好热。");
  expect(transform("真的啊？", {})).toBe("真的？");
  expect(transform("太好了呀！", {})).toBe("太好了！");
  expect(transform("这样行啊，我们走吧。", {})).toBe("这样行，我们走吧。");
  expect(transform("好的哦", {})).toBe("好的");
  expect(transform("知道啦\n明天见", {})).toBe("知道\n明天见");
  expect(transform("OK啊。", {})).toBe("OK。");
  expect(transform("他说“好热啊”。", {})).toBe("他说“好热”。");
});

test("combines hesitation fillers and trailing particles while keeping normal words", () => {
  expect(transform("饿，明天三点开会，呃，记得带周报啊。", {})).toBe("明天三点开会，记得带周报。");
  expect(transform("哦，我好饿啊。", {})).toBe("我好饿。");
  expect(transform("嗯，我饿了。", {})).toBe("我饿了。");
});

test("keeps normal words and phrases untouched", () => {
  const unchanged = [
    "我饿了",
    "我好饿。",
    "饿死了！",
    "预算金额。",
    "额外费用",
    "他嗯了一声。",
    "把那个文件发给我。",
    "就是那个。",
    "那个人没来。",
    "对，就是说不出话。",
    "好，饿了就吃饭。",
    "你在干嘛？",
    "Hello, world. 你好。",
    "",
  ];
  for (const text of unchanged) {
    expect(transform(text, {})).toBe(text);
  }
});

test("custom word lists replace defaults, escape regex characters, and support - to disable", () => {
  expect(transform("然后，对吧，我们开始。", { settings: { words: "然后, 对吧" } })).toBe(
    "我们开始。",
  );
  // Default pause fillers no longer apply when overridden, while default particles still do.
  expect(transform("呃，好热啊。", { settings: { words: "然后" } })).toBe("呃，好热。");
  // Regex metacharacters in user lists are treated literally.
  expect(transform("(uh), ok", { settings: { words: "(uh)" } })).toBe("ok");
  // '-' turns a category off.
  expect(transform("呃，今天好热啊。", { settings: { particles: "-" } })).toBe("今天好热啊。");
  expect(transform("呃，今天好热啊。", { settings: { words: "-" } })).toBe("呃，今天好热。");
  expect(transform("啊。", { settings: { words: "-" } })).toBe("啊。");
  // Custom ASCII trailing particles keep English words ending in the same letters intact.
  expect(transform("Okay lah. Take an umbrella.", { settings: { particles: "lah, la" } })).toBe(
    "Okay. Take an umbrella.",
  );
  // Restoring empty settings brings defaults back (cache invalidation).
  expect(transform("饿，好热啊。", { settings: {} })).toBe("好热。");
});
