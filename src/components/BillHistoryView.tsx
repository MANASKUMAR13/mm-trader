import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  FileText,
  MessageCircle,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { fetchBillDetails } from '../services/firestoreService.ts';
import type { Bill, BillItem, LabourEntry } from '../types.ts';
import { formatDisplayDate, formatINR } from '../utils/formatters.ts';
import {
  buildWhatsAppBillMessage,
  buildWhatsAppShareUrl,
  downloadInvoicePdf,
} from '../utils/invoicePdf.ts';
import { InvoicePreview } from './InvoicePreview.tsx';

interface BillHistoryViewProps {
  uid: string;
  bills: Bill[];
  loading: boolean;
  onCreateNewBill: () => void;
}

export function BillHistoryView({
  uid,
  bills,
  loading,
  onCreateNewBill,
}: BillHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingBillId, setLoadingBillId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [selectedInvoice, setSelectedInvoice] = useState<{
    bill: Bill;
    items: BillItem[];
    labourEntries: LabourEntry[];
  } | null>(null);

  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bills
      .filter((b) =>
        q
          ? b.customerName.toLowerCase().includes(q) ||
            b.invoiceNumber.toLowerCase().includes(q) ||
            (b.customerPhone || '').toLowerCase().includes(q)
          : true,
      )
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
  }, [bills, searchQuery]);

  async function loadDetailsForBill(bill: Bill) {
    setLoadingBillId(bill.id);
    setErrorMsg(null);
    try {
      const details = await fetchBillDetails(uid, bill.id);
      return details;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load bill items.');
      return null;
    } finally {
      setLoadingBillId(null);
    }
  }

  async function handleViewBill(bill: Bill) {
    const details = await loadDetailsForBill(bill);
    if (!details) return;
    setSelectedInvoice({
      bill,
      items: details.items,
      labourEntries: details.labourEntries,
    });
  }

  async function handleDownloadPdf(bill: Bill) {
    const details = await loadDetailsForBill(bill);
    if (!details) return;
    downloadInvoicePdf(bill, details.items, details.labourEntries);
  }

  async function handleCopySummary(
    bill: Bill,
    items: BillItem[],
    labourEntries: LabourEntry[],
  ) {
    const msg = buildWhatsAppBillMessage(bill, items, labourEntries);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(bill.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setErrorMsg('Unable to copy summary to clipboard.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Search Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Saved Bills &amp; Trade Records</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {bills.length} permanent invoices stored · Search by customer name or invoice number
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoice # or customer..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>
          <button
            type="button"
            onClick={onCreateNewBill}
            className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            + New Bill
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="no-print bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
          {errorMsg}
        </div>
      )}

      {/* Bills Table */}
      <div className="no-print bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filteredBills.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900">No bills found</h3>
            <p className="text-sm text-slate-500 mt-1">
              {searchQuery
                ? 'Try a different customer name or invoice number.'
                : 'Generated customer invoices will be saved here automatically.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Invoice No &amp; Date</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Products Sold</th>
                  <th className="py-3 px-4 text-right">Discounts</th>
                  <th className="py-3 px-4 text-right">Labour</th>
                  <th className="py-3 px-4 text-right">Final Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBills.map((bill) => (
                  <tr key={bill.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {bill.invoiceNumber}
                      </div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {formatDisplayDate(bill.invoiceDate)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{bill.customerName}</div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {bill.customerPhone || 'No contact'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-xs text-slate-700 truncate">{bill.itemsSummary}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {bill.itemsCount} item{bill.itemsCount === 1 ? '' : 's'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-emerald-700 whitespace-nowrap">
                      {bill.totalDiscount > 0 ? `- ${formatINR(bill.totalDiscount)}` : '₹0.00'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-600 whitespace-nowrap">
                      {formatINR(bill.totalLabour)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatINR(bill.grandTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={loadingBillId === bill.id}
                          onClick={() => handleViewBill(bill)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 hover:bg-slate-200 rounded-md transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {loadingBillId === bill.id ? 'Loading...' : 'View / Share'}
                        </button>
                        <button
                          type="button"
                          disabled={loadingBillId === bill.id}
                          onClick={() => handleDownloadPdf(bill)}
                          title="Download PDF"
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invoice Modal (also acts as clean A4 print container) */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 overflow-y-auto p-4 sm:p-8 print:static print:bg-white print:p-0">
          <div className="max-w-[210mm] mx-auto space-y-4">
            <div className="no-print bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
              <div className="text-sm font-semibold text-slate-900">
                Invoice {selectedInvoice.bill.invoiceNumber} · {selectedInvoice.bill.customerName}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadInvoicePdf(
                      selectedInvoice.bill,
                      selectedInvoice.items,
                      selectedInvoice.labourEntries,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print A4
                </button>

                <a
                  href={buildWhatsAppShareUrl(
                    selectedInvoice.bill,
                    selectedInvoice.items,
                    selectedInvoice.labourEntries,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>

                <button
                  type="button"
                  onClick={() =>
                    handleCopySummary(
                      selectedInvoice.bill,
                      selectedInvoice.items,
                      selectedInvoice.labourEntries,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedId === selectedInvoice.bill.id ? 'Copied' : 'Copy'}
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <InvoicePreview
              bill={selectedInvoice.bill}
              items={selectedInvoice.items}
              labourEntries={selectedInvoice.labourEntries}
            />
          </div>
        </div>
      )}
    </div>
  );
}
