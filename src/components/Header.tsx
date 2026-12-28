import { ShoppingBag, Menu, X } from 'lucide-react';
import { useState } from 'react';

export type AppView = 'store' | 'orders' | 'admin';

interface HeaderProps {
  currentView: AppView;
  cartCount: number;
  onNavigate: (view: AppView, scrollToCatalog?: boolean) => void;
  onOpenCart: () => void;
}

export function Header({ currentView, cartCount, onNavigate, onOpenCart }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (view: AppView, scrollToCatalog = false) => {
    setMobileMenuOpen(false);
    onNavigate(view, scrollToCatalog);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-zinc-200">
      <div className="max-w-[1200px] mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('store')}
          className="font-display text-xl font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          SAMA
        </button>

        {/* Zone 2: 4 single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600" aria-label="เมนูหลัก">
          <button
            type="button"
            onClick={() => handleNav('store')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'store'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent hover:text-zinc-900 hover:border-zinc-300'
            }`}
          >
            หน้าแรก
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', true)}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-zinc-900 hover:border-zinc-300 transition-colors cursor-pointer"
          >
            สินค้าทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'orders'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent hover:text-zinc-900 hover:border-zinc-300'
            }`}
          >
            ประวัติสั่งซื้อ
          </button>
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'admin'
                ? 'border-zinc-900 text-zinc-900'
                : 'border-transparent hover:text-zinc-900 hover:border-zinc-300'
            }`}
          >
            หลังร้าน
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
            aria-label={`เปิดตะกร้าสินค้า จำนวน ${cartCount} ชิ้น`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>ตะกร้า</span>
            <span className="font-mono tabular-nums text-zinc-200">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation dropdown */}
      {mobileMenuOpen && (
        <nav
          className="md:hidden border-t border-zinc-200 bg-white px-4 py-3 flex flex-col gap-1"
          aria-label="เมนูมือถือ"
        >
          <button
            type="button"
            onClick={() => handleNav('store')}
            className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium min-h-[44px] ${
              currentView === 'store' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600'
            }`}
          >
            หน้าแรก
          </button>
          <button
            type="button"
            onClick={() => handleNav('store', true)}
            className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-600 min-h-[44px]"
          >
            สินค้าทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => handleNav('orders')}
            className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium min-h-[44px] ${
              currentView === 'orders' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600'
            }`}
          >
            ประวัติสั่งซื้อ
          </button>
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium min-h-[44px] ${
              currentView === 'admin' ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600'
            }`}
          >
            หลังร้าน (แอดมิน)
          </button>
        </nav>
      )}
    </header>
  );
}
