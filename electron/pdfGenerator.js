import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";

const COLORS = {
  tenant: { main: "#0f766e", dark: "#115e59", pale: "#d9fbf3", stamp: "#16a34a" },
  office: { main: "#1f4e91", dark: "#153d73", pale: "#e9f1ff", stamp: "#1f4e91" },
  text: "#111827",
  muted: "#6b7280",
  line: "#d7dee8",
  panel: "#f8fafc",
  danger: "#dc2626"
};

function money(v) { return `Tk ${Number(v || 0).toFixed(2)}`; }
function n(v) { return Number(v || 0); }
function safe(v, fb = "-") { const s = String(v ?? "").trim(); return s || fb; }
function dateText(v) {
  if (!v) return "-";
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
function totalDue(inv) { return n(inv.rentAmount) + (inv.additionalCharges || []).reduce((s, c) => s + n(c.amount), 0); }
function totalPaid(inv) { return (inv.payments || []).reduce((s, p) => s + n(p.amount), 0); }
function balance(inv) { return Math.max(0, totalDue(inv) - totalPaid(inv)); }
function isPaid(inv) { return totalDue(inv) > 0 && balance(inv) <= 0; }
function hasPayment(inv) { return totalPaid(inv) > 0 || (inv.payments || []).length > 0; }
function cleanName(v) { return safe(v, "invoice").replace(/[<>:"/\\|?*]+/g, "-").replace(/\s+/g, "-").slice(0, 100); }

const SMALL = ["Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
const TENS = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
function wordsUnder1000(x) {
  const parts = [];
  if (x >= 100) { parts.push(`${SMALL[Math.floor(x / 100)]} Hundred`); x %= 100; }
  if (x >= 20) { parts.push(TENS[Math.floor(x / 10)]); x %= 10; }
  if (x > 0) parts.push(SMALL[x]);
  return parts.join(" ");
}
function takaWords(value) {
  let x = Math.round(n(value));
  if (x === 0) return "Zero Taka Only";
  const units = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"], [1, ""]];
  const parts = [];
  for (const [unit, label] of units) {
    const q = Math.floor(x / unit);
    if (q) { parts.push(`${wordsUnder1000(q)} ${label}`.trim()); x %= unit; }
  }
  return `${parts.join(" ")} Taka Only`;
}

function buildingPrefix(settings) {
  const name = String(settings?.buildingName || settings?.companyName || "Mahanaz Monsur Tower").trim();
  const words = name.match(/[A-Za-z0-9]+/g) || ["MMT"];
  return words.map((word) => word[0]).join("").toUpperCase().slice(0, 5) || "MMT";
}

function normalizedInvoiceNumber(invoice) {
  const number = String(invoice.invoiceNumber || "").match(/(\d+)$/)?.[1] || "0001";
  const padded = String(Number(number || 1)).padStart(4, "0");
  return `${buildingPrefix(company(invoice))}-${padded}`;
}

function paidStamp(invoice) {
  const payment = (invoice.payments || [])[0] || {};
  return payment.stamp || invoice.paymentStamp || {
    stampId: `${buildingPrefix(company(invoice))}-${String(payment.id || Date.now()).slice(0, 8).toUpperCase()}`,
    paymentType: payment.method || "Cash",
    paymentDate: payment.date || new Date().toISOString().slice(0, 10)
  };
}

async function qrPng(invoice, copy) {
  const stamp = paidStamp(invoice);
  const payload = {
    invoice: normalizedInvoiceNumber(invoice),
    tenant: invoice.tenantName,
    amount: totalDue(invoice),
    paid: totalPaid(invoice),
    paymentDate: stamp.paymentDate,
    paymentType: stamp.paymentType,
    stampId: stamp.stampId,
    status: isPaid(invoice) ? "PAID" : safe(invoice.status).toUpperCase(),
    copy
  };
  return QRCode.toDataURL(JSON.stringify(payload), { margin: 1, width: 160, errorCorrectionLevel: "M" });
}

function company(invoice) {
  return invoice.companySettings || invoice.company || {
    companyName: "Mahanaz Monsur Tower-1",
    buildingName: "Mahanaz Monsur Tower-1",
    address: "Road-130, House-11/A, Gulshan-1, Dhaka-1212",
    phone: "",
    email: ""
  };
}

function purposeText(invoice) {
  const labels = (invoice.additionalCharges || []).map((c) => safe(c.label, "").toLowerCase()).join(" ");
  const isUtility = /electric|utility|water|gas|bill/.test(labels) && !n(invoice.rentAmount);
  const prefix = isUtility ? "Electrical and other utility for the month of" : "Monthly rent and service charge for the month of";
  return `${prefix} ${safe(invoice.rentMonth)} | Updated: ${dateText(invoice.issuedDate)}`;
}

function rowDescription(row, invoice, isRent) {
  const base = isRent ? "Monthly rent and service charge" : safe(row.label, "Electrical and other utility");
  if (/for the month of/i.test(base)) return base;
  return `${base} for the month of ${safe(invoice.rentMonth)}`;
}

function drawPaidCircle(doc, x, y, theme, qrDataUrl, invoice) {
  const stamp = paidStamp(invoice);
  const method = String(stamp.paymentType || "Cash").toLowerCase();
  doc.save();
  doc.rotate(-8, { origin: [x + 105, y + 48] });
  doc.roundedRect(x, y, 210, 96, 10).lineWidth(2.2).strokeColor(theme.stamp).stroke();
  doc.roundedRect(x + 6, y + 6, 198, 84, 8).lineWidth(0.8).strokeColor(theme.stamp).stroke();

  const opts = [["Cash", 22], ["Cheque", 42], ["Transfer", 62]];
  opts.forEach(([label, yy]) => {
    const checked = method.includes(label.toLowerCase()) || (label === "Cheque" && method.includes("check"));
    doc.rect(x + 22, y + yy - 1, 9, 9).lineWidth(1).strokeColor(theme.stamp).stroke();
    if (checked) {
      doc.fillColor(theme.stamp).font("Helvetica-Bold").fontSize(9).text("✓", x + 23, y + yy - 4, { width: 9, align: "center" });
    }
    doc.fillColor(theme.stamp).font("Helvetica-Bold").fontSize(7.5).text(label.toUpperCase(), x + 38, y + yy - 1);
  });

  doc.fillColor(theme.stamp).font("Helvetica-Bold").fontSize(20).text("RECEIVED", x + 48, y + 44, { width: 110, align: "center", characterSpacing: 2 });
  doc.fillColor(theme.stamp).font("Helvetica-BoldOblique").fontSize(9).text("with Thanks", x + 48, y + 66, { width: 110, align: "center" });
  doc.moveTo(x + 44, y + 77).lineTo(x + 162, y + 77).strokeColor(theme.stamp).lineWidth(1).stroke();
  doc.fillColor(theme.stamp).font("Helvetica-Bold").fontSize(7.5).text(dateText(stamp.paymentDate), x + 44, y + 81, { width: 118, align: "center" });
  doc.fillColor(theme.stamp).font("Helvetica").fontSize(5.8).text(`INV# ${normalizedInvoiceNumber(invoice)}`, x + 44, y + 91, { width: 118, align: "center" });

  if (qrDataUrl) {
    doc.image(qrDataUrl, x + 165, y + 30, { width: 33, height: 33 });
    doc.fillColor(theme.stamp).font("Helvetica").fontSize(4.6).text("SCAN TO VERIFY", x + 160, y + 65, { width: 44, align: "center" });
  }
  doc.fillColor(theme.stamp).font("Helvetica-Bold").fontSize(7).text(safe(company(invoice).buildingName || company(invoice).companyName), x + 44, y + 103, { width: 118, align: "center" });
  doc.restore();
}

function drawInfoLine(doc, label, value, x, y, width, align = "right") {
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7).text(label, x, y, { width, align });
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(9).text(safe(value), x, y + 11, { width, align });
}

function drawPaymentHistory(doc, invoice, copy, tx, y, tw, theme) {
  const payments = invoice.payments || [];
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(9).text("Payment History", tx, y);
  if (!payments.length) {
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(8).text("No payments recorded.", tx, y + 18);
    return y + 42;
  }

  const widths = [60, 66, 72, 82, 116, 84];
  const heads = ["Date", "Method", "Amount", "Reference", "Notes", "Copy"];
  let cx = tx;
  doc.rect(tx, y + 15, tw, 18).fill(theme.main);
  heads.forEach((h, i) => {
    doc.fillColor("#fff").font("Helvetica-Bold").fontSize(6.5).text(h, cx + 5, y + 21, { width: widths[i] - 8, align: i === 2 ? "right" : "left" });
    cx += widths[i];
  });

  payments.slice(0, 4).forEach((p, i) => {
    const py = y + 33 + i * 20;
    doc.rect(tx, py, tw, 20).fill(i % 2 ? "#ffffff" : theme.pale);
    const vals = [dateText(p.date), safe(p.method), money(p.amount), safe(p.reference), safe(p.notes), copy];
    cx = tx;
    vals.forEach((v, j) => {
      doc.fillColor(COLORS.text).font(j === 2 ? "Helvetica-Bold" : "Helvetica").fontSize(6.7).text(v, cx + 5, py + 6, { width: widths[j] - 8, align: j === 2 ? "right" : "left", ellipsis: true });
      cx += widths[j];
    });
  });
  return y + 33 + Math.min(payments.length, 4) * 20 + 10;
}

function drawOfficeTransactionHistory(doc, invoice, tx, y, tw, theme) {
  const payments = invoice.payments || [];
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(8.5).text("Transaction History", tx, y);
  if (!payments.length) {
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.5).text("No transaction history available.", tx, y + 14);
    return y + 36;
  }
  payments.slice(0, 5).forEach((p, i) => {
    const py = y + 15 + i * 15;
    doc.rect(tx, py, tw, 15).fill(i % 2 ? "#ffffff" : theme.pale);
    const text = `${dateText(p.date)} | ${safe(p.method)} | ${money(p.amount)} | Ref: ${safe(p.reference)} | ${safe(p.notes, "No notes")}`;
    doc.fillColor(COLORS.text).font("Helvetica").fontSize(6.8).text(text, tx + 6, py + 4, { width: tw - 12, ellipsis: true });
  });
  return y + 15 + Math.min(payments.length, 5) * 15 + 8;
}

function drawCopy(doc, invoice, copy, y, h, qrDataUrl) {
  const isTenant = copy === "Tenant Copy";
  const theme = isTenant ? COLORS.tenant : COLORS.office;
  const x = 28, w = 539;
  const c = company(invoice);
  const tx = x + 20, tw = w - 40;

  doc.roundedRect(x, y, w, h, 10).fillAndStroke("#ffffff", COLORS.line);
  doc.rect(x, y, w, 104).fill("#ffffff");

  doc.fillColor(theme.dark).font("Helvetica-Bold").fontSize(20).text(safe(c.buildingName || c.companyName), tx, y + 18, { width: 310 });
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(8).text(safe(c.address), tx, y + 43, { width: 320 });
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(10).text("RENTAL INVOICE", tx, y + 62);
  doc.fillColor(theme.dark).font("Helvetica-Bold").fontSize(8).text(copy.toUpperCase(), tx, y + 78);

  drawInfoLine(doc, "INVOICE ID", normalizedInvoiceNumber(invoice), x + 370, y + 20, 140);
  drawInfoLine(doc, "ISSUED DATE", dateText(invoice.issuedDate), x + 370, y + 46, 140);
  drawInfoLine(doc, "DUE DATE", dateText(invoice.dueDate), x + 370, y + 72, 140);
  doc.moveTo(tx, y + 104).lineTo(x + w - 20, y + 104).strokeColor(COLORS.line).lineWidth(1).stroke();

  const detailsY = y + 120;
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.5).text("COMPANY / TENANT", tx, detailsY);
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(10).text(safe(invoice.tenantName), tx, detailsY + 13, { width: 210 });
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.5).text("FLAT / UNIT", tx + 250, detailsY);
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(10).text(safe(invoice.unit), tx + 250, detailsY + 13, { width: 110 });
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.5).text("BILLING MONTH", tx + 382, detailsY);
  doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(10).text(safe(invoice.rentMonth), tx + 382, detailsY + 13, { width: 110 });

  doc.roundedRect(tx, y + 170, tw, 30, 4).fill(theme.pale);
  doc.fillColor(theme.dark).font("Helvetica-Bold").fontSize(8.8).text(purposeText(invoice), tx + 10, y + 181, { width: tw - 20, align: "center" });

  const tableY = y + 218;
  doc.rect(tx, tableY, tw, 22).fill(theme.dark);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8).text("SL.", tx + 18, tableY + 7);
  doc.text("DESCRIPTION", tx + 70, tableY + 7);
  doc.text("AMOUNT (Tk)", tx + tw - 120, tableY + 7, { width: 100, align: "right" });
  let ry = tableY + 22;
  const rows = [];
  if (n(invoice.rentAmount) > 0) rows.push({ label: "Monthly rent and service charge", amount: invoice.rentAmount, isRent: true });
  rows.push(...(invoice.additionalCharges || []).map((charge) => ({ ...charge, isRent: false })));
  if (!rows.length) rows.push({ label: "Monthly rent and service charge", amount: 0, isRent: true });

  rows.forEach((row, i) => {
    doc.rect(tx, ry, tw, 24).fill(i % 2 ? "#f3f7fd" : "#ffffff");
    doc.fillColor(COLORS.muted).font("Helvetica").fontSize(8).text(String(i + 1), tx + 22, ry + 8);
    doc.fillColor(COLORS.text).font("Helvetica").fontSize(8.2).text(rowDescription(row, invoice, row.isRent), tx + 70, ry + 7, { width: 300, ellipsis: true });
    doc.fillColor(COLORS.text).font("Helvetica-Bold").fontSize(8.5).text(money(row.amount), tx + tw - 120, ry + 8, { width: 100, align: "right" });
    ry += 24;
  });

  doc.rect(tx, ry, tw, 56).fill(theme.pale).strokeColor(theme.dark).lineWidth(1).stroke();
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(8).text("TOTAL", tx + 22, ry + 12);
  doc.fillColor(theme.dark).font("Helvetica-Bold").fontSize(12).text(money(totalDue(invoice)), tx + 22, ry + 30, { width: 125 });
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(8).text("TOTAL IN WORDS", tx + tw - 305, ry + 12, { width: 285, align: "right" });
  doc.fillColor(COLORS.text).font("Helvetica-BoldOblique").fontSize(8.6).text(takaWords(totalDue(invoice)), tx + tw - 305, ry + 31, { width: 285, align: "right" });

  const afterPaymentsY = drawPaymentHistory(doc, invoice, copy, tx, ry + 74, tw, theme);
  const summaryY = Math.max(afterPaymentsY + 8, y + 478);

  if (hasPayment(invoice)) drawPaidCircle(doc, tx + 10, summaryY + 4, theme, qrDataUrl, invoice);

  doc.roundedRect(tx + 300, summaryY + 4, 178, 88, 6).fill(balance(invoice) > 0 ? "#fee2e2" : "#dcfce7");
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.5).text("Total Paid", tx + 312, summaryY + 17);
  doc.fillColor(theme.dark).font("Helvetica-Bold").fontSize(8.5).text(money(totalPaid(invoice)), tx + 404, summaryY + 17, { width: 62, align: "right" });
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7).text("In Words", tx + 312, summaryY + 38);
  doc.fillColor(COLORS.text).font("Helvetica-BoldOblique").fontSize(6.8).text(takaWords(totalPaid(invoice)), tx + 312, summaryY + 50, { width: 154, align: "right" });
  const balColor = balance(invoice) > 0 ? COLORS.danger : theme.dark;
  doc.fillColor(COLORS.muted).font("Helvetica").fontSize(7.5).text("Balance Remaining", tx + 312, summaryY + 71);
  doc.fillColor(balColor).font("Helvetica-Bold").fontSize(8.5).text(money(balance(invoice)), tx + 404, summaryY + 71, { width: 62, align: "right" });

  const notesY = y + h - (isTenant ? 126 : 170);
  doc.roundedRect(tx, notesY, tw, 34, 4).fill(COLORS.panel);
  doc.fillColor(COLORS.muted).font("Helvetica-Bold").fontSize(7).text("NOTES", tx + 12, notesY + 8);
  doc.fillColor(COLORS.text).font("Helvetica").fontSize(7.5).text(safe(invoice.notes, "No notes added."), tx + 12, notesY + 20, { width: tw - 24, height: 12, ellipsis: true });

  if (!isTenant) drawOfficeTransactionHistory(doc, invoice, tx, notesY + 44, tw, theme);

  const sigY = y + h - 46;
  doc.strokeColor(COLORS.line).lineWidth(1);
  if (safe(invoice.tenantSignature, "") !== "-") doc.fillColor(COLORS.text).font("Helvetica-BoldOblique").fontSize(9).text(safe(invoice.tenantSignature, ""), tx + 25, sigY - 16, { width: 160, align: "center" });
  if (safe(invoice.officeSignature, "") !== "-") doc.fillColor(COLORS.text).font("Helvetica-BoldOblique").fontSize(9).text(safe(invoice.officeSignature, ""), tx + tw - 185, sigY - 16, { width: 160, align: "center" });
  doc.moveTo(tx + 25, sigY).lineTo(tx + 185, sigY).stroke();
  doc.moveTo(tx + tw - 185, sigY).lineTo(tx + tw - 25, sigY).stroke();
  doc.fillColor(COLORS.muted).font("Helvetica-Bold").fontSize(7).text("Tenant Signature", tx + 25, sigY + 8, { width: 160, align: "center" });
  doc.text("Office Signature", tx + tw - 185, sigY + 8, { width: 160, align: "center" });
}

function drawCopyPage(doc, invoice, copy, qrDataUrl) {
  doc.rect(0, 0, doc.page.width, doc.page.height).fill("#eef2f7");
  drawCopy(doc, invoice, copy, 28, 786, qrDataUrl);
}

export async function generateInvoicePdf(invoice, filePath, options = {}) {
  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `${invoice.invoiceNumber} Invoice` } });
  const stream = fs.createWriteStream(filePath);
  const done = new Promise((resolve, reject) => { stream.on("finish", resolve); stream.on("error", reject); });
  doc.pipe(stream);

  const tenantQr = hasPayment(invoice) ? await qrPng(invoice, "tenant") : null;
  const officeQr = hasPayment(invoice) ? await qrPng(invoice, "office") : null;
  const mode = options.copyMode || "separate";

  if (mode === "tenant") {
    drawCopyPage(doc, invoice, "Tenant Copy", tenantQr);
  } else if (mode === "office") {
    drawCopyPage(doc, invoice, "Office Copy", officeQr);
  } else {
    drawCopyPage(doc, invoice, "Tenant Copy", tenantQr);
    doc.addPage({ size: "A4", margin: 0 });
    drawCopyPage(doc, invoice, "Office Copy", officeQr);
  }

  doc.end();
  await done;
}

export async function generateInvoicePdfSet(invoice, folderPath) {
  const baseName = cleanName(`${normalizedInvoiceNumber(invoice)}-${invoice.tenantName}`);
  const combinedPath = path.join(folderPath, `${baseName}-tenant-and-office-separate-pages.pdf`);
  const tenantPath = path.join(folderPath, `${baseName}-tenant-copy.pdf`);
  const officePath = path.join(folderPath, `${baseName}-office-copy.pdf`);
  await generateInvoicePdf(invoice, combinedPath, { copyMode: "separate" });
  await generateInvoicePdf(invoice, tenantPath, { copyMode: "tenant" });
  await generateInvoicePdf(invoice, officePath, { copyMode: "office" });
  return { combinedPath, tenantPath, officePath };
}
