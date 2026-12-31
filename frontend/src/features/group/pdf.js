import { jsPDF } from "jspdf";
import regular from "../../assets/fonts/Inter-400Regular.ttf?url";
import bold from "../../assets/fonts/Inter-600SemiBold.ttf?url";
import { drawGroupPdf } from "./pdfPages";

async function font(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Check your connection and try again.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(text);
}

// Draws text the embedded font lacks, such as Hindi names and emoji, with the device's own fonts.
const SCALE = 4;
function picture(text, size, weight, color) {
  const canvas = document.createElement("canvas");
  let pen = canvas.getContext("2d");
  const face = `${weight === "bold" ? 600 : 400} ${size * SCALE}px Inter, system-ui, sans-serif`;
  pen.font = face;
  const width = Math.max(1, pen.measureText(text).width / SCALE);
  if (!color) return { width };
  canvas.width = Math.ceil(width * SCALE);
  canvas.height = Math.ceil(size * 1.6 * SCALE);
  pen = canvas.getContext("2d");
  pen.font = face;
  pen.fillStyle = color;
  pen.fillText(text, 0, size * 1.15 * SCALE);
  return { width, height: size * 1.6, above: size * 1.15, data: canvas.toDataURL("image/png") };
}

export async function saveGroupPdf(report) {
  const fonts = await Promise.all([font(regular), font(bold)]);
  const doc = drawGroupPdf(jsPDF, report, { fonts, picture });
  doc.save(`${report.name.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim() || "Group"} - FinPal.pdf`);
}
