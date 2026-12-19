import { describe, expect, it } from "vitest";
import { historyParser, type AddedLine } from "../src/leak";
import { kitWordProblems } from "../src/prompt";

describe("dt leak scan history parser", () => {
  it("reads commits, files and added line numbers from git log -p -U0", () => {
    const lines: AddedLine[] = [];
    const files: string[] = [];
    const feed = historyParser(
      (a) => lines.push(a),
      (commit, file) => files.push(`${commit.sha.slice(0, 3)}:${file}`),
    );
    [
      "@@dt-commit aaa111 2026-11-02T10:00:00+02:00 add stripe webhook",
      "",
      "diff --git a/src/pay.ts b/src/pay.ts",
      "new file mode 100644",
      "--- /dev/null",
      "+++ b/src/pay.ts",
      "@@ -0,0 +1,2 @@",
      "+const key = 'x';\r",
      "+++ also content",
      "@@dt-commit bbb222 2026-11-03T10:00:00+02:00 remove it",
      "diff --git a/src/pay.ts b/src/pay.ts",
      "--- a/src/pay.ts",
      "+++ b/src/pay.ts",
      "@@ -1 +1 @@",
      "-const key = 'x';",
      "+const key = process.env.KEY;",
      "diff --git a/.env.local b/.env.local",
      "deleted file mode 100644",
      "--- a/.env.local",
      "+++ /dev/null",
    ].forEach(feed);

    expect(files).toEqual(["aaa:src/pay.ts", "bbb:src/pay.ts"]);
    expect(lines.map((l) => [l.commit.sha, l.commit.subject, l.file, l.line, l.text])).toEqual([
      ["aaa111", "add stripe webhook", "src/pay.ts", 1, "const key = 'x';"],
      ["aaa111", "add stripe webhook", "src/pay.ts", 2, "++ also content"],
      ["bbb222", "remove it", "src/pay.ts", 1, "const key = process.env.KEY;"],
    ]);
  });
});

describe("Recovery Kit word checks", () => {
  const valid = Array(24).fill("abandon");

  it("accepts 24 kit words", () => {
    expect(kitWordProblems(valid)).toEqual([]);
  });

  it("names wrong words by position only, never echoing them", () => {
    const words = [...valid];
    words[6] = "abandn";
    const problems = kitWordProblems(words);
    expect(problems).toEqual(["Word 7 isn't a Recovery Kit word: check the spelling."]);
    expect(problems.join(" ")).not.toContain("abandn");
  });

  it("says when the count is off", () => {
    expect(kitWordProblems(valid.slice(0, 23))[0]).toBe("That's 23 words; a Recovery Kit has 24.");
  });
});
