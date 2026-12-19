import type { Timestamp } from 'firebase/firestore';

export type ProductCategory = 'ROD' | 'CEMENT' | 'POLYTHIN';

export const PRODUCT_CATEGORIES: ProductCategory[] = ['ROD', 'CEMENT', 'POLYTHIN'];

export const BUSINESS_INFO = {
  name: 'MM TRADER',
  tagline: 'Authorized Dealer · TMT Rods, Cement & Polythene',
  gstin: '21BOMPS4911K1ZQ',
  phones: ['7978009206', '9692515586', '7008388965'],
  phoneDisplay: '7978009206, 9692515586, 7008388965',
};

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  category: ProductCategory;
  unit: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  minStockAlert: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StockLog {
  id: string;
  ownerId: string;
  productId: string;
  productName: string;
  category: ProductCategory;
  type: 'PURCHASE' | 'SALE' | 'ADJUSTMENT';
  quantityChange: number;
  previousQty: number;
  newQty: number;
  unitPrice: number;
  reference: string;
  createdAt?: Timestamp;
}

export interface Expense {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  description: string;
  category: string;
  amount: number;
  createdAt?: Timestamp;
}

export interface Bill {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  customerName: string;
  customerPhone: string;
  subtotal: number;
  totalDiscount: number;
  totalLabour: number;
  grandTotal: number;
  itemsCount: number;
  labourCount: number;
  itemsSummary: string;
  createdAt?: Timestamp;
}

export interface BillItem {
  id: string;
  ownerId: string;
  billId: string;
  sno: number;
  productId: string;
  productName: string;
  category: ProductCategory;
  unit: string;
  quantity: number;
  rate: number;
  discountPercent: number;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  createdAt?: Timestamp;
}

export interface LabourEntry {
  id: string;
  ownerId: string;
  billId: string;
  description: string;
  workersCount: number;
  costPerWorker: number;
  totalCost: number;
  createdAt?: Timestamp;
}

export interface WorkspaceSettings {
  ownerId: string;
  nextInvoiceSeq: number;
  seededDefaultCatalog: boolean;
  updatedAt?: Timestamp;
}

export interface DefaultCatalogSeedItem {
  name: string;
  category: ProductCategory;
  unit: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  minStockAlert: number;
}

export const DEFAULT_MM_TRADER_CATALOG: DefaultCatalogSeedItem[] = [
  {
    name: 'Jindal TMT Bar 8MM',
    category: 'ROD',
    unit: 'Piece',
    quantity: 250,
    purchasePrice: 310,
    sellingPrice: 345,
    minStockAlert: 40,
  },
  {
    name: 'Jindal TMT Bar 10MM',
    category: 'ROD',
    unit: 'Piece',
    quantity: 300,
    purchasePrice: 465,
    sellingPrice: 510,
    minStockAlert: 50,
  },
  {
    name: 'Jindal TMT Bar 12MM',
    category: 'ROD',
    unit: 'Piece',
    quantity: 220,
    purchasePrice: 670,
    sellingPrice: 730,
    minStockAlert: 40,
  },
  {
    name: 'Jindal TMT Bar 16MM',
    category: 'ROD',
    unit: 'Piece',
    quantity: 140,
    purchasePrice: 1180,
    sellingPrice: 1280,
    minStockAlert: 25,
  },
  {
    name: 'Jindal Shield',
    category: 'CEMENT',
    unit: 'Bag',
    quantity: 400,
    purchasePrice: 345,
    sellingPrice: 385,
    minStockAlert: 60,
  },
  {
    name: 'Jindal Ultima',
    category: 'CEMENT',
    unit: 'Bag',
    quantity: 320,
    purchasePrice: 370,
    sellingPrice: 415,
    minStockAlert: 50,
  },
  {
    name: 'Polythin Black',
    category: 'POLYTHIN',
    unit: 'Kg',
    quantity: 180,
    purchasePrice: 115,
    sellingPrice: 145,
    minStockAlert: 30,
  },
  {
    name: 'Polythin Colour',
    category: 'POLYTHIN',
    unit: 'Kg',
    quantity: 150,
    purchasePrice: 130,
    sellingPrice: 165,
    minStockAlert: 25,
  },
];
