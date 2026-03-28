import PDFDocument from "pdfkit";
import type { Response } from "express";

interface PickPackItem {
  title: string;
  variantLabel: string | null;
  quantity: number;
  price: number;
  sku?: string | null;
}

interface PickPackData {
  orderId: number;
  createdAt: string;
  customer: {
    fullName: string;
    phone: string;
    addressLine1: string;
    addressLine2?: string | null;
    city: string;
    state?: string | null;
    country: string;
    postalCode?: string | null;
  };
  items: PickPackItem[];
  subtotal: number;
  shippingCost: number;
  discountAmount: number;
  total: number;
  notes?: string | null;
}

export function generatePickPackPdf(data: PickPackData, res: Response): void {
  const doc = new PDFDocument({ margin: 50, size: "A4" });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="pickpack-order-${data.orderId}.pdf"`);
  doc.pipe(res);

  const W = 495;

  doc.fontSize(22).font("Helvetica-Bold").text("MobiShop — Pick & Pack Slip", 50, 50);
  doc.fontSize(11).font("Helvetica").fillColor("#555")
    .text(`Order #${data.orderId}`, 50, 80)
    .text(`Date: ${new Date(data.createdAt).toLocaleDateString("en-PK", { year: "numeric", month: "long", day: "numeric" })}`, 50, 95);

  doc.moveTo(50, 115).lineTo(545, 115).strokeColor("#ddd").stroke();

  doc.fillColor("#000").fontSize(13).font("Helvetica-Bold").text("Delivery Address", 50, 130);
  doc.fontSize(11).font("Helvetica")
    .text(data.customer.fullName, 50, 148)
    .text(data.customer.phone, 50, 162)
    .text(data.customer.addressLine1, 50, 176);
  if (data.customer.addressLine2) doc.text(data.customer.addressLine2, 50, 190);
  const addrLine3 = [data.customer.city, data.customer.state, data.customer.postalCode].filter(Boolean).join(", ");
  doc.text(`${addrLine3}, ${data.customer.country}`, 50, data.customer.addressLine2 ? 204 : 190);

  const tableTop = data.customer.addressLine2 ? 235 : 225;

  doc.moveTo(50, tableTop - 10).lineTo(545, tableTop - 10).strokeColor("#ddd").stroke();
  doc.fontSize(11).font("Helvetica-Bold").fillColor("#333")
    .text("Item", 50, tableTop)
    .text("Qty", 380, tableTop)
    .text("Price (PKR)", 430, tableTop);

  doc.moveTo(50, tableTop + 16).lineTo(545, tableTop + 16).strokeColor("#ddd").stroke();

  let y = tableTop + 24;
  doc.font("Helvetica").fillColor("#000");

  for (const item of data.items) {
    const label = item.variantLabel ? `${item.title} (${item.variantLabel})` : item.title;
    const titleLines = doc.heightOfString(label, { width: 320 }) / 14;
    const rowH = Math.max(20, Math.ceil(titleLines) * 14 + 6);

    doc.fontSize(10).text(label, 50, y, { width: 320 });
    doc.text(String(item.quantity), 380, y);
    doc.text(item.price.toLocaleString("en-PK"), 430, y);

    y += rowH;

    if (y > 720) {
      doc.addPage();
      y = 50;
    }
  }

  doc.moveTo(50, y + 4).lineTo(545, y + 4).strokeColor("#ddd").stroke();
  y += 16;

  const summaryX = 380;
  doc.fontSize(10).font("Helvetica");
  doc.text("Subtotal:", summaryX, y).text(`PKR ${data.subtotal.toLocaleString("en-PK")}`, 460, y);
  y += 14;
  if (data.discountAmount > 0) {
    doc.text("Discount:", summaryX, y).text(`- PKR ${data.discountAmount.toLocaleString("en-PK")}`, 460, y);
    y += 14;
  }
  doc.text("Shipping:", summaryX, y).text(data.shippingCost === 0 ? "FREE" : `PKR ${data.shippingCost.toLocaleString("en-PK")}`, 460, y);
  y += 14;

  doc.font("Helvetica-Bold").fontSize(12)
    .text("Total:", summaryX, y)
    .text(`PKR ${data.total.toLocaleString("en-PK")}`, 460, y);
  y += 24;

  if (data.notes) {
    doc.moveTo(50, y).lineTo(545, y).strokeColor("#ddd").stroke();
    y += 12;
    doc.fontSize(10).font("Helvetica-Bold").text("Order Notes:", 50, y);
    doc.font("Helvetica").text(data.notes, 50, y + 14, { width: W });
  }

  doc.fontSize(9).fillColor("#aaa")
    .text("MobiShop Internal Use — Do Not Share With Customer", 50, 760, { align: "center", width: W });

  doc.end();
}
