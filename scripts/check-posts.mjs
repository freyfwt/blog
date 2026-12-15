import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const POSTS_DIR = "src/content/posts";

function collectMarkdownFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      results.push(full);
    }
  }
  return results;
}

const args = process.argv.slice(2).filter((f) => f.endsWith(".md") && existsSync(f));
const files = args.length > 0 ? args : collectMarkdownFiles(POSTS_DIR);

if (files.length === 0) {
  console.log("No markdown post files to check.");
  process.exit(0);
}

let errorCount = 0;
let warningCount = 0;

const cjkBoldBreakRe = /\*\*[^*\n]+[：；，。！？、）】》」』]\*\*(?=[\u4e00-\u9fff])/g;
const singleTildeRe = /(?<![\\~])~(?!~)/g;

for (const file of files) {
  const content = readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);
  let inFrontmatter = false;
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const raw = lines[i];

    if (i === 0 && raw.trim() === "---") {
      inFrontmatter = true;
      continue;
    }
    if (inFrontmatter) {
      if (raw.trim() === "---") {
        inFrontmatter = false;
      } else if (/^\s*draft\s*:\s*true\b/i.test(raw)) {
        warningCount++;
        console.log(
          `::warning file=${file},line=${lineNo}::Post is marked as draft: true and will NOT be published on the live blog after merge.`
        );
      }
      continue;
    }

    if (/^\s*(```|~~~)/.test(raw)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const prose = raw.replace(/`[^`]*`/g, "").replace(/https?:\/\/\S+/g, "");

    for (const m of prose.matchAll(cjkBoldBreakRe)) {
      errorCount++;
      console.log(
        `::error file=${file},line=${lineNo}::Bold syntax "${m[0]}" may fail to render in CommonMark because CJK punctuation precedes closing "**". Move punctuation outside "**" (e.g. **标题**：).`
      );
    }

    const singleTildes = prose.match(singleTildeRe);
    if (singleTildes && singleTildes.length >= 2) {
      errorCount++;
      console.log(
        `::error file=${file},line=${lineNo}::Multiple single "~" characters on one line will be rendered as GFM strikethrough. Use "-" / "–" for ranges or escape with "\\~".`
      );
    }
  }
}

console.log(`Checked ${files.length} file(s): ${errorCount} error(s), ${warningCount} warning(s).`);
if (errorCount > 0) {
  process.exit(1);
}
