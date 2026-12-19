import { BUSINESS_INFO, type Bill, type BillItem, type LabourEntry } from '../types.ts';
import {
  formatDisplayDate,
  formatINR,
  formatNumber,
  numberToWordsINR,
} from '../utils/formatters.ts';

interface InvoicePreviewProps {
  bill: Bill;
  items: BillItem[];
  labourEntries: LabourEntry[];
}

const BRAND_LOGO_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-15_at_21.41.21_e5963819.jpeg';

export function InvoicePreview({ bill, items, labourEntries }: InvoicePreviewProps) {
  return (
    <div className="print-only-sheet bg-white text-slate-900 border border-slate-300 mx-auto w-full max-w-[210mm] shadow-sm">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white px-7 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="bg-white rounded-lg p-1.5 shrink-0 border border-slate-200">
            <img
              src={BRAND_LOGO_SRC}
              alt="Jindal Panther Authorized Dealer"
              referrerPolicy="no-referrer"
              className="h-12 w-auto object-contain"
            />
          </div>
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-white">{BUSINESS_INFO.name}</h2>
            <p className="text-xs text-slate-300 mt-0.5">{BUSINESS_INFO.tagline}</p>
            <p className="text-xs font-mono text-amber-300 mt-1.5">
              GSTIN: {BUSINESS_INFO.gstin}
            </p>
          </div>
        </div>
        <div className="sm:text-right">
          <div className="text-sm font-semibold tracking-wider text-amber-400">
            TAX INVOICE / BILL
          </div>
          <p className="text-xs text-slate-300 mt-2 font-mono">
            Mob: {BUSINESS_INFO.phoneDisplay}
          </p>
        </div>
      </div>

      {/* Customer & Invoice Details */}
      <div className="grid grid-cols-1 sm:grid-cols-12 border-b border-slate-300">
        <div className="sm:col-span-7 px-7 py-5 sm:border-r border-slate-200">
          <div className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            Billed To
          </div>
          <div className="text-base font-semibold text-slate-900 mt-1">{bill.customerName}</div>
          <div className="text-sm text-slate-600 mt-1 font-mono">
            Contact: {bill.customerPhone ? bill.customerPhone : 'Not Provided'}
          </div>
        </div>
        <div className="sm:col-span-5 px-7 py-5 bg-slate-50/70 flex flex-col justify-center gap-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">Invoice Number</span>
            <span className="font-mono font-semibold text-slate-900">{bill.invoiceNumber}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">Invoice Date</span>
            <span className="font-mono font-medium text-slate-900">
              {formatDisplayDate(bill.invoiceDate)}
            </span>
          </div>
        </div>
      </div>

      {/* Product Billing Table */}
      <div className="px-7 py-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-100 text-xs font-semibold text-slate-700">
                <th className="py-2.5 px-2.5 w-12">S.No</th>
                <th className="py-2.5 px-2.5">Product</th>
                <th className="py-2.5 px-2.5 text-right">Quantity</th>
                <th className="py-2.5 px-2.5 text-right">Rate</th>
                <th className="py-2.5 px-2.5 text-right">Discount (%)</th>
                <th className="py-2.5 px-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {items.map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="py-3 px-2.5 font-mono text-slate-600 align-top">
                    {item.sno || idx + 1}
                  </td>
                  <td className="py-3 px-2.5 align-top">
                    <div className="font-medium text-slate-900">{item.productName}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {item.category} · {item.unit}
                    </div>
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono text-slate-800 align-top whitespace-nowrap">
                    {formatNumber(item.quantity)} {item.unit}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono text-slate-800 align-top whitespace-nowrap">
                    {formatINR(item.rate)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono text-slate-700 align-top whitespace-nowrap">
                    {formatNumber(item.discountPercent)}%
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono font-semibold text-slate-900 align-top whitespace-nowrap">
                    {formatINR(item.netAmount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Optional Labour Charges */}
        {labourEntries.length > 0 && (
          <div className="mt-6 border border-slate-200 rounded-md overflow-hidden">
            <div className="bg-slate-50 px-3.5 py-2 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Labour &amp; Handling Charges
            </div>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                {labourEntries.map((entry, idx) => (
                  <tr key={entry.id || idx}>
                    <td className="py-2.5 px-3.5 text-slate-800">{entry.description}</td>
                    <td className="py-2.5 px-3.5 text-right font-mono text-slate-600 whitespace-nowrap">
                      {entry.workersCount} workers × {formatINR(entry.costPerWorker)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatINR(entry.totalCost)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Totals & Words */}
      <div className="px-7 py-5 border-t border-slate-300 grid grid-cols-1 sm:grid-cols-12 gap-6 items-end bg-slate-50/50">
        <div className="sm:col-span-6">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">
            Amount in Words
          </div>
          <p className="text-sm font-medium text-slate-800 mt-1 leading-relaxed">
            {numberToWordsINR(bill.grandTotal)}
          </p>
        </div>

        <div className="sm:col-span-6 space-y-2 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Gross Product Total</span>
            <span className="font-mono">{formatINR(bill.subtotal)}</span>
          </div>
          <div className="flex justify-between text-emerald-700">
            <span>Product Discounts</span>
            <span className="font-mono">- {formatINR(bill.totalDiscount)}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Labour Charges</span>
            <span className="font-mono">{formatINR(bill.totalLabour)}</span>
          </div>
          <div className="flex justify-between items-center bg-slate-900 text-white px-3.5 py-2.5 rounded-md mt-2">
            <span className="font-semibold">Final Payable Amount</span>
            <span className="font-mono text-base font-bold">{formatINR(bill.grandTotal)}</span>
          </div>
        </div>
      </div>

      {/* Signatory Footer */}
      <div className="px-7 py-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-xs text-slate-500">
        <div>
          <p className="font-medium text-slate-700">Terms &amp; Notes</p>
          <p className="mt-0.5">
            Goods once sold will be subject to MM TRADER standard verification. Thank you for your trade.
          </p>
        </div>
        <div className="sm:text-right shrink-0">
          <div className="font-semibold text-slate-900">For {BUSINESS_INFO.name}</div>
          <div className="mt-6 border-t border-slate-300 pt-1 text-slate-500">
            Authorized Signatory
          </div>
        </div>
      </div>
    </div>
  );
}
