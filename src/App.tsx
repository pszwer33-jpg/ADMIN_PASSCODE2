import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type AppView } from './components/Header';
import { OrderHistoryView } from './components/OrderHistoryView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { StorefrontView } from './components/StorefrontView';
import {
  INITIAL_PRODUCTS,
  type CartItem,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type ProductCategory,
} from './lib/catalog';
import { OperationType, auth, db, handleFirestoreError, testConnection } from './lib/firebase';

const CART_STORAGE_KEY = 'sama_studio_cart_v1';
const LOCAL_ORDERS_STORAGE_KEY = 'sama_studio_guest_orders_v1';

function readStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

function readStoredOrders(): OrderRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OrderRecord[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('store');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Admin session Bearer token lives strictly in JS/React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [usingFallbackCatalog, setUsingFallbackCatalog] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);

  const [cart, setCart] = useState<CartItem[]>(() => readStoredCart());
  const [localOrders, setLocalOrders] = useState<OrderRecord[]>(() => readStoredOrders());
  const [cloudOrders, setCloudOrders] = useState<OrderRecord[]>([]);
  const [cloudOrdersLoading, setCloudOrdersLoading] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

  // Persist cart and local guest receipts to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCAL_ORDERS_STORAGE_KEY, JSON.stringify(localOrders.slice(0, 50)));
    } catch {
      // Ignore storage quota errors
    }
  }, [localOrders]);

  // Boot Firebase auth observer & connectivity test
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load storefront products (one-time bounded getDocs with graceful bundled catalog fallback)
  const fetchProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const q = query(collection(db, 'products'), limit(60));
      const snap = await getDocs(q);
      if (snap.empty) {
        setProducts(INITIAL_PRODUCTS);
        setUsingFallbackCatalog(true);
      } else {
        const list: Product[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          list.push({
            id: docSnap.id,
            name: String(data.name || ''),
            category: (data.category || 'blazers') as ProductCategory,
            price: Number(data.price || 0),
            comparePrice: typeof data.comparePrice === 'number' ? data.comparePrice : undefined,
            stock: Number(data.stock ?? 0),
            sku: String(data.sku || ''),
            description: String(data.description || ''),
            fabric: String(data.fabric || ''),
            sizes: Array.isArray(data.sizes) ? data.sizes.map(String) : ['One Size'],
            colors: Array.isArray(data.colors) ? data.colors.map(String) : ['ดำ'],
            imageUrl: String(data.imageUrl || ''),
            featured: Boolean(data.featured),
          });
        });
        setProducts(list);
        setUsingFallbackCatalog(false);
      }
    } catch {
      // Keep bundled catalog visible if Firestore read encounters offline/quota errors
      setProducts(INITIAL_PRODUCTS);
      setUsingFallbackCatalog(true);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  // Load signed-in user's own orders from Firestore
  const fetchUserOrders = useCallback(async () => {
    if (!authReady || !user || !user.emailVerified) {
      setCloudOrders([]);
      return;
    }
    setCloudOrdersLoading(true);
    try {
      const q = query(
        collection(db, 'orders'),
        where('ownerId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(50),
      );
      const snap = await getDocs(q);
      const list: OrderRecord[] = [];
      snap.forEach((docSnap) => {
        const val = docSnap.data();
        const createdIso = val.createdAt?.toDate ? val.createdAt.toDate().toISOString() : new Date().toISOString();
        const updatedIso = val.updatedAt?.toDate ? val.updatedAt.toDate().toISOString() : createdIso;
        list.push({
          id: docSnap.id,
          orderNumber: String(val.orderNumber || docSnap.id),
          ownerId: String(val.ownerId || ''),
          customerName: String(val.customerName || ''),
          phone: String(val.phone || ''),
          address: String(val.address || ''),
          postalCode: String(val.postalCode || ''),
          note: String(val.note || ''),
          paymentMethod: (val.paymentMethod || 'promptpay') as PaymentMethod,
          paymentRef: String(val.paymentRef || ''),
          items: Array.isArray(val.items) ? val.items : [],
          subtotal: Number(val.subtotal || 0),
          shippingFee: Number(val.shippingFee || 0),
          total: Number(val.total || 0),
          status: (val.status || 'pending_payment') as OrderStatus,
          source: 'firestore',
          createdAt: createdIso,
          updatedAt: updatedIso,
        });
      });
      setCloudOrders(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'orders');
    } finally {
      setCloudOrdersLoading(false);
    }
  }, [authReady, user]);

  useEffect(() => {
    if (currentView === 'orders' && authReady && user?.emailVerified) {
      void fetchUserOrders();
    }
  }, [currentView, authReady, user, fetchUserOrders]);

  const handleNavigate = (view: AppView, scrollToCatalog = false) => {
    setCurrentView(view);
    if (view === 'store' && scrollToCatalog) {
      window.setTimeout(() => {
        const el = document.getElementById('catalog-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product: Product, size: string, color: string, quantity: number) => {
    const key = `${product.id}__${size}__${color}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        const nextQty = Math.min(Math.max(1, product.stock), existing.quantity + quantity);
        return prev.map((item) => (item.key === key ? { ...item, quantity: nextQty } : item));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity: Math.min(Math.max(1, product.stock), quantity),
          size,
          color,
          imageUrl: product.imageUrl,
          stock: product.stock,
        },
      ];
    });
    showToast(`เพิ่ม "${product.name}" ลงตะกร้าแล้ว`);
  };

  const handleQuickAdd = (product: Product) => {
    handleAddToCart(product, product.sizes[0] ?? 'One Size', product.colors[0] ?? '-', 1);
  };

  const handleUpdateQuantity = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.key !== key) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          return { ...item, quantity: Math.min(Math.max(1, item.stock), next) };
        })
        .filter((item): item is CartItem => item !== null),
    );
  };

  const handleRemoveCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleOrderCreated = (order: OrderRecord) => {
    setCart([]);
    if (order.source === 'firestore') {
      setCloudOrders((prev) => [order, ...prev]);
    } else {
      setLocalOrders((prev) => [order, ...prev.filter((o) => o.orderNumber !== order.orderNumber)]);
    }
  };

  const handleUpdateLocalOrder = (order: OrderRecord) => {
    setLocalOrders((prev) => {
      const exists = prev.some((o) => o.orderNumber === order.orderNumber);
      if (exists) {
        return prev.map((o) => (o.orderNumber === order.orderNumber ? order : o));
      }
      return [order, ...prev];
    });
  };

  const totalCartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-zinc-900">
        <Header
          currentView={currentView}
          cartCount={totalCartCount}
          onNavigate={handleNavigate}
          onOpenCart={() => setCartOpen(true)}
        />

        <main className="flex-1">
          {currentView === 'store' && (
            <StorefrontView
              products={products}
              loading={productsLoading}
              onSelectProduct={(p) => setSelectedProduct(p)}
              onQuickAdd={handleQuickAdd}
            />
          )}

          {currentView === 'orders' && (
            <OrderHistoryView
              user={user}
              cloudOrders={cloudOrders}
              localOrders={localOrders}
              loadingCloud={cloudOrdersLoading}
              onRefreshCloud={() => void fetchUserOrders()}
              onUpdateLocalOrder={handleUpdateLocalOrder}
            />
          )}

          {currentView === 'admin' && (
            <AdminDashboard
              user={user}
              adminToken={adminToken}
              onSetAdminToken={setAdminToken}
              storeProducts={products}
              usingFallbackCatalog={usingFallbackCatalog}
              onProductsChanged={() => void fetchProducts()}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-zinc-200 bg-white mt-12">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-display text-sm font-semibold text-zinc-900">SAMA</span>
              <span aria-hidden="true">·</span>
              <span>ห้องเสื้อสูทและเบลเซอร์ กรุงเทพมหานคร</span>
              <span aria-hidden="true">·</span>
              <span>© {new Date().getFullYear()} SAMA Studio</span>
            </div>

            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => handleNavigate('store', true)}
                className="hover:text-zinc-900 transition-colors cursor-pointer"
              >
                สินค้าทั้งหมด
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('orders')}
                className="hover:text-zinc-900 transition-colors cursor-pointer"
              >
                ติดตามคำสั่งซื้อ
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="hover:text-zinc-900 transition-colors cursor-pointer"
              >
                สำหรับผู้ดูแลร้าน
              </button>
            </div>
          </div>
        </footer>

        {/* Drawers & Modals */}
        <CartDrawer
          open={cartOpen}
          items={cart}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={handleUpdateQuantity}
          onRemove={handleRemoveCartItem}
          onCheckout={() => {
            setCartOpen(false);
            setCheckoutOpen(true);
          }}
        />

        <ProductDetailModal
          key={selectedProduct?.id ?? 'none'}
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={handleAddToCart}
        />

        <CheckoutModal
          key={checkoutOpen ? 'checkout-open' : 'checkout-closed'}
          open={checkoutOpen}
          items={cart}
          user={user}
          onClose={() => setCheckoutOpen(false)}
          onOrderCreated={handleOrderCreated}
          onViewOrders={() => handleNavigate('orders')}
        />

        {/* Subtle bottom-center toast feedback */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-zinc-900 text-white text-sm font-medium rounded-lg shadow-lg whitespace-nowrap max-w-[90vw] truncate"
          >
            {toast}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
