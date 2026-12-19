import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  DEFAULT_MM_TRADER_CATALOG,
  type Bill,
  type BillItem,
  type Expense,
  type LabourEntry,
  type Product,
  type ProductCategory,
  type StockLog,
  type WorkspaceSettings,
} from '../types.ts';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function ensureWorkspaceSettings(uid: string): Promise<WorkspaceSettings> {
  const path = `workspaceSettings/${uid}`;
  try {
    const ref = doc(db, 'workspaceSettings', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as WorkspaceSettings;
    }
    const initial: WorkspaceSettings = {
      ownerId: uid,
      nextInvoiceSeq: 1,
      seededDefaultCatalog: false,
    };
    await setDoc(ref, {
      ...initial,
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedDefaultCatalog(uid: string): Promise<void> {
  const path = 'products';
  try {
    const settingsRef = doc(db, 'workspaceSettings', uid);
    const settingsSnap = await getDoc(settingsRef);
    const settingsData = settingsSnap.exists() ? (settingsSnap.data() as WorkspaceSettings) : null;
    if (settingsData?.seededDefaultCatalog) {
      return;
    }

    const batch = writeBatch(db);

    for (const item of DEFAULT_MM_TRADER_CATALOG) {
      const prodRef = doc(collection(db, 'products'));
      const logRef = doc(collection(db, 'stockLogs'));

      batch.set(prodRef, {
        ownerId: uid,
        name: clampString(item.name, 120),
        category: item.category,
        unit: clampString(item.unit, 24),
        quantity: Number(item.quantity),
        purchasePrice: Number(item.purchasePrice),
        sellingPrice: Number(item.sellingPrice),
        minStockAlert: Number(item.minStockAlert),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(logRef, {
        ownerId: uid,
        productId: prodRef.id,
        productName: clampString(item.name, 120),
        category: item.category,
        type: 'PURCHASE',
        quantityChange: Number(item.quantity),
        previousQty: 0,
        newQty: Number(item.quantity),
        unitPrice: Number(item.purchasePrice),
        reference: 'Initial Opening Stock',
        createdAt: serverTimestamp(),
      });
    }

    if (settingsSnap.exists()) {
      batch.update(settingsRef, {
        seededDefaultCatalog: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(settingsRef, {
        ownerId: uid,
        nextInvoiceSeq: 1,
        seededDefaultCatalog: true,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addProduct(
  uid: string,
  input: {
    name: string;
    category: ProductCategory;
    unit: string;
    quantity: number;
    purchasePrice: number;
    sellingPrice: number;
    minStockAlert: number;
  },
): Promise<void> {
  const path = 'products';
  try {
    const batch = writeBatch(db);
    const prodRef = doc(collection(db, 'products'));
    const cleanName = clampString(input.name, 120);
    const cleanUnit = clampString(input.unit || 'Piece', 24);
    const qty = Math.max(0, Number(input.quantity) || 0);
    const purchasePrice = Math.max(0, Number(input.purchasePrice) || 0);
    const sellingPrice = Math.max(0, Number(input.sellingPrice) || 0);
    const minStockAlert = Math.max(0, Number(input.minStockAlert) || 0);

    batch.set(prodRef, {
      ownerId: uid,
      name: cleanName,
      category: input.category,
      unit: cleanUnit,
      quantity: qty,
      purchasePrice,
      sellingPrice,
      minStockAlert,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const logRef = doc(collection(db, 'stockLogs'));
    batch.set(logRef, {
      ownerId: uid,
      productId: prodRef.id,
      productName: cleanName,
      category: input.category,
      type: 'PURCHASE',
      quantityChange: qty,
      previousQty: 0,
      newQty: qty,
      unitPrice: purchasePrice,
      reference: 'New Product Added',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function restockProduct(
  uid: string,
  product: Product,
  addQty: number,
  referenceNote: string,
  newPurchasePrice?: number,
  newSellingPrice?: number,
): Promise<void> {
  const path = `products/${product.id}`;
  try {
    const delta = Number(addQty);
    if (!Number.isFinite(delta) || delta <= 0) {
      throw new Error('Stock addition quantity must be greater than zero.');
    }

    const nextQty = Number((product.quantity + delta).toFixed(2));
    const purchasePrice =
      newPurchasePrice !== undefined && Number.isFinite(newPurchasePrice)
        ? Math.max(0, newPurchasePrice)
        : product.purchasePrice;
    const sellingPrice =
      newSellingPrice !== undefined && Number.isFinite(newSellingPrice)
        ? Math.max(0, newSellingPrice)
        : product.sellingPrice;

    const batch = writeBatch(db);
    const prodRef = doc(db, 'products', product.id);
    batch.update(prodRef, {
      quantity: nextQty,
      purchasePrice,
      sellingPrice,
      updatedAt: serverTimestamp(),
    });

    const logRef = doc(collection(db, 'stockLogs'));
    batch.set(logRef, {
      ownerId: uid,
      productId: product.id,
      productName: clampString(product.name, 120),
      category: product.category,
      type: 'PURCHASE',
      quantityChange: delta,
      previousQty: product.quantity,
      newQty: nextQty,
      unitPrice: purchasePrice,
      reference: clampString(referenceNote || 'Stock Purchase', 120),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateProductDetails(
  uid: string,
  product: Product,
  updates: {
    name: string;
    category: ProductCategory;
    unit: string;
    quantity: number;
    purchasePrice: number;
    sellingPrice: number;
    minStockAlert: number;
  },
): Promise<void> {
  const path = `products/${product.id}`;
  try {
    const cleanName = clampString(updates.name, 120);
    const cleanUnit = clampString(updates.unit, 24);
    const newQty = Math.max(0, Number(updates.quantity) || 0);
    const purchasePrice = Math.max(0, Number(updates.purchasePrice) || 0);
    const sellingPrice = Math.max(0, Number(updates.sellingPrice) || 0);
    const minStockAlert = Math.max(0, Number(updates.minStockAlert) || 0);

    const batch = writeBatch(db);
    const prodRef = doc(db, 'products', product.id);
    batch.update(prodRef, {
      name: cleanName,
      category: updates.category,
      unit: cleanUnit,
      quantity: newQty,
      purchasePrice,
      sellingPrice,
      minStockAlert,
      updatedAt: serverTimestamp(),
    });

    if (newQty !== product.quantity) {
      const logRef = doc(collection(db, 'stockLogs'));
      batch.set(logRef, {
        ownerId: uid,
        productId: product.id,
        productName: cleanName,
        category: updates.category,
        type: 'ADJUSTMENT',
        quantityChange: Number((newQty - product.quantity).toFixed(2)),
        previousQty: product.quantity,
        newQty,
        unitPrice: purchasePrice,
        reference: 'Manual Stock Adjustment',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addExpense(
  uid: string,
  input: {
    date: string;
    description: string;
    category: string;
    amount: number;
  },
): Promise<void> {
  const path = 'expenses';
  try {
    const ref = doc(collection(db, 'expenses'));
    await setDoc(ref, {
      ownerId: uid,
      date: clampString(input.date, 10),
      description: clampString(input.description, 240),
      category: clampString(input.category || 'General', 60),
      amount: Math.max(0.01, Number(input.amount)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeExpense(expenseId: string): Promise<void> {
  const path = `expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateBillItemInput {
  product: Product;
  quantity: number;
  rate: number;
  discountPercent: number;
}

export interface CreateBillLabourInput {
  description: string;
  workersCount: number;
  costPerWorker: number;
}

export async function createBillAndDeductStock(
  uid: string,
  payload: {
    invoiceNumber: string;
    invoiceDate: string;
    customerName: string;
    customerPhone: string;
    items: CreateBillItemInput[];
    labourEntries: CreateBillLabourInput[];
    currentSettings: WorkspaceSettings | null;
  },
): Promise<{ bill: Bill; items: BillItem[]; labourEntries: LabourEntry[] }> {
  const path = 'bills';
  try {
    if (payload.items.length === 0) {
      throw new Error('At least one product must be added to generate a bill.');
    }

    // Aggregate quantities per product to check stock accurately if same product is selected twice
    const qtyByProduct = new Map<string, number>();
    for (const row of payload.items) {
      const prev = qtyByProduct.get(row.product.id) || 0;
      qtyByProduct.set(row.product.id, prev + row.quantity);
    }

    for (const [productId, totalReqQty] of qtyByProduct.entries()) {
      const product = payload.items.find((i) => i.product.id === productId)?.product;
      if (!product) continue;
      if (totalReqQty > product.quantity) {
        throw new Error(
          `Insufficient stock for ${product.name}. Available: ${product.quantity} ${product.unit}, requested: ${totalReqQty} ${product.unit}.`,
        );
      }
    }

    const batch = writeBatch(db);
    const billRef = doc(collection(db, 'bills'));
    const billId = billRef.id;

    let subtotal = 0;
    let totalDiscount = 0;
    const savedItems: BillItem[] = [];

    payload.items.forEach((row, idx) => {
      const gross = Number((row.quantity * row.rate).toFixed(2));
      const discPct = Math.min(100, Math.max(0, Number(row.discountPercent) || 0));
      const discAmt = Number(((gross * discPct) / 100).toFixed(2));
      const net = Number((gross - discAmt).toFixed(2));

      subtotal += gross;
      totalDiscount += discAmt;

      const itemRef = doc(collection(db, 'bills', billId, 'items'));
      const itemData = {
        ownerId: uid,
        billId,
        sno: idx + 1,
        productId: row.product.id,
        productName: clampString(row.product.name, 120),
        category: row.product.category,
        unit: clampString(row.product.unit, 24),
        quantity: Number(row.quantity),
        rate: Number(row.rate),
        discountPercent: discPct,
        grossAmount: gross,
        discountAmount: discAmt,
        netAmount: net,
      };

      batch.set(itemRef, {
        ...itemData,
        createdAt: serverTimestamp(),
      });

      savedItems.push({ id: itemRef.id, ...itemData });
    });

    let totalLabour = 0;
    const savedLabour: LabourEntry[] = [];

    payload.labourEntries.forEach((entry) => {
      const workers = Math.max(1, Number(entry.workersCount) || 1);
      const costPer = Math.max(0, Number(entry.costPerWorker) || 0);
      const total = Number((workers * costPer).toFixed(2));
      totalLabour += total;

      const labourRef = doc(collection(db, 'bills', billId, 'labourEntries'));
      const labourData = {
        ownerId: uid,
        billId,
        description: clampString(entry.description || 'Loading / Unloading Labour', 120),
        workersCount: workers,
        costPerWorker: costPer,
        totalCost: total,
      };

      batch.set(labourRef, {
        ...labourData,
        createdAt: serverTimestamp(),
      });

      savedLabour.push({ id: labourRef.id, ...labourData });
    });

    subtotal = Number(subtotal.toFixed(2));
    totalDiscount = Number(totalDiscount.toFixed(2));
    totalLabour = Number(totalLabour.toFixed(2));
    const grandTotal = Number((subtotal - totalDiscount + totalLabour).toFixed(2));

    const summaryText = clampString(
      savedItems.map((i) => `${i.productName} (${i.quantity} ${i.unit})`).join(', '),
      300,
    );

    const billData = {
      ownerId: uid,
      invoiceNumber: clampString(payload.invoiceNumber, 40),
      invoiceDate: clampString(payload.invoiceDate, 10),
      customerName: clampString(payload.customerName, 120),
      customerPhone: clampString(payload.customerPhone || '', 24),
      subtotal,
      totalDiscount,
      totalLabour,
      grandTotal,
      itemsCount: savedItems.length,
      labourCount: savedLabour.length,
      itemsSummary: summaryText,
    };

    batch.set(billRef, {
      ...billData,
      createdAt: serverTimestamp(),
    });

    // Deduct stock per unique product and create stock logs
    for (const [productId, soldQty] of qtyByProduct.entries()) {
      const product = payload.items.find((i) => i.product.id === productId)!.product;
      const newQty = Math.max(0, Number((product.quantity - soldQty).toFixed(2)));

      const prodRef = doc(db, 'products', productId);
      batch.update(prodRef, {
        quantity: newQty,
        updatedAt: serverTimestamp(),
      });

      const logRef = doc(collection(db, 'stockLogs'));
      batch.set(logRef, {
        ownerId: uid,
        productId,
        productName: clampString(product.name, 120),
        category: product.category,
        type: 'SALE',
        quantityChange: -soldQty,
        previousQty: product.quantity,
        newQty,
        unitPrice: product.sellingPrice,
        reference: clampString(`Invoice ${billData.invoiceNumber}`, 120),
        createdAt: serverTimestamp(),
      });
    }

    // Increment workspace invoice sequence
    const settingsRef = doc(db, 'workspaceSettings', uid);
    const nextSeq = (payload.currentSettings?.nextInvoiceSeq || 1) + 1;
    if (payload.currentSettings) {
      batch.update(settingsRef, {
        nextInvoiceSeq: nextSeq,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(settingsRef, {
        ownerId: uid,
        nextInvoiceSeq: nextSeq,
        seededDefaultCatalog: false,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      bill: { id: billId, ...billData },
      items: savedItems,
      labourEntries: savedLabour,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Insufficient stock')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchBillDetails(
  uid: string,
  billId: string,
): Promise<{ items: BillItem[]; labourEntries: LabourEntry[] }> {
  const itemsPath = `bills/${billId}/items`;
  try {
    const itemsQuery = query(
      collection(db, 'bills', billId, 'items'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const labourQuery = query(
      collection(db, 'bills', billId, 'labourEntries'),
      where('ownerId', '==', uid),
      limit(50),
    );

    const [itemsSnap, labourSnap] = await Promise.all([
      getDocs(itemsQuery),
      getDocs(labourQuery),
    ]);

    const items = itemsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as BillItem)
      .sort((a, b) => a.sno - b.sno);
    const labourEntries = labourSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as LabourEntry,
    );

    return { items, labourEntries };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, itemsPath);
  }
}
