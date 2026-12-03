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

  // Group in blocks of up to 15 messages so retrieval stays focused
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

/**
 * Lightweight local PDF text extractor (reads uncompressed/literal text operators
 * and UTF-8 readable segments without external dependencies).
 */
export function extractTextFromPdfBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const raw = new TextDecoder("latin1").decode(bytes);
  const textMatches: string[] = [];

  // Extract parenthesized PDF text literals inside BT ... ET blocks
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
    // Local file header signature: 0x04034b50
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
    const text = extractTextFromPdfBuffer(buf);
    return [
      {
        sourceType: sourceTypeOverride || "imported_doc",
        sender: "PDF Document",
        title: file.name,
        content:
          text ||
          `[Imported PDF: ${file.name} — compressed/scanned PDF; paste key text if needed]`,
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
      sender: sourceTypeOverride === "linkedin" ? "LinkedIn" : "Document",
      title: file.name,
      content: rawText.trim(),
      occurredAt: file.lastModified || Date.now(),
      sourceRef: file.name,
    },
  ];
}
