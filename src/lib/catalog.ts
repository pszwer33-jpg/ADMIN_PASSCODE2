export type ProductCategory = 'suits' | 'blazers' | 'tuxedos' | 'shirts_trousers' | 'accessories';

export type PaymentMethod = 'promptpay' | 'bank_transfer' | 'card_demo' | 'cod';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  comparePrice?: number;
  stock: number;
  sku: string;
  description: string;
  fabric: string;
  sizes: string[];
  colors: string[];
  imageUrl: string;
  featured: boolean;
  createdAt?: string | number;
  updatedAt?: string | number;
}

export interface CartItem {
  key: string; // `${productId}__${size}__${color}`
  productId: string;
  name: string;
  price: number;
  quantity: number;
  size: string;
  color: string;
  imageUrl: string;
  stock: number;
}

export interface OrderLineItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  size: string;
  color: string;
  imageUrl: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  ownerId?: string;
  customerName: string;
  phone: string;
  address: string;
  postalCode: string;
  note: string;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  items: OrderLineItem[];
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  source: 'firestore' | 'guest_server' | 'local';
  createdAt: string;
  updatedAt: string;
}

// Validation limits synced verbatim with firebase-blueprint.json
export const SCHEMA_LIMITS = {
  NAME_MAX: 120,
  SKU_MIN: 2,
  SKU_MAX: 40,
  SKU_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ORDER_NUMBER_PATTERN: /^SAMA-[0-9A-Z-]+$/,
  POSTAL_PATTERN: /^[0-9]{5}$/,
  DESCRIPTION_MAX: 1000,
  FABRIC_MAX: 200,
  IMAGE_URL_MAX: 300,
  PHONE_MIN: 6,
  PHONE_MAX: 30,
  ADDRESS_MIN: 5,
  ADDRESS_MAX: 500,
  NOTE_MAX: 300,
  PAYMENT_REF_MAX: 80,
  MAX_ARRAY_SIZES: 8,
  MAX_ARRAY_COLORS: 8,
  MAX_ORDER_ITEMS: 30,
} as const;

export const FREE_SHIPPING_THRESHOLD = 3500;
export const STANDARD_SHIPPING_FEE = 80;
export const COD_FEE = 50;

export const CATEGORY_OPTIONS: Array<{ value: ProductCategory | 'all'; label: string }> = [
  { value: 'all', label: 'ทั้งหมด' },
  { value: 'suits', label: 'ชุดสูทครบเซ็ต' },
  { value: 'blazers', label: 'เสื้อสูทและเบลเซอร์' },
  { value: 'tuxedos', label: 'ทักซิโดออกงาน' },
  { value: 'shirts_trousers', label: 'เชิ้ตและกางเกงสแล็ค' },
  { value: 'accessories', label: 'เนกไทและเข็มขัด' },
];

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  suits: 'ชุดสูทครบเซ็ต',
  blazers: 'เสื้อสูทและเบลเซอร์',
  tuxedos: 'ทักซิโดออกงาน',
  shirts_trousers: 'เชิ้ตและกางเกงสแล็ค',
  accessories: 'เนกไทและเข็มขัด',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  promptpay: 'พร้อมเพย์ (PromptPay QR)',
  bank_transfer: 'โอนผ่านบัญชีธนาคาร',
  card_demo: 'บัตรเครดิต / เดบิต',
  cod: 'เก็บเงินปลายทาง (COD)',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'รอตรวจสอบชำระเงิน',
  paid: 'ชำระเงินแล้ว',
  preparing: 'กำลังเตรียมจัดส่ง',
  shipped: 'จัดส่งแล้ว',
  delivered: 'ได้รับสินค้าแล้ว',
  cancelled: 'ยกเลิกคำสั่งซื้อ',
};

export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  pending_payment: 'text-amber-700 bg-amber-50 border-amber-200',
  paid: 'text-[#1E3A5F] bg-slate-100 border-slate-300',
  preparing: 'text-[#1E3A5F] bg-slate-100 border-slate-300',
  shipped: 'text-sky-800 bg-sky-50 border-sky-200',
  delivered: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  cancelled: 'text-zinc-600 bg-zinc-100 border-zinc-300',
};

export const HERO_LOOKBOOK_IMAGE = '/src/assets/images/hero_sama_suits_1798423541433.jpg';

export const STUDIO_IMAGE_PRESETS: Array<{ label: string; url: string }> = [
  { label: 'ชุดสูทวูลสีกรมท่า (2 ชิ้น)', url: '/src/assets/images/suit_navy_set_1798423542506.jpg' },
  { label: 'เบลเซอร์สีเทาชาร์โคล', url: '/src/assets/images/suit_charcoal_blazer_1798423543016.jpg' },
  { label: 'เบลเซอร์ลินินสีเบจหิน', url: '/src/assets/images/suit_beige_linen_blazer_1798423543756.jpg' },
  { label: 'ทักซิโดสีดำปกซาติน', url: '/src/assets/images/suit_black_tuxedo_1798423543090.jpg' },
  { label: 'เชิ้ตขาวและสแล็คชาร์โคล', url: '/src/assets/images/suit_dress_shirt_trousers_1798423543282.jpg' },
  { label: 'กางเกงสแล็คสีกรมท่า', url: '/src/assets/images/prod_wide_trousers_1798422892621.jpg' },
  { label: 'การ์ดเนกไทผ้าไหม (ภาพวาด)', url: 'preset:tie' },
  { label: 'การ์ดเข็มขัดหนังแท้ (ภาพวาด)', url: 'preset:belt' },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'sama-navy-suit-01',
    name: 'ชุดสูทวูลสีกรมท่า 2 ชิ้น ทรงสลิมเทเลอร์',
    category: 'suits',
    price: 8900,
    comparePrice: 10500,
    stock: 14,
    sku: 'SM-SU-001',
    description:
      'ชุดสูทครบเซ็ตเสื้อแจ็กเก็ตกระดุม 2 เม็ดพร้อมกางเกงสแล็คจับจีบเข้าชุด โครงสร้างไหล่แบบ Half-Canvas ใส่สบายระบายอากาศดี เหมาะสำหรับงานบริหาร ประชุมสำคัญ และงานแต่งงาน',
    fabric: 'ขนแกะ Super 120s Worsted Wool 100% ซับใน Bemberg Cupro',
    sizes: ['S (36)', 'M (38)', 'L (40)', 'XL (42)', '2XL (44)'],
    colors: ['กรมท่าเข้ม', 'เทาชาร์โคล', 'ดำสนิท'],
    imageUrl: '/src/assets/images/suit_navy_set_1798423542506.jpg',
    featured: true,
  },
  {
    id: 'sama-charcoal-blazer-02',
    name: 'เสื้อสูทเบลเซอร์สีเทาชาร์โคล ปกแหลมมาตรฐาน',
    category: 'blazers',
    price: 5490,
    stock: 20,
    sku: 'SM-BL-001',
    description:
      'เสื้อสูทเดี่ยวกระดุมแถวเดียวทรงคลาสสิก ตัดเย็บเข้ารูปเล็กน้อยช่วงเอว แต่งกระดุมเขาสัตว์แท้และช่องกระเป๋าหน้าพร้อมผ้าเช็ดหน้า แมตช์ง่ายกับเชิ้ตขาวหรือคอเต่า',
    fabric: 'วูลเบลนด์อิตาลี 250 GSM เนื้อแมตต์ยับยาก',
    sizes: ['S (36)', 'M (38)', 'L (40)', 'XL (42)'],
    colors: ['เทาชาร์โคล', 'เทาอ่อน', 'กรมท่า'],
    imageUrl: '/src/assets/images/suit_charcoal_blazer_1798423543016.jpg',
    featured: true,
  },
  {
    id: 'sama-linen-blazer-03',
    name: 'เบลเซอร์ลินินสีเบจหิน ทรงลำลองกึ่งทางการ',
    category: 'blazers',
    price: 4990,
    comparePrice: 5690,
    stock: 16,
    sku: 'SM-BL-002',
    description:
      'เสื้อสูทผ้าลินินน้ำหนักเบาโครงสร้าง Unstructured นุ่มสบายไม่ร้อน ซับในครึ่งตัวช่วยระบายอากาศสูงสุด เหมาะสำหรับงานแต่งกลางแจ้ง งานเลี้ยงริมทะเล หรือแต่ง Smart Casual',
    fabric: 'ลินินผสมคอตตอนอิตาลี 65/35 กระดุมเปลือกหอยแท้',
    sizes: ['S (36)', 'M (38)', 'L (40)', 'XL (42)'],
    colors: ['เบจหิน', 'ขาวงาช้าง', 'เขียวมะกอก'],
    imageUrl: '/src/assets/images/suit_beige_linen_blazer_1798423543756.jpg',
    featured: true,
  },
  {
    id: 'sama-black-tuxedo-04',
    name: 'ทักซิโดสีดำสนิท ปกซาตินทรงโค้ง (Shawl Lapel)',
    category: 'tuxedos',
    price: 11900,
    stock: 6,
    sku: 'SM-TX-001',
    description:
      'ทักซิโดสำหรับงานกาล่าและพิธีสมรส ปกโค้งหุ้มผ้าไหมซาตินเงาตัดกับตัวเสื้อวูลสีดำด้าน กระดุมหุ้มผ้าและกระเป๋าเจ็ตเรียบหรู มาพร้อมถุงคลุมสูทเกรดพรีเมียม',
    fabric: 'ขนแกะ Super 130s สีดำด้าน แต่งปกซาตินไหมแท้',
    sizes: ['S (36)', 'M (38)', 'L (40)', 'XL (42)'],
    colors: ['ดำปกซาตินดำ', 'กรมท่าเข้มปกซาตินดำ'],
    imageUrl: '/src/assets/images/suit_black_tuxedo_1798423543090.jpg',
    featured: true,
  },
  {
    id: 'sama-dress-shirt-05',
    name: 'เชิ้ตทางการคอตตอนอียิปต์ สีขาวสว่าง',
    category: 'shirts_trousers',
    price: 1890,
    stock: 35,
    sku: 'SM-ST-001',
    description:
      'เสื้อเชิ้ตปก Spread Collar ตั้งทรงสวยเมื่อใส่คู่เนกไท ตัดเย็บด้วยผ้าคอตตอนอียิปต์ 2-Ply เนื้อเนียนละเอียด รีดง่ายและไม่บางทะลุ',
    fabric: 'คอตตอนอียิปต์ 100% (100/2 Poplin)',
    sizes: ['14.5 (S)', '15 (M)', '15.5 (L)', '16 (XL)', '16.5 (2XL)'],
    colors: ['ขาวสว่าง', 'ฟ้าอ่อน'],
    imageUrl: '/src/assets/images/suit_dress_shirt_trousers_1798423543282.jpg',
    featured: true,
  },
  {
    id: 'sama-wool-trousers-06',
    name: 'กางเกงสแล็ควูลจับจีบคู่ สีกรมท่าเข้ม',
    category: 'shirts_trousers',
    price: 2890,
    stock: 19,
    sku: 'SM-ST-002',
    description:
      'กางเกงสูทขากระบอกทิ้งตัวสวย พร้อมแถบปรับเอวด้านข้างและกระเป๋าหลังติดกระดุม เก็บพับรีดคมกริบเข้าคู่กับเสื้อสูททุกเฉดสี',
    fabric: 'Worsted Wool Blend 240 GSM ยับยาก ทิ้งตัวดี',
    sizes: ['28', '30', '32', '34', '36'],
    colors: ['กรมท่าเข้ม', 'เทาชาร์โคล', 'ดำ'],
    imageUrl: '/src/assets/images/prod_wide_trousers_1798422892621.jpg',
    featured: false,
  },
  {
    id: 'sama-silk-tie-07',
    name: 'เนกไทผ้าไหมทอมือ พร้อมผ้าเช็ดหน้าเข้าชุด',
    category: 'accessories',
    price: 1290,
    stock: 28,
    sku: 'SM-AC-001',
    description:
      'เนกไทหน้ากว้าง 7.5 ซม. ทอจากไหมแท้เนื้อแน่นผูกเป็นปมสวยอยู่ทรง มาพร้อมผ้าเช็ดหน้ากระเป๋าเสื้อ (Pocket Square) เย็บขอบม้วนมือ',
    fabric: 'ผ้าไหมอิตาลี 100% (Seven-Fold Construction)',
    sizes: ['7.5 ซม.'],
    colors: ['กรมท่าลายเรียบ', 'เทาเงิน', 'ดำด้าน'],
    imageUrl: 'preset:tie',
    featured: false,
  },
  {
    id: 'sama-leather-belt-08',
    name: 'เข็มขัดหนังวัวแท้สีดำ สำหรับชุดสูท',
    category: 'accessories',
    price: 1490,
    stock: 4,
    sku: 'SM-AC-002',
    description:
      'เข็มขัดหน้ากว้าง 2.8 ซม. ผลิตจากหนังวัวแท้ฟูลเกรนขอบมนเรียบหรู หัวเข็มขัดสแตนเลสปัดด้านสลับได้ 2 ด้าน (ดำ/น้ำตาล) สินค้าล็อตนี้ใกล้หมด',
    fabric: 'หนังวัวแท้ Full-Grain อิตาลี หัวสแตนเลส 304',
    sizes: ['S (28-30)', 'M (31-33)', 'L (34-36)'],
    colors: ['ดำด้าน', 'น้ำตาลเอสเปรสโซ'],
    imageUrl: 'preset:belt',
    featured: false,
  },
];

export function formatTHB(value: number): string {
  return `฿${Math.round(value).toLocaleString('th-TH')}`;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^0-9A-Z]/g, 'X');
  return `SAMA-${y}${m}${d}-${rand}`;
}

export function sanitizeImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('preset:')) return url;
  if (url.startsWith('/')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return url;
    }
    return '';
  } catch {
    return '';
  }
}

export function formatThaiDate(isoOrMs: string | number | undefined): string {
  if (!isoOrMs) return '-';
  const date = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
