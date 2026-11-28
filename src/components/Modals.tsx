import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SUPABASE_SQL_SCHEMA } from '../lib/syncEngine';
import { formatDate, formatPKR } from '../lib/utils';
import {
  BRAND_OPTIONS,
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  WARRANTY_OPTIONS,
  type CloudConfig,
  type InventoryItem,
  type StockTransaction,
  type SyncQueueOp,
} from '../types/inventory';

/* -------------------------------------------------------------------------- */
/* Shared Modal Frame                                                         */
/* -------------------------------------------------------------------------- */
interface ModalShellProps {
  open: boolean;
  title: string;
  size?: 'md' | 'lg';
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({
  open,
  title,
  size = 'md',
  onClose,
  children,
}) => {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3.5 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ${
          size === 'lg' ? 'max-w-3xl' : 'max-w-xl'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. Add / Edit Part Modal                                                   */
/* -------------------------------------------------------------------------- */
export interface ItemFormPayload {
  id?: string;
  name: string;
  sku: string;
  brand: string;
  category: string;
  condition: string;
  compatibleModels: string[];
  location: string;
  warranty: string;
  qty: number;
  minThreshold: number;
  costPrice: number;
  sellPrice: number;
  supplier: string;
}

interface ItemModalProps {
  open: boolean;
  editingItem: InventoryItem | null;
  onClose: () => void;
  onSave: (payload: ItemFormPayload) => Promise<void>;
}

export const ItemModal: React.FC<ItemModalProps> = ({
  open,
  editingItem,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [brand, setBrand] = useState<string>(BRAND_OPTIONS[0]);
  const [category, setCategory] = useState<string>(CATEGORY_OPTIONS[0]);
  const [condition, setCondition] = useState<string>(CONDITION_OPTIONS[0]);
  const [models, setModels] = useState('');
  const [location, setLocation] = useState('');
  const [warranty, setWarranty] = useState<string>(WARRANTY_OPTIONS[4]);
  const [qty, setQty] = useState('1');
  const [minThreshold, setMinThreshold] = useState('2');
  const [costPrice, setCostPrice] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [supplier, setSupplier] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setSku(editingItem.sku);
      setBrand(editingItem.brand);
      setCategory(editingItem.category);
      setCondition(editingItem.condition);
      setModels((editingItem.compatibleModels || []).join(', '));
      setLocation(editingItem.location);
      setWarranty(editingItem.warranty);
      setQty(String(editingItem.qty));
      setMinThreshold(String(editingItem.minThreshold));
      setCostPrice(String(editingItem.costPrice));
      setSellPrice(String(editingItem.sellPrice));
      setSupplier(editingItem.supplier || '');
    } else {
      setName('');
      setSku('');
      setBrand(BRAND_OPTIONS[0]);
      setCategory(CATEGORY_OPTIONS[0]);
      setCondition(CONDITION_OPTIONS[0]);
      setModels('');
      setLocation('');
      setWarranty(WARRANTY_OPTIONS[4]);
      setQty('1');
      setMinThreshold('2');
      setCostPrice('');
      setSellPrice('');
      setSupplier('');
    }
  }, [open, editingItem]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      id: editingItem?.id,
      name: name.trim(),
      sku: sku.trim(),
      brand,
      category,
      condition,
      compatibleModels: models
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      location: location.trim(),
      warranty,
      qty: Math.max(0, parseInt(qty, 10) || 0),
      minThreshold: Math.max(0, parseInt(minThreshold, 10) || 0),
      costPrice: Math.max(0, Number(costPrice) || 0),
      sellPrice: Math.max(0, Number(sellPrice) || 0),
      supplier: supplier.trim(),
    });
  };

  return (
    <ModalShell
      open={open}
      size="lg"
      title={
        editingItem
          ? `Edit Part: ${editingItem.sku}`
          : 'Add New Laptop Part / Accessory'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="grid grid-cols-1 gap-3.5 overflow-y-auto p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Part Title / Item Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. HP ProBook 450 G5 Original Battery (RR03XL)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              SKU / Part Number / Barcode *
            </label>
            <input
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="e.g. AF-BAT-RR03XL"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Brand *
            </label>
            <select
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              {BRAND_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Condition / Grade *
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              {CONDITION_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Compatible Laptop Models (comma-separated)
            </label>
            <input
              value={models}
              onChange={(e) => setModels(e.target.value)}
              placeholder="e.g. HP ProBook 450 G5, HP ProBook 440 G5, HP Zhan 66 Pro"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
            <p className="mt-1 text-xs text-slate-500">
              Staff can type any laptop model at the counter to find matching parts immediately.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Physical Shelf / Drawer Location *
            </label>
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Rack A - Drawer 3"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Warranty Period
            </label>
            <select
              value={warranty}
              onChange={(e) => setWarranty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              {WARRANTY_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>

          {!editingItem && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Opening Stock Quantity *
              </label>
              <input
                required
                type="number"
                min={0}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Minimum Stock Alert Threshold *
            </label>
            <input
              required
              type="number"
              min={0}
              value={minThreshold}
              onChange={(e) => setMinThreshold(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Purchase Cost Price (PKR) *
            </label>
            <input
              required
              type="number"
              min={0}
              step={1}
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Default Selling Price (PKR) *
            </label>
            <input
              required
              type="number"
              min={0}
              step={1}
              value={sellPrice}
              onChange={(e) => setSellPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Primary Supplier Name
            </label>
            <input
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="e.g. Lahore Laptop Parts Hub"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Save Part Offline
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Stock-In / Restock Modal                                                */
/* -------------------------------------------------------------------------- */
interface StockInModalProps {
  open: boolean;
  items: InventoryItem[];
  initialItemId: string | null;
  onClose: () => void;
  onConfirm: (payload: {
    itemId: string;
    addQty: number;
    newCost: number;
    supplier: string;
    note: string;
  }) => Promise<void>;
}

export const StockInModal: React.FC<StockInModalProps> = ({
  open,
  items,
  initialItemId,
  onClose,
  onConfirm,
}) => {
  const [selectedId, setSelectedId] = useState('');
  const [addQty, setAddQty] = useState('5');
  const [newCost, setNewCost] = useState('0');
  const [supplier, setSupplier] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    const id = initialItemId || items[0]?.id || '';
    setSelectedId(id);
    const it = items.find((i) => i.id === id);
    if (it) {
      setNewCost(String(it.costPrice));
      setSupplier(it.supplier || '');
    }
    setAddQty('5');
    setNote('');
  }, [open, initialItemId, items]);

  const currentItem = items.find((i) => i.id === selectedId);

  const handleSelectItem = (id: string) => {
    setSelectedId(id);
    const it = items.find((i) => i.id === id);
    if (it) {
      setNewCost(String(it.costPrice));
      setSupplier(it.supplier || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentItem) return;
    await onConfirm({
      itemId: currentItem.id,
      addQty: parseInt(addQty, 10) || 0,
      newCost: Math.max(0, Number(newCost) || currentItem.costPrice),
      supplier: supplier.trim() || currentItem.supplier,
      note: note.trim() || 'Counter restock',
    });
  };

  return (
    <ModalShell
      open={open}
      title="Stock-In / Restock Arrival"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="space-y-3.5 overflow-y-auto p-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Select Part / SKU *
            </label>
            <select
              required
              value={selectedId}
              onChange={(e) => handleSelectItem(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.sku} — {i.name} (Qty: {i.qty})
                </option>
              ))}
            </select>
          </div>

          {currentItem && (
            <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 tabular-nums">
              <span className="font-semibold">Location:</span> {currentItem.location}{' '}
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="font-semibold">Current Qty:</span> {currentItem.qty}{' '}
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="font-semibold">Min Threshold:</span>{' '}
              {currentItem.minThreshold}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Quantity Added *
              </label>
              <input
                required
                type="number"
                min={1}
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Updated Cost Rate (PKR)
              </label>
              <input
                required
                type="number"
                min={0}
                step={1}
                value={newCost}
                onChange={(e) => setNewCost(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Supplier Name
              </label>
              <input
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Supplier name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Batch / Invoice Note
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Inv #442 Hall Road"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            Confirm Stock-In
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Stock-Out / Counter Sale Modal                                          */
/* -------------------------------------------------------------------------- */
interface StockOutModalProps {
  open: boolean;
  item: InventoryItem | null;
  onClose: () => void;
  onConfirm: (payload: {
    itemId: string;
    outQty: number;
    salePrice: number;
    note: string;
    warranty: string;
  }) => Promise<void>;
}

export const StockOutModal: React.FC<StockOutModalProps> = ({
  open,
  item,
  onClose,
  onConfirm,
}) => {
  const [outQty, setOutQty] = useState('1');
  const [salePrice, setSalePrice] = useState('0');
  const [note, setNote] = useState('');
  const [warranty, setWarranty] = useState('');
  const priceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    setOutQty('1');
    setSalePrice(String(item.sellPrice));
    setNote('');
    setWarranty(item.warranty);
    setTimeout(() => priceInputRef.current?.select(), 40);
  }, [open, item]);

  if (!item) return null;

  const actual = Number(salePrice) || 0;
  const diff = actual - item.sellPrice;
  const priceHint =
    diff < 0
      ? `Discount of ${formatPKR(Math.abs(diff))} vs list price`
      : diff > 0
        ? `+${formatPKR(diff)} above list price`
        : 'Standard counter selling price';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm({
      itemId: item.id,
      outQty: parseInt(outQty, 10) || 0,
      salePrice: Math.max(0, Number(salePrice) || 0),
      note: note.trim() || 'Counter Sale',
      warranty: warranty.trim() || item.warranty,
    });
  };

  return (
    <ModalShell
      open={open}
      title="Stock-Out / Counter Sale or Repair Issue"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="space-y-3.5 overflow-y-auto p-5">
          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <div className="text-sm font-bold text-slate-900">{item.name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 tabular-nums">
              <span className="font-mono font-semibold text-slate-800">
                {item.sku}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono font-semibold text-indigo-800">
                {item.location}
              </span>
              <span className="text-slate-300">·</span>
              <span>
                Available: <strong>{item.qty} pcs</strong>
              </span>
              <span className="text-slate-300">·</span>
              <span>
                List Price: <strong>{formatPKR(item.sellPrice)}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Quantity Sold / Issued *
              </label>
              <input
                required
                type="number"
                min={1}
                max={item.qty}
                value={outQty}
                onChange={(e) => setOutQty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Actual Sale Price per Unit (PKR) *
              </label>
              <input
                ref={priceInputRef}
                required
                type="number"
                min={0}
                step={1}
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
              />
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {priceHint}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Customer / Technician Note
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Walk-in customer / Tech Bilal"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Warranty Given
              </label>
              <input
                value={warranty}
                onChange={(e) => setWarranty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
          >
            Confirm Sale / Deduct Stock
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Customer Request Modal                                                  */
/* -------------------------------------------------------------------------- */
interface RequestModalProps {
  open: boolean;
  prefillPart: string;
  onClose: () => void;
  onSave: (payload: {
    partName: string;
    laptopModel: string;
    quotedPrice: number;
    customerName: string;
    customerPhone: string;
    notes: string;
  }) => Promise<void>;
}

export const RequestModal: React.FC<RequestModalProps> = ({
  open,
  prefillPart,
  onClose,
  onSave,
}) => {
  const [partName, setPartName] = useState('');
  const [laptopModel, setLaptopModel] = useState('');
  const [quotedPrice, setQuotedPrice] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setPartName(prefillPart || '');
    setLaptopModel('');
    setQuotedPrice('');
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
  }, [open, prefillPart]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      partName: partName.trim(),
      laptopModel: laptopModel.trim(),
      quotedPrice: Number(quotedPrice) || 0,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      notes: notes.trim(),
    });
  };

  return (
    <ModalShell
      open={open}
      title="Log Customer Part Request"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="grid grid-cols-1 gap-3.5 overflow-y-auto p-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Requested Part Details *
            </label>
            <input
              required
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              placeholder="e.g. 15.6 FHD Touch Digitizer Assembly"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Laptop Brand &amp; Model *
            </label>
            <input
              required
              value={laptopModel}
              onChange={(e) => setLaptopModel(e.target.value)}
              placeholder="e.g. HP Envy x360 15m-ed0013dx"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Quoted / Expected Price (PKR)
            </label>
            <input
              type="number"
              min={0}
              value={quotedPrice}
              onChange={(e) => setQuotedPrice(e.target.value)}
              placeholder="e.g. 24000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Customer Name
            </label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Usman Tariq"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Customer Phone / WhatsApp
            </label>
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="e.g. 0300-1234567"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Notes (Urgency, pin count, color, advance)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Needs urgently by tomorrow evening"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Save Request
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Item History Modal                                                      */
/* -------------------------------------------------------------------------- */
interface ItemHistoryModalProps {
  open: boolean;
  item: InventoryItem | null;
  transactions: StockTransaction[];
  hideCost: boolean;
  onClose: () => void;
}

export const ItemHistoryModal: React.FC<ItemHistoryModalProps> = ({
  open,
  item,
  transactions,
  hideCost,
  onClose,
}) => {
  if (!item) return null;
  const txs = transactions.filter((t) => t.itemId === item.id);

  return (
    <ModalShell
      open={open}
      size="lg"
      title={`${item.sku} — ${item.name}`}
      onClose={onClose}
    >
      <div className="space-y-4 overflow-y-auto p-5">
        <div className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-700 tabular-nums">
          <span className="font-semibold">Location:</span> {item.location}{' '}
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold">Stock:</span> {item.qty} pcs{' '}
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold">Sell:</span> {formatPKR(item.sellPrice)}{' '}
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold">Cost:</span>{' '}
          {hideCost ? '•••••' : formatPKR(item.costPrice)}{' '}
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold">Supplier:</span>{' '}
          {item.supplier || '—'}
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-3 py-2">Timestamp</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2 text-right">Delta</th>
                <th className="px-3 py-2 text-right">Balance</th>
                <th className="px-3 py-2 text-right">Rate</th>
                <th className="px-3 py-2">Note / Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {txs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                    No movements yet.
                  </td>
                </tr>
              ) : (
                txs.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                      {formatDate(t.timestamp)}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-800">
                      {t.type}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                        t.deltaQty >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {t.deltaQty > 0 ? `+${t.deltaQty}` : t.deltaQty}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {t.balanceAfter}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">
                      {t.type === 'STOCK_OUT'
                        ? formatPKR(t.unitPrice)
                        : hideCost
                          ? '•••••'
                          : formatPKR(t.unitCost)}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">
                      {t.note || '—'}{' '}
                      <span className="font-mono text-[11px] text-slate-400">
                        ({t.deviceId})
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Close
        </button>
      </div>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. Sync Queue, Cloud Setup & Backup Modal                                  */
/* -------------------------------------------------------------------------- */
interface SyncCloudModalProps {
  open: boolean;
  deviceId: string;
  lastSyncAt: string | null;
  cloudConfig: CloudConfig;
  syncQueue: SyncQueueOp[];
  isSyncing: boolean;
  onClose: () => void;
  onSyncNow: () => void;
  onExportJson: () => void;
  onExportCatalogCsv: () => void;
  onRestoreJson: (file: File) => void;
  onSimulateRemoteSale: () => void;
  onSaveCloudConfig: (cfg: CloudConfig) => Promise<void>;
  onCopySqlSchema: () => void;
}

export const SyncCloudModal: React.FC<SyncCloudModalProps> = ({
  open,
  deviceId,
  lastSyncAt,
  cloudConfig,
  syncQueue,
  isSyncing,
  onClose,
  onSyncNow,
  onExportJson,
  onExportCatalogCsv,
  onRestoreJson,
  onSimulateRemoteSale,
  onSaveCloudConfig,
  onCopySqlSchema,
}) => {
  const [supaUrl, setSupaUrl] = useState('');
  const [supaKey, setSupaKey] = useState('');
  const [showSql, setShowSql] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSupaUrl(cloudConfig.supabaseUrl || '');
    setSupaKey(cloudConfig.supabaseKey || '');
  }, [open, cloudConfig]);

  return (
    <ModalShell
      open={open}
      size="lg"
      title="Offline Sync Queue, Cloud Setup & Backup"
      onClose={onClose}
    >
      <div className="space-y-4 overflow-y-auto p-5 text-xs">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 tabular-nums">
          <strong>Sync Mode:</strong>{' '}
          {cloudConfig.mode === 'supabase' && cloudConfig.supabaseUrl
            ? 'Supabase Cloud PostgreSQL'
            : 'Local Multi-Device Cloud Sandbox'}{' '}
          <span className="mx-1.5 text-emerald-400">·</span>
          <strong>Device ID:</strong>{' '}
          <span className="font-mono">{deviceId}</span>{' '}
          <span className="mx-1.5 text-emerald-400">·</span>
          <strong>Last Synced:</strong>{' '}
          {lastSyncAt ? formatDate(lastSyncAt) : 'Not yet synced'}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-2.5 rounded-lg bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-900">
              Portable Data Backup &amp; Restore
            </h3>
            <p className="text-slate-600">
              Keep an offline copy on USB or Google Drive anytime.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Export Full Backup (JSON)
              </button>
              <button
                type="button"
                onClick={onExportCatalogCsv}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Export Catalog (CSV)
              </button>
              <label className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                Restore Backup (JSON)
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onRestoreJson(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-lg bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-900">
              Multi-Device Conflict Resolution Test
            </h3>
            <p className="text-slate-600">
              Test how idempotent delta-log sync merges sales from another mobile or counter PC without overwriting local stock counts.
            </p>
            <button
              type="button"
              onClick={onSimulateRemoteSale}
              className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              Simulate Remote Phone Sale (-1 unit)
            </button>
          </div>
        </div>

        {/* Supabase Cloud Config */}
        <div className="space-y-3 rounded-lg bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Cloud Sync Target (Supabase REST API or Local Sandbox)
              </h3>
              <p className="text-slate-600">
                Leave blank to use the built-in Local Cloud Sandbox. Enter your Supabase URL &amp; Anon Key to sync across real devices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSql((s) => !s)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {showSql ? 'Hide SQL Schema' : 'View Supabase SQL'}
            </button>
          </div>

          {showSql && (
            <div className="space-y-2">
              <pre className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                {SUPABASE_SQL_SCHEMA}
              </pre>
              <button
                type="button"
                onClick={onCopySqlSchema}
                className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 cursor-pointer"
              >
                Copy SQL Schema
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Supabase Project URL
              </label>
              <input
                value={supaUrl}
                onChange={(e) => setSupaUrl(e.target.value)}
                placeholder="https://xyzcompany.supabase.co"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Supabase Anon Public Key
              </label>
              <input
                type="password"
                value={supaKey}
                onChange={(e) => setSupaKey(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                onSaveCloudConfig({
                  mode: 'supabase',
                  supabaseUrl: supaUrl.trim(),
                  supabaseKey: supaKey.trim(),
                })
              }
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Save Cloud Settings
            </button>
            <button
              type="button"
              onClick={() =>
                onSaveCloudConfig({
                  mode: 'sandbox',
                  supabaseUrl: '',
                  supabaseKey: '',
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Use Local Sandbox
            </button>
          </div>
        </div>

        {/* Pending Queue */}
        <div>
          <h3 className="mb-2 text-sm font-bold text-slate-900 tabular-nums">
            Pending Offline Sync Queue ({syncQueue.length})
          </h3>
          <div className="max-h-48 overflow-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="px-3 py-2">Queued At</th>
                  <th className="px-3 py-2">Operation</th>
                  <th className="px-3 py-2">Summary</th>
                  <th className="px-3 py-2">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {syncQueue.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-5 text-center text-slate-500">
                      Sync queue is empty — all changes are backed up.
                    </td>
                  </tr>
                ) : (
                  syncQueue.map((q) => (
                    <tr key={q.id}>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {formatDate(q.createdAt)}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-slate-700">
                        {q.entityType}
                      </td>
                      <td className="px-3 py-2 text-slate-800">{q.summary || q.id}</td>
                      <td className="px-3 py-2 text-amber-700 font-medium">
                        Queued offline
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Close
        </button>
        <button
          type="button"
          disabled={isSyncing}
          onClick={onSyncNow}
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          {isSyncing ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>
    </ModalShell>
  );
};
