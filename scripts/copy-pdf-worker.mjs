import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const candidates = [
  path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs"),
  path.join(root, "node_modules", "pdfjs-dist", "build", "pdf.worker.mjs"),
];
const targetDir = path.join(root, "public");
const targetFile = path.join(targetDir, "pdf.worker.min.mjs");

const source = candidates.find((p) => fs.existsSync(p));
if (!source) {
  console.warn("[copy-pdf-worker] pdf.worker.min.mjs not found in node_modules/pdfjs-dist/build");
  process.exit(0);
}

fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, targetFile);
console.log(`[copy-pdf-worker] Copied ${path.relative(root, source)} -> public/pdf.worker.min.mjs`);

// Copy cmaps & standard_fonts so pdfjs renders non-ASCII/CJK/custom PDFs cleanly offline
for (const dirName of ["cmaps", "standard_fonts", "wasm"]) {
  const srcDir = path.join(root, "node_modules", "pdfjs-dist", dirName);
  const destDir = path.join(targetDir, "pdfjs", dirName);
  if (fs.existsSync(srcDir)) {
    fs.mkdirSync(destDir, { recursive: true });
    fs.cpSync(srcDir, destDir, { recursive: true, force: true });
    console.log(`[copy-pdf-worker] Copied pdfjs-dist/${dirName} -> public/pdfjs/${dirName}`);
  }
}

