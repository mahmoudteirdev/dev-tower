import { normalizeKitWords } from "@dev-tower/backup";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { c, CliError, say } from "./out";

const WORDS = new Set(wordlist);

/** Problems a person can fix, by position only so the words never echo back. */
export function kitWordProblems(words: string[]) {
  const problems: string[] = [];
  if (words.length !== 24) problems.push(`That's ${words.length} ${words.length === 1 ? "word" : "words"}; a Recovery Kit has 24.`);
  const bad = words.map((w, i) => (WORDS.has(w) ? 0 : i + 1)).filter(Boolean);
  if (bad.length) problems.push(`${bad.length === 1 ? "Word" : "Words"} ${bad.join(", ")} ${bad.length === 1 ? "isn't a" : "aren't"} Recovery Kit ${bad.length === 1 ? "word" : "words"}: check the spelling.`);
  return problems;
}

async function readAll(stream: NodeJS.ReadStream) {
  let text = "";
  for await (const chunk of stream) text += chunk;
  return text;
}

/** One line from the terminal with each character shown as •. Pasting works. */
function readHidden(question: string) {
  return new Promise<string>((done) => {
    const stdin = process.stdin;
    let value = "";
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return done(value);
        }
        if (ch === "\u0003") {
          stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") {
          if (value) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else if (ch >= " ") {
          value += ch;
          process.stdout.write(ch === " " ? " " : "•");
        }
      }
    };
    stdin.on("data", onData);
  });
}

/**
 * The 24 Recovery Kit words: typed hidden in a terminal, or piped in for scripts
 * (`dt restore --kit … < words.txt`). Never taken from a flag, so they stay out of shell history.
 */
export async function readKitWords(): Promise<string[]> {
  if (!process.stdin.isTTY) {
    const words = normalizeKitWords(await readAll(process.stdin));
    const problems = kitWordProblems(words);
    if (problems.length) throw new CliError(problems.join(" "));
    return words;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    const words = normalizeKitWords(await readHidden(`Type your 24 Recovery Kit words, separated by spaces ${c.dim("(hidden)")}: `));
    const problems = kitWordProblems(words);
    if (!problems.length) return words;
    for (const p of problems) say(`${c.warn("!")} ${p}`);
  }
  throw new CliError("Those words didn't match a Recovery Kit after 3 tries.");
}
