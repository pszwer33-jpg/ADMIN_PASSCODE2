import { ArrowDownRight, CreditCard, RotateCcw, Search, ShoppingBag, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  FREE_SHIPPING_THRESHOLD,
  HERO_LOOKBOOK_IMAGE,
  formatTHB,
  type Product,
  type ProductCategory,
} from '../lib/catalog';
import { ProductVisual } from './ProductVisual';

interface StorefrontViewProps {
  products: Product[];
  loading: boolean;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'name';

export function StorefrontView({
  products,
  loading,
  onSelectProduct,
  onQuickAdd,
}: StorefrontViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ProductCategory | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [heroFailed, setHeroFailed] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchCat = activeCategory === 'all' || p.category === activeCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        CATEGORY_LABELS[p.category].toLowerCase().includes(q) ||
        p.colors.some((c) => c.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'th'));
    } else {
      sorted.sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return sorted;
  }, [products, searchQuery, activeCategory, sortBy]);

  const scrollToCatalog = () => {
    const el = document.getElementById('catalog-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div>
      {/* Section 1: Hero Split */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-8 pb-12 sm:pt-12 sm:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium text-zinc-500 mb-3 tracking-wide">
              ห้องเสื้อสูทและเบลเซอร์ · Bangkok Tailoring
            </p>
            <h1 className="text-[clamp(2rem,3.6vw,3.1rem)] font-semibold text-zinc-900 leading-[1.18] tracking-tight">
              สูทตัดเย็บประณีต ทรงคมชัดสำหรับทุกโอกาสสำคัญ
            </h1>
            <p className="mt-4 text-base text-zinc-600 leading-relaxed max-w-[44ch]">
              คัดสรรผ้าวูลและลินินคุณภาพสูง ทั้งชุดสูทครบเซ็ต เบลเซอร์ และทักซิโด จัดส่งฟรีพร้อมถุงคลุมสูทเมื่อสั่งซื้อครบ {formatTHB(FREE_SHIPPING_THRESHOLD)}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 transition-colors min-h-[44px] cursor-pointer"
              >
                <span>เลือกซื้อสินค้า</span>
                <ArrowDownRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-zinc-500">
                รองรับพร้อมเพย์ · โอนธนาคาร · บัตร · COD
              </span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="w-full h-full min-h-[260px] lg:min-h-[380px] aspect-[16/9] lg:aspect-auto rounded-xl overflow-hidden bg-zinc-200 border border-zinc-200">
              {!heroFailed ? (
                <img
                  src={HERO_LOOKBOOK_IMAGE}
                  alt="คอลเลกชันเสื้อสูทและทักซิโด SAMA Studio"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroFailed(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-zinc-100 text-zinc-500 font-display text-2xl">
                  SAMA Studio
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Catalog Search, Filter Toolbar & Uniform 3-Column Product Grid */}
      <section
        id="catalog-section"
        className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-12 border-t border-zinc-200"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-semibold text-zinc-900">สินค้าทั้งหมด</h2>
            <p className="text-sm text-zinc-500 mt-1 tabular-nums">
              พบสินค้า {filteredProducts.length} รายการ
              {activeCategory !== 'all' ? ` · หมวด ${CATEGORY_LABELS[activeCategory]}` : ''}
            </p>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อสินค้า สี หรือรหัส..."
                aria-label="ค้นหาสินค้า"
                className="w-full h-10 pl-10 pr-4 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-900 placeholder:text-zinc-400 focus:border-[#1E3A5F] focus:outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="เรียงลำดับสินค้า"
              className="h-10 px-3.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-700 focus:border-[#1E3A5F] focus:outline-none cursor-pointer"
            >
              <option value="featured">แนะนำสำหรับคุณ</option>
              <option value="price_asc">ราคา: ต่ำไปสูง</option>
              <option value="price_desc">ราคา: สูงไปต่ำ</option>
              <option value="name">เรียงตามชื่อ ก-ฮ</option>
            </select>
          </div>
        </div>

        {/* Interactive Category Filter Buttons */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8"
          role="tablist"
          aria-label="ตัวกรองหมวดหมู่สินค้า"
        >
          {CATEGORY_OPTIONS.map((cat) => {
            const active = activeCategory === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.value)}
                className={`px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[40px] ${
                  active
                    ? 'bg-zinc-900 text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-900'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="animate-pulse">
                <div className="aspect-[4/3] bg-zinc-200 rounded-xl" />
                <div className="mt-3 h-3 w-24 bg-zinc-200 rounded" />
                <div className="mt-2 h-5 w-3/4 bg-zinc-200 rounded" />
                <div className="mt-2 h-4 w-20 bg-zinc-200 rounded" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-20 text-center bg-white border border-zinc-200 rounded-xl">
            <p className="text-base font-medium text-zinc-900 mb-1">ไม่พบสินค้าที่ตรงกับคำค้นหา</p>
            <p className="text-sm text-zinc-500 mb-5">ลองเปลี่ยนคำค้นหรือล้างตัวกรองหมวดหมู่</p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-zinc-900 rounded-lg hover:bg-zinc-800 cursor-pointer"
            >
              แสดงสินค้าทั้งหมด
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10 sm:gap-x-8">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              return (
                <article
                  key={product.id}
                  className="group flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F4F4F5] border border-zinc-200/80">
                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="block w-full h-full cursor-pointer text-left"
                      aria-label={`ดูรายละเอียด ${product.name}`}
                    >
                      <ProductVisual
                        imageUrl={product.imageUrl}
                        alt={product.name}
                        sku={product.sku}
                        imgClassName="transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </button>

                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => onQuickAdd(product)}
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white/95 text-zinc-900 border border-zinc-200 shadow-sm hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer min-h-[36px]"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>{outOfStock ? 'หมด' : 'หยิบใส่ตะกร้า'}</span>
                    </button>
                  </div>

                  <div className="mt-3.5 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <span>{CATEGORY_LABELS[product.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className={outOfStock ? 'text-red-600' : product.stock <= 5 ? 'text-amber-700' : 'text-zinc-500'}>
                        {outOfStock ? 'สินค้าหมด' : `เหลือ ${product.stock} ชิ้น`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectProduct(product)}
                      className="mt-1 text-left text-base font-semibold text-zinc-900 hover:text-[#1E3A5F] transition-colors cursor-pointer line-clamp-1"
                    >
                      {product.name}
                    </button>

                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="text-[15px] font-medium tabular-nums text-zinc-900">
                        {formatTHB(product.price)}
                      </span>
                      {product.comparePrice && product.comparePrice > product.price && (
                        <span className="text-xs tabular-nums text-zinc-400 line-through">
                          {formatTHB(product.comparePrice)}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Compact Shipping & Payment Trust Strip */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 border-t border-zinc-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="flex items-start gap-3.5">
            <Truck className="w-5 h-5 text-zinc-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">จัดส่งพร้อมถุงคลุมสูท</h3>
              <p className="text-sm text-zinc-500 mt-1">
                ส่งฟรีเมื่อยอดสั่งซื้อครบ {formatTHB(FREE_SHIPPING_THRESHOLD)} แพ็กอย่างประณีตป้องกันรอยยับถึงมือภายใน 1–3 วัน
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <CreditCard className="w-5 h-5 text-zinc-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">ช่องทางชำระเงินครบครัน</h3>
              <p className="text-sm text-zinc-500 mt-1">
                รองรับสแกนจ่ายพร้อมเพย์ โอนบัญชีธนาคาร บัตรเครดิต (โหมดสาธิต) และเก็บเงินปลายทาง
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <RotateCcw className="w-5 h-5 text-zinc-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">เปลี่ยนไซส์และเก็บทรงฟรี</h3>
              <p className="text-sm text-zinc-500 mt-1">
                แจ้งเปลี่ยนขนาดหรือปรับปลายแขนและความยาวขากางเกงได้ฟรีภายใน 14 วันหลังได้รับสินค้า
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
