import { tableFromPages } from "./pdfTable.js";

const MAX_PAGES = 100;

// Loaded only when someone picks a PDF. The document is parsed on the device and never uploaded.
async function browserReader() {
  const [lib, { default: Reader }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.min.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker"),
  ]);
  const port = new Reader();
  return { lib, worker: new lib.PDFWorker({ port }), stop: () => port.terminate() };
}

export async function parsePdf(bytes, password, reader = browserReader) {
  const { lib, worker, stop } = await reader().catch(() => {
    throw Error("Could not load the PDF reader. Check your connection and try again.");
  });
  let task;
  try {
    // pdf.js takes ownership of the buffer. A copy lets a password be tried again.
    task = lib.getDocument({ data: bytes.slice(), password: password || undefined, worker,
      disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    const document = await task.promise;
    if (document.numPages > MAX_PAGES) throw Error("Choose a statement with up to 100 pages.");
    const pages = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const { transform } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      pages.push(items.filter(item => item.str?.trim()).map(item => {
        // The viewport undoes page rotation and measures y from the top.
        const [, , c, d, x, y] = lib.Util.transform(transform, item.transform);
        return { text: item.str, x, y, width: item.width, height: Math.hypot(c, d) || item.height || 8 };
      }));
      page.cleanup();
    }
    return tableFromPages(pages);
  } catch (error) {
    if (error?.name === "PasswordException")
      throw Object.assign(Error(password ? "That password did not open this statement. Try again." : ""),
        { needsPassword: true });
    if (error?.name === "InvalidPDFException") throw Error("This PDF is damaged. Download it from your bank again.");
    throw error;
  } finally {
    await task?.destroy();
    stop?.();
  }
}
