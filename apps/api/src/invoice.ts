/**
 * RigBd invoice PDF generator (order receipt / invoice download).
 * Pure pdf-lib with built-in Helvetica so it bundles cleanly on Vercel.
 * Currency uses "BDT" because the standard PDF fonts cannot encode the taka glyph.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

type AnyRecord = Record<string, unknown>;

export interface InvoiceBuyer {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
}

export interface InvoiceItem {
  name_snapshot?: string | null;
  quantity?: number | string | null;
  price_snapshot?: number | string | null;
}

export interface InvoiceShipment {
  status?: string | null;
  courier?: string | null;
  tracking_code?: string | null;
  items?: InvoiceItem[] | null;
}

export interface InvoiceOrder {
  id: string;
  order_number: string;
  created_at: string;
  paid_at?: string | null;
  payment_status: string;
  payment_provider?: string | null;
  payment_method?: string | null;
  payment_ref?: string | null;
  delivery_zone?: string | null;
  subtotal: string | number;
  delivery_fee: string | number;
  total: string | number;
  shipping_address?: AnyRecord | null;
  sub_orders?: InvoiceShipment[] | null;
}

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const M = 48;
const INK = rgb(0.043, 0.122, 0.094);
const MUTED = rgb(0.35, 0.42, 0.4);
const LINE = rgb(0.82, 0.85, 0.82);
const SOFT = rgb(0.949, 0.957, 0.945);
const COPPER = rgb(0.651, 0.353, 0.043);
const GREEN = rgb(0.06, 0.42, 0.26);
const RED = rgb(0.71, 0.13, 0.08);

/** Standard PDF fonts only encode WinAnsi; map any other character to "?". */
function ascii(value: unknown): string {
  return String(value ?? "").replace(/[^\x20-\x7E]/g, "?");
}

function money(value: unknown): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "BDT 0";
  return `BDT ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function dateTime(iso: unknown): string {
  if (!iso) return "-";
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(d);
}

function zoneLabel(zone: unknown): string {
  return zone === "outside_dhaka" ? "Outside Dhaka" : "Inside Dhaka";
}

function isCancelled(order: InvoiceOrder): boolean {
  const shipments = order.sub_orders ?? [];
  return shipments.length > 0 && shipments.every((s) => s.status === "cancelled");
}

function statusMeta(order: InvoiceOrder): { label: string; color: ReturnType<typeof rgb> } {
  const status = String(order.payment_status ?? "unpaid");
  const method = order.payment_method ?? (order.payment_provider === "cod" ? "cod" : "online");
  if (isCancelled(order) && status !== "refunded") return { label: "CANCELLED", color: RED };
  if (status === "paid") return { label: "PAID", color: GREEN };
  if (status === "refunded") return { label: "REFUNDED", color: MUTED };
  if (status === "failed") return { label: "PAYMENT FAILED", color: RED };
  if (method === "cod") return { label: "CASH ON DELIVERY - DUE", color: COPPER };
  return { label: "UNPAID - PAYMENT PENDING", color: RED };
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = ascii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        // Hard-split very long tokens.
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function addressLines(address: AnyRecord | null | undefined): string[] {
  if (!address) return ["No address on file"];
  const name = address.full_name ?? address.fullName ?? "";
  const phone = address.phone ?? "";
  const street = address.street ?? "";
  const city = address.city ?? "";
  const district = address.district ?? "";
  const postal = address.postal_code ?? address.postalCode ?? "";
  const locality = [city, district, postal].filter(Boolean).join(", ");
  return [String(name), String(phone), String(street), locality].map((l) => l.trim()).filter(Boolean);
}

export async function buildInvoicePdf(order: InvoiceOrder, buyer: InvoiceBuyer): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`RigBd Invoice ${ascii(order.order_number)}`);
  doc.setAuthor("RigBd");
  doc.setSubject("Order invoice");
  doc.setCreator("RigBd");

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M;

  const text = (
    value: string,
    x: number,
    yy: number,
    opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; align?: "left" | "right"; maxWidth?: number } = {},
  ) => {
    const size = opts.size ?? 9.5;
    const font = opts.font ?? regular;
    const clean = ascii(value);
    const xPos = opts.align === "right" && opts.maxWidth ? x + opts.maxWidth - font.widthOfTextAtSize(clean, size) : x;
    page.drawText(clean, { x: xPos, y: yy, size, font, color: opts.color ?? INK });
  };

  const rule = (yy: number, color = LINE, width = 0.8) => {
    page.drawLine({ start: { x: M, y: yy }, end: { x: PAGE_W - M, y: yy }, thickness: width, color });
  };

  function addPage(): void {
    page = doc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - M;
    text("RigBd", M, y - 4, { size: 12, font: bold });
    text(`Invoice ${order.order_number} (continued)`, PAGE_W - M - 300, y - 4, { size: 8.5, color: MUTED, align: "right", maxWidth: 300 });
    y -= 18;
    rule(y);
    y -= 18;
  }

  function ensureSpace(needed: number): void {
    if (y - needed < 78) addPage();
  }

  // ---------- Header ----------
  text("RigBd", M, y - 10, { size: 26, font: bold });
  text("Tech Shop & Custom PC Builder  |  rigbd-web.vercel.app", M, y - 25, { size: 8.5, color: MUTED });
  text("Dhaka, Bangladesh  |  Prices in BDT", M, y - 36, { size: 8.5, color: MUTED });

  text("INVOICE", PAGE_W - M - 180, y - 10, { size: 20, font: bold, align: "right", maxWidth: 180 });
  text(`#${order.order_number}`, PAGE_W - M - 220, y - 24, { size: 10, font: bold, align: "right", maxWidth: 220 });
  text(`Issued ${dateTime(order.created_at)}`, PAGE_W - M - 260, y - 36, { size: 8.5, color: MUTED, align: "right", maxWidth: 260 });
  const stamp = statusMeta(order);
  text(stamp.label, PAGE_W - M - 300, y - 51, { size: 10, font: bold, color: stamp.color, align: "right", maxWidth: 300 });

  y -= 66;
  rule(y, INK, 1.2);
  y -= 20;

  // ---------- Bill to / Deliver to ----------
  const addr = order.shipping_address ?? {};
  const deliverLines = addressLines(addr);
  const billLines = [buyer.name ?? deliverLines[0] ?? "Customer", buyer.email ?? "", buyer.phone ?? deliverLines[1] ?? ""].filter(Boolean);

  text("BILL TO", M, y, { size: 8, font: bold, color: MUTED });
  y -= 13;
  let billY = y;
  for (const line of billLines) {
    text(line, M, billY, { size: 9.5, font: billY === y ? bold : regular });
    billY -= 12;
  }

  const rx = 320;
  text("DELIVER TO", rx, y, { size: 8, font: bold, color: MUTED });
  let shipY = y - 13;
  for (const line of deliverLines) {
    const wrapped = wrapText(line, shipY === y - 13 ? bold : regular, 9.5, PAGE_W - M - rx);
    for (const w of wrapped) {
      text(w, rx, shipY, { size: 9.5, font: shipY === y - 13 ? bold : regular });
      shipY -= 12;
    }
  }
  text(`${zoneLabel(order.delivery_zone)} delivery (${money(order.delivery_fee)})`, rx, shipY - 1, { size: 8.5, color: MUTED, font: bold });

  y = Math.min(billY, shipY - 4) - 10;

  // ---------- Payment strip ----------
  const boxH = 38;
  page.drawRectangle({ x: M, y: y - boxH, width: PAGE_W - 2 * M, height: boxH, color: SOFT, borderColor: LINE, borderWidth: 0.6 });
  const methodLabel = (order.payment_method ?? (order.payment_provider === "cod" ? "cod" : "online")) === "cod" ? "Cash on Delivery" : "Card (online)";
  const colXs = [M + 10, M + 170, M + 330];
  text("PAYMENT METHOD", colXs[0], y - 13, { size: 7.5, font: bold, color: MUTED });
  text(methodLabel, colXs[0], y - 26, { size: 10, font: bold });
  text("STATUS", colXs[1], y - 13, { size: 7.5, font: bold, color: MUTED });
  text(stamp.label, colXs[1], y - 26, { size: 10, font: bold, color: stamp.color });
  text("REFERENCE", colXs[2], y - 13, { size: 7.5, font: bold, color: MUTED });
  text(order.payment_ref || (order.paid_at ? `Paid ${dateTime(order.paid_at)}` : "-"), colXs[2], y - 26, { size: 8.5 });
  y -= boxH + 22;

  // ---------- Items table ----------
  const COLS = { idx: M, item: M + 20, qty: 372, unit: 460, amount: PAGE_W - M };
  const itemWidth = 276;

  const drawTableHead = () => {
    page.drawRectangle({ x: M, y: y - 20, width: PAGE_W - 2 * M, height: 20, color: SOFT });
    text("#", COLS.idx + 4, y - 13.5, { size: 8, font: bold, color: MUTED });
    text("ITEM", COLS.item, y - 13.5, { size: 8, font: bold, color: MUTED });
    text("QTY", COLS.qty, y - 13.5, { size: 8, font: bold, color: MUTED, align: "right", maxWidth: 20 });
    text("UNIT PRICE", COLS.unit, y - 13.5, { size: 8, font: bold, color: MUTED, align: "right", maxWidth: 66 });
    text("AMOUNT", COLS.amount - 78, y - 13.5, { size: 8, font: bold, color: MUTED, align: "right", maxWidth: 78 });
    y -= 20;
  };

  drawTableHead();

  let rowIndex = 0;
  const shipments = order.sub_orders ?? [];
  for (const shipment of shipments) {
    if (shipments.length > 1) {
      ensureSpace(28);
      text(`Shipment ${shipments.indexOf(shipment) + 1} - ${String(shipment.status ?? "").toUpperCase()}`, COLS.item, y - 14, { size: 8, font: bold, color: MUTED });
      y -= 20;
    }
    for (const item of shipment.items ?? []) {
      rowIndex += 1;
      const nameLines = wrapText(String(item.name_snapshot ?? "Item"), regular, 9, itemWidth);
      const rowH = Math.max(20, nameLines.length * 11 + 10);
      if (y - rowH < 78) {
        addPage();
        drawTableHead();
      }
      const qty = Number(item.quantity ?? 0);
      const unit = Number(item.price_snapshot ?? 0);
      let lineY = y - 13;
      nameLines.forEach((line, i) => {
        text(line, COLS.item, lineY, { size: 9, font: i === 0 ? bold : regular });
        lineY -= 11;
      });
      text(String(rowIndex), COLS.idx + 4, y - 13, { size: 8.5, color: MUTED });
      text(String(qty), COLS.qty - 20, y - 13, { size: 9, align: "right", maxWidth: 20 });
      text(money(unit), COLS.unit, y - 13, { size: 9, align: "right", maxWidth: 66 });
      text(money(unit * qty), COLS.amount - 78, y - 13, { size: 9, font: bold, align: "right", maxWidth: 78 });
      y -= rowH;
      rule(y, LINE, 0.5);
    }
  }

  // ---------- Totals ----------
  y -= 14;
  ensureSpace(96);
  const totalsX = 352;
  const totalsW = PAGE_W - M - totalsX;
  const totalRow = (label: string, value: string, opts: { bold?: boolean; size?: number } = {}) => {
    const size = opts.size ?? 10;
    text(label, totalsX, y, { size, font: opts.bold ? bold : regular, color: opts.bold ? INK : MUTED });
    text(value, totalsX, y, { size, font: opts.bold ? bold : regular, align: "right", maxWidth: totalsW });
    y -= size + 6;
  };
  totalRow("Subtotal", money(order.subtotal));
  totalRow(`Delivery (${zoneLabel(order.delivery_zone)})`, money(order.delivery_fee));
  rule(y + 2, INK, 0.8);
  y -= 6;
  totalRow("TOTAL", money(order.total), { bold: true, size: 13 });
  if ((order.payment_method ?? (order.payment_provider === "cod" ? "cod" : "online")) === "cod" && order.payment_status !== "paid" && !isCancelled(order)) {
    text(`Collect ${money(order.total)} in cash on delivery.`, totalsX, y, { size: 8.5, color: COPPER, font: bold });
    y -= 14;
  }

  // ---------- Fulfilment ----------
  y -= 12;
  if (shipments.length) {
    ensureSpace(48 + shipments.length * 12);
    text("FULFILMENT", M, y, { size: 8, font: bold, color: MUTED });
    y -= 13;
    shipments.forEach((shipment, index) => {
      const courier = shipment.courier ? ` | ${shipment.courier}` : "";
      const tracking = shipment.tracking_code ? ` | Tracking ${shipment.tracking_code}` : "";
      const prefix = shipments.length > 1 ? `Shipment ${index + 1}: ` : "";
      text(`${prefix}${String(shipment.status ?? "placed")}${courier}${tracking}`, M, y, { size: 9 });
      y -= 12;
    });
  }

  // ---------- Footer on every page ----------
  const pages = doc.getPages();
  pages.forEach((p, index) => {
    p.drawLine({ start: { x: M, y: 44 }, end: { x: PAGE_W - M, y: 44 }, thickness: 0.6, color: LINE });
    p.drawText("Thank you for shopping with RigBd. This is a computer-generated invoice.", {
      x: M,
      y: 31,
      size: 8,
      font: regular,
      color: MUTED,
    });
    const pageLabel = `Page ${index + 1} of ${pages.length}`;
    p.drawText(pageLabel, {
      x: PAGE_W - M - regular.widthOfTextAtSize(pageLabel, 8),
      y: 31,
      size: 8,
      font: regular,
      color: MUTED,
    });
  });

  return doc.save();
}
