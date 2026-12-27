import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
copyFileSync(
  "node_modules/pdfjs-dist/web/pdf_viewer.css",
  "public/pdf_viewer.css",
);
mkdirSync("public/ocr", { recursive: true });
for (const name of readdirSync("node_modules/tesseract.js-core").filter((n) =>
  n.endsWith("lstm.wasm.js"),
))
  copyFileSync("node_modules/tesseract.js-core/" + name, "public/ocr/" + name);
copyFileSync(
  "node_modules/tesseract.js/dist/worker.min.js",
  "public/ocr/worker.min.js",
);
for (const lang of ["eng", "spa", "fra"])
  copyFileSync(
    "node_modules/@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
    "public/ocr/" + lang + ".traineddata.gz",
  );
copyFileSync(
  "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
  "public/pdf.worker.min.mjs",
);
