import { jsPDF } from 'jspdf';
import { BUSINESS_INFO, type Bill, type BillItem, type LabourEntry } from '../types.ts';
import { formatDisplayDate, formatNumber, numberToWordsINR } from './formatters.ts';

function pdfMoney(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

const BRAND_LOGO_PATH = '/assets/aistudio/WhatsApp_Image_2026-12-15_at_21.41.21_e5963819.jpeg';

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch(BRAND_LOGO_PATH);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadInvoicePdf(
  bill: Bill,
  items: BillItem[],
  labourEntries: LabourEntry[],
): Promise<void> {
  const logoDataUrl = await loadLogoDataUrl();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Outer Frame
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.5);
  doc.rect(margin, y, contentWidth, 268);

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 28, 'F');

  let textStartX = margin + 6;
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin + 5, y + 4, 28, 20, 1.5, 1.5, 'F');
    doc.addImage(logoDataUrl, 'JPEG', margin + 6, y + 5, 26, 18);
    textStartX = margin + 37;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(BUSINESS_INFO.name, textStartX, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(BUSINESS_INFO.tagline, textStartX, y + 17);
  doc.text(`GSTIN: ${BUSINESS_INFO.gstin}`, textStartX, y + 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(251, 191, 36);
  doc.text('TAX INVOICE / BILL', pageWidth - margin - 6, y + 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Mob: ${BUSINESS_INFO.phoneDisplay}`, pageWidth - margin - 6, y + 23, {
    align: 'right',
  });

  y += 28;

  // Customer & Invoice Metadata Box
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, y + 24, pageWidth - margin, y + 24);
  doc.line(margin + contentWidth * 0.56, y, margin + contentWidth * 0.56, y + 24);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('BILLED TO', margin + 5, y + 6);
  doc.text('INVOICE DETAILS', margin + contentWidth * 0.56 + 5, y + 6);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(bill.customerName, margin + 5, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Contact: ${bill.customerPhone ? bill.customerPhone : 'Not Provided'}`,
    margin + 5,
    y + 19,
  );

  const metaX = margin + contentWidth * 0.56 + 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Invoice No:', metaX, y + 13);
  doc.setFont('helvetica', 'bold');
  doc.text(bill.invoiceNumber, pageWidth - margin - 5, y + 13, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text('Invoice Date:', metaX, y + 19);
  doc.setFont('helvetica', 'bold');
  doc.text(formatDisplayDate(bill.invoiceDate), pageWidth - margin - 5, y + 19, {
    align: 'right',
  });

  y += 28;

  // Product Table Header
  const colX = {
    sno: margin + 3,
    product: margin + 15,
    qty: margin + 96,
    rate: margin + 123,
    disc: margin + 148,
    amount: pageWidth - margin - 4,
  };

  doc.setFillColor(241, 245, 249);
  doc.rect(margin + 0.3, y, contentWidth - 0.6, 8, 'F');
  doc.line(margin, y, pageWidth - margin, y);
  doc.line(margin, y + 8, pageWidth - margin, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('S.No', colX.sno, y + 5.5);
  doc.text('Product Description', colX.product, y + 5.5);
  doc.text('Qty', colX.qty, y + 5.5, { align: 'right' });
  doc.text('Rate', colX.rate, y + 5.5, { align: 'right' });
  doc.text('Disc %', colX.disc, y + 5.5, { align: 'right' });
  doc.text('Amount', colX.amount, y + 5.5, { align: 'right' });

  y += 8;

  // Product Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);

  items.forEach((item, index) => {
    if (y > 225) {
      doc.addPage();
      y = 18;
    }
    const rowY = y + 6;
    doc.text(String(item.sno || index + 1), colX.sno + 2, rowY);
    doc.setFont('helvetica', 'bold');
    doc.text(item.productName, colX.product, rowY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${item.category} · ${item.unit}`, colX.product, rowY + 3.8);

    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(`${formatNumber(item.quantity)} ${item.unit}`, colX.qty, rowY, { align: 'right' });
    doc.text(pdfMoney(item.rate), colX.rate, rowY, { align: 'right' });
    doc.text(`${formatNumber(item.discountPercent)}%`, colX.disc, rowY, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(pdfMoney(item.netAmount), colX.amount, rowY, { align: 'right' });
    doc.setFont('helvetica', 'normal');

    y += 12;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
  });

  // Labour Charges Section (if any)
  if (labourEntries.length > 0) {
    y += 6;
    doc.setFillColor(248, 250, 252);
    doc.rect(margin + 0.3, y, contentWidth - 0.6, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('LABOUR CHARGES (OPTIONAL)', margin + 4, y + 4.8);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(15, 23, 42);
    labourEntries.forEach((entry) => {
      doc.text(
        `${entry.description} (${entry.workersCount} workers × ${pdfMoney(entry.costPerWorker)})`,
        margin + 4,
        y + 5.5,
      );
      doc.setFont('helvetica', 'bold');
      doc.text(pdfMoney(entry.totalCost), colX.amount, y + 5.5, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 8;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageWidth - margin, y);
    });
  }

  // Totals Box
  const totalsY = Math.max(y + 8, 210);
  const summaryLeft = margin + contentWidth * 0.52;

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, totalsY - 3, pageWidth - margin, totalsY - 3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('AMOUNT IN WORDS', margin + 5, totalsY + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  const wordsLines = doc.splitTextToSize(numberToWordsINR(bill.grandTotal), contentWidth * 0.45);
  doc.text(wordsLines, margin + 5, totalsY + 10);

  const labelX = summaryLeft + 4;
  const valX = pageWidth - margin - 5;

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Gross Product Total:', labelX, totalsY + 5);
  doc.text(pdfMoney(bill.subtotal), valX, totalsY + 5, { align: 'right' });

  doc.text('Product Discounts:', labelX, totalsY + 11);
  doc.text(`- ${pdfMoney(bill.totalDiscount)}`, valX, totalsY + 11, { align: 'right' });

  doc.text('Labour Charges:', labelX, totalsY + 17);
  doc.text(pdfMoney(bill.totalLabour), valX, totalsY + 17, { align: 'right' });

  doc.setFillColor(15, 23, 42);
  doc.rect(summaryLeft, totalsY + 21, pageWidth - margin - summaryLeft, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('NET PAYABLE:', labelX, totalsY + 27.5);
  doc.text(pdfMoney(bill.grandTotal), valX, totalsY + 27.5, { align: 'right' });

  // Footer / Signatory
  const footerY = 266;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, footerY - 12, pageWidth - margin, footerY - 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Thank you for your business with MM TRADER.', margin + 5, footerY - 3);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`For ${BUSINESS_INFO.name}`, pageWidth - margin - 5, footerY - 5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Authorized Signatory', pageWidth - margin - 5, footerY, { align: 'right' });

  doc.save(`${bill.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
}

export function buildWhatsAppBillMessage(
  bill: Bill,
  items: BillItem[],
  labourEntries: LabourEntry[],
): string {
  const itemLines = items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.productName}: ${formatNumber(item.quantity)} ${item.unit} x Rs.${formatNumber(item.rate)}${
          item.discountPercent > 0 ? ` (-${formatNumber(item.discountPercent)}%)` : ''
        } = Rs.${formatNumber(item.netAmount)}`,
    )
    .join('\n');

  const labourLines =
    labourEntries.length > 0
      ? `\nLabour Charges:\n${labourEntries
          .map(
            (l) =>
              `- ${l.description} (${l.workersCount} x Rs.${formatNumber(l.costPerWorker)}) = Rs.${formatNumber(l.totalCost)}`,
          )
          .join('\n')}`
      : '';

  return [
    `*${BUSINESS_INFO.name}* (GSTIN: ${BUSINESS_INFO.gstin})`,
    `Invoice No: *${bill.invoiceNumber}*`,
    `Date: ${formatDisplayDate(bill.invoiceDate)}`,
    `Customer: ${bill.customerName}`,
    '',
    '*Items:*',
    itemLines,
    labourLines,
    '',
    `Subtotal: Rs.${formatNumber(bill.subtotal)}`,
    `Discount Saved: Rs.${formatNumber(bill.totalDiscount)}`,
    bill.totalLabour > 0 ? `Labour: Rs.${formatNumber(bill.totalLabour)}` : null,
    `*Total Payable: Rs.${formatNumber(bill.grandTotal)}*`,
    '',
    `Contact: ${BUSINESS_INFO.phoneDisplay}`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export function buildWhatsAppShareUrl(
  bill: Bill,
  items: BillItem[],
  labourEntries: LabourEntry[],
): string {
  const message = encodeURIComponent(buildWhatsAppBillMessage(bill, items, labourEntries));
  const digits = (bill.customerPhone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `https://wa.me/91${digits}?text=${message}`;
  }
  if (digits.length >= 11) {
    return `https://wa.me/${digits}?text=${message}`;
  }
  return `https://wa.me/?text=${message}`;
}
