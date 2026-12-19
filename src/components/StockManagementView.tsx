import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  addProduct,
  deleteProduct,
  restockProduct,
  seedDefaultCatalog,
  updateProductDetails,
} from '../services/firestoreService.ts';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type StockLog,
  type WorkspaceSettings,
} from '../types.ts';
import { formatINR, formatNumber } from '../utils/formatters.ts';

interface StockManagementViewProps {
  uid: string;
  products: Product[];
  stockLogs: StockLog[];
  settings: WorkspaceSettings | null;
  loading: boolean;
}

export function StockManagementView({
  uid,
  products,
  stockLogs,
  settings,
  loading,
}: StockManagementViewProps) {
  const [activeCategory, setActiveCategory] = useState<'ALL' | ProductCategory>('ALL');
  const [activeTab, setActiveTab] = useState<'inventory' | 'records'>('inventory');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [editTarget, setEditTarget] = useState<Product | null>(null);

  // Action feedback
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add Product Form State
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<ProductCategory>('ROD');
  const [newUnit, setNewUnit] = useState('Piece');
  const [newQty, setNewQty] = useState('0');
  const [newPurchasePrice, setNewPurchasePrice] = useState('0');
  const [newSellingPrice, setNewSellingPrice] = useState('0');
  const [newMinAlert, setNewMinAlert] = useState('20');

  // Restock Form State
  const [addQty, setAddQty] = useState('');
  const [restockPurchasePrice, setRestockPurchasePrice] = useState('');
  const [restockSellingPrice, setRestockSellingPrice] = useState('');
  const [restockNote, setRestockNote] = useState('Supplier Restock');

  // Edit Form State
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<ProductCategory>('ROD');
  const [editUnit, setEditUnit] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPurchasePrice, setEditPurchasePrice] = useState('');
  const [editSellingPrice, setEditSellingPrice] = useState('');
  const [editMinAlert, setEditMinAlert] = useState('');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => (activeCategory === 'ALL' ? true : p.category === activeCategory))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) : true))
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  }, [products, activeCategory, searchQuery]);

  const categorySummary = useMemo(() => {
    return PRODUCT_CATEGORIES.map((cat) => {
      const list = products.filter((p) => p.category === cat);
      const totalQty = list.reduce((sum, p) => sum + p.quantity, 0);
      const stockValue = list.reduce((sum, p) => sum + p.quantity * p.purchasePrice, 0);
      const lowCount = list.filter((p) => p.quantity <= p.minStockAlert).length;
      return { category: cat, itemCount: list.length, totalQty, stockValue, lowCount };
    });
  }, [products]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stockLogs
      .filter((l) => (activeCategory === 'ALL' ? true : l.category === activeCategory))
      .filter((l) =>
        q
          ? l.productName.toLowerCase().includes(q) || l.reference.toLowerCase().includes(q)
          : true,
      );
  }, [stockLogs, activeCategory, searchQuery]);

  async function handleSeedDefaults() {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await seedDefaultCatalog(uid);
      setSuccessMsg('Loaded the 8 standard MM TRADER products across ROD, CEMENT, and POLYTHIN.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize catalog.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) {
      setErrorMsg('Please enter a product name.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await addProduct(uid, {
        name: newName,
        category: newCategory,
        unit: newUnit || 'Piece',
        quantity: Number(newQty) || 0,
        purchasePrice: Number(newPurchasePrice) || 0,
        sellingPrice: Number(newSellingPrice) || 0,
        minStockAlert: Number(newMinAlert) || 0,
      });
      setShowAddModal(false);
      setNewName('');
      setNewQty('0');
      setNewPurchasePrice('0');
      setNewSellingPrice('0');
      setSuccessMsg(`Added ${newName.trim()} to inventory.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add product.');
    } finally {
      setBusy(false);
    }
  }

  function openRestockModal(product: Product) {
    setRestockTarget(product);
    setAddQty('');
    setRestockPurchasePrice(String(product.purchasePrice));
    setRestockSellingPrice(String(product.sellingPrice));
    setRestockNote('Supplier Restock');
    setErrorMsg(null);
  }

  async function handleRestock(e: React.FormEvent) {
    e.preventDefault();
    if (!restockTarget) return;
    const qtyNum = Number(addQty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setErrorMsg('Please enter a positive quantity to add.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await restockProduct(
        uid,
        restockTarget,
        qtyNum,
        restockNote,
        Number(restockPurchasePrice),
        Number(restockSellingPrice),
      );
      setSuccessMsg(
        `Added ${formatNumber(qtyNum)} ${restockTarget.unit} to ${restockTarget.name}.`,
      );
      setRestockTarget(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update stock.');
    } finally {
      setBusy(false);
    }
  }

  function openEditModal(product: Product) {
    setEditTarget(product);
    setEditName(product.name);
    setEditCategory(product.category);
    setEditUnit(product.unit);
    setEditQty(String(product.quantity));
    setEditPurchasePrice(String(product.purchasePrice));
    setEditSellingPrice(String(product.sellingPrice));
    setEditMinAlert(String(product.minStockAlert));
    setErrorMsg(null);
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    if (!editName.trim()) {
      setErrorMsg('Product name is required.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateProductDetails(uid, editTarget, {
        name: editName,
        category: editCategory,
        unit: editUnit || 'Piece',
        quantity: Number(editQty) || 0,
        purchasePrice: Number(editPurchasePrice) || 0,
        sellingPrice: Number(editSellingPrice) || 0,
        minStockAlert: Number(editMinAlert) || 0,
      });
      setSuccessMsg(`Updated ${editName.trim()}.`);
      setEditTarget(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update product.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProduct(product: Product) {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteProduct(product.id);
      setSuccessMsg(`Removed ${product.name} from catalog.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete product.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Category Summary Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {categorySummary.map((item) => (
          <div
            key={item.category}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-slate-500">
                {item.category}
              </span>
              <span className="text-xs text-slate-500 font-mono">
                {item.itemCount} items
                {item.lowCount > 0 ? ` · ${item.lowCount} low` : ''}
              </span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-2">
              <div className="text-2xl font-bold font-mono text-slate-900">
                {formatNumber(item.totalQty)}
                <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">units</span>
              </div>
              <div className="text-sm font-mono font-medium text-slate-700">
                {formatINR(item.stockValue)}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Feedback Banner */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg text-sm">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-lg text-sm">
          {successMsg}
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* View Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'inventory'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Current Stock
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('records')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'records'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Stock Records ({stockLogs.length})
            </button>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', ...PRODUCT_CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCategory === cat
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products or logs..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
            />
          </div>

          {(!settings?.seededDefaultCatalog || products.length === 0) && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSeedDefaults}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load Default MM TRADER Catalog
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add New Product
          </button>
        </div>
      </div>

      {/* Main Table Area */}
      {activeTab === 'inventory' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-900">No products in inventory</h3>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                Load the default MM TRADER catalog (Jindal TMT Bars, Jindal Shield &amp; Ultima
                Cement, Polythin Black &amp; Colour) or add your own products.
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                {!settings?.seededDefaultCatalog && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSeedDefaults}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    Load 8 Default Products
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Product
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Available Stock</th>
                    <th className="py-3 px-4 text-right">Purchase Price</th>
                    <th className="py-3 px-4 text-right">Selling Price</th>
                    <th className="py-3 px-4 text-right">Stock Value</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProducts.map((product) => {
                    const isOut = product.quantity <= 0;
                    const isLow = product.quantity > 0 && product.quantity <= product.minStockAlert;
                    return (
                      <tr key={product.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 font-medium text-slate-900">
                          {product.name}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-slate-500">
                          {product.category} · {product.unit}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {formatNumber(product.quantity)}{' '}
                          <span className="text-xs font-normal text-slate-500">{product.unit}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
                          {formatINR(product.purchasePrice)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 whitespace-nowrap">
                          {formatINR(product.sellingPrice)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
                          {formatINR(product.quantity * product.purchasePrice)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                          {isOut ? (
                            <span className="text-red-700">Out of Stock</span>
                          ) : isLow ? (
                            <span className="text-amber-700">Low Stock</span>
                          ) : (
                            <span className="text-emerald-700">In Stock</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRestockModal(product)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                            >
                              + Add Stock
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              title="Edit product"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteProduct(product)}
                              title="Delete product"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredLogs.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              No stock movement records found yet. Additions and sales will appear here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4 text-right">Change</th>
                    <th className="py-3 px-4 text-right">Previous Qty</th>
                    <th className="py-3 px-4 text-right">New Qty</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        {log.type === 'SALE' ? (
                          <span className="inline-flex items-center gap-1 text-red-700">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                            Sale Deduction
                          </span>
                        ) : log.type === 'PURCHASE' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                            Stock Added
                          </span>
                        ) : (
                          <span className="text-amber-700">Adjustment</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{log.productName}</div>
                        <div className="text-xs text-slate-500">{log.category}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                        {log.reference}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-semibold whitespace-nowrap ${
                          log.quantityChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {log.quantityChange >= 0 ? '+' : ''}
                        {formatNumber(log.quantityChange)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-600">
                        {formatNumber(log.previousQty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-900">
                        {formatNumber(log.newQty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700">
                        {formatINR(log.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Add New Stock Product</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter product category, opening stock quantity, and pricing.
            </p>
            <form onSubmit={handleAddProduct} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Jindal TMT Bar 20MM"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => {
                      const cat = e.target.value as ProductCategory;
                      setNewCategory(cat);
                      setNewUnit(cat === 'CEMENT' ? 'Bag' : cat === 'POLYTHIN' ? 'Kg' : 'Piece');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="Piece / Bag / Kg"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Opening Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low Stock Alert At
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={newMinAlert}
                    onChange={(e) => setNewMinAlert(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={newPurchasePrice}
                    onChange={(e) => setNewPurchasePrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={newSellingPrice}
                    onChange={(e) => setNewSellingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">
              Add Stock · {restockTarget.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Current Stock: {formatNumber(restockTarget.quantity)} {restockTarget.unit}
            </p>
            <form onSubmit={handleRestock} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity to Add ({restockTarget.unit})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  required
                  value={addQty}
                  onChange={(e) => setAddQty(e.target.value)}
                  placeholder="Enter quantity received"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={restockPurchasePrice}
                    onChange={(e) => setRestockPurchasePrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={restockSellingPrice}
                    onChange={(e) => setRestockSellingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Purchase Note / Supplier Reference
                </label>
                <input
                  type="text"
                  required
                  value={restockNote}
                  onChange={(e) => setRestockNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? 'Updating...' : 'Confirm Stock Addition'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Edit Product Details</h3>
            <form onSubmit={handleEditSave} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as ProductCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                  <input
                    type="text"
                    required
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Low Stock Alert
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={editMinAlert}
                    onChange={(e) => setEditMinAlert(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={editPurchasePrice}
                    onChange={(e) => setEditPurchasePrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={editSellingPrice}
                    onChange={(e) => setEditSellingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
