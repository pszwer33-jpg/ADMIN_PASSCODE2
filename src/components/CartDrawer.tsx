import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  FREE_SHIPPING_THRESHOLD,
  STANDARD_SHIPPING_FEE,
  formatTHB,
  type CartItem,
} from '../lib/catalog';
import { ProductVisual } from './ProductVisual';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemove,
  onCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const shippingFee = items.length === 0 ? 0 : subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const progressPercent = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
  const total = subtotal + shippingFee;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="ตะกร้าสินค้า">
      <div
        className="fixed inset-0 bg-zinc-900/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-900">ตะกร้าสินค้า</h2>
            <p className="text-xs text-zinc-500 tabular-nums">
              {items.reduce((acc, i) => acc + i.quantity, 0)} ชิ้นที่เลือกไว้
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
            aria-label="ปิดตะกร้าสินค้า"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free Shipping Bar */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-zinc-50 border-b border-zinc-200">
            <p className="text-xs text-zinc-700 mb-2">
              {remainingForFreeShipping > 0 ? (
                <>
                  ซื้อเพิ่มอีก <span className="font-semibold tabular-nums">{formatTHB(remainingForFreeShipping)}</span> เพื่อรับสิทธิ์จัดส่งฟรี
                </>
              ) : (
                <span className="font-medium text-[#1E3A5F]">คุณได้รับสิทธิ์จัดส่งฟรีแล้ว</span>
              )}
            </p>
            <div className="w-full h-1.5 bg-zinc-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1E3A5F] transition-transform origin-left duration-200"
                style={{ transform: `scaleX(${progressPercent / 100})` }}
              />
            </div>
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-zinc-300 mb-3" />
              <p className="text-base font-medium text-zinc-900 mb-1">ยังไม่มีสินค้าในตะกร้า</p>
              <p className="text-sm text-zinc-500 mb-6 max-w-[240px]">
                เลือกชมเครื่องแต่งกายและกดเพิ่มสินค้าลงตะกร้าเพื่อเริ่มสั่งซื้อ
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-medium text-zinc-900 bg-zinc-100 rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                เลือกดูสินค้า
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200">
              {items.map((item) => (
                <li key={item.key} className="py-4 flex gap-4">
                  <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 border border-zinc-200">
                    <ProductVisual imageUrl={item.imageUrl} alt={item.name} />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 truncate">{item.name}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          ไซส์ {item.size} <span aria-hidden="true">·</span> สี {item.color}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(item.key)}
                        className="p-1.5 text-zinc-400 hover:text-red-600 transition-colors rounded cursor-pointer shrink-0"
                        aria-label={`ลบ ${item.name} ออกจากตะกร้า`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center border border-zinc-200 rounded-lg bg-white">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.key, -1)}
                          className="w-8 h-8 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 rounded-l-lg cursor-pointer"
                          aria-label="ลดจำนวน"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-medium tabular-nums text-zinc-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.key, 1)}
                          disabled={item.quantity >= Math.max(1, item.stock)}
                          className="w-8 h-8 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50 rounded-r-lg disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          aria-label="เพิ่มจำนวน"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-sm font-semibold tabular-nums text-zinc-900">
                        {formatTHB(item.price * item.quantity)}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Summary & CTA */}
        {items.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50/70 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>ยอดรวมสินค้า</span>
                <span className="tabular-nums">{formatTHB(subtotal)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>ค่าจัดส่งมาตรฐาน</span>
                <span className="tabular-nums">{shippingFee === 0 ? 'ฟรี' : formatTHB(shippingFee)}</span>
              </div>
              <div className="pt-2 border-t border-zinc-200 flex justify-between text-base font-semibold text-zinc-900">
                <span>ยอดชำระสุทธิ</span>
                <span className="tabular-nums">{formatTHB(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 px-4 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors min-h-[44px] cursor-pointer"
            >
              ดำเนินการชำระเงิน
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
