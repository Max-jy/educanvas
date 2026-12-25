import { cpSync, readFileSync, writeFileSync } from "node:fs";
const deps = [
  "pdfjs-dist",
  "fflate",
  "ipaddr.js",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "perfect-freehand",
  "katex",
  "html-to-image",
  "@fontsource/kalam",
  "@fontsource/long-cang",
];
const text = deps
  .map((name) => {
    const dir = "node_modules/" + name;
    const meta = JSON.parse(readFileSync(dir + "/package.json", "utf8"));
    return (
      name +
      " " +
      meta.version +
      "\n\n" +
      readFileSync(dir + "/LICENSE", "utf8")
    );
  })
  .join("\n\n------------------\n\n");
writeFileSync("public/THIRD-PARTY.txt", text);
for (const dir of ["cmaps", "wasm", "standard_fonts"])
  cpSync("node_modules/pdfjs-dist/" + dir, "public/pdf/" + dir, {
    recursive: true,
  });
