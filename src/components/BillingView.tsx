import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  MessageCircle,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { createBillAndDeductStock } from '../services/firestoreService.ts';
import {
  BUSINESS_INFO,
  type Bill,
  type BillItem,
  type LabourEntry,
  type Product,
  type WorkspaceSettings,
} from '../types.ts';
import {
  formatINR,
  formatInvoiceNumber,
  formatNumber,
  getTodayISO,
} from '../utils/formatters.ts';
import {
  buildWhatsAppBillMessage,
  buildWhatsAppShareUrl,
  downloadInvoicePdf,
} from '../utils/invoicePdf.ts';
import { InvoicePreview } from './InvoicePreview.tsx';

interface BillingViewProps {
  uid: string;
  products: Product[];
  settings: WorkspaceSettings | null;
  onNavigateToStock: () => void;
}

interface DraftLineItem {
  key: string;
  productId: string;
  quantity: string;
  rate: string;
  discountPercent: string;
}

interface DraftLabourRow {
  key: string;
  description: string;
  workersCount: string;
  costPerWorker: string;
}

function makeKey(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function BillingView({
  uid,
  products,
  settings,
  onNavigateToStock,
}: BillingViewProps) {
  const availableProducts = useMemo(
    () =>
      [...products].sort(
        (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
      ),
    [products],
  );

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState(() =>
    formatInvoiceNumber(settings?.nextInvoiceSeq || 1),
  );
  const [invoiceDate, setInvoiceDate] = useState(getTodayISO());

  const [rows, setRows] = useState<DraftLineItem[]>([
    { key: makeKey(), productId: '', quantity: '1', rate: '0', discountPercent: '0' },
  ]);

  const [includeLabour, setIncludeLabour] = useState(false);
  const [labourRows, setLabourRows] = useState<DraftLabourRow[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Completed Bill Preview State
  const [completedBill, setCompletedBill] = useState<{
    bill: Bill;
    items: BillItem[];
    labourEntries: LabourEntry[];
  } | null>(null);

  useEffect(() => {
    if (!completedBill && settings?.nextInvoiceSeq) {
      setInvoiceNumber(formatInvoiceNumber(settings.nextInvoiceSeq));
    }
  }, [settings?.nextInvoiceSeq, completedBill]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const computedItems = useMemo(() => {
    return rows.map((row) => {
      const product = productMap.get(row.productId);
      const qty = Math.max(0, Number(row.quantity) || 0);
      const rate = Math.max(0, Number(row.rate) || 0);
      const discPct = Math.min(100, Math.max(0, Number(row.discountPercent) || 0));
      const gross = Number((qty * rate).toFixed(2));
      const discAmt = Number(((gross * discPct) / 100).toFixed(2));
      const net = Number((gross - discAmt).toFixed(2));
      return {
        ...row,
        product,
        qty,
        rateNum: rate,
        discPct,
        gross,
        discAmt,
        net,
      };
    });
  }, [rows, productMap]);

  const computedLabour = useMemo(() => {
    if (!includeLabour) return [];
    return labourRows.map((l) => {
      const workers = Math.max(1, Number(l.workersCount) || 1);
      const costPer = Math.max(0, Number(l.costPerWorker) || 0);
      const total = Number((workers * costPer).toFixed(2));
      return { ...l, workers, costPer, total };
    });
  }, [includeLabour, labourRows]);

  const totals = useMemo(() => {
    const subtotal = computedItems.reduce((s, r) => s + r.gross, 0);
    const totalDiscount = computedItems.reduce((s, r) => s + r.discAmt, 0);
    const totalLabour = computedLabour.reduce((s, l) => s + l.total, 0);
    const grandTotal = subtotal - totalDiscount + totalLabour;
    return {
      subtotal: Number(subtotal.toFixed(2)),
      totalDiscount: Number(totalDiscount.toFixed(2)),
      totalLabour: Number(totalLabour.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  }, [computedItems, computedLabour]);

  function handleSelectProduct(key: string, productId: string) {
    const prod = productMap.get(productId);
    setRows((prev) =>
      prev.map((r) =>
        r.key === key
          ? {
              ...r,
              productId,
              rate: prod ? String(prod.sellingPrice) : '0',
            }
          : r,
      ),
    );
  }

  function updateRow(key: string, patch: Partial<DraftLineItem>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows((prev) => [
      ...prev,
      { key: makeKey(), productId: '', quantity: '1', rate: '0', discountPercent: '0' },
    ]);
  }

  function removeRow(key: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  function toggleLabour(enabled: boolean) {
    setIncludeLabour(enabled);
    if (enabled && labourRows.length === 0) {
      setLabourRows([
        {
          key: makeKey(),
          description: 'Loading / Unloading Labour',
          workersCount: '1',
          costPerWorker: '0',
        },
      ]);
    }
  }

  function addLabourRow() {
    setLabourRows((prev) => [
      ...prev,
      {
        key: makeKey(),
        description: 'Handling / Shifting Labour',
        workersCount: '1',
        costPerWorker: '0',
      },
    ]);
  }

  function updateLabourRow(key: string, patch: Partial<DraftLabourRow>) {
    setLabourRows((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function removeLabourRow(key: string) {
    setLabourRows((prev) => prev.filter((l) => l.key !== key));
  }

  function resetForNewBill() {
    setCompletedBill(null);
    setCustomerName('');
    setCustomerPhone('');
    setInvoiceDate(getTodayISO());
    setRows([{ key: makeKey(), productId: '', quantity: '1', rate: '0', discountPercent: '0' }]);
    setIncludeLabour(false);
    setLabourRows([]);
    setErrorMsg(null);
    setCopiedMsg(false);
  }

  async function handleGenerateBill(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!customerName.trim()) {
      setErrorMsg('Please enter the customer name.');
      return;
    }

    if (!invoiceNumber.trim()) {
      setErrorMsg('Please enter an invoice number.');
      return;
    }

    const validItems = computedItems.filter((item) => item.product && item.qty > 0);
    if (validItems.length === 0) {
      setErrorMsg('Select at least one product with quantity greater than 0.');
      return;
    }

    // Check aggregated quantities against available stock
    const qtyTotals = new Map<string, number>();
    for (const item of validItems) {
      const id = item.product!.id;
      qtyTotals.set(id, (qtyTotals.get(id) || 0) + item.qty);
    }

    for (const [id, totalReq] of qtyTotals.entries()) {
      const prod = productMap.get(id)!;
      if (totalReq > prod.quantity) {
        setErrorMsg(
          `Insufficient stock for ${prod.name}. Available: ${formatNumber(prod.quantity)} ${prod.unit}, requested: ${formatNumber(totalReq)} ${prod.unit}.`,
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = await createBillAndDeductStock(uid, {
        invoiceNumber: invoiceNumber.trim(),
        invoiceDate,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        items: validItems.map((item) => ({
          product: item.product!,
          quantity: item.qty,
          rate: item.rateNum,
          discountPercent: item.discPct,
        })),
        labourEntries: includeLabour
          ? computedLabour
              .filter((l) => l.workers > 0)
              .map((l) => ({
                description: l.description.trim() || 'Labour Charges',
                workersCount: l.workers,
                costPerWorker: l.costPer,
              }))
          : [],
        currentSettings: settings,
      });

      setCompletedBill(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate and save bill.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyWhatsAppText() {
    if (!completedBill) return;
    const text = buildWhatsAppBillMessage(
      completedBill.bill,
      completedBill.items,
      completedBill.labourEntries,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      setErrorMsg('Unable to copy automatically. Use the Share on WhatsApp button.');
    }
  }

  // If bill generated, show A4 Invoice Ready Screen with Print / PDF / WhatsApp actions
  if (completedBill) {
    const whatsappUrl = buildWhatsAppShareUrl(
      completedBill.bill,
      completedBill.items,
      completedBill.labourEntries,
    );

    return (
      <div className="space-y-6">
        <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Bill Saved &amp; Stock Updated ({completedBill.bill.invoiceNumber})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sold quantities have been automatically deducted from your MM TRADER inventory.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                downloadInvoicePdf(
                  completedBill.bill,
                  completedBill.items,
                  completedBill.labourEntries,
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Print A4 Bill
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              Share on WhatsApp
            </a>

            <button
              type="button"
              onClick={handleCopyWhatsAppText}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedMsg ? 'Copied' : 'Copy Summary'}
            </button>

            <button
              type="button"
              onClick={resetForNewBill}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Bill
            </button>
          </div>
        </div>

        <InvoicePreview
          bill={completedBill.bill}
          items={completedBill.items}
          labourEntries={completedBill.labourEntries}
        />
      </div>
    );
  }

  return (
    <form onSubmit={handleGenerateBill} className="space-y-6">
      {/* MM TRADER Official Business Details Banner */}
      <div className="bg-slate-900 text-white rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="bg-white rounded-lg p-1.5 shrink-0 border border-slate-200">
            <img
              src="/assets/aistudio/WhatsApp_Image_2026-12-15_at_21.41.21_e5963819.jpeg"
              alt="Jindal Panther Authorized Dealer"
              referrerPolicy="no-referrer"
              className="h-11 w-auto object-contain"
            />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white">{BUSINESS_INFO.name}</h2>
            <p className="text-xs text-slate-300 mt-1">{BUSINESS_INFO.tagline}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 text-xs">
          <div>
            <span className="text-slate-400 block">GSTIN</span>
            <span className="font-mono font-semibold text-amber-300">{BUSINESS_INFO.gstin}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Contact Numbers</span>
            <span className="font-mono text-slate-100">{BUSINESS_INFO.phoneDisplay}</span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
          {errorMsg}
        </div>
      )}

      {availableProducts.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-lg text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>
            No stock items found yet. Please load or add products in Stock Management before
            creating bills.
          </span>
          <button
            type="button"
            onClick={onNavigateToStock}
            className="px-3 py-1.5 text-xs font-medium bg-amber-700 text-white rounded-md hover:bg-amber-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Go to Stock Management
          </button>
        </div>
      )}

      {/* Customer & Invoice Details */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Customer &amp; Invoice Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Customer Name *
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Enter customer / contractor name"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contact Number
            </label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Invoice Number *
            </label>
            <input
              type="text"
              required
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Invoice Date *
            </label>
            <input
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>
        </div>
      </div>

      {/* Product Billing Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Product Billing Table</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Discount (%) is applied individually per product (enter 0 if no discount).
            </p>
          </div>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Product Row
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 w-12">S.No</th>
                <th className="py-3 px-4 min-w-[230px]">Product</th>
                <th className="py-3 px-4 w-32 text-right">Quantity</th>
                <th className="py-3 px-4 w-36 text-right">Rate (₹)</th>
                <th className="py-3 px-4 w-32 text-right">Discount (%)</th>
                <th className="py-3 px-4 w-36 text-right">Amount</th>
                <th className="py-3 px-4 w-12 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {computedItems.map((row, idx) => {
                const overStock = row.product && row.qty > row.product.quantity;
                return (
                  <tr key={row.key} className="align-top">
                    <td className="py-3.5 px-4 font-mono text-slate-500 pt-5">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <select
                        value={row.productId}
                        onChange={(e) => handleSelectProduct(row.key, e.target.value)}
                        required
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="">-- Select Product --</option>
                        {availableProducts.map((prod) => (
                          <option
                            key={prod.id}
                            value={prod.id}
                            disabled={prod.quantity <= 0}
                          >
                            [{prod.category}] {prod.name} — Avail: {formatNumber(prod.quantity)}{' '}
                            {prod.unit}
                          </option>
                        ))}
                      </select>
                      {row.product && (
                        <div className="text-[11px] text-slate-500 mt-1 font-mono">
                          Available: {formatNumber(row.product.quantity)} {row.product.unit} ·
                          Base: {formatINR(row.product.sellingPrice)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        required
                        value={row.quantity}
                        onChange={(e) => updateRow(row.key, { quantity: e.target.value })}
                        className={`w-full px-2.5 py-2 text-sm font-mono text-right border rounded-lg ${
                          overStock ? 'border-red-400 bg-red-50 text-red-900' : 'border-slate-200'
                        }`}
                      />
                      {overStock && (
                        <div className="text-[11px] text-red-700 text-right mt-1">
                          Exceeds stock
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        value={row.rate}
                        onChange={(e) => updateRow(row.key, { rate: e.target.value })}
                        className="w-full px-2.5 py-2 text-sm font-mono text-right border border-slate-200 rounded-lg"
                      />
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        required
                        value={row.discountPercent}
                        onChange={(e) => updateRow(row.key, { discountPercent: e.target.value })}
                        className="w-full px-2.5 py-2 text-sm font-mono text-right border border-slate-200 rounded-lg"
                      />
                      {row.discAmt > 0 && (
                        <div className="text-[11px] text-emerald-700 text-right mt-1 font-mono">
                          -{formatINR(row.discAmt)}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 pt-5 whitespace-nowrap">
                      {formatINR(row.net)}
                    </td>
                    <td className="py-3 px-4 text-right pt-4">
                      <button
                        type="button"
                        disabled={rows.length === 1}
                        onClick={() => removeRow(row.key)}
                        title="Remove row"
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Optional Labour Charges + Bill Totals Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Labour Charges (Optional) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Labour Charges (Optional)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Add worker count and individual cost per worker if applicable.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeLabour}
                onChange={(e) => toggleLabour(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              Include Labour
            </label>
          </div>

          {includeLabour ? (
            <div className="space-y-3">
              {computedLabour.map((entry) => (
                <div
                  key={entry.key}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center border border-slate-200 rounded-lg p-3"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] text-slate-500 mb-1">Work Description</label>
                    <input
                      type="text"
                      required
                      value={entry.description}
                      onChange={(e) =>
                        updateLabourRow(entry.key, { description: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-slate-500 mb-1">Workers</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={entry.workersCount}
                      onChange={(e) =>
                        updateLabourRow(entry.key, { workersCount: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] text-slate-500 mb-1">Cost / Worker (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={entry.costPerWorker}
                      onChange={(e) =>
                        updateLabourRow(entry.key, { costPerWorker: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-end justify-between sm:justify-end gap-2 pt-4 sm:pt-5">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {formatINR(entry.total)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeLabourRow(entry.key)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={addLabourRow}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Another Labour Entry
              </button>
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-4">
              No labour charges added to this bill.
            </div>
          )}
        </div>

        {/* Bill Summary */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Bill Summary</h3>
            <div className="space-y-2 text-sm border-y border-slate-100 py-3">
              <div className="flex justify-between text-slate-600">
                <span>Gross Product Total</span>
                <span className="font-mono">{formatINR(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Total Product Discounts</span>
                <span className="font-mono">- {formatINR(totals.totalDiscount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Labour Charges</span>
                <span className="font-mono">{formatINR(totals.totalLabour)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-base font-semibold text-slate-900">Final Payable Amount</span>
              <span className="text-2xl font-bold font-mono text-slate-900">
                {formatINR(totals.grandTotal)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || availableProducts.length === 0}
            className="w-full py-3 px-4 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            {submitting ? 'Generating & Saving Bill...' : 'Generate & Save Bill'}
          </button>
        </div>
      </div>
    </form>
  );
}
