import { type User } from 'firebase/auth';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Copy,
  CreditCard,
  Landmark,
  QrCode,
  Truck,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  COD_FEE,
  FREE_SHIPPING_THRESHOLD,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  SCHEMA_LIMITS,
  STANDARD_SHIPPING_FEE,
  formatTHB,
  generateOrderNumber,
  type CartItem,
  type OrderRecord,
  type PaymentMethod,
} from '../lib/catalog';
import { OperationType, db, handleFirestoreError, signInWithGoogle } from '../lib/firebase';

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  user: User | null;
  onClose: () => void;
  onOrderCreated: (order: OrderRecord) => void;
  onViewOrders: () => void;
}

type Step = 'details' | 'payment' | 'success';

function PromptPayQRGraphic({ amount, orderRef }: { amount: number; orderRef: string }) {
  // Deterministic decorative QR matrix styled for demo PromptPay display
  const seed = orderRef.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), Math.round(amount));
  const cells: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const inFinder =
        (r < 5 && c < 5) ||
        (r < 5 && c > 9) ||
        (r > 9 && c < 5);
      if (inFinder) continue;
      if (((r * 17 + c * 31 + seed) % 7) < 3) {
        cells.push({ x: c, y: r });
      }
    }
  }

  return (
    <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col items-center text-center max-w-[260px] mx-auto">
      <div className="w-full py-1.5 bg-[#1E3A5F] text-white text-xs font-semibold rounded-md mb-3 tracking-wide">
        PromptPay QR (โหมดสาธิต)
      </div>
      <svg viewBox="0 0 150 150" className="w-40 h-40" aria-label="รหัส QR พร้อมเพย์สำหรับสาธิต">
        <rect width="150" height="150" fill="#FFFFFF" />
        {/* Corner finders */}
        {[
          [4, 4],
          [104, 4],
          [4, 104],
        ].map(([x, y], idx) => (
          <g key={idx}>
            <rect x={x} y={y} width="42" height="42" fill="#18181B" rx="3" />
            <rect x={x + 6} y={y + 6} width="30" height="30" fill="#FFFFFF" rx="1" />
            <rect x={x + 12} y={y + 12} width="18" height="18" fill="#1E3A5F" rx="1" />
          </g>
        ))}
        {cells.map((cell, idx) => (
          <rect
            key={idx}
            x={cell.x * 9 + 7}
            y={cell.y * 9 + 7}
            width="7"
            height="7"
            rx="1"
            fill="#18181B"
          />
        ))}
      </svg>
      <p className="mt-3 text-sm font-semibold text-zinc-900">บจก. ซามะ สตูดิโอ (บัญชีตัวอย่าง)</p>
      <p className="text-xs text-zinc-500 font-mono mt-0.5">0XX-XXX-XXXX</p>
      <p className="mt-2 text-lg font-semibold tabular-nums text-[#1E3A5F]">{formatTHB(amount)}</p>
    </div>
  );
}

export function CheckoutModal({
  open,
  items,
  user,
  onClose,
  onOrderCreated,
  onViewOrders,
}: CheckoutModalProps) {
  const [step, setStep] = useState<Step>('details');
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('promptpay');
  const [paymentRef, setPaymentRef] = useState('');
  const [cardHolderDemo, setCardHolderDemo] = useState('');
  const [copiedBank, setCopiedBank] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [draftOrderNumber] = useState(() => generateOrderNumber());

  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const baseShipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const codExtra = paymentMethod === 'cod' ? COD_FEE : 0;
  const shippingFee = baseShipping + codExtra;
  const total = subtotal + shippingFee;

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBank(label);
      window.setTimeout(() => setCopiedBank(null), 1500);
    } catch {
      setCopiedBank(null);
    }
  };

  const handleValidateDetails = () => {
    setError('');
    if (!customerName.trim() || customerName.trim().length > SCHEMA_LIMITS.NAME_MAX) {
      setError('กรุณากรอกชื่อ-นามสกุลผู้รับให้ถูกต้อง');
      return;
    }
    if (phone.trim().length < SCHEMA_LIMITS.PHONE_MIN || phone.trim().length > SCHEMA_LIMITS.PHONE_MAX) {
      setError('กรุณากรอกเบอร์โทรศัพท์ที่ติดต่อได้');
      return;
    }
    if (address.trim().length < SCHEMA_LIMITS.ADDRESS_MIN || address.trim().length > SCHEMA_LIMITS.ADDRESS_MAX) {
      setError('กรุณากรอกที่อยู่สำหรับจัดส่งให้ครบถ้วน');
      return;
    }
    if (!SCHEMA_LIMITS.POSTAL_PATTERN.test(postalCode.trim())) {
      setError('กรุณากรอกรหัสไปรษณีย์เป็นตัวเลข 5 หลัก');
      return;
    }
    setStep('payment');
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setError('');
    try {
      const signedInUser = await signInWithGoogle();
      if (!customerName.trim() && signedInUser.displayName) {
        setCustomerName(signedInUser.displayName);
      }
    } catch {
      setError('ไม่สามารถเชื่อมต่อบัญชี Google ได้ในขณะนี้ คุณยังสามารถสั่งซื้อแบบบุคคลทั่วไปได้');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSubmitOrder = async () => {
    if (items.length === 0) return;
    setError('');
    setSubmitting(true);

    const orderNumber = draftOrderNumber;
    const sanitizedItems = items.slice(0, SCHEMA_LIMITS.MAX_ORDER_ITEMS).map((item) => ({
      productId: item.productId,
      name: item.name.slice(0, SCHEMA_LIMITS.NAME_MAX),
      price: item.price,
      quantity: item.quantity,
      size: item.size.slice(0, 20),
      color: item.color.slice(0, 40),
      imageUrl: item.imageUrl.slice(0, SCHEMA_LIMITS.IMAGE_URL_MAX),
    }));

    const finalRef =
      paymentMethod === 'card_demo'
        ? (cardHolderDemo.trim() ? `DEMO-CARD:${cardHolderDemo.trim()}` : 'DEMO-CARD').slice(0, SCHEMA_LIMITS.PAYMENT_REF_MAX)
        : paymentRef.trim().slice(0, SCHEMA_LIMITS.PAYMENT_REF_MAX);

    const initialStatus = paymentMethod === 'cod' ? 'preparing' : 'pending_payment';

    try {
      if (user && user.emailVerified) {
        const orderPayload = {
          orderNumber,
          ownerId: user.uid,
          customerName: customerName.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
          phone: phone.trim().slice(0, SCHEMA_LIMITS.PHONE_MAX),
          address: address.trim().slice(0, SCHEMA_LIMITS.ADDRESS_MAX),
          postalCode: postalCode.trim(),
          note: note.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX),
          paymentMethod,
          paymentRef: finalRef,
          items: sanitizedItems,
          subtotal,
          shippingFee,
          total,
          status: initialStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        let docRefId = '';
        try {
          const ref = await addDoc(collection(db, 'orders'), orderPayload);
          docRefId = ref.id;
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, 'orders');
        }

        const nowIso = new Date().toISOString();
        const orderRecord: OrderRecord = {
          id: docRefId,
          orderNumber,
          ownerId: user.uid,
          customerName: orderPayload.customerName,
          phone: orderPayload.phone,
          address: orderPayload.address,
          postalCode: orderPayload.postalCode,
          note: orderPayload.note,
          paymentMethod,
          paymentRef: finalRef,
          items: sanitizedItems,
          subtotal,
          shippingFee,
          total,
          status: initialStatus,
          source: 'firestore',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCreatedOrder(orderRecord);
        onOrderCreated(orderRecord);
        setStep('success');
      } else {
        // Guest order via Express server bridge (also stored locally in receipt history)
        const resp = await fetch('/api/guest-orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderNumber,
            customerName: customerName.trim(),
            phone: phone.trim(),
            address: address.trim(),
            postalCode: postalCode.trim(),
            note: note.trim(),
            paymentMethod,
            paymentRef: finalRef,
            items: sanitizedItems,
            shippingFee,
          }),
        });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || 'ไม่สามารถบันทึกคำสั่งซื้อได้ กรุณาตรวจสอบข้อมูลอีกครั้ง');
        }
        const data = (await resp.json()) as { order: OrderRecord };
        setCreatedOrder(data.order);
        onOrderCreated(data.order);
        setStep('success');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.length > 180
            ? 'เกิดข้อผิดพลาดในการบันทึกคำสั่งซื้อ กรุณาลองใหม่อีกครั้ง'
            : err.message
          : 'เกิดข้อผิดพลาดในการบันทึกคำสั่งซื้อ',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setStep('details');
    setError('');
    setCreatedOrder(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="ชำระเงิน"
    >
      <div className="fixed inset-0 bg-zinc-900/50 backdrop-blur-[2px]" onClick={resetAndClose} />

      <div className="relative z-10 w-full max-w-3xl bg-white rounded-xl border border-zinc-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {step === 'payment' && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep('details');
                }}
                className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                aria-label="ย้อนกลับไปข้อมูลจัดส่ง"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2 className="text-lg font-semibold text-zinc-900">
                {step === 'details' && 'ข้อมูลผู้รับและที่อยู่จัดส่ง'}
                {step === 'payment' && 'เลือกช่องทางชำระเงิน'}
                {step === 'success' && 'ยืนยันคำสั่งซื้อสำเร็จ'}
              </h2>
              {step !== 'success' && (
                <p className="text-xs text-zinc-500">
                  ขั้นตอนที่ {step === 'details' ? '1' : '2'} จาก 2 <span aria-hidden="true">·</span> ยอดรวม {formatTHB(total)}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={resetAndClose}
            className="w-10 h-10 rounded-lg inline-flex items-center justify-center text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer"
            aria-label="ปิดหน้าชำระเงิน"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-5 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          )}

          {step === 'details' && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              <div className="md:col-span-3 space-y-4">
                {!user && (
                  <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-zinc-600">
                      เข้าสู่ระบบด้วย Google เพื่อซิงก์ประวัติคำสั่งซื้อข้ามอุปกรณ์
                    </p>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={signingIn}
                      className="px-3 py-1.5 text-xs font-medium text-zinc-900 bg-white border border-zinc-300 rounded-md hover:bg-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {signingIn ? 'กำลังเชื่อมต่อ...' : 'เข้าสู่ระบบ Google'}
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="checkout-name">
                    ชื่อ-นามสกุลผู้รับ *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    maxLength={SCHEMA_LIMITS.NAME_MAX}
                    placeholder="เช่น ธนภัทร วัฒนา"
                    className="w-full h-11 px-3.5 text-sm border border-zinc-300 rounded-lg bg-white text-zinc-900 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="checkout-phone">
                      เบอร์โทรศัพท์ *
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      maxLength={SCHEMA_LIMITS.PHONE_MAX}
                      placeholder="08X-XXX-XXXX"
                      className="w-full h-11 px-3.5 text-sm border border-zinc-300 rounded-lg bg-white text-zinc-900 focus:border-[#1E3A5F] focus:outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="checkout-postal">
                      รหัสไปรษณีย์ (5 หลัก) *
                    </label>
                    <input
                      id="checkout-postal"
                      type="text"
                      inputMode="numeric"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                      placeholder="10110"
                      className="w-full h-11 px-3.5 text-sm border border-zinc-300 rounded-lg bg-white text-zinc-900 focus:border-[#1E3A5F] focus:outline-none font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="checkout-address">
                    ที่อยู่จัดส่ง (บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด) *
                  </label>
                  <textarea
                    id="checkout-address"
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    maxLength={SCHEMA_LIMITS.ADDRESS_MAX}
                    placeholder="เลขที่ 88/12 ซอยสุขุมวิท 24 แขวงคลองตัน เขตคลองเตย กรุงเทพมหานคร"
                    className="w-full p-3.5 text-sm border border-zinc-300 rounded-lg bg-white text-zinc-900 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="checkout-note">
                    หมายเหตุถึงร้านค้า / ขนส่ง (ไม่บังคับ)
                  </label>
                  <input
                    id="checkout-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={SCHEMA_LIMITS.NOTE_MAX}
                    placeholder="เช่น โทรแจ้งก่อนส่ง"
                    className="w-full h-11 px-3.5 text-sm border border-zinc-300 rounded-lg bg-white text-zinc-900 focus:border-[#1E3A5F] focus:outline-none"
                  />
                </div>
              </div>

              {/* Order Summary Side */}
              <div className="md:col-span-2 bg-zinc-50 border border-zinc-200 rounded-xl p-5 flex flex-col justify-between h-fit">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 mb-3">สรุปรายการสั่งซื้อ</h3>
                  <ul className="divide-y divide-zinc-200 text-xs max-h-52 overflow-y-auto">
                    {items.map((item) => (
                      <li key={item.key} className="py-2.5 flex justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-800 truncate">{item.name}</p>
                          <p className="text-zinc-500">
                            {item.size} · {item.color} × {item.quantity}
                          </p>
                        </div>
                        <span className="tabular-nums font-medium text-zinc-900 shrink-0">
                          {formatTHB(item.price * item.quantity)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 mt-4 border-t border-zinc-200 space-y-1.5 text-sm">
                  <div className="flex justify-between text-zinc-600">
                    <span>ยอดรวมสินค้า</span>
                    <span className="tabular-nums">{formatTHB(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>ค่าจัดส่ง</span>
                    <span className="tabular-nums">{baseShipping === 0 ? 'ฟรี' : formatTHB(baseShipping)}</span>
                  </div>
                  <div className="pt-2 border-t border-zinc-200 flex justify-between font-semibold text-zinc-900">
                    <span>ยอดสุทธิ</span>
                    <span className="tabular-nums">{formatTHB(subtotal + baseShipping)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 'payment' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'promptpay' as PaymentMethod, title: 'พร้อมเพย์ (PromptPay QR)', desc: 'สแกนจ่ายผ่านแอปธนาคาร ไม่มีค่าธรรมเนียม', icon: QrCode },
                  { id: 'bank_transfer' as PaymentMethod, title: 'โอนผ่านบัญชีธนาคาร', desc: 'โอนเข้าบัญชีธนาคารกสิกรไทย / ไทยพาณิชย์', icon: Landmark },
                  { id: 'card_demo' as PaymentMethod, title: 'บัตรเครดิต / เดบิต', desc: 'โหมดสาธิต ไม่มีการตัดเงินหรือเก็บเลขบัตรจริง', icon: CreditCard },
                  { id: 'cod' as PaymentMethod, title: 'เก็บเงินปลายทาง (COD)', desc: `ชำระเมื่อได้รับสินค้า (+${formatTHB(COD_FEE)})`, icon: Truck },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                        active
                          ? 'border-[#1E3A5F] bg-slate-50 ring-1 ring-[#1E3A5F]'
                          : 'border-zinc-200 bg-white hover:border-zinc-300'
                      }`}
                    >
                      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${active ? 'text-[#1E3A5F]' : 'text-zinc-500'}`} />
                      <div>
                        <p className="text-sm font-semibold text-zinc-900">{opt.title}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Channel Instructions */}
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-5">
                {paymentMethod === 'promptpay' && (
                  <div className="space-y-4">
                    <PromptPayQRGraphic amount={total} orderRef={draftOrderNumber} />
                    <div className="max-w-sm mx-auto">
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="pp-ref">
                        เลขอ้างอิงสลิป / เวลาที่โอน (ไม่บังคับ)
                      </label>
                      <input
                        id="pp-ref"
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        maxLength={SCHEMA_LIMITS.PAYMENT_REF_MAX}
                        placeholder="เช่น โอนเวลา 14:30 น."
                        className="w-full h-10 px-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === 'bank_transfer' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        { bank: 'ธนาคารกสิกรไทย (KBank)', num: '099-1-23456-7', name: 'บจก. ซามะ สตูดิโอ' },
                        { bank: 'ธนาคารไทยพาณิชย์ (SCB)', num: '408-9-87654-3', name: 'บจก. ซามะ สตูดิโอ' },
                      ].map((acc) => (
                        <div key={acc.num} className="bg-white border border-zinc-200 rounded-lg p-4">
                          <p className="text-xs text-zinc-500">{acc.bank}</p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="font-mono text-base font-semibold text-zinc-900">{acc.num}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(acc.num, acc.bank)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1E3A5F] hover:underline cursor-pointer"
                            >
                              {copiedBank === acc.bank ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedBank === acc.bank ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                            </button>
                          </div>
                          <p className="text-xs text-zinc-600 mt-1">ชื่อบัญชี: {acc.name} (บัญชีตัวอย่าง)</p>
                        </div>
                      ))}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="bank-ref">
                        ระบุเลขอ้างอิงหรือ 4 ตัวท้ายบัญชีผู้โอน (ไม่บังคับ)
                      </label>
                      <input
                        id="bank-ref"
                        type="text"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        maxLength={SCHEMA_LIMITS.PAYMENT_REF_MAX}
                        placeholder="เช่น กสิกรไทย ลงท้าย 4321"
                        className="w-full h-10 px-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === 'card_demo' && (
                  <div className="space-y-3">
                    <p className="text-xs text-zinc-600">
                      ระบบสาธิตความปลอดภัย: ไม่มีการเรียกเก็บหรือจัดเก็บหมายเลขบัตรเครดิต/CVV จริง เพียงระบุชื่อผู้ถือบัตรเพื่อจำลองการสั่งซื้อ
                    </p>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5" htmlFor="card-name">
                        ชื่อผู้ถือบัตร (สำหรับจำลองใบเสร็จ)
                      </label>
                      <input
                        id="card-name"
                        type="text"
                        value={cardHolderDemo}
                        onChange={(e) => setCardHolderDemo(e.target.value)}
                        maxLength={60}
                        placeholder="THANAPHAT WATTANA"
                        className="w-full h-10 px-3 text-sm bg-white border border-zinc-300 rounded-lg focus:border-[#1E3A5F] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === 'cod' && (
                  <div className="space-y-2 text-sm text-zinc-700">
                    <p className="font-medium text-zinc-900">ชำระเงินสดหรือสแกนจ่ายกับพนักงานขนส่งเมื่อได้รับสินค้า</p>
                    <p className="text-xs text-zinc-500">
                      ค่าบริการเก็บเงินปลายทาง {formatTHB(COD_FEE)} รวมในยอดสุทธิแล้ว กรุณาตรวจสอบเบอร์โทรศัพท์ {phone} ให้ติดต่อได้สะดวก
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-200">
                <span className="text-sm text-zinc-600">ยอดที่ต้องชำระสุทธิ</span>
                <span className="text-xl font-semibold tabular-nums text-zinc-900">{formatTHB(total)}</span>
              </div>
            </div>
          )}

          {step === 'success' && createdOrder && (
            <div className="py-4 text-center max-w-lg mx-auto">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center mb-4">
                <Check className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-semibold text-zinc-900">รับคำสั่งซื้อของคุณเรียบร้อยแล้ว</h3>
              <p className="text-sm text-zinc-600 mt-1">
                เลขที่คำสั่งซื้อ <span className="font-mono font-semibold text-zinc-900">{createdOrder.orderNumber}</span>
              </p>

              <div className="mt-6 text-left bg-zinc-50 border border-zinc-200 rounded-xl p-5 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500">สถานะ</span>
                  <span className="font-medium text-[#1E3A5F]">{ORDER_STATUS_LABELS[createdOrder.status]}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500">ช่องทางชำระเงิน</span>
                  <span className="text-zinc-900">{PAYMENT_METHOD_LABELS[createdOrder.paymentMethod]}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500">ผู้รับ</span>
                  <span className="text-zinc-900 text-right">{createdOrder.customerName} ({createdOrder.phone})</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500">ที่อยู่จัดส่ง</span>
                  <span className="text-zinc-900 text-right max-w-[60%]">
                    {createdOrder.address} {createdOrder.postalCode}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-zinc-200 flex justify-between font-semibold text-zinc-900">
                  <span>ยอดรวมสุทธิ</span>
                  <span className="tabular-nums">{formatTHB(createdOrder.total)}</span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetAndClose();
                    onViewOrders();
                  }}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
                >
                  ดูประวัติคำสั่งซื้อ
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="px-5 py-2.5 text-sm font-medium text-zinc-700 bg-zinc-100 rounded-lg hover:bg-zinc-200 cursor-pointer"
                >
                  กลับหน้าร้าน
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        {step !== 'success' && (
          <div className="px-6 py-4 border-t border-zinc-200 bg-zinc-50/70 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={resetAndClose}
              className="px-4 py-2.5 text-sm font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-100 cursor-pointer"
            >
              ยกเลิก
            </button>
            {step === 'details' ? (
              <button
                type="button"
                onClick={handleValidateDetails}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
              >
                ไปขั้นตอนชำระเงิน
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmitOrder}
                disabled={submitting}
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1E3A5F] rounded-lg hover:bg-[#162C49] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'กำลังบันทึกคำสั่งซื้อ...' : 'ยืนยันการสั่งซื้อ'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
