// pdf.js rethrows parser errors from its worker as UnknownErrorException and
// keeps the original class only as the prefix of `details`. Anything else
// wrapped that way (a TypeError, say) is a pdf.js bug and stays a bug. The
// runtime's document reader draws the same line (`read-documents.ts`).
const PDF_FORMAT_ERRORS = [
  "FormatError",
  "XRefEntryException",
  "XRefParseException",
  "ParserEOFException",
];

/**
 * True for a pdf.js rejection that means the bytes are not a readable PDF
 * (HOUSTON-APP-5PN): the file is damaged or is not a PDF at all. Matched by
 * name, so the classifier never loads pdf.js.
 */
export function isDamagedPdfError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === "InvalidPDFException") return true;
  if (err.name !== "UnknownErrorException" || !("details" in err)) return false;
  const details = String(err.details);
  return PDF_FORMAT_ERRORS.some((name) => details.startsWith(name));
}
