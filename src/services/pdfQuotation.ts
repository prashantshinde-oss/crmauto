import { jsPDF } from 'jspdf';
import { CompanyTenant, CurrencyCode, Quotation } from '../types';
import { formatCurrency, formatShortDate, normalizePhoneForWhatsApp } from '../utils/formatters';

function formatPdfMoney(amount: number, currency: CurrencyCode): string {
  if (currency === 'USD') {
    return `USD ${amount.toLocaleString('en-US')}`;
  }
  return `INR ${amount.toLocaleString('en-IN')}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [29, 78, 216];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return [29, 78, 216];
  return [r, g, b];
}

export function buildQuotationPdfDocument(
  quotation: Quotation,
  company: CompanyTenant
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const [ar, ag, ab] = hexToRgb(company.accentColor);
  const pageWidth = 210;
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  // Top accent bar
  doc.setFillColor(ar, ag, ab);
  doc.rect(0, 0, pageWidth, 5, 'F');

  // Header left: Company info
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(company.name, margin, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`${company.brand} · Dealer Code: ${company.dealerCode}`, margin, y + 10);
  doc.text(company.address, margin, y + 15, { maxWidth: 110 });
  doc.text(`Phone: ${company.phone} · Email: ${company.email}`, margin, y + 23);
  doc.text(`GSTIN: ${company.gstin}`, margin, y + 28);

  // Header right: Quotation badge box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(132, y - 2, 62, 30, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(ar, ag, ab);
  doc.text('PROFORMA QUOTATION', 136, y + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(quotation.quotationNumber, 136, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Issued: ${formatShortDate(quotation.createdAt)}`, 136, y + 17);
  doc.text(`Valid Until: ${formatShortDate(quotation.validUntil)}`, 136, y + 22);

  y += 36;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  // Customer & Vehicle Summary two columns
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, 86, 30, 2, 2, 'F');
  doc.roundedRect(margin + 92, y, 86, 30, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('PREPARED FOR', margin + 4, y + 6);
  doc.text('SELECTED VEHICLE', margin + 96, y + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(quotation.customerName, margin + 4, y + 13);
  doc.text(`${quotation.vehicleName}`, margin + 96, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Phone / WhatsApp: ${quotation.customerPhone}`, margin + 4, y + 19);
  const budgetText =
    quotation.customerBudgetMax > 0
      ? `Target Budget: ${formatPdfMoney(quotation.customerBudgetMax, company.currency)}`
      : 'Target Budget: Open';
  doc.text(budgetText, margin + 4, y + 25);

  doc.text(`Variant: ${quotation.variant}`, margin + 96, y + 19);
  doc.text(
    `${quotation.fuelType} · ${quotation.transmission} · ${quotation.selectedColor}`,
    margin + 96,
    y + 25,
    { maxWidth: 80 }
  );

  y += 38;

  // Price Breakdown Table Header
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text('PRICE COMPONENT', margin + 4, y + 6);
  doc.text('AMOUNT', pageWidth - margin - 4, y + 6, { align: 'right' });
  y += 9;

  const rows: Array<{ label: string; value: string; isCredit?: boolean }> = [
    { label: 'Ex-Showroom Price', value: formatPdfMoney(quotation.exShowroom, company.currency) },
    { label: 'Registration, Road Tax & RTO Charges', value: formatPdfMoney(quotation.rtoCharges, company.currency) },
    { label: 'Comprehensive Insurance (1 Yr OD + 3 Yr TP)', value: formatPdfMoney(quotation.insurance, company.currency) },
    { label: 'Essential Showroom Accessories Kit', value: formatPdfMoney(quotation.accessoriesPack, company.currency) },
    { label: 'Extended Warranty & Road-Side Assistance', value: formatPdfMoney(quotation.extendedWarranty, company.currency) },
  ];

  if (quotation.discount > 0) {
    rows.push({
      label: 'Dealer / Corporate Privilege Discount',
      value: `- ${formatPdfMoney(quotation.discount, company.currency)}`,
      isCredit: true,
    });
  }
  if (quotation.exchangeBonus > 0) {
    rows.push({
      label: 'Vehicle Exchange Bonus',
      value: `- ${formatPdfMoney(quotation.exchangeBonus, company.currency)}`,
      isCredit: true,
    });
  }

  rows.forEach((row, index) => {
    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, 9, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    if (row.isCredit) {
      doc.setTextColor(22, 163, 74);
    } else {
      doc.setTextColor(30, 41, 59);
    }
    doc.text(row.label, margin + 4, y + 6);
    doc.text(row.value, pageWidth - margin - 4, y + 6, { align: 'right' });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 9, pageWidth - margin, y + 9);
    y += 9;
  });

  // Net On-Road Total row
  doc.setFillColor(ar, ag, ab);
  doc.rect(margin, y, contentWidth, 12, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('NET ON-ROAD PRICE', margin + 4, y + 7.8);
  doc.text(formatPdfMoney(quotation.onRoadPrice, company.currency), pageWidth - margin - 4, y + 7.8, {
    align: 'right',
  });
  y += 18;

  // Finance / EMI Section
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, contentWidth, 26, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('INDICATIVE FINANCE & EMI STRUCTURE', margin + 4, y + 6.5);

  const colW = contentWidth / 4;
  const emiItems = [
    { k: 'Down Payment', v: formatPdfMoney(quotation.downPayment, company.currency) },
    { k: 'Loan Principal', v: formatPdfMoney(quotation.loanAmount, company.currency) },
    { k: 'Rate & Tenure', v: `${quotation.interestRate}% · ${quotation.tenureMonths} mo` },
    { k: 'Estimated EMI', v: `${formatPdfMoney(quotation.monthlyEmi, company.currency)} / mo` },
  ];

  emiItems.forEach((item, idx) => {
    const x = margin + 4 + idx * colW;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(item.k, x, y + 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(idx === 3 ? ar : 15, idx === 3 ? ag : 23, idx === 3 ? ab : 42);
    doc.text(item.v, x, y + 20.5);
  });

  y += 34;

  // Notes & Terms
  if (quotation.notes.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Advisor Notes & Offer Remarks', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(quotation.notes, margin, y, { maxWidth: contentWidth });
    y += 12;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Standard Terms & Conditions:', margin, y);
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const terms = [
    '1. Prices, taxes, and statutory levies prevailing at the time of vehicle invoicing/delivery shall apply.',
    '2. Vehicle allocation and delivery timeline are subject to booking confirmation and stock availability.',
    '3. Finance approval and interest rates are at the sole discretion of the lending bank/NBFC.',
  ];
  terms.forEach((t) => {
    doc.text(t, margin, y);
    y += 4.2;
  });

  // Footer signature block
  const footerY = 266;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`Prepared by: ${quotation.salespersonName}`, margin, footerY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Direct Contact: ${quotation.salespersonPhone}`, margin, footerY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Authorized Dealership: ${company.name}`, pageWidth - margin, footerY, { align: 'right' });
  doc.text('Computer-generated official showroom quotation', pageWidth - margin, footerY + 5, {
    align: 'right',
  });

  return doc;
}

export function getQuotationFileName(quotation: Quotation): string {
  const safeName = quotation.customerName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `${quotation.quotationNumber}_${safeName || 'Customer'}.pdf`;
}

export function downloadQuotationPdf(quotation: Quotation, company: CompanyTenant): string {
  const doc = buildQuotationPdfDocument(quotation, company);
  const filename = getQuotationFileName(quotation);
  doc.save(filename);
  return filename;
}

export function buildWhatsAppMessage(quotation: Quotation, company: CompanyTenant): string {
  const fmt = (n: number) => formatCurrency(n, company.currency);
  const lines = [
    `Hello ${quotation.customerName},`,
    ``,
    `Thank you for connecting with *${company.name}* (${company.city}). Here is your personalized vehicle quotation tailored to your budget:`,
    ``,
    `*Vehicle:* ${quotation.vehicleName} — ${quotation.variant}`,
    `*Color / Spec:* ${quotation.selectedColor} (${quotation.fuelType} · ${quotation.transmission})`,
    `*Quotation No:* ${quotation.quotationNumber}`,
    ``,
    `*Price Summary:*`,
    `• Ex-Showroom: ${fmt(quotation.exShowroom)}`,
    `• RTO & Registration: ${fmt(quotation.rtoCharges)}`,
    `• Insurance: ${fmt(quotation.insurance)}`,
    `• Accessories & Ext. Warranty: ${fmt(quotation.accessoriesPack + quotation.extendedWarranty)}`,
  ];

  if (quotation.discount + quotation.exchangeBonus > 0) {
    lines.push(`• Savings & Bonus: -${fmt(quotation.discount + quotation.exchangeBonus)}`);
  }

  lines.push(
    `*Net On-Road Price: ${fmt(quotation.onRoadPrice)}*`,
    ``,
    `*Indicative EMI:* ${fmt(quotation.monthlyEmi)}/month (Down payment ${fmt(quotation.downPayment)} · ${quotation.tenureMonths} months @ ${quotation.interestRate}%)`,
    ``,
    `Valid until ${formatShortDate(quotation.validUntil)}. I have attached/shared the detailed PDF quotation file for your review.`,
    ``,
    `Best regards,`,
    `${quotation.salespersonName}`,
    `${company.name} · ${quotation.salespersonPhone}`
  );

  return lines.join('\n');
}

export async function shareQuotationToWhatsApp(
  quotation: Quotation,
  company: CompanyTenant
): Promise<{ mode: 'native-share' | 'wa-link-with-pdf'; filename: string; waUrl: string }> {
  const doc = buildQuotationPdfDocument(quotation, company);
  const filename = getQuotationFileName(quotation);
  const pdfBlob = doc.output('blob');
  const pdfFile = new File([pdfBlob], filename, { type: 'application/pdf' });
  const message = buildWhatsAppMessage(quotation, company);
  const phone = normalizePhoneForWhatsApp(quotation.customerPhone);
  const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  // Mobile browsers supporting Web Share API Level 2 (file attachment directly into WhatsApp)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [pdfFile] })
  ) {
    try {
      await navigator.share({
        title: `${quotation.quotationNumber} - ${quotation.vehicleName}`,
        text: message,
        files: [pdfFile],
      });
      return { mode: 'native-share', filename, waUrl };
    } catch {
      // User dismissed native share or browser blocked; fall through to PDF download + wa.me
    }
  }

  // Fallback & Desktop flow: download the PDF file cleanly AND open WhatsApp chat via anchor link
  doc.save(filename);
  const anchor = document.createElement('a');
  anchor.href = waUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  return { mode: 'wa-link-with-pdf', filename, waUrl };
}
