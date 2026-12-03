import type { InteractionSourceType } from "../sales-hud/types.ts";

export interface ImportedInteractionItem {
  sourceType: InteractionSourceType;
  sender: string;
  title: string;
  content: string;
  occurredAt: number;
  sourceRef: string;
}

/**
 * Parses WhatsApp exported .txt chat lines into structured interaction chunks.
 */
export function parseWhatsAppExport(
  rawText: string,
  fileName = "whatsapp-chat.txt"
): ImportedInteractionItem[] {
  const lines = rawText.split(/\r?\n/);
  const msgRe =
    /^(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?:\s?[APMapm]{2})?)\s*[-–]\s*([^:]+):\s*(.+)$/;

  const entries: Array<{ sender: string; dateStr: string; text: string }> = [];
  for (const line of lines) {
    const m = line.match(msgRe);
    if (m) {
      entries.push({
        dateStr: `${m[1]} ${m[2]}`,
        sender: m[3].trim(),
        text: m[4].trim(),
      });
    } else if (entries.length > 0 && line.trim()) {
      entries[entries.length - 1].text += `\n${line.trim()}`;
    }
  }

  if (entries.length === 0) {
    return [
      {
        sourceType: "whatsapp",
        sender: "WhatsApp Import",
        title: fileName,
        content: rawText.trim(),
        occurredAt: Date.now(),
        sourceRef: fileName,
      },
    ];
  }

  const items: ImportedInteractionItem[] = [];
  for (let i = 0; i < entries.length; i += 15) {
    const slice = entries.slice(i, i + 15);
    const parsedTime = Date.parse(slice[0].dateStr);
    items.push({
      sourceType: "whatsapp",
      sender: Array.from(new Set(slice.map((s) => s.sender))).join(", "),
      title: `${fileName} (msgs ${i + 1}-${i + slice.length})`,
      content: slice
        .map((s) => `[${s.dateStr}] ${s.sender}: ${s.text}`)
        .join("\n"),
      occurredAt: Number.isNaN(parsedTime) ? Date.now() : parsedTime,
      sourceRef: fileName,
    });
  }
  return items;
}

/**
 * Parses .eml or pasted email text preserving Subject, From, Date, and Body.
 */
export function parseEmailText(
  rawText: string,
  fileName = "email.txt"
): ImportedInteractionItem {
  const subjectMatch = rawText.match(/^Subject:\s*(.+)$/im);
  const fromMatch = rawText.match(/^From:\s*(.+)$/im);
  const dateMatch = rawText.match(/^Date:\s*(.+)$/im);
  const parsedDate = dateMatch ? Date.parse(dateMatch[1].trim()) : NaN;

  return {
    sourceType: "email",
    sender: fromMatch ? fromMatch[1].trim() : "Email Thread",
    title: subjectMatch ? subjectMatch[1].trim() : fileName,
    content: rawText.trim(),
    occurredAt: Number.isNaN(parsedDate) ? Date.now() : parsedDate,
    sourceRef: fileName,
  };
}

function parseCsvRows(rawCsv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i++) {
    const ch = rawCsv[i];
    const next = rawCsv[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

/**
 * Parses LinkedIn messages CSV exports (supports FROM, TO, DATE, CONTENT / MESSAGE columns).
 */
export function parseLinkedInCsv(
  rawCsv: string,
  fileName = "linkedin-messages.csv"
): ImportedInteractionItem[] {
  const rows = parseCsvRows(rawCsv);
  if (rows.length < 2) {
    return [
      {
        sourceType: "linkedin",
        sender: "LinkedIn",
        title: fileName,
        content: rawCsv.trim(),
        occurredAt: Date.now(),
        sourceRef: fileName,
      },
    ];
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const fromIdx = headers.findIndex((h) => h === "from" || h.includes("sender"));
  const toIdx = headers.findIndex((h) => h === "to" || h.includes("recipient"));
  const dateIdx = headers.findIndex((h) => h.includes("date") || h.includes("time"));
  const contentIdx = headers.findIndex(
    (h) => h === "content" || h === "message" || h.includes("body")
  );
  const subjectIdx = headers.findIndex((h) => h === "subject");

  const entries = rows.slice(1).map((cols) => {
    const from = fromIdx >= 0 ? cols[fromIdx] || "LinkedIn Contact" : "LinkedIn Contact";
    const to = toIdx >= 0 ? cols[toIdx] || "" : "";
    const dateStr = dateIdx >= 0 ? cols[dateIdx] || "" : "";
    const content =
      contentIdx >= 0 ? cols[contentIdx] || "" : cols.join(" | ");
    const subject = subjectIdx >= 0 ? cols[subjectIdx] || "" : "";
    return { from, to, dateStr, content, subject };
  }).filter((e) => e.content.trim().length > 0);

  if (entries.length === 0) {
    return [
      {
        sourceType: "linkedin",
        sender: "LinkedIn",
        title: fileName,
        content: rawCsv.trim(),
        occurredAt: Date.now(),
        sourceRef: fileName,
      },
    ];
  }

  const items: ImportedInteractionItem[] = [];
  for (let i = 0; i < entries.length; i += 12) {
    const slice = entries.slice(i, i + 12);
    const parsedTime = Date.parse(slice[0].dateStr);
    items.push({
      sourceType: "linkedin",
      sender: Array.from(new Set(slice.map((s) => s.from))).join(", "),
      title: slice[0].subject || `${fileName} (msgs ${i + 1}-${i + slice.length})`,
      content: slice
        .map(
          (s) =>
            `[${s.dateStr || "LinkedIn"}] ${s.from}${s.to ? ` -> ${s.to}` : ""}: ${s.content}`
        )
        .join("\n"),
      occurredAt: Number.isNaN(parsedTime) ? Date.now() : parsedTime,
      sourceRef: fileName,
    });
  }
  return items;
}

/**
 * Fallback uncompressed PDF literal text scanner.
 */
export function extractTextFromPdfBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const raw = new TextDecoder("latin1").decode(bytes);
  const textMatches: string[] = [];

  const literalRe = /\(([^()\\]{2,}|\\.)+\)/g;
  let m: RegExpExecArray | null;
  while ((m = literalRe.exec(raw)) !== null) {
    const cleaned = m[0]
      .slice(1, -1)
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "")
      .replace(/\\t/g, " ")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\");
    if (/[a-zA-Z0-9]{2,}/.test(cleaned)) {
      textMatches.push(cleaned);
    }
  }

  return textMatches.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Real multi-page PDF text extraction using pdfjs-dist (workerless mode for Tauri WebView).
 */
export async function extractTextFromPdfBufferAsync(
  buffer: ArrayBuffer
): Promise<string> {
  try {
    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      isEvalSupported: false,
      disableFontFace: true,
    } as any);
    const pdf = await loadingTask.promise;
    const pages: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = (textContent.items as Array<{ str?: string }>)
        .map((item) => item.str || "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (pageText) pages.push(pageText);
    }
    const combined = pages.join("\n\n").trim();
    if (combined) return combined;
  } catch {
    // Fall back to raw PDF literal scanner if pdfjs cannot initialize in this environment
  }
  return extractTextFromPdfBuffer(buffer);
}

/**
 * Lightweight local DOCX extractor: locates `word/document.xml` in the ZIP
 * archive and inflates it with browser `DecompressionStream` (deflate-raw).
 */
export async function extractTextFromDocxBuffer(
  buffer: ArrayBuffer
): Promise<string> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let offset = 0;

  while (offset + 30 < bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;

    const compression = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const fileNameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + fileNameLen + extraLen;
    const fileName = new TextDecoder().decode(
      bytes.slice(nameStart, nameStart + fileNameLen)
    );

    if (fileName === "word/document.xml" && compressedSize > 0) {
      const compressed = bytes.slice(dataStart, dataStart + compressedSize);
      let xmlText = "";
      if (compression === 0) {
        xmlText = new TextDecoder().decode(compressed);
      } else if (
        compression === 8 &&
        typeof DecompressionStream !== "undefined"
      ) {
        const ds = new DecompressionStream("deflate-raw");
        const stream = new Blob([compressed]).stream().pipeThrough(ds);
        xmlText = await new Response(stream).text();
      }
      if (xmlText) {
        return xmlText
          .replace(/<\/w:p>/g, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/[ \t]+/g, " ")
          .replace(/\n\s+/g, "\n")
          .trim();
      }
    }
    offset = dataStart + compressedSize;
  }
  return "";
}

export async function parseImportedFile(
  file: File,
  sourceTypeOverride?: InteractionSourceType
): Promise<ImportedInteractionItem[]> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".pdf")) {
    const buf = await file.arrayBuffer();
    const text = await extractTextFromPdfBufferAsync(buf);
    return [
      {
        sourceType: sourceTypeOverride || "imported_doc",
        sender: "PDF Document",
        title: file.name,
        content:
          text ||
          `[Imported PDF: ${file.name} — scanned image PDF; paste key text if needed]`,
        occurredAt: file.lastModified || Date.now(),
        sourceRef: file.name,
      },
    ];
  }

  if (lower.endsWith(".docx")) {
    const buf = await file.arrayBuffer();
    const text = await extractTextFromDocxBuffer(buf);
    return [
      {
        sourceType: sourceTypeOverride || "imported_doc",
        sender: "DOCX Document",
        title: file.name,
        content:
          text || `[Imported DOCX: ${file.name} — could not extract text]`,
        occurredAt: file.lastModified || Date.now(),
        sourceRef: file.name,
      },
    ];
  }

  const rawText = await file.text();
  if (lower.endsWith(".csv") || sourceTypeOverride === "linkedin") {
    const items = parseLinkedInCsv(rawText, file.name);
    if (sourceTypeOverride) {
      return items.map((item) => ({ ...item, sourceType: sourceTypeOverride }));
    }
    return items;
  }

  if (
    sourceTypeOverride === "whatsapp" ||
    /\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}.*[-–]\s*[^:]+:/.test(rawText.slice(0, 600))
  ) {
    return parseWhatsAppExport(rawText, file.name);
  }

  if (
    sourceTypeOverride === "email" ||
    lower.endsWith(".eml") ||
    /^Subject:/im.test(rawText.slice(0, 400))
  ) {
    return [parseEmailText(rawText, file.name)];
  }

  return [
    {
      sourceType: sourceTypeOverride || "imported_doc",
      sender:
        sourceTypeOverride === "meeting_note" ? "Meeting Notes" : "Document",
      title: file.name,
      content: rawText.trim(),
      occurredAt: file.lastModified || Date.now(),
      sourceRef: file.name,
    },
  ];
}
