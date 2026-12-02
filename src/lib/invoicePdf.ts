import { jsPDF } from "jspdf";

export interface InvoicePaymentInput {
  order_id: string;
  razorpay_payment_id?: string | null;
  plan_name: string;
  duration_months?: number | null;
  bonus_months?: number | null;
  amount_inr: number;
  gst_amount_inr: number;
  wallet_used_inr?: number | null;
  status: string;
  invoice_number: string;
  created_at: string;
}

export interface InvoiceCustomerInput {
  name: string;
  email: string;
  mobile: string;
  businessName?: string | null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function formatInr(amount: number): string {
  return `Rs. ${Number(amount || 0).toLocaleString("en-IN")}`;
}

function formatDate(iso: string): string {
  if (!iso) return new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export async function downloadSubscriptionInvoicePdf(
  payment: InvoicePaymentInput,
  customer: InvoiceCustomerInput
): Promise<void> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  // Page Background
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, 210, 297, "F");

  // Website Theme Double Border (Navy #0a2458 + Orange #f97316)
  doc.setDrawColor(10, 36, 88);
  doc.setLineWidth(2.4);
  doc.roundedRect(8, 8, 194, 281, 5, 5, "S");

  doc.setDrawColor(249, 115, 22);
  doc.setLineWidth(0.9);
  doc.roundedRect(11.5, 11.5, 187, 274, 3.5, 3.5, "S");

  // Inner White Sheet
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(14, 14, 182, 269, 2.5, 2.5, "F");

  // Top Navy Header Band
  doc.setFillColor(10, 36, 88);
  doc.roundedRect(14, 14, 182, 40, 2.5, 2.5, "F");
  doc.rect(14, 42, 182, 12, "F");

  // White Logo Card on Left of Header
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(20, 20, 62, 22, 3, 3, "F");

  try {
    const logoImg = await loadImage("/images/ramart-logo.png");
    const canvas = document.createElement("canvas");
    canvas.width = logoImg.naturalWidth || 400;
    canvas.height = logoImg.naturalHeight || 120;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(logoImg, 0, 0);
      const logoDataUrl = canvas.toDataURL("image/png");
      const aspect = (logoImg.naturalWidth || 400) / (logoImg.naturalHeight || 120);
      const drawH = 16;
      const drawW = Math.min(54, drawH * aspect);
      doc.addImage(logoDataUrl, "PNG", 51 - drawW / 2, 23, drawW, drawH);
    }
  } catch {
    doc.setTextColor(10, 36, 88);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("RAMART", 51, 34, { align: "center" });
  }

  // Right Header Title & Orange Pill
  doc.setFillColor(249, 115, 22);
  doc.roundedRect(144, 20, 44, 8, 4, 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("GST TAX INVOICE", 166, 25.3, { align: "center" });

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(payment.invoice_number || "INV-RAMART", 188, 35.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text("Sirrinidhi Enterprises • RAMART B2B Industrial Portal", 188, 41.5, { align: "right" });

  // Orange accent strip below header
  doc.setFillColor(249, 115, 22);
  doc.rect(14, 54, 182, 1.5, "F");

  // Billed To & Invoice Details Two-Column Cards
  const cardTop = 62;
  const cardHeight = 42;

  // Left Card: Billed To
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.roundedRect(20, cardTop, 83, cardHeight, 2.5, 2.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(249, 115, 22);
  doc.text("BILLED TO", 24, cardTop + 7);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(10, 36, 88);
  doc.text(customer.name || "RAMART Member", 24, cardTop + 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  let yLeft = cardTop + 20;
  if (customer.businessName) {
    doc.text(`Business: ${customer.businessName}`, 24, yLeft);
    yLeft += 5.5;
  }
  if (customer.mobile) {
    doc.text(`Mobile: ${customer.mobile}`, 24, yLeft);
    yLeft += 5.5;
  }
  if (customer.email) {
    doc.text(`Email: ${customer.email}`, 24, yLeft);
  }

  // Right Card: Invoice Metadata
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(107, cardTop, 83, cardHeight, 2.5, 2.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(249, 115, 22);
  doc.text("INVOICE DETAILS", 111, cardTop + 7);

  doc.setFontSize(8.5);
  const metaRows: Array<[string, string]> = [
    ["Invoice Date:", formatDate(payment.created_at)],
    ["Order ID:", payment.order_id || "—"],
    ["Payment ID:", payment.razorpay_payment_id || "Online / Wallet"],
    ["Payment Status:", (payment.status || "PAID").toUpperCase()],
  ];

  let yRight = cardTop + 14;
  for (const [label, value] of metaRows) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(71, 85, 105);
    doc.text(label, 111, yRight);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(String(value).slice(0, 28), 186, yRight, { align: "right" });
    yRight += 6.2;
  }

  // Subscription Line Items Table
  const tableTop = 114;

  // Table Header
  doc.setFillColor(10, 36, 88);
  doc.roundedRect(20, tableTop, 170, 10, 2, 2, "F");
  doc.rect(20, tableTop + 5, 170, 5, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text("SUBSCRIPTION PLAN & DETAILS", 24, tableTop + 6.5);
  doc.text("VALIDITY", 112, tableTop + 6.5, { align: "center" });
  doc.text("TAXABLE", 139, tableTop + 6.5, { align: "right" });
  doc.text("GST (18%)", 163, tableTop + 6.5, { align: "right" });
  doc.text("TOTAL", 186, tableTop + 6.5, { align: "right" });

  // Table Body Row
  const totalMonths = (Number(payment.duration_months) || 0) + (Number(payment.bonus_months) || 0);
  const validityLabel = totalMonths > 0 ? `${totalMonths} Month${totalMonths > 1 ? "s" : ""}` : "Active Term";
  const taxableValue = Math.max(0, Number(payment.amount_inr || 0) - Number(payment.gst_amount_inr || 0));

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.rect(20, tableTop + 10, 170, 22, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(10, 36, 88);
  doc.text(payment.plan_name || "RAMART Subscription", 24, tableTop + 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("Portal Access, Verified Listings & Buyer/Seller Contact Unlock", 24, tableTop + 24.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(validityLabel, 112, tableTop + 20, { align: "center" });
  doc.text(formatInr(taxableValue), 139, tableTop + 20, { align: "right" });
  doc.text(formatInr(payment.gst_amount_inr), 163, tableTop + 20, { align: "right" });
  doc.text(formatInr(payment.amount_inr), 186, tableTop + 20, { align: "right" });

  // Totals Breakdown Box (Right-aligned)
  const totalsTop = tableTop + 40;
  const walletUsed = Number(payment.wallet_used_inr || 0);
  const netOnlinePaid = Math.max(0, Number(payment.amount_inr || 0) - walletUsed);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  const boxHeight = walletUsed > 0 ? 48 : 34;
  doc.roundedRect(108, totalsTop, 82, boxHeight, 2.5, 2.5, "FD");

  let yTotal = totalsTop + 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text("Taxable Amount:", 113, yTotal);
  doc.setTextColor(15, 23, 42);
  doc.text(formatInr(taxableValue), 185, yTotal, { align: "right" });

  yTotal += 7;
  doc.setTextColor(71, 85, 105);
  doc.text("GST (18% Included):", 113, yTotal);
  doc.setTextColor(15, 23, 42);
  doc.text(formatInr(payment.gst_amount_inr), 185, yTotal, { align: "right" });

  if (walletUsed > 0) {
    yTotal += 7;
    doc.setTextColor(22, 163, 74);
    doc.text("Wallet Credit Applied:", 113, yTotal);
    doc.text(`- ${formatInr(walletUsed)}`, 185, yTotal, { align: "right" });

    yTotal += 7;
    doc.setTextColor(71, 85, 105);
    doc.text("Net Paid (Razorpay):", 113, yTotal);
    doc.setTextColor(15, 23, 42);
    doc.text(formatInr(netOnlinePaid), 185, yTotal, { align: "right" });
  }

  // Grand Total Band
  const grandTop = totalsTop + boxHeight + 3;
  doc.setFillColor(10, 36, 88);
  doc.roundedRect(108, grandTop, 82, 12, 2.5, 2.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text("TOTAL PAID", 113, grandTop + 7.8);
  doc.setTextColor(253, 186, 116);
  doc.text(formatInr(payment.amount_inr), 185, grandTop + 7.8, { align: "right" });

  // Left Notes Card beside Totals
  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(253, 186, 116);
  doc.roundedRect(20, totalsTop, 82, 34, 2.5, 2.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(194, 65, 12);
  doc.text("SUBSCRIPTION BENEFITS", 24, totalsTop + 7.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(124, 45, 18);
  doc.text("• Instant plan activation on RAMART Portal", 24, totalsTop + 14);
  doc.text("• Verified B2B buyer & seller contact access", 24, totalsTop + 19.5);
  doc.text("• Priority support & digital GST compliance", 24, totalsTop + 25);

  // Footer Section
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(20, 252, 190, 252);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(10, 36, 88);
  doc.text("Thank you for choosing RAMART — Sirrinidhi Enterprises", 105, 259, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "This is a computer-generated GST Tax Invoice and does not require a physical signature.",
    105,
    265,
    { align: "center" }
  );
  doc.text("Support: +91 7382177653  •  Website: https://ramart.co.in", 105, 270.5, { align: "center" });

  // Bottom Brand Strip
  doc.setFillColor(249, 115, 22);
  doc.rect(14, 279, 182, 4, "F");

  const safeInv = (payment.invoice_number || payment.order_id || "RAMART-INVOICE").replace(/[^a-zA-Z0-9_-]/g, "_");
  doc.save(`${safeInv}.pdf`);
}
