import { PDFDocument, PDFDict, PDFName, PDFHexString } from "pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";
export type Properties = {
  enabled: boolean;
  title: string;
  author: string;
  subject: string;
  keywords: string;
  website?: string;
  created?: string;
  modified?: boolean;
};
export const defaults: Properties = {
  enabled: true,
  title: "",
  author: "",
  subject: "",
  keywords: "",
  website: "",
};
export async function readProperties(
  doc: PDFDocumentProxy,
): Promise<Properties> {
  try {
    const info = (await doc.getMetadata()).info as Record<string, unknown>;
    const field = (key: string) =>
      typeof info[key] === "string" ? String(info[key]) : "";
    const { PDFDateString } = await import("pdfjs-dist");
    return {
      ...defaults,
      title: field("Title"),
      author: field("Author"),
      subject: field("Subject"),
      keywords: field("Keywords"),
      website:
        typeof (info.Custom as any)?.Website === "string"
          ? (info.Custom as { Website: string }).Website
          : "",
      created: PDFDateString.toDateObject(field("CreationDate"))?.toISOString(),
    };
  } catch {
    return { ...defaults };
  }
}
function websiteURL(value = "") {
  const raw = value.trim();
  if (!raw) return "";
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : "https://" + raw,
    );
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      !url.hostname ||
      (!url.hostname.includes(".") && url.hostname !== "localhost")
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
export async function withProperties(
  bytes: Uint8Array,
  file: { name: string; properties?: Properties },
  name = file.name,
) {
  const m = file.properties ?? defaults;
  if (!m.enabled) return bytes;
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  pdf.setTitle(
    m.title.trim() || name.replace(/\.pdf$/i, "").trim() || "Document",
  );
  pdf.setAuthor(m.author.trim());
  pdf.setSubject(m.subject.trim());
  pdf.setKeywords([m.keywords.trim()]);
  pdf.setCreator("Folio PDF Editor");
  pdf.setProducer("Folio PDF Editor");
  const website = websiteURL(m.website);
  if (website === null)
    throw Error("Check the website URL in Document info → PDF metadata.");
  const info = pdf.context.lookup(pdf.context.trailerInfo.Info, PDFDict);
  if (website) info.set(PDFName.of("Website"), PDFHexString.fromText(website));
  else info.delete(PDFName.of("Website"));
  const now = new Date();
  pdf.setCreationDate(m.created ? new Date(m.created) : now);
  pdf.setModificationDate(now);
  return pdf.save({ updateFieldAppearances: false });
}
export function MetadataSettings({
  properties = defaults,
  name,
  update,
}: {
  properties?: Properties;
  name: string;
  update: (v: Properties) => void;
}) {
  return (
    <details className="pdfMeta">
      <summary>PDF metadata · {properties.enabled ? "Auto" : "Off"}</summary>
      <label>
        <input
          type="checkbox"
          checked={properties.enabled}
          onChange={(e) =>
            update({ ...properties, enabled: e.target.checked, modified: true })
          }
        />{" "}
        Add metadata on export
      </label>
      {properties.enabled && (
        <>
          {(["title", "author", "subject", "keywords"] as const).map(
            (field) => (
              <label key={field}>
                {field[0].toUpperCase() + field.slice(1)}
                <input
                  type="text"
                  maxLength={512}
                  placeholder={
                    field === "title"
                      ? name.replace(/\.pdf$/i, "")
                      : field === "keywords"
                        ? "Comma-separated words"
                        : "Optional"
                  }
                  value={properties[field]}
                  onChange={(e) =>
                    update({
                      ...properties,
                      [field]: e.target.value,
                      modified: true,
                    })
                  }
                />
              </label>
            ),
          )}
          <div>
            <label>
              Website URL
              <input
                type="text"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={2048}
                placeholder="https://example.com"
                value={properties.website ?? ""}
                aria-invalid={websiteURL(properties.website) === null}
                onChange={(e) =>
                  update({
                    ...properties,
                    website: e.target.value,
                    modified: true,
                  })
                }
              />
            </label>
          </div>
          {websiteURL(properties.website) === null && (
            <p role="alert">
              Enter a valid HTTP or HTTPS website without login details.
            </p>
          )}
          <p>
            Website is a custom PDF property. Some readers hide custom
            properties.
          </p>
          <p>
            Blank titles follow the filename. Folio sets the creator and updates
            the modification date. These details are visible to recipients.
          </p>
        </>
      )}
      <p>
        Turning this off skips automatic additions. Use Export → Remove metadata
        to strip document properties.
      </p>
    </details>
  );
}
