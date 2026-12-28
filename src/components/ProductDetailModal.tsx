import { Check, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import { CATEGORY_LABELS, formatTHB, type Product } from '../lib/catalog';
import { ProductVisual } from './ProductVisual';

interface ProductDetailModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, size: string, color: string, quantity: number) => void;
}

export function ProductDetailModal({ product, onClose, onAddToCart }: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState<string>(product?.sizes[0] ?? 'M');
  const [selectedColor, setSelectedColor] = useState<string>(product?.colors[0] ?? '');
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  if (!product) return null;

  const activeSize = product.sizes.includes(selectedSize) ? selectedSize : product.sizes[0] ?? 'One Size';
  const activeColor = product.colors.includes(selectedColor) ? selectedColor : product.colors[0] ?? '-';
  const outOfStock = product.stock <= 0;

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToCart(product, activeSize, activeColor, quantity);
    setAddedFeedback(true);
    window.setTimeout(() => {
      setAddedFeedback(false);
    }, 1200);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="fixed inset-0 bg-zinc-900/50 backdrop-blur-[2px]" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col md:flex-row">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-20 w-10 h-10 rounded-full bg-white/90 border border-zinc-200 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-white transition-colors cursor-pointer"
          aria-label="ปิดรายละเอียดสินค้า"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left Image Column */}
        <div className="md:w-1/2 aspect-[4/3] md:aspect-auto md:min-h-[440px] bg-[#F4F4F5] shrink-0">
          <ProductVisual imageUrl={product.imageUrl} alt={product.name} sku={product.sku} />
        </div>

        {/* Right Contiguous Purchase Module */}
        <div className="md:w-1/2 p-6 sm:p-8 overflow-y-auto flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-zinc-500 mb-2">
              <span>{CATEGORY_LABELS[product.category]}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
              <span aria-hidden="true">·</span>
              <span className={outOfStock ? 'text-red-600 font-medium' : product.stock <= 5 ? 'text-amber-700 font-medium' : 'text-zinc-600'}>
                {outOfStock ? 'สินค้าหมด' : `คงเหลือ ${product.stock} ชิ้น`}
              </span>
            </div>

            <h2 className="text-2xl font-semibold text-zinc-900 leading-snug">{product.name}</h2>

            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-2xl font-semibold tabular-nums text-zinc-900">
                {formatTHB(product.price)}
              </span>
              {product.comparePrice && product.comparePrice > product.price && (
                <span className="text-sm tabular-nums text-zinc-400 line-through">
                  {formatTHB(product.comparePrice)}
                </span>
              )}
            </div>

            <p className="mt-4 text-sm text-zinc-600 leading-relaxed">{product.description}</p>

            <div className="mt-4 pt-4 border-t border-zinc-200">
              <p className="text-xs text-zinc-500">
                เนื้อผ้าและการตัดเย็บ: <span className="text-zinc-800">{product.fabric}</span>
              </p>
            </div>

            {/* Size selector */}
            <div className="mt-5">
              <p className="text-xs font-medium text-zinc-700 mb-2">เลือกไซส์: {activeSize}</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[48px] px-3 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                      activeSize === size
                        ? 'bg-zinc-900 text-white border-zinc-900'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            {/* Color selector */}
            <div className="mt-5">
              <p className="text-xs font-medium text-zinc-700 mb-2">เลือกสี: {activeColor}</p>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`px-3.5 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                      activeColor === color
                        ? 'bg-[#1E3A5F] text-white border-[#1E3A5F]'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quantity & CTA */}
          <div className="pt-4 border-t border-zinc-200 flex items-center gap-3">
            <div className="inline-flex items-center border border-zinc-200 rounded-lg bg-white shrink-0">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-10 h-11 inline-flex items-center justify-center text-zinc-600 hover:bg-zinc-50 rounded-l-lg cursor-pointer"
                aria-label="ลดจำนวน"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-9 text-center text-sm font-medium tabular-nums text-zinc-900">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock), q + 1))}
                disabled={outOfStock || quantity >= product.stock}
                className="w-10 h-11 inline-flex items-center justify-center text-zinc-600 hover:bg-zinc-50 rounded-r-lg disabled:opacity-30 cursor-pointer"
                aria-label="เพิ่มจำนวน"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAdd}
              disabled={outOfStock}
              className="flex-1 h-11 px-5 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors bg-zinc-900 text-white hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-500 disabled:cursor-not-allowed cursor-pointer"
            >
              {outOfStock ? (
                'สินค้าหมดชั่วคราว'
              ) : addedFeedback ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>เพิ่มลงตะกร้าแล้ว</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" />
                  <span>หยิบใส่ตะกร้า</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
