import { spawn } from "node:child_process";
import path from "node:path";
export const runtime = "nodejs";
let active = 0;
const maxBytes = 150 * 1024 ** 2;
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (
    !host ||
    (origin && origin !== "http://" + host && origin !== "https://" + host) ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response("Origin mismatch", { status: 403 });
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data;"))
    return new Response("Expected multipart form.", { status: 415 });
  const length = Number(req.headers.get("content-length"));
  if (
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    length > maxBytes + 131072
  )
    return new Response("Missing length or upload exceeds 150 MiB.", {
      status: 413,
    });
  if (active >= 2)
    return new Response("Processor busy. Please retry.", { status: 429 });
  active++;
  try {
    const form = await req.formData(),
      file = form.get("file"),
      options = String(form.get("options"));
    if (
      !(file instanceof Blob) ||
      file.size === 0 ||
      file.size > maxBytes ||
      options.length > 30000
    )
      throw Error("Invalid input or file exceeds 150 MB.");
    let settings;
    try {
      settings = JSON.parse(options);
    } catch {
      throw Error("Invalid settings.");
    }
    if (typeof settings?.op !== "string") throw Error("Missing operation.");
    const data = Buffer.from(await file.arrayBuffer());
    const result = await new Promise<Buffer>((resolve, reject) => {
      const proc = spawn(
        path.join(
          process.cwd(),
          process.platform === "win32"
            ? ".venv/Scripts/python.exe"
            : ".venv/bin/python",
        ),
        ["-I", "process_pdf.py"],
        { windowsHide: true, timeout: 120000 },
      );
      let err = "",
        size = 0;
      const abort = () => proc.kill();
      req.signal.addEventListener("abort", abort, { once: true });
      if (req.signal.aborted) abort();
      const chunks: Buffer[] = [];
      proc.stdout.on("data", (b) => {
        size += b.length;
        if (size > maxBytes) abort();
        else chunks.push(b);
      });
      proc.stderr.on("data", (b) => (err = (err + b).slice(-1500)));
      proc.on("error", () =>
        reject(
          Error("Install the local Python environment in README.md first."),
        ),
      );
      proc.on("close", (code) => {
        req.signal.removeEventListener("abort", abort);
        if (size > maxBytes)
          return reject(Error("Output exceeds 150 MiB. Choose fewer pages."));
        code === 0
          ? resolve(Buffer.concat(chunks))
          : reject(
              Error(
                err
                  .trim()
                  .split("\n")
                  .pop()
                  ?.match(/^FOLIO: (.{1,240})$/)?.[1] ||
                  "Unable to process this file. Check format and size.",
              ),
            );
      });
      proc.stdin.on("error", () => {});
      proc.stdin.write(JSON.stringify(settings) + "\n");
      proc.stdin.end(data);
    });
    return new Response(new Uint8Array(result), {
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "attachment",
        "Content-Type": "application/octet-stream",
      },
    });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Processing failed", {
      status: 400,
    });
  } finally {
    active--;
  }
}
