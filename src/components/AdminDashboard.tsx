import { type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  BarChart3,
  Database,
  Lock,
  LogOut,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  INITIAL_PRODUCTS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  PAYMENT_METHOD_LABELS,
  SCHEMA_LIMITS,
  STUDIO_IMAGE_PRESETS,
  formatTHB,
  formatThaiDate,
  type OrderRecord,
  type OrderStatus,
  type PaymentMethod,
  type Product,
  type ProductCategory,
} from '../lib/catalog';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
  isBootstrappedAdmin,
  signInWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import { ProductVisual } from './ProductVisual';

interface AdminDashboardProps {
  user: User | null;
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  storeProducts: Product[];
  usingFallbackCatalog: boolean;
  onProductsChanged: () => void;
}

type AdminTab = 'overview' | 'products' | 'orders';

interface ProductFormState {
  id: string | null;
  name: string;
  category: ProductCategory;
  price: string;
  comparePrice: string;
  stock: string;
  sku: string;
  description: string;
  fabric: string;
  sizesText: string;
  colorsText: string;
  imageUrl: string;
  featured: boolean;
}

const EMPTY_FORM: ProductFormState = {
  id: null,
  name: '',
  category: 'blazers',
  price: '',
  comparePrice: '',
  stock: '10',
  sku: '',
  description: '',
  fabric: '',
  sizesText: 'S (36), M (38), L (40), XL (42)',
  colorsText: 'กรมท่าเข้ม, เทาชาร์โคล',
  imageUrl: STUDIO_IMAGE_PRESETS[0].url,
  featured: false,
};

function mapProductToForm(product: Product): ProductFormState {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    price: String(product.price),
    comparePrice: product.comparePrice ? String(product.comparePrice) : '',
    stock: String(product.stock),
    sku: product.sku,
    description: product.description,
    fabric: product.fabric,
    sizesText: product.sizes.join(', '),
    colorsText: product.colors.join(', '),
    imageUrl: product.imageUrl,
    featured: product.featured,
  };
}

export function AdminDashboard({
  user,
  adminToken,
  onSetAdminToken,
  storeProducts,
  usingFallbackCatalog,
  onProductsChanged,
}: AdminDashboardProps) {
  // Passcode gate states
  const [statusLoading, setStatusLoading] = useState(true);
  const [passcodeMode, setPasscodeMode] = useState<'env' | 'claimed' | 'unclaimed'>('env');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard workspace states
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState<ProductCategory | 'all'>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [formState, setFormState] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [notice, setNotice] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);

  const isFirebaseAdmin = isBootstrappedAdmin(user);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3200);
  };

  // Check server admin passcode status
  useEffect(() => {
    let active = true;
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: { mode?: 'env' | 'claimed' | 'unclaimed' }) => {
        if (!active) return;
        if (data.mode) setPasscodeMode(data.mode);
      })
      .catch(() => {
        if (active) setAuthError('ไม่สามารถตรวจสอบสถานะเซิร์ฟเวอร์ได้');
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load both server guest orders (Bearer) and Firestore orders (when Google Admin is signed in)
  const loadOrders = useCallback(async () => {
    if (!adminToken) return;
    setOrdersLoading(true);
    const merged: OrderRecord[] = [];
    try {
      const resp = await fetch('/api/admin/guest-orders', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (resp.status === 401) {
        onSetAdminToken(null);
        return;
      }
      if (resp.ok) {
        const data = (await resp.json()) as { orders: OrderRecord[] };
        merged.push(...(data.orders || []));
      }
    } catch {
      // Ignore transient network errors for guest mirror
    }

    if (isFirebaseAdmin) {
      try {
        const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(60));
        const snap = await getDocs(q);
        snap.forEach((d) => {
          const val = d.data();
          const createdMs = val.createdAt?.toDate ? val.createdAt.toDate().toISOString() : new Date().toISOString();
          const updatedMs = val.updatedAt?.toDate ? val.updatedAt.toDate().toISOString() : createdMs;
          merged.push({
            id: d.id,
            orderNumber: String(val.orderNumber || d.id),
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
            createdAt: createdMs,
            updatedAt: updatedMs,
          });
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    }

    merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    setOrders(merged);
    setOrdersLoading(false);
  }, [adminToken, isFirebaseAdmin, onSetAdminToken]);

  useEffect(() => {
    if (adminToken) {
      void loadOrders();
    }
  }, [adminToken, isFirebaseAdmin, loadOrders]);

  // Passcode form submit
  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcodeMode === 'unclaimed') {
      if (passwordInput.length < 4) {
        setAuthError('กรุณาตั้งรหัสผ่านอย่างน้อย 4 ตัวอักษร');
        return;
      }
      if (passwordInput !== confirmPassword) {
        setAuthError('รหัสผ่านยืนยันไม่ตรงกัน');
        return;
      }
      setAuthSubmitting(true);
      try {
        const resp = await fetch('/api/admin/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: passwordInput }),
        });
        const data = (await resp.json().catch(() => ({}))) as { token?: string; error?: string };
        if (!resp.ok || !data.token) {
          setAuthError(data.error || 'ตั้งรหัสผ่านไม่สำเร็จ');
          return;
        }
        setPasscodeMode('claimed');
        setPasswordInput('');
        setConfirmPassword('');
        onSetAdminToken(data.token);
      } catch {
        setAuthError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
      } finally {
        setAuthSubmitting(false);
      }
    } else {
      if (!passwordInput) {
        setAuthError('กรุณากรอกรหัสผ่านผู้ดูแล');
        return;
      }
      setAuthSubmitting(true);
      try {
        const resp = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: passwordInput }),
        });
        const data = (await resp.json().catch(() => ({}))) as { token?: string; error?: string };
        if (!resp.ok || !data.token) {
          setAuthError(data.error || 'รหัสผ่านไม่ถูกต้อง');
          return;
        }
        setPasswordInput('');
        onSetAdminToken(data.token);
      } catch {
        setAuthError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
      } finally {
        setAuthSubmitting(false);
      }
    }
  };

  const handleLock = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    onSetAdminToken(null);
    setOrders([]);
  };

  const handleGoogleAdminLogin = async () => {
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch {
      showNotice('ไม่สามารถเข้าสู่ระบบด้วย Google ได้ในขณะนี้');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSeedProducts = async () => {
    if (!isFirebaseAdmin) {
      showNotice('กรุณาเชื่อมต่อบัญชี Google ผู้ดูแลก่อนนำเข้าข้อมูล');
      return;
    }
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      for (const item of INITIAL_PRODUCTS) {
        const ref = doc(db, 'products', item.id);
        const payload: Record<string, unknown> = {
          name: item.name,
          category: item.category,
          price: item.price,
          stock: item.stock,
          sku: item.sku,
          description: item.description,
          fabric: item.fabric,
          sizes: item.sizes,
          colors: item.colors,
          imageUrl: item.imageUrl,
          featured: item.featured,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (typeof item.comparePrice === 'number') {
          payload.comparePrice = item.comparePrice;
        }
        batch.set(ref, payload);
      }
      await batch.commit();
      onProductsChanged();
      showNotice('นำเข้าสินค้าตัวอย่าง 8 รายการลงฐานข้อมูลเรียบร้อยแล้ว');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!isFirebaseAdmin) {
      setFormError('กรุณาเข้าสู่ระบบด้วยบัญชี Google ผู้ดูแลเพื่อบันทึกข้อมูลลงฐานข้อมูล');
      return;
    }

    const name = formState.name.trim();
    const sku = formState.sku.trim().toUpperCase();
    const price = Number(formState.price);
    const stock = Number(formState.stock);
    const compareRaw = formState.comparePrice.trim();
    const comparePrice = compareRaw ? Number(compareRaw) : undefined;
    const sizes = formState.sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, SCHEMA_LIMITS.MAX_ARRAY_SIZES);
    const colors = formState.colorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, SCHEMA_LIMITS.MAX_ARRAY_COLORS);

    if (!name || name.length > SCHEMA_LIMITS.NAME_MAX) {
      setFormError('กรุณากรอกชื่อสินค้า (ไม่เกิน 120 ตัวอักษร)');
      return;
    }
    if (
      sku.length < SCHEMA_LIMITS.SKU_MIN ||
      sku.length > SCHEMA_LIMITS.SKU_MAX ||
      !SCHEMA_LIMITS.SKU_PATTERN.test(sku)
    ) {
      setFormError('รหัส SKU ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง หรือขีดล่างเท่านั้น (2-40 ตัว)');
      return;
    }
    if (!Number.isFinite(price) || price < 0 || price > 1000000) {
      setFormError('กรุณากรอกราคาเป็นตัวเลขที่ถูกต้อง');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0 || stock > 100000) {
      setFormError('จำนวนสต็อกต้องเป็นเลขจำนวนเต็มตั้งแต่ 0 ขึ้นไป');
      return;
    }
    if (comparePrice !== undefined && (!Number.isFinite(comparePrice) || comparePrice < 0)) {
      setFormError('ราคาปกติก่อนลดไม่ถูกต้อง');
      return;
    }
    if (sizes.length === 0 || colors.length === 0) {
      setFormError('กรุณาระบุอย่างน้อย 1 ไซส์และ 1 สี');
      return;
    }

    const docId =
      formState.id ||
      `sama-${sku.toLowerCase().replace(/[^a-z0-9_-]/g, '')}-${Date.now().toString(36).slice(-4)}`;

    const baseData: Record<string, unknown> = {
      name,
      category: formState.category,
      price,
      stock,
      sku,
      description: formState.description.trim().slice(0, SCHEMA_LIMITS.DESCRIPTION_MAX),
      fabric: formState.fabric.trim().slice(0, SCHEMA_LIMITS.FABRIC_MAX),
      sizes,
      colors,
      imageUrl: formState.imageUrl.trim().slice(0, SCHEMA_LIMITS.IMAGE_URL_MAX),
      featured: formState.featured,
      updatedAt: serverTimestamp(),
    };
    if (comparePrice !== undefined) {
      baseData.comparePrice = comparePrice;
    }

    setSavingProduct(true);
    try {
      if (formState.id && !usingFallbackCatalog) {
        await updateDoc(doc(db, 'products', docId), baseData);
        showNotice(`บันทึกการแก้ไข "${name}" แล้ว`);
      } else {
        await setDoc(doc(db, 'products', docId), {
          ...baseData,
          createdAt: serverTimestamp(),
        });
        showNotice(`เพิ่มสินค้า "${name}" ลงร้านแล้ว`);
      }
      setEditorOpen(false);
      setFormState(EMPTY_FORM);
      onProductsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${docId}`);
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!isFirebaseAdmin) {
      showNotice('กรุณาเข้าสู่ระบบด้วยบัญชี Google ผู้ดูแลก่อนลบสินค้า');
      return;
    }
    try {
      await deleteDoc(doc(db, 'products', productId));
      setConfirmDeleteId(null);
      onProductsChanged();
      showNotice('ลบสินค้าออกจากคลังแล้ว');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleUpdateOrderStatus = async (order: OrderRecord, nextStatus: OrderStatus) => {
    try {
      if (order.source === 'guest_server') {
        const resp = await fetch(`/api/admin/guest-orders/${encodeURIComponent(order.id)}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ status: nextStatus }),
        });
        if (resp.status === 401) {
          onSetAdminToken(null);
          return;
        }
        if (!resp.ok) throw new Error('อัปเดตสถานะไม่สำเร็จ');
      } else if (order.source === 'firestore') {
        if (!isFirebaseAdmin) {
          showNotice('กรุณาเชื่อมต่อบัญชี Google ผู้ดูแลก่อนอัปเดตคำสั่งซื้อบนคลาวด์');
          return;
        }
        await updateDoc(doc(db, 'orders', order.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, status: nextStatus, updatedAt: new Date().toISOString() } : o,
        ),
      );
      if (selectedOrder?.id === order.id) {
        setSelectedOrder({ ...selectedOrder, status: nextStatus, updatedAt: new Date().toISOString() });
      }
      showNotice(`เปลี่ยนสถานะ ${order.orderNumber} เป็น "${ORDER_STATUS_LABELS[nextStatus]}"`);
    } catch (err) {
      if (order.source === 'firestore') {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      } else {
        showNotice('ไม่สามารถอัปเดตสถานะคำสั่งซื้อได้');
      }
    }
  };

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const revenue = validOrders.reduce((sum, o) => sum + o.total, 0);
    const pendingCount = orders.filter((o) => o.status === 'pending_payment').length;
    const lowStockProducts = storeProducts.filter((p) => p.stock <= 5);
    const paymentCounts: Record<PaymentMethod, number> = {
      promptpay: 0,
      bank_transfer: 0,
      card_demo: 0,
      cod: 0,
    };
    for (const o of validOrders) {
      paymentCounts[o.paymentMethod] = (paymentCounts[o.paymentMethod] || 0) + 1;
    }
    return { revenue, totalOrders: orders.length, pendingCount, lowStockProducts, paymentCounts, validOrdersCount: validOrders.length };
  }, [orders, storeProducts]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return storeProducts.filter((p) => {
      if (productCatFilter !== 'all' && p.category !== productCatFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [storeProducts, productSearch, productCatFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  // ---- Render Password Gate if Locked ----
  if (!adminToken) {
    return (
      <section className="max-w-md mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="bg-white border border-zinc-200 rounded-xl p-7 sm:p-8">
          <div className="w-11 h-11 rounded-lg bg-zinc-100 text-zinc-800 inline-flex items-center justify-center mb-5">
            <Lock className="w-5 h-5" />
          </div>

          <h1 className="text-xl font-semibold text-zinc-900">
            {passcodeMode === 'unclaimed'
              ? 'ตั้งรหัสผ่านระบบหลังร้านครั้งแรก'
              : 'เข้าสู่ระบบผู้ดูแลร้านค้า'}
          </h1>
          <p className="text-sm text-zinc-500 mt-1.5 leading-relaxed">
            {passcodeMode === 'unclaimed'
              ? 'ยังไม่ได้กำหนดรหัสผ่าน ADMIN_PASSCODE ในระบบ คุณสามารถตั้งรหัสผ่านสำหรับใช้งานในเซสชันนี้ได้ทันที และแนะนำให้ตั้งค่า Secret ก่อนเผยแพร่จริง'
              : 'กรุณากรอกรหัสผ่านผู้ดูแลระบบเพื่อเข้าถึงการจัดการสินค้าและคำสั่งซื้อ'}
          </p>

          {statusLoading ? (
            <div className="mt-6 h-11 bg-zinc-100 rounded-lg animate-pulse" />
          ) : (
            <form onSubmit={handlePasscodeSubmit} className="mt-6 space-y-4">
              {authError && (
                <div className="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {authError}
                </div>
              )}

              <div>
                <label htmlFor="admin-pass" className="block text-xs font-medium text-zinc-700 mb-1.5">
                  {passcodeMode === 'unclaimed' ? 'รหัสผ่านผู้ดูแลใหม่ (อย่างน้อย 4 ตัวอักษร)' : 'รหัสผ่านผู้ดูแล'}
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  autoComplete={passcodeMode === 'unclaimed' ? 'new-password' : 'current-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                />
              </div>

              {passcodeMode === 'unclaimed' && (
                <div>
                  <label htmlFor="admin-pass-confirm" className="block text-xs font-medium text-zinc-700 mb-1.5">
                    ยืนยันรหัสผ่านอีกครั้ง
                  </label>
                  <input
                    id="admin-pass-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 px-3.5 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full h-11 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {authSubmitting
                  ? 'กำลังตรวจสอบ...'
                  : passcodeMode === 'unclaimed'
                    ? 'บันทึกรหัสผ่านและเข้าสู่หลังร้าน'
                    : 'ปลดล็อกระบบหลังร้าน'}
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

  // ---- Unlocked Admin Dashboard Workspace ----
  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <aside className="lg:w-60 shrink-0">
          <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-1">
            <div className="px-3 pb-3 mb-2 border-b border-zinc-100">
              <p className="text-xs text-zinc-500">ระบบจัดการร้านค้า</p>
              <p className="text-sm font-semibold text-zinc-900 mt-0.5">SAMA Back Office</p>
            </div>

            {[
              { id: 'overview' as AdminTab, label: 'ภาพรวมร้าน', icon: BarChart3 },
              { id: 'products' as AdminTab, label: 'จัดการสินค้า', icon: Package },
              { id: 'orders' as AdminTab, label: 'คำสั่งซื้อ', icon: ShoppingCart },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer min-h-[40px] ${
                    active
                      ? 'bg-zinc-900 text-white'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'orders' && metrics.pendingCount > 0 && (
                    <span className={`ml-auto font-mono text-xs tabular-nums ${active ? 'text-zinc-200' : 'text-amber-700'}`}>
                      {metrics.pendingCount}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={handleLock}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer min-h-[40px]"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>ล็อกหลังร้าน</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Notice Banner */}
          {notice && (
            <div className="px-4 py-3 text-sm font-medium text-[#1E3A5F] bg-slate-50 border border-slate-300 rounded-lg">
              {notice}
            </div>
          )}

          {/* Google Admin Auth Synchronization Strip */}
          {!isFirebaseAdmin ? (
            <div className="p-4 bg-white border border-zinc-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-zinc-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-zinc-900">
                    เชื่อมต่อบัญชีผู้ดูแลฐานข้อมูล ({BOOTSTRAPPED_ADMIN_EMAIL})
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {user
                      ? `บัญชีปัจจุบัน (${user.email}) ไม่มีสิทธิ์แก้ไขฐานข้อมูล กรุณาสลับเป็นบัญชีผู้ดูแลเพื่อเพิ่ม/แก้ไขสินค้าและดูคำสั่งซื้อคลาวด์`
                      : 'กรุณาเข้าสู่ระบบ Google ผู้ดูแลเพื่อเปิดใช้งานการบันทึกสินค้าและดูคำสั่งซื้อที่ซิงก์บน Firestore'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleGoogleAdminLogin}
                disabled={googleBusy}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {googleBusy ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบ Google ผู้ดูแล'}
              </button>
            </div>
          ) : (
            <div className="px-4 py-2.5 bg-white border border-zinc-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600">
              <span>
                เชื่อมต่อฐานข้อมูลผู้ดูแลแล้ว: <span className="font-medium text-zinc-900">{user?.email}</span>
              </span>
              <button
                type="button"
                onClick={() => void signOutFirebase()}
                className="text-zinc-500 hover:text-zinc-900 hover:underline cursor-pointer"
              >
                ออกจากบัญชี Google
              </button>
            </div>
          )}

          {/* Tab 1: Overview */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold text-zinc-900">ภาพรวมร้านค้า</h1>
                <button
                  type="button"
                  onClick={() => void loadOrders()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  <span>รีเฟรชข้อมูล</span>
                </button>
              </div>

              {/* 4-column flat KPI strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'ยอดขายรวม (ไม่นับยกเลิก)', value: formatTHB(metrics.revenue) },
                  { label: 'คำสั่งซื้อทั้งหมด', value: `${metrics.totalOrders} รายการ` },
                  { label: 'รอตรวจสอบชำระเงิน', value: `${metrics.pendingCount} รายการ` },
                  { label: 'สินค้าในคลัง', value: `${storeProducts.length} แบบ` },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-zinc-200 rounded-xl p-5">
                    <p className="text-xs text-zinc-500">{kpi.label}</p>
                    <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-900">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Payment Channel Breakdown */}
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <h2 className="text-sm font-semibold text-zinc-900 mb-4">สัดส่วนช่องทางชำระเงิน</h2>
                  <div className="space-y-3.5">
                    {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => {
                      const count = metrics.paymentCounts[method];
                      const pct = metrics.validOrdersCount > 0 ? Math.round((count / metrics.validOrdersCount) * 100) : 0;
                      return (
                        <div key={method}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-zinc-700">{PAYMENT_METHOD_LABELS[method]}</span>
                            <span className="tabular-nums text-zinc-500">
                              {count} รายการ ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-zinc-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#1E3A5F] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Low Stock Products */}
                <div className="bg-white border border-zinc-200 rounded-xl p-5">
                  <h2 className="text-sm font-semibold text-zinc-900 mb-4">สินค้าใกล้หมดสต็อก (≤ 5 ชิ้น)</h2>
                  {metrics.lowStockProducts.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-6 text-center">สินค้าทุกรายการมีสต็อกเพียงพอ</p>
                  ) : (
                    <ul className="divide-y divide-zinc-100 text-sm">
                      {metrics.lowStockProducts.map((p) => (
                        <li key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-zinc-900 truncate">{p.name}</p>
                            <p className="text-xs font-mono text-zinc-500">{p.sku}</p>
                          </div>
                          <span className="text-xs font-semibold tabular-nums text-amber-700 shrink-0">
                            เหลือ {p.stock} ชิ้น
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Product Management */}
          {activeTab === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-900">จัดการสินค้า</h1>
                  <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                    {usingFallbackCatalog
                      ? 'กำลังแสดงชุดสินค้าตัวอย่าง (คลิกนำเข้าสินค้าตัวอย่างเพื่อบันทึกลงฐานข้อมูล)'
                      : `สินค้าทั้งหมดในฐานข้อมูล ${storeProducts.length} รายการ`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {usingFallbackCatalog && isFirebaseAdmin && (
                    <button
                      type="button"
                      disabled={seeding}
                      onClick={handleSeedProducts}
                      className="px-4 py-2 text-sm font-medium text-[#1E3A5F] bg-white border border-[#1E3A5F] rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      {seeding ? 'กำลังนำเข้า...' : 'นำเข้าสินค้าตัวอย่าง (8 รายการ)'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setFormState(EMPTY_FORM);
                      setFormError('');
                      setEditorOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>เพิ่มสินค้าใหม่</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="ค้นหาชื่อสินค้าหรือ SKU..."
                    className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <select
                  value={productCatFilter}
                  onChange={(e) => setProductCatFilter(e.target.value as ProductCategory | 'all')}
                  aria-label="กรองตามหมวดหมู่"
                  className="h-10 px-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none cursor-pointer"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[720px]">
                  <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-500">
                    <tr>
                      <th className="py-3 px-4">สินค้า</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">หมวดหมู่</th>
                      <th className="py-3 px-4 text-right">ราคา</th>
                      <th className="py-3 px-4 text-right">สต็อก</th>
                      <th className="py-3 px-4 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-zinc-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-md overflow-hidden border border-zinc-200 shrink-0">
                              <ProductVisual imageUrl={p.imageUrl} alt={p.name} />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-zinc-900 truncate max-w-[240px]">{p.name}</p>
                              <p className="text-xs text-zinc-500 truncate max-w-[240px]">
                                {p.sizes.join('/')} · {p.colors.length} สี
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-zinc-600">{p.sku}</td>
                        <td className="py-3 px-4 text-xs text-zinc-600">{CATEGORY_LABELS[p.category]}</td>
                        <td className="py-3 px-4 text-right tabular-nums font-medium text-zinc-900">
                          {formatTHB(p.price)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          <span className={p.stock <= 5 ? 'text-amber-700 font-semibold' : 'text-zinc-700'}>
                            {p.stock}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setFormState(mapProductToForm(p));
                                setFormError('');
                                setEditorOpen(true);
                              }}
                              className="p-2 text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg cursor-pointer"
                              aria-label={`แก้ไข ${p.name}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {confirmDeleteId === p.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteProduct(p.id)}
                                  className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                >
                                  ยืนยันลบ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-xs text-zinc-600 bg-zinc-100 rounded hover:bg-zinc-200 cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                disabled={usingFallbackCatalog}
                                className="p-2 text-zinc-500 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30 cursor-pointer"
                                aria-label={`ลบ ${p.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tab 3: Order Management */}
          {activeTab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-semibold text-zinc-900">จัดการคำสั่งซื้อ</h1>
                  <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                    พบทั้งหมด {filteredOrders.length} รายการ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadOrders()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ordersLoading ? 'animate-spin' : ''}`} />
                  <span>รีเฟรช</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="ค้นหาเลขที่ออเดอร์ ชื่อ หรือเบอร์โทร..."
                    className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatus | 'all')}
                  aria-label="กรองสถานะคำสั่งซื้อ"
                  className="h-10 px-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none cursor-pointer"
                >
                  <option value="all">ทุกสถานะ</option>
                  {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              {ordersLoading ? (
                <div className="h-40 bg-zinc-200 rounded-xl animate-pulse" />
              ) : filteredOrders.length === 0 ? (
                <div className="py-16 text-center bg-white border border-zinc-200 rounded-xl">
                  <p className="text-sm font-medium text-zinc-900">ยังไม่มีคำสั่งซื้อในเงื่อนไขนี้</p>
                  <p className="text-xs text-zinc-500 mt-1">
                    เมื่อลูกค้าสั่งซื้อสินค้า รายการจะแสดงที่นี่ทันที
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[780px]">
                    <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-500">
                      <tr>
                        <th className="py-3 px-4">เลขที่ออเดอร์</th>
                        <th className="py-3 px-4">ลูกค้า</th>
                        <th className="py-3 px-4">การชำระเงิน</th>
                        <th className="py-3 px-4 text-right">ยอดสุทธิ</th>
                        <th className="py-3 px-4">สถานะ</th>
                        <th className="py-3 px-4 text-right">รายละเอียด</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-zinc-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-mono text-xs font-semibold text-zinc-900">{order.orderNumber}</p>
                            <p className="text-[11px] text-zinc-500 tabular-nums">{formatThaiDate(order.createdAt)}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-zinc-900">{order.customerName}</p>
                            <p className="text-xs text-zinc-500 tabular-nums">{order.phone}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-zinc-600">
                            {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums font-semibold text-zinc-900">
                            {formatTHB(order.total)}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={order.status}
                              onChange={(e) => void handleUpdateOrderStatus(order, e.target.value as OrderStatus)}
                              aria-label={`เปลี่ยนสถานะ ${order.orderNumber}`}
                              className={`text-xs font-medium px-2.5 py-1.5 rounded border cursor-pointer ${ORDER_STATUS_STYLES[order.status]}`}
                            >
                              {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((st) => (
                                <option key={st} value={st} className="bg-white text-zinc-900">
                                  {ORDER_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                            >
                              ดูรายการ
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Product Editor Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="จัดการข้อมูลสินค้า"
        >
          <div className="fixed inset-0 bg-zinc-900/50 backdrop-blur-[2px]" onClick={() => setEditorOpen(false)} />
          <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl border border-zinc-200 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900">
                {formState.id ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex-1 overflow-y-auto p-6 space-y-4">
              {formError && (
                <div className="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-name">
                    ชื่อสินค้า *
                  </label>
                  <input
                    id="p-name"
                    type="text"
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    maxLength={SCHEMA_LIMITS.NAME_MAX}
                    className="w-full h-10 px-3 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-sku">
                    รหัสสินค้า (SKU) *
                  </label>
                  <input
                    id="p-sku"
                    type="text"
                    value={formState.sku}
                    onChange={(e) => setFormState({ ...formState, sku: e.target.value })}
                    placeholder="SM-SH-010"
                    className="w-full h-10 px-3 text-sm font-mono border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-cat">
                    หมวดหมู่ *
                  </label>
                  <select
                    id="p-cat"
                    value={formState.category}
                    onChange={(e) => setFormState({ ...formState, category: e.target.value as ProductCategory })}
                    className="w-full h-10 px-3 text-sm border border-zinc-300 rounded-lg bg-white focus:border-[#1E3A5F] focus:outline-none"
                  >
                    {(Object.keys(CATEGORY_LABELS) as ProductCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-price">
                    ราคาขาย (บาท) *
                  </label>
                  <input
                    id="p-price"
                    type="number"
                    min="0"
                    value={formState.price}
                    onChange={(e) => setFormState({ ...formState, price: e.target.value })}
                    className="w-full h-10 px-3 text-sm tabular-nums border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-compare">
                    ราคาปกติก่อนลด (ไม่บังคับ)
                  </label>
                  <input
                    id="p-compare"
                    type="number"
                    min="0"
                    value={formState.comparePrice}
                    onChange={(e) => setFormState({ ...formState, comparePrice: e.target.value })}
                    className="w-full h-10 px-3 text-sm tabular-nums border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-stock">
                    จำนวนสต็อก *
                  </label>
                  <input
                    id="p-stock"
                    type="number"
                    min="0"
                    step="1"
                    value={formState.stock}
                    onChange={(e) => setFormState({ ...formState, stock: e.target.value })}
                    className="w-full h-10 px-3 text-sm tabular-nums border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-img-preset">
                    เลือกรูปภาพสินค้า
                  </label>
                  <select
                    id="p-img-preset"
                    value={STUDIO_IMAGE_PRESETS.some((x) => x.url === formState.imageUrl) ? formState.imageUrl : ''}
                    onChange={(e) => {
                      if (e.target.value) setFormState({ ...formState, imageUrl: e.target.value });
                    }}
                    className="w-full h-10 px-3 text-sm border border-zinc-300 rounded-lg bg-white focus:border-[#1E3A5F] focus:outline-none"
                  >
                    <option value="">— เลือกจากคลังภาพร้าน —</option>
                    {STUDIO_IMAGE_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-sizes">
                    ไซส์ (คั่นด้วยลูกน้ำ) *
                  </label>
                  <input
                    id="p-sizes"
                    type="text"
                    value={formState.sizesText}
                    onChange={(e) => setFormState({ ...formState, sizesText: e.target.value })}
                    placeholder="S (36), M (38), L (40), XL (42)"
                    className="w-full h-10 px-3 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-colors">
                    สี (คั่นด้วยลูกน้ำ) *
                  </label>
                  <input
                    id="p-colors"
                    type="text"
                    value={formState.colorsText}
                    onChange={(e) => setFormState({ ...formState, colorsText: e.target.value })}
                    placeholder="ขาวงาช้าง, ดำชาร์โคล"
                    className="w-full h-10 px-3 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-fabric">
                    เนื้อผ้าและการดูแลรักษา
                  </label>
                  <input
                    id="p-fabric"
                    type="text"
                    value={formState.fabric}
                    onChange={(e) => setFormState({ ...formState, fabric: e.target.value })}
                    maxLength={SCHEMA_LIMITS.FABRIC_MAX}
                    className="w-full h-10 px-3 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-700 mb-1" htmlFor="p-desc">
                    รายละเอียดสินค้า
                  </label>
                  <textarea
                    id="p-desc"
                    rows={3}
                    value={formState.description}
                    onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                    maxLength={SCHEMA_LIMITS.DESCRIPTION_MAX}
                    className="w-full p-3 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formState.featured}
                    onChange={(e) => setFormState({ ...formState, featured: e.target.checked })}
                    className="w-4 h-4 rounded border-zinc-300"
                  />
                  <span>แนะนำสินค้านี้ไว้ด้านบนของหน้าร้าน</span>
                </label>
              </div>

              <div className="pt-4 border-t border-zinc-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingProduct ? 'กำลังบันทึก...' : 'บันทึกสินค้า'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`รายละเอียดคำสั่งซื้อ ${selectedOrder.orderNumber}`}
        >
          <div className="fixed inset-0 bg-zinc-900/50 backdrop-blur-[2px]" onClick={() => setSelectedOrder(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold font-mono text-zinc-900">{selectedOrder.orderNumber}</h2>
                <p className="text-xs text-zinc-500">{formatThaiDate(selectedOrder.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                aria-label="ปิด"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="space-y-1">
                <p className="font-medium text-zinc-900">{selectedOrder.customerName} · {selectedOrder.phone}</p>
                <p className="text-xs text-zinc-600">{selectedOrder.address} {selectedOrder.postalCode}</p>
                {selectedOrder.note && <p className="text-xs text-zinc-500">หมายเหตุ: {selectedOrder.note}</p>}
              </div>

              <div className="pt-3 border-t border-zinc-200">
                <p className="text-xs text-zinc-500 mb-2">
                  ช่องทางชำระเงิน: <span className="text-zinc-900 font-medium">{PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]}</span>
                  {selectedOrder.paymentRef ? ` · อ้างอิง: ${selectedOrder.paymentRef}` : ''}
                </p>
                <ul className="divide-y divide-zinc-100">
                  {selectedOrder.items.map((item, idx) => (
                    <li key={idx} className="py-2 flex justify-between gap-2">
                      <div>
                        <p className="font-medium text-zinc-900">{item.name}</p>
                        <p className="text-xs text-zinc-500">ไซส์ {item.size} · สี {item.color} × {item.quantity}</p>
                      </div>
                      <span className="tabular-nums font-medium">{formatTHB(item.price * item.quantity)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-zinc-200 space-y-1">
                <div className="flex justify-between text-xs text-zinc-600">
                  <span>ยอดรวมสินค้า</span>
                  <span className="tabular-nums">{formatTHB(selectedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-zinc-600">
                  <span>ค่าจัดส่ง</span>
                  <span className="tabular-nums">{selectedOrder.shippingFee === 0 ? 'ฟรี' : formatTHB(selectedOrder.shippingFee)}</span>
                </div>
                <div className="flex justify-between text-base font-semibold text-zinc-900 pt-1">
                  <span>ยอดสุทธิ</span>
                  <span className="tabular-nums">{formatTHB(selectedOrder.total)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
