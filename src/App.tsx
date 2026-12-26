/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import EntranceScreen from './components/EntranceScreen';
import ShopLayout from './components/ShopLayout';
import CustomCursor from './components/CustomCursor';
import SharedBackground from './components/SharedBackground';
import AdminPanel from './components/AdminPanel';
import { supabase } from './lib/supabase';
import { products as initialProducts } from './data';
import { Product, Coupon, AnnouncementBar } from './types';

const ANNOUNCEMENT_STORAGE_KEY = 'loom_announcement_v1';

export const DEFAULT_ANNOUNCEMENT: AnnouncementBar = {
  text: 'NEW WEBSITE. NEW PRIVILEGE. ENJOY A FLAT 7% OFF ALL ONLINE ORDERS THROUGHOUT JULY.',
  icon: '✨',
  enabled: true,
};

const saveAnnouncementLocal = (data: AnnouncementBar) => {
  try {
    localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to save announcement to localStorage:', e);
  }
};

const normalizeAnnouncement = (raw: any): AnnouncementBar => ({
  text: typeof raw?.text === 'string' ? raw.text : DEFAULT_ANNOUNCEMENT.text,
  icon: typeof raw?.icon === 'string' ? raw.icon : DEFAULT_ANNOUNCEMENT.icon,
  enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : true,
});

const COUPONS_STORAGE_KEY = 'loom_coupons_v1';

const saveCouponsLocal = (data: Coupon[]) => {
  try {
    localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to save coupons to localStorage:', e);
  }
};

const normalizeCoupon = (raw: any): Coupon => ({
  id: raw.id || `cpn-${Date.now()}`,
  code: String(raw.code || '').trim().toUpperCase(),
  discountType: raw.discountType || raw.discount_type || 'percentage',
  discountValue: Number(raw.discountValue ?? raw.discount_value ?? 0),
  applicableProductIds: Array.isArray(raw.applicableProductIds)
    ? raw.applicableProductIds
    : Array.isArray(raw.applicable_product_ids)
    ? raw.applicable_product_ids
    : [],
  minOrderAmount: raw.minOrderAmount !== undefined ? Number(raw.minOrderAmount) : raw.min_order_amount !== undefined ? Number(raw.min_order_amount) : undefined,
  maxUses: raw.maxUses !== undefined ? Number(raw.maxUses) : raw.max_uses !== undefined ? Number(raw.max_uses) : undefined,
  usedCount: Number(raw.usedCount ?? raw.used_count ?? 0),
  isActive: raw.isActive !== undefined ? Boolean(raw.isActive) : raw.is_active !== undefined ? Boolean(raw.is_active) : true,
  expiresAt: raw.expiresAt || raw.expires_at || undefined,
  description: raw.description || '',
  createdAt: raw.createdAt || raw.created_at || new Date().toISOString()
});

const CACHE_KEY = 'aether_products_cache_v4';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes cache TTL

const updateCache = (data: Product[]) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      timestamp: Date.now(),
      data
    }));
  } catch (e) {
    console.warn('Failed to update products cache in localStorage:', e);
  }
};

export default function App() {
  const [view, setView] = useState<'entrance' | 'shop' | 'admin'>('entrance');
  const [showEnterImageModal, setShowEnterImageModal] = useState<boolean>(false);
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const { timestamp, data } = JSON.parse(cached);
        if (Date.now() - timestamp < CACHE_TTL && Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    } catch (e) {
      // fallback
    }
    return initialProducts;
  });

  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    try {
      const saved = localStorage.getItem(COUPONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map(normalizeCoupon);
        }
      }
    } catch (e) {
      // fallback
    }
    return [];
  });

  const [announcement, setAnnouncement] = useState<AnnouncementBar>(() => {
    try {
      const saved = localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
      if (saved) {
        return normalizeAnnouncement(JSON.parse(saved));
      }
    } catch (e) {
      // fallback
    }
    return DEFAULT_ANNOUNCEMENT;
  });

  useEffect(() => {
    // Supabase sync with client-side cache fallback for high efficiency
    const fetchProducts = async () => {
      // Check cache first
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          const { timestamp, data } = JSON.parse(cached);
          if (Date.now() - timestamp < CACHE_TTL && Array.isArray(data) && data.length > 0) {
            setProducts(data);
            return; // Cache hit - avoid DB query completely
          }
        }
      } catch (e) {
        // Fallback to fresh fetch on parse error
      }

      if (supabase) {
        try {
          const { data, error } = await supabase.from('products').select('*');
          if (data && data.length > 0 && !error) {
            setProducts(data);
            updateCache(data);
          } else {
            setProducts(prev => (prev && prev.length > 0 ? prev : initialProducts));
          }
        } catch (err) {
          console.warn('Supabase fetch failed, keeping current or initial products:', err);
          setProducts(prev => (prev && prev.length > 0 ? prev : initialProducts));
        }
      } else {
        setProducts(prev => (prev && prev.length > 0 ? prev : initialProducts));
      }
    };
    
    fetchProducts();

    const fetchCoupons = async () => {
      if (!supabase) return;
      try {
        const { data, error } = await supabase.from('coupons').select('*');
        if (data && !error && Array.isArray(data)) {
          const normalized = data.map(normalizeCoupon);
          setCoupons(normalized);
          saveCouponsLocal(normalized);
        }
      } catch (err) {
        console.warn('Supabase coupons fetch skipped, using local storage:', err);
      }
    };

    fetchCoupons();

    const fetchAnnouncement = async () => {
      if (!supabase) return;
      try {
        const { data, error } = await supabase
          .from('site_settings')
          .select('value')
          .eq('key', 'announcement_bar')
          .maybeSingle();
        if (data?.value && !error) {
          const normalized = normalizeAnnouncement(data.value);
          setAnnouncement(normalized);
          saveAnnouncementLocal(normalized);
        }
      } catch (err) {
        console.warn('Supabase announcement fetch skipped, using local storage:', err);
      }
    };

    fetchAnnouncement();
  }, []);

  const handleUpdateProduct = async (updatedProduct: Product) => {
    if (supabase) {
      let { data, error } = await supabase.from('products')
        .update(updatedProduct)
        .eq('id', updatedProduct.id)
        .select();
        
      if (error && (error.message?.includes('sizeStock') || error.message?.includes('column'))) {
        // Fallback if sizeStock column is not yet created in Supabase
        const { sizeStock, ...productWithoutSizeStock } = updatedProduct;
        const retry = await supabase.from('products')
          .update(productWithoutSizeStock)
          .eq('id', updatedProduct.id)
          .select();
        if (!retry.error && retry.data) {
          data = [{ ...retry.data[0], sizeStock: updatedProduct.sizeStock }];
          error = null;
        }
      }

      if (error) {
        console.error('Update failed:', error);
      } else if (data && data.length > 0) {
        const mergedProduct = { ...updatedProduct, ...data[0] };
        if (updatedProduct.sizeStock) mergedProduct.sizeStock = updatedProduct.sizeStock;
        setProducts(prev => {
          const updated = prev.map(p => p.id === updatedProduct.id ? mergedProduct : p);
          updateCache(updated);
          return updated;
        });
        return;
      }
    }
    
    setProducts(prev => {
      const updated = prev.map(p => p.id === updatedProduct.id ? updatedProduct : p);
      updateCache(updated);
      return updated;
    });
  };

  const handleAddProduct = async (newProduct: Product) => {
    if (supabase) {
      // Omit the temporary ID so Supabase can generate a valid UUID
      const { id, ...productToInsert } = newProduct;
      let { data, error } = await supabase.from('products').insert([productToInsert]).select();
      
      if (error && (error.message?.includes('sizeStock') || error.message?.includes('column'))) {
        const { sizeStock, ...insertWithoutSizeStock } = productToInsert;
        const retry = await supabase.from('products').insert([insertWithoutSizeStock]).select();
        if (!retry.error && retry.data) {
          data = [{ ...retry.data[0], sizeStock: newProduct.sizeStock }];
          error = null;
        }
      }

      if (error) {
        console.error('Insert failed:', error);
      } else if (data && data.length > 0) {
        const mergedProduct = { ...newProduct, ...data[0] };
        if (newProduct.sizeStock) mergedProduct.sizeStock = newProduct.sizeStock;
        setProducts(prev => {
          const updated = [...prev, mergedProduct];
          updateCache(updated);
          return updated;
        });
        return;
      }
    }
    
    setProducts(prev => {
      const updated = [...prev, newProduct];
      updateCache(updated);
      return updated;
    });
  };

  const handleDeleteProduct = async (productId: string) => {
    if (supabase) {
      const { error } = await supabase.from('products').delete().eq('id', productId);
      if (error) {
        console.error('Delete failed:', error);
      } else {
        setProducts(prev => {
          const updated = prev.filter(p => p.id !== productId);
          updateCache(updated);
          return updated;
        });
        return;
      }
    }
    
    setProducts(prev => {
      const updated = prev.filter(p => p.id !== productId);
      updateCache(updated);
      return updated;
    });
  };

  const handleAddCoupon = async (newCoupon: Coupon) => {
    const normalized = normalizeCoupon(newCoupon);
    setCoupons(prev => {
      const updated = [normalized, ...prev];
      saveCouponsLocal(updated);
      return updated;
    });

    if (supabase) {
      try {
        const { error } = await supabase.from('coupons').insert([normalized]);
        if (error) {
          await supabase.from('coupons').insert([{
            id: normalized.id,
            code: normalized.code,
            discount_type: normalized.discountType,
            discount_value: normalized.discountValue,
            applicable_product_ids: normalized.applicableProductIds,
            min_order_amount: normalized.minOrderAmount ?? null,
            max_uses: normalized.maxUses ?? null,
            used_count: normalized.usedCount,
            is_active: normalized.isActive,
            expires_at: normalized.expiresAt ?? null,
            description: normalized.description ?? null,
            created_at: normalized.createdAt
          }]);
        }
      } catch (err) {
        console.warn('Supabase coupon insert skipped:', err);
      }
    }
  };

  const handleUpdateCoupon = async (updatedCoupon: Coupon) => {
    const normalized = normalizeCoupon(updatedCoupon);
    setCoupons(prev => {
      const updated = prev.map(c => c.id === normalized.id ? normalized : c);
      saveCouponsLocal(updated);
      return updated;
    });

    if (supabase) {
      try {
        const { error } = await supabase.from('coupons').update(normalized).eq('id', normalized.id);
        if (error) {
          await supabase.from('coupons').update({
            code: normalized.code,
            discount_type: normalized.discountType,
            discount_value: normalized.discountValue,
            applicable_product_ids: normalized.applicableProductIds,
            min_order_amount: normalized.minOrderAmount ?? null,
            max_uses: normalized.maxUses ?? null,
            used_count: normalized.usedCount,
            is_active: normalized.isActive,
            expires_at: normalized.expiresAt ?? null,
            description: normalized.description ?? null
          }).eq('id', normalized.id);
        }
      } catch (err) {
        console.warn('Supabase coupon update skipped:', err);
      }
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    setCoupons(prev => {
      const updated = prev.filter(c => c.id !== couponId);
      saveCouponsLocal(updated);
      return updated;
    });

    if (supabase) {
      try {
        await supabase.from('coupons').delete().eq('id', couponId);
      } catch (err) {
        console.warn('Supabase coupon delete skipped:', err);
      }
    }
  };

  const handleIncrementCouponUsage = async (couponId: string) => {
    let nextUsedCount = 1;
    setCoupons(prev => {
      const updated = prev.map(c => {
        if (c.id === couponId) {
          nextUsedCount = (c.usedCount || 0) + 1;
          return { ...c, usedCount: nextUsedCount };
        }
        return c;
      });
      saveCouponsLocal(updated);
      return updated;
    });

    if (supabase) {
      try {
        const { error } = await supabase.from('coupons').update({ usedCount: nextUsedCount }).eq('id', couponId);
        if (error) {
          await supabase.from('coupons').update({ used_count: nextUsedCount }).eq('id', couponId);
        }
      } catch (err) {
        console.warn('Supabase coupon usage increment skipped:', err);
      }
    }
  };

  const handleUpdateAnnouncement = async (nextAnnouncement: AnnouncementBar) => {
    const normalized = normalizeAnnouncement(nextAnnouncement);
    setAnnouncement(normalized);
    saveAnnouncementLocal(normalized);

    if (supabase) {
      try {
        await supabase.from('site_settings').upsert(
          {
            key: 'announcement_bar',
            value: normalized,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );
      } catch (err) {
        console.warn('Supabase announcement save skipped, saved locally:', err);
      }
    }
  };

  // Smoothly scroll window to the absolute top on view transitions
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [view]);

  useEffect(() => {
    if (!showEnterImageModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowEnterImageModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showEnterImageModal]);

  return (
    <div className="w-full min-h-screen bg-transparent overflow-x-clip selection:bg-earth-300 selection:text-earth-950">
      {/* Hidden preloaded video to ensure instant playback when navigating to Entrance/Worn Textiles/Earth & Clay */}
      <video autoPlay loop muted playsInline preload="auto" className="fixed w-0 h-0 opacity-0 pointer-events-none z-[-9999]">
        <source src="https://files.feliciteclo.com/videos/the-hidden-ivy-cafe-moewalls-com.mp4" type="video/mp4" />
        <source src="https://ik.imagekit.io/ecrp2tqh2/the-hidden-ivy-cafe-moewalls-com.mp4" type="video/mp4" />
        <source src="https://ik.imagekit.io/t1q0n1ovm/WhatsApp%20Video%202026-06-16%20at%2022.36.54(1).mp4" type="video/mp4" />
        <source src="https://res.cloudinary.com/deyatjand/video/upload/f_mp4,q_auto,vc_h264,ac_none,w_1920,c_limit/v1782572836/IMG_2439_lnghj5.mp4" type="video/mp4" />
      </video>
      <CustomCursor />
      <SharedBackground />
      <AnimatePresence mode="wait">
        {view === 'entrance' ? (
          <motion.div
            key="entrance-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.01 }}
            transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
            className="w-full h-full"
          >
            <EntranceScreen
              onEnter={() => {
                setShowEnterImageModal(true);
                setView('shop');
              }}
              onAdmin={() => setView('admin')}
            />
          </motion.div>
        ) : view === 'shop' ? (
          <motion.div
            key="shop-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
            className="w-full min-h-screen"
          >
            <ShopLayout 
              onBackToEntrance={() => setView('entrance')} 
              onAdmin={() => setView('admin')} 
              products={products}
              coupons={coupons}
              onUseCoupon={handleIncrementCouponUsage}
              announcement={announcement}
            />
          </motion.div>
        ) : (
          <motion.div
            key="admin-view"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
            className="w-full min-h-screen"
          >
            <AdminPanel 
              products={products} 
              onUpdateProduct={handleUpdateProduct} 
              onAddProduct={handleAddProduct}
              onDeleteProduct={handleDeleteProduct}
              coupons={coupons}
              onAddCoupon={handleAddCoupon}
              onUpdateCoupon={handleUpdateCoupon}
              onDeleteCoupon={handleDeleteCoupon}
              announcement={announcement}
              defaultAnnouncement={DEFAULT_ANNOUNCEMENT}
              onUpdateAnnouncement={handleUpdateAnnouncement}
              onBack={() => setView('entrance')} 
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Glass Modal shown when Enter is clicked */}
      <AnimatePresence>
        {showEnterImageModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={() => setShowEnterImageModal(false)}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-[92vw] sm:max-w-lg bg-white/10 backdrop-blur-2xl border border-white/25 rounded-2xl p-2 sm:p-3 shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
            >
              <button
                type="button"
                onClick={() => setShowEnterImageModal(false)}
                aria-label="Close modal"
                className="absolute top-3.5 right-3.5 sm:top-4.5 sm:right-4.5 z-10 w-8 h-8 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <img
                src="https://ik.imagekit.io/aelqqxy6a/0a59aa30-4257-4b31-b2fa-6717603faacc.jpg"
                alt="Featured announcement"
                referrerPolicy="no-referrer"
                className="block max-w-full max-h-[82vh] w-auto h-auto object-contain rounded-xl"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
