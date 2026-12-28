import { type User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { PackageSearch, Search } from 'lucide-react';
import { useState } from 'react';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  PAYMENT_METHOD_LABELS,
  formatTHB,
  formatThaiDate,
  type OrderRecord,
} from '../lib/catalog';
import { OperationType, db, handleFirestoreError, signInWithGoogle } from '../lib/firebase';

interface OrderHistoryViewProps {
  user: User | null;
  cloudOrders: OrderRecord[];
  localOrders: OrderRecord[];
  loadingCloud: boolean;
  onRefreshCloud: () => void;
  onUpdateLocalOrder: (order: OrderRecord) => void;
}

export function OrderHistoryView({
  user,
  cloudOrders,
  localOrders,
  loadingCloud,
  onRefreshCloud,
  onUpdateLocalOrder,
}: OrderHistoryViewProps) {
  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookedUpOrder, setLookedUpOrder] = useState<OrderRecord | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const combinedOrders = [...cloudOrders];
  const seenNumbers = new Set(cloudOrders.map((o) => o.orderNumber));
  for (const lo of localOrders) {
    if (!seenNumbers.has(lo.orderNumber)) {
      combinedOrders.push(lo);
      seenNumbers.add(lo.orderNumber);
    }
  }
  combinedOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookedUpOrder(null);
    if (!lookupCode.trim() || lookupPhone.replace(/\D/g, '').length < 6) {
      setLookupError('กรุณากรอกเลขที่คำสั่งซื้อและเบอร์โทรศัพท์ผู้รับให้ครบถ้วน');
      return;
    }
    setLookupLoading(true);
    try {
      const resp = await fetch(
        `/api/guest-orders/lookup?orderNumber=${encodeURIComponent(lookupCode.trim())}&phone=${encodeURIComponent(lookupPhone.trim())}`,
      );
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        setLookupError(err.error || 'ไม่พบคำสั่งซื้อที่ตรงกับข้อมูลที่ระบุ');
        return;
      }
      const data = (await resp.json()) as { order: OrderRecord };
      setLookedUpOrder(data.order);
      onUpdateLocalOrder(data.order);
    } catch {
      setLookupError('ไม่สามารถค้นหาคำสั่งซื้อได้ในขณะนี้');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCancelOrder = async (order: OrderRecord) => {
    if (order.source !== 'firestore' || order.status !== 'pending_payment') return;
    setCancellingId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      onRefreshCloud();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setCancellingId(null);
    }
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <section className="max-w-[1000px] mx-auto px-4 sm:px-6 py-10 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-zinc-900">ประวัติคำสั่งซื้อ</h1>
          <p className="text-sm text-zinc-500 mt-1">
            ตรวจสอบสถานะการจัดส่งและรายการสินค้าที่คุณสั่งซื้อ
          </p>
        </div>

        {!user ? (
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-2.5 text-sm font-medium text-zinc-900 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบ Google เพื่อซิงก์ประวัติ'}
          </button>
        ) : (
          <p className="text-xs text-zinc-600">
            เชื่อมต่อบัญชี: <span className="font-medium text-zinc-900">{user.email}</span>
          </p>
        )}
      </div>

      {/* Guest Order Lookup Form */}
      <form
        onSubmit={handleLookup}
        className="mb-8 p-5 bg-white border border-zinc-200 rounded-xl flex flex-col md:flex-row items-stretch md:items-end gap-3"
      >
        <div className="flex-1">
          <label htmlFor="lookup-code" className="block text-xs font-medium text-zinc-700 mb-1.5">
            ค้นหาด้วยเลขที่คำสั่งซื้อ
          </label>
          <input
            id="lookup-code"
            type="text"
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder="เช่น SAMA-261227-AB12"
            className="w-full h-10 px-3.5 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none font-mono"
          />
        </div>
        <div className="flex-1">
          <label htmlFor="lookup-phone" className="block text-xs font-medium text-zinc-700 mb-1.5">
            เบอร์โทรศัพท์ผู้รับ
          </label>
          <input
            id="lookup-phone"
            type="tel"
            value={lookupPhone}
            onChange={(e) => setLookupPhone(e.target.value)}
            placeholder="08X-XXX-XXXX"
            className="w-full h-10 px-3.5 text-sm border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={lookupLoading}
          className="h-10 px-5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>{lookupLoading ? 'กำลังค้นหา...' : 'ติดตามคำสั่งซื้อ'}</span>
        </button>
      </form>

      {lookupError && (
        <div className="mb-6 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {lookupError}
        </div>
      )}

      {lookedUpOrder && (
        <div className="mb-6 px-4 py-3 text-sm text-[#1E3A5F] bg-slate-50 border border-slate-200 rounded-lg">
          พบคำสั่งซื้อ <span className="font-mono font-semibold">{lookedUpOrder.orderNumber}</span> สถานะล่าสุด:{' '}
          <span className="font-semibold">{ORDER_STATUS_LABELS[lookedUpOrder.status]}</span>
        </div>
      )}

      {/* Order List */}
      {loadingCloud && combinedOrders.length === 0 ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 bg-zinc-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : combinedOrders.length === 0 ? (
        <div className="py-16 text-center bg-white border border-zinc-200 rounded-xl">
          <PackageSearch className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
          <p className="text-base font-medium text-zinc-900 mb-1">ยังไม่มีประวัติคำสั่งซื้อ</p>
          <p className="text-sm text-zinc-500">
            คำสั่งซื้อที่คุณทำรายการจะแสดงที่นี่โดยอัตโนมัติ
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {combinedOrders.map((order) => (
            <article key={order.id} className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 bg-zinc-50/70 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-mono font-semibold text-zinc-900">{order.orderNumber}</span>
                  <span className="text-zinc-300" aria-hidden="true">|</span>
                  <span className="text-xs text-zinc-500 tabular-nums">{formatThaiDate(order.createdAt)}</span>
                  <span className="text-zinc-300" aria-hidden="true">|</span>
                  <span className="text-xs text-zinc-600">{PAYMENT_METHOD_LABELS[order.paymentMethod]}</span>
                </div>

                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded border ${ORDER_STATUS_STYLES[order.status]}`}
                >
                  {ORDER_STATUS_LABELS[order.status]}
                </span>
              </div>

              <div className="p-5">
                <ul className="divide-y divide-zinc-100 text-sm">
                  {order.items.map((item, idx) => (
                    <li key={`${order.id}-${idx}`} className="py-2 flex justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-zinc-900 font-medium">{item.name}</p>
                        <p className="text-xs text-zinc-500">
                          ไซส์ {item.size} · สี {item.color} · จำนวน {item.quantity}
                        </p>
                      </div>
                      <span className="tabular-nums font-medium text-zinc-900 shrink-0">
                        {formatTHB(item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 pt-4 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="text-xs text-zinc-500 space-y-0.5">
                    <p>
                      ผู้รับ: <span className="text-zinc-800">{order.customerName}</span> · {order.phone}
                    </p>
                    <p>
                      ที่อยู่: {order.address} {order.postalCode}
                    </p>
                    {order.paymentRef && <p>อ้างอิงการชำระ: {order.paymentRef}</p>}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {order.source === 'firestore' && order.status === 'pending_payment' && (
                      <button
                        type="button"
                        disabled={cancellingId === order.id}
                        onClick={() => handleCancelOrder(order)}
                        className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                      >
                        {cancellingId === order.id ? 'กำลังยกเลิก...' : 'ยกเลิกคำสั่งซื้อ'}
                      </button>
                    )}
                    <div className="text-right">
                      <p className="text-xs text-zinc-500">ยอดสุทธิ</p>
                      <p className="text-lg font-semibold tabular-nums text-zinc-900">
                        {formatTHB(order.total)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
