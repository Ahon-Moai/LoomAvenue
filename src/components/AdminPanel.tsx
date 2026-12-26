import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Product, Order, Coupon, AnnouncementBar } from '../types';
import { 
  ArrowLeft, Save, Edit3, Image as ImageIcon, Package, X, ShoppingBag, 
  LayoutGrid, Clock, Truck, CheckCircle2, Lock, BarChart3, TrendingUp, 
  CreditCard, Plus, Trash2, Search, Bell, Mail, LogOut, DollarSign,
  ChevronRight, Sparkles, Calendar, Filter, ArrowUpRight, ArrowDownRight, Users, Send,
  Ticket, Copy, Check, Power, Megaphone, RotateCcw
} from 'lucide-react';
import { 
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip as RechartsTooltip, 
  CartesianGrid, PieChart, Pie, Cell, BarChart, Bar 
} from 'recharts';
import { supabase } from '../lib/supabase';
import { sendOrderConfirmation } from '../lib/orderUtils';
import { isCouponExpired } from '../lib/couponUtils';

interface AdminPanelProps {
  products: Product[];
  onUpdateProduct: (p: Product) => void;
  onAddProduct: (p: Product) => void;
  onDeleteProduct: (id: string) => void;
  coupons: Coupon[];
  onAddCoupon: (c: Coupon) => void;
  onUpdateCoupon: (c: Coupon) => void;
  onDeleteCoupon: (id: string) => void;
  announcement: AnnouncementBar;
  defaultAnnouncement: AnnouncementBar;
  onUpdateAnnouncement: (a: AnnouncementBar) => void;
  onBack: () => void;
}

export default function AdminPanel({
  products,
  onUpdateProduct,
  onAddProduct,
  onDeleteProduct,
  coupons,
  onAddCoupon,
  onUpdateCoupon,
  onDeleteCoupon,
  announcement,
  defaultAnnouncement,
  onUpdateAnnouncement,
  onBack
}: AdminPanelProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPass, setAuthPass] = useState('');
  const [authError, setAuthError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // 1. Listen & sync Supabase Auth session
  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setIsAuthenticated(true);
        if (session.user.email) setAuthEmail(session.user.email);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setIsAuthenticated(true);
        if (session.user.email) setAuthEmail(session.user.email);
      } else {
        setIsAuthenticated(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'coupons' | 'announcement' | 'revenue'>('products');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Product | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Announcement bar editor state
  const [announcementForm, setAnnouncementForm] = useState<AnnouncementBar>(announcement);
  const [announcementSaved, setAnnouncementSaved] = useState(false);

  useEffect(() => {
    setAnnouncementForm(announcement);
  }, [announcement]);

  // Coupon manager state
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponForm, setCouponForm] = useState<{
    code: string;
    discountType: 'percentage' | 'fixed';
    discountValue: string;
    scope: 'all' | 'specific';
    applicableProductIds: string[];
    minOrderAmount: string;
    maxUses: string;
    expiresAt: string;
    description: string;
    isActive: boolean;
  }>({
    code: '',
    discountType: 'percentage',
    discountValue: '15',
    scope: 'all',
    applicableProductIds: [],
    minOrderAmount: '',
    maxUses: '',
    expiresAt: '',
    description: '',
    isActive: true
  });
  const [couponError, setCouponError] = useState('');
  const [couponProductSearch, setCouponProductSearch] = useState('');
  const [copiedCouponId, setCopiedCouponId] = useState<string | null>(null);
  
  const [analyticsYear, setAnalyticsYear] = useState('2026');
  const [analyticsMetric, setAnalyticsMetric] = useState<'revenue' | 'orders'>('revenue');

  const [orders, setOrders] = useState<Order[]>([]);

  const fetchOrders = async () => {
    let localOrders: Order[] = [];
    try {
      const raw = localStorage.getItem('flawed_orders');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          localOrders = parsed;
        }
      }
    } catch (e) {
      console.error('Failed to parse local orders', e);
    }

    const normalizeOrder = (raw: any): Order => {
      let itemsArray = raw.items;
      if (typeof itemsArray === 'string') {
        try { itemsArray = JSON.parse(itemsArray); } catch (e) { itemsArray = []; }
      }
      if (!Array.isArray(itemsArray)) itemsArray = [];

      return {
        id: raw.id || `FLW-${Math.floor(100000 + Math.random() * 900000)}`,
        customerName: raw.customerName || raw.customer_name || 'Anonymous Customer',
        customerEmail: raw.customerEmail || raw.customer_email || '',
        customerPhone: raw.customerPhone || raw.customer_phone || '',
        customerAddress: raw.customerAddress || raw.customer_address || '',
        transactionId: raw.transactionId || raw.transaction_id || 'N/A',
        status: raw.status || 'Pending',
        date: raw.date || new Date().toISOString(),
        total: typeof raw.total === 'number' ? raw.total : Number(raw.total) || 0,
        shippingFee: typeof raw.shippingFee === 'number' ? raw.shippingFee : Number(raw.shipping_fee) || 70,
        couponCode: raw.couponCode || raw.coupon_code || undefined,
        couponDiscount: raw.couponDiscount !== undefined ? Number(raw.couponDiscount) : raw.coupon_discount !== undefined ? Number(raw.coupon_discount) : undefined,
        items: itemsArray.map((i: any) => ({
          productName: i.productName || i.product_name || 'Cap Item',
          quantity: Number(i.quantity) || 1,
          price: Number(i.price) || 0,
          selectedSize: i.selectedSize || i.selected_size || i.size,
          finalPaidAmount: Number(i.finalPaidAmount || i.final_paid_amount || (i.price * i.quantity)) || 0,
          originalTotal: i.originalTotal,
          selectedOfferName: i.selectedOfferName,
          savings: i.savings,
          bundleSelections: i.bundleSelections,
          freeShipping: i.freeShipping
        }))
      };
    };

    const normalizedLocal = localOrders.map(normalizeOrder);
    const orderMap = new Map<string, Order>();

    // Start with local orders
    normalizedLocal.forEach(ord => orderMap.set(ord.id, ord));

    if (supabase) {
      try {
        const { data, error } = await supabase.from('orders').select('*').order('date', { ascending: false });
        if (data && !error && Array.isArray(data)) {
          data.forEach(dbOrd => {
            const norm = normalizeOrder(dbOrd);
            // Supabase order takes precedence if fields match, or merged
            orderMap.set(norm.id, norm);
          });
        }
      } catch (err) {
        console.warn('Supabase fetch failed or table missing, using local storage orders:', err);
      }
    }

    const mergedOrders = Array.from(orderMap.values()).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    setOrders(mergedOrders);
    try {
      localStorage.setItem('flawed_orders', JSON.stringify(mergedOrders));
    } catch (e) {}
  };

  useEffect(() => {
    fetchOrders();

    // Auto-polling interval every 2 seconds to keep orders live
    const interval = setInterval(() => {
      fetchOrders();
    }, 2000);

    // Storage listeners for cross-tab and same-tab updates
    const handleStorageChange = (e?: Event) => {
      fetchOrders();
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('flawed_orders_updated', handleStorageChange);

    return () => {
      clearInterval(interval);
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('flawed_orders_updated', handleStorageChange);
    };
  }, [isAuthenticated]);

  // 2. Handle Login Form Action
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!supabase) {
      if (authEmail.trim() && authPass) {
        setIsAuthenticated(true);
        setAuthPass('');
        return;
      } else {
        setAuthError('Please enter an email and passphrase to sign in.');
        return;
      }
    }

    setIsLoggingIn(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail.trim(),
        password: authPass,
      });

      if (error) {
        setAuthError(error.message || 'Invalid login credentials.');
        setIsAuthenticated(false);
      } else if (data?.user) {
        setIsAuthenticated(true);
        setAuthPass('');
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Authentication error.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // 3. Handle Logout
  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setIsAuthenticated(false);
    setAuthPass('');
    onBack();
  };

  const handleEdit = (product: Product) => {
    setEditingId(product.id);
    const isFitted = product.category === 'fitted-caps' || product.category?.toLowerCase().includes('fitted');
    const sizes = isFitted ? ['56cm', '57cm', '58cm'] : (product.sizes || ['One Size']);
    const sizeStock = product.sizeStock 
      ? { ...product.sizeStock }
      : isFitted 
      ? { '56cm': true, '57cm': true, '58cm': true }
      : {};
    setEditForm({ ...product, sizes, sizeStock });
    setIsAdding(false);
  };

  const handleAddNew = () => {
    setEditingId('new');
    setIsAdding(true);
    setEditForm({
      id: `prod-${Date.now()}`,
      name: '',
      price: 0,
      description: '',
      category: 'fitted-caps',
      materials: '',
      story: '',
      features: [],
      sizes: ['56cm', '57cm', '58cm'],
      sizeStock: { '56cm': true, '57cm': true, '58cm': true },
      inStock: true,
      imageUrl: ''
    });
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Are you sure you want to delete this product?')) {
      onDeleteProduct(id);
    }
  };

  const handleSave = () => {
    if (editForm) {
      const isFitted = editForm.category === 'fitted-caps' || editForm.category?.toLowerCase().includes('fitted');
      const sizes = isFitted ? ['56cm', '57cm', '58cm'] : editForm.sizes;
      const cleanedForm = {
        ...editForm,
        sizes,
        additionalImages: editForm.additionalImages?.filter(url => url.trim() !== '') || []
      };

      if (isAdding) {
        onAddProduct(cleanedForm);
      } else {
        onUpdateProduct(cleanedForm);
      }
      setEditingId(null);
      setEditForm(null);
      setIsAdding(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    if (!editForm) return;
    const { name, value, type } = e.target;
    
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setEditForm({ ...editForm, [name]: checked });
    } else if (name === 'price') {
      setEditForm({ ...editForm, [name]: parseFloat(value) || 0 });
    } else if (name === 'category') {
      const isFitted = value === 'fitted-caps' || value?.toLowerCase().includes('fitted');
      setEditForm({
        ...editForm,
        category: value,
        sizes: isFitted ? ['56cm', '57cm', '58cm'] : (editForm.sizes.length > 0 ? editForm.sizes : ['One Size']),
        sizeStock: isFitted 
          ? (editForm.sizeStock && Object.keys(editForm.sizeStock).length > 0 ? editForm.sizeStock : { '56cm': true, '57cm': true, '58cm': true })
          : editForm.sizeStock
      });
    } else {
      setEditForm({ ...editForm, [name]: value });
    }
  };

  const updateOrderStatus = async (orderId: string, newStatus: Order['status']) => {
    const updated = orders.map(o => o.id === orderId ? { ...o, status: newStatus } : o);
    setOrders(updated);
    try {
      localStorage.setItem('flawed_orders', JSON.stringify(updated));
      window.dispatchEvent(new Event('flawed_orders_updated'));
    } catch (e) {
      console.error('Failed to update local order status:', e);
    }

    if (supabase) {
      try {
        await supabase.from('orders').update({ status: newStatus }).eq('id', orderId);
      } catch (e) {
        console.error('Failed to update status on Supabase:', e);
      }
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (window.confirm('Are you sure you want to delete this order?')) {
      const updated = orders.filter(o => o.id !== orderId);
      setOrders(updated);
      try {
        localStorage.setItem('flawed_orders', JSON.stringify(updated));
        window.dispatchEvent(new Event('flawed_orders_updated'));
      } catch (e) {
        console.error('Failed to update local storage after delete:', e);
      }

      if (supabase) {
        try {
          const { error } = await supabase.from('orders').delete().eq('id', orderId);
          if (error) console.error('Failed to delete order on Supabase:', error);
        } catch (e) {
          console.error('Failed to delete order on Supabase:', e);
        }
      }
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Pending': return <Clock className="w-4 h-4 text-amber-500" />;
      case 'Processing': return <Package className="w-4 h-4 text-blue-500" />;
      case 'Shipped': return <Truck className="w-4 h-4 text-purple-500" />;
      case 'Delivered': return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      default: return <Clock className="w-4 h-4 text-slate-400" />;
    }
  };

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return orders;
    const q = searchQuery.toLowerCase().trim();
    return orders.filter(o => 
      o.id.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (o.customerEmail && o.customerEmail.toLowerCase().includes(q)) ||
      (o.customerPhone && o.customerPhone.toLowerCase().includes(q)) ||
      (o.transactionId && o.transactionId.toLowerCase().includes(q)) ||
      o.status.toLowerCase().includes(q)
    );
  }, [orders, searchQuery]);

  const handleCreateSampleOrder = () => {
    const sampleId = `ORD-${Date.now().toString().slice(-6)}`;
    const sampleOrder: Order = {
      id: sampleId,
      customerName: 'Rahim Chowdhury',
      customerEmail: 'rahim@example.com',
      customerPhone: '+8801712345678',
      customerAddress: 'House 24, Road 5, Dhanmondi, Dhaka',
      transactionId: `BK-${Math.random().toString(36).substring(2, 9).toUpperCase()}`,
      status: 'Pending',
      date: new Date().toISOString(),
      total: 910,
      shippingFee: 60,
      items: [
        {
          productName: products[0]?.name || 'Loom Vintage Cap',
          quantity: 1,
          price: 850,
          selectedSize: '57cm',
          finalPaidAmount: 850
        }
      ]
    };

    const updated = [sampleOrder, ...orders];
    setOrders(updated);
    try {
      localStorage.setItem('flawed_orders', JSON.stringify(updated));
      window.dispatchEvent(new Event('flawed_orders_updated'));
    } catch (e) {}

    if (supabase) {
      const orderSnake = {
        id: sampleOrder.id,
        customer_name: sampleOrder.customerName,
        customer_email: sampleOrder.customerEmail,
        customer_phone: sampleOrder.customerPhone,
        customer_address: sampleOrder.customerAddress,
        transaction_id: sampleOrder.transactionId,
        status: sampleOrder.status,
        date: sampleOrder.date,
        total: sampleOrder.total,
        shipping_fee: sampleOrder.shippingFee,
        items: sampleOrder.items
      };

      supabase.from('orders').insert([orderSnake]).then(({ error }) => {
        if (error) {
          supabase.from('orders').insert([sampleOrder]).then(({ error: err2 }) => {
            if (err2) console.error('Failed to insert sample order to Supabase:', err2.message);
          });
        }
      });
    }
  };

  const completedOrders = orders.filter(o => o.status !== 'Cancelled');
  const totalRevenue = completedOrders.reduce((sum, o) => sum + o.total, 0);
  const totalOrders = completedOrders.length;
  const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  
  const productSales = completedOrders.reduce((acc, order) => {
    order.items.forEach(item => {
      if (!acc[item.productName]) acc[item.productName] = { quantity: 0, revenue: 0 };
      acc[item.productName].quantity += item.quantity;
      acc[item.productName].revenue += item.price * item.quantity;
    });
    return acc;
  }, {} as Record<string, { quantity: number; revenue: number }>);

  const topProducts = Object.entries(productSales)
    .map(([name, stats]: [string, any]) => ({ name, quantity: stats.quantity, revenue: stats.revenue }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const monthlyTrendData = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const map: Record<string, { revenue: number; orders: number }> = {};
    monthNames.forEach(m => { map[m] = { revenue: 0, orders: 0 }; });

    completedOrders.forEach(o => {
      const d = new Date(o.date);
      if (!isNaN(d.getTime())) {
        const month = monthNames[d.getMonth()];
        if (map[month]) {
          map[month].revenue += o.total;
          map[month].orders += 1;
        }
      }
    });

    return monthNames.map(m => ({
      month: m,
      revenue: map[m].revenue,
      orders: map[m].orders,
    }));
  }, [completedOrders]);

  const statusDistributionData = useMemo(() => {
    const counts: Record<string, number> = {
      Delivered: 0,
      Shipped: 0,
      Processing: 0,
      Pending: 0,
      Cancelled: 0,
    };
    orders.forEach(o => {
      counts[o.status] = (counts[o.status] || 0) + 1;
    });

    const COLOR_MAP: Record<string, string> = {
      Delivered: '#10B981',
      Shipped: '#8B5CF6',
      Processing: '#3B82F6',
      Pending: '#F59E0B',
      Cancelled: '#EF4444',
    };

    const result = Object.entries(counts)
      .filter(([_, cnt]) => cnt > 0)
      .map(([name, value]) => ({
        name,
        value,
        color: COLOR_MAP[name] || '#64748B',
      }));

    if (result.length === 0) {
      return [{ name: 'No Orders', value: 1, color: '#E2E8F0' }];
    }
    return result;
  }, [orders]);

  const topProductsChartData = useMemo(() => {
    return topProducts.map(p => ({
      name: p.name.length > 14 ? p.name.substring(0, 12) + '..' : p.name,
      fullName: p.name,
      revenue: p.revenue,
      quantity: p.quantity,
    }));
  }, [topProducts]);

  const totalItemsSold = useMemo(() => {
    return completedOrders.reduce((acc, o) => {
      return acc + o.items.reduce((s, i) => s + i.quantity, 0);
    }, 0);
  }, [completedOrders]);

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return coupons;
    return coupons.filter(c => {
      const matchesCode = c.code.toLowerCase().includes(q);
      const matchesDesc = (c.description || '').toLowerCase().includes(q);
      const matchesProd = c.applicableProductIds.some(pid =>
        products.find(p => p.id === pid)?.name.toLowerCase().includes(q)
      );
      return matchesCode || matchesDesc || matchesProd;
    });
  }, [coupons, searchQuery, products]);

  const openLaunchCouponModal = () => {
    setEditingCouponId(null);
    setCouponError('');
    setCouponProductSearch('');
    setCouponForm({
      code: '',
      discountType: 'percentage',
      discountValue: '15',
      scope: 'all',
      applicableProductIds: [],
      minOrderAmount: '',
      maxUses: '',
      expiresAt: '',
      description: '',
      isActive: true
    });
    setCouponModalOpen(true);
  };

  const openEditCouponModal = (coupon: Coupon) => {
    setEditingCouponId(coupon.id);
    setCouponError('');
    setCouponProductSearch('');
    setCouponForm({
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: String(coupon.discountValue),
      scope: coupon.applicableProductIds && coupon.applicableProductIds.length > 0 ? 'specific' : 'all',
      applicableProductIds: coupon.applicableProductIds || [],
      minOrderAmount: coupon.minOrderAmount ? String(coupon.minOrderAmount) : '',
      maxUses: coupon.maxUses ? String(coupon.maxUses) : '',
      expiresAt: coupon.expiresAt || '',
      description: coupon.description || '',
      isActive: coupon.isActive
    });
    setCouponModalOpen(true);
  };

  const generateRandomCouponCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const amt = couponForm.discountValue ? Math.round(Number(couponForm.discountValue) || 15) : 15;
    setCouponForm(prev => ({ ...prev, code: `LOOM${amt}-${suffix}` }));
  };

  const handleSaveCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');

    const cleanCode = couponForm.code.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleanCode || cleanCode.length < 2) {
      setCouponError('Please enter a coupon code (at least 2 characters).');
      return;
    }

    const duplicate = coupons.find(
      c => c.code.toUpperCase() === cleanCode && c.id !== editingCouponId
    );
    if (duplicate) {
      setCouponError(`Coupon code "${cleanCode}" already exists.`);
      return;
    }

    const val = parseFloat(couponForm.discountValue);
    if (isNaN(val) || val <= 0) {
      setCouponError('Please enter a valid discount value greater than 0.');
      return;
    }
    if (couponForm.discountType === 'percentage' && val > 100) {
      setCouponError('Percentage discount cannot exceed 100%.');
      return;
    }

    if (couponForm.scope === 'specific' && couponForm.applicableProductIds.length === 0) {
      setCouponError('Please select at least one product for this product-specific coupon, or choose "All Products".');
      return;
    }

    const minAmt = couponForm.minOrderAmount ? parseFloat(couponForm.minOrderAmount) : undefined;
    const maxUses = couponForm.maxUses ? parseInt(couponForm.maxUses, 10) : undefined;

    const existing = editingCouponId ? coupons.find(c => c.id === editingCouponId) : undefined;

    const payload: Coupon = {
      id: editingCouponId || `cpn-${Date.now()}`,
      code: cleanCode,
      discountType: couponForm.discountType,
      discountValue: val,
      applicableProductIds: couponForm.scope === 'specific' ? couponForm.applicableProductIds : [],
      minOrderAmount: minAmt && !isNaN(minAmt) && minAmt > 0 ? minAmt : undefined,
      maxUses: maxUses && !isNaN(maxUses) && maxUses > 0 ? maxUses : undefined,
      usedCount: existing ? existing.usedCount : 0,
      isActive: couponForm.isActive,
      expiresAt: couponForm.expiresAt || undefined,
      description: couponForm.description.trim() || undefined,
      createdAt: existing ? existing.createdAt : new Date().toISOString()
    };

    if (editingCouponId) {
      onUpdateCoupon(payload);
    } else {
      onAddCoupon(payload);
    }

    setCouponModalOpen(false);
    setEditingCouponId(null);
  };

  const toggleCouponProduct = (productId: string) => {
    setCouponForm(prev => {
      const exists = prev.applicableProductIds.includes(productId);
      return {
        ...prev,
        applicableProductIds: exists
          ? prev.applicableProductIds.filter(id => id !== productId)
          : [...prev.applicableProductIds, productId]
      };
    });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-200/80 to-amber-50/40 flex flex-col items-center justify-center p-6 text-slate-800 relative z-50">
        <button 
          onClick={onBack} 
          className="absolute top-8 left-8 p-3 bg-white hover:bg-slate-50 text-slate-600 rounded-full transition-all border border-slate-200 shadow-sm flex items-center gap-2 text-xs font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Return to Shop
        </button>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="bg-white/90 backdrop-blur-md rounded-3xl p-8 shadow-xl border border-slate-200/80">
            <div className="text-center mb-8">
              <div className="w-14 h-14 bg-gradient-to-tr from-[#FF8A00] to-amber-400 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-orange-500/20 text-white">
                <Lock className="w-6 h-6" />
              </div>
              <h1 className="font-sans font-bold text-2xl text-slate-800 tracking-tight">Admin Dashboard</h1>
              <p className="font-sans text-xs text-slate-500 mt-1">Sign in with authorized credentials</p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 ml-1">Email ID</label>
                <input 
                  type="email" 
                  placeholder="admin@loomcontrol.com" 
                  value={authEmail} 
                  onChange={e => setAuthEmail(e.target.value)} 
                  disabled={isLoggingIn}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-sm disabled:opacity-60" 
                  required 
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5 ml-1">Passphrase</label>
                <input 
                  type="password" 
                  placeholder="••••••••••••" 
                  value={authPass} 
                  onChange={e => setAuthPass(e.target.value)} 
                  disabled={isLoggingIn}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-sm disabled:opacity-60" 
                  required 
                />
              </div>
              
              {authError && (
                <div className="text-rose-500 text-xs text-center font-medium bg-rose-50 p-2.5 rounded-xl border border-rose-100">
                  {authError}
                </div>
              )}

              <button 
                type="submit" 
                disabled={isLoggingIn}
                className="w-full bg-[#FF8A00] hover:bg-[#e07a00] text-white font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl transition-all shadow-md shadow-orange-500/20 mt-2 disabled:opacity-60 cursor-pointer"
              >
                {isLoggingIn ? 'Authenticating...' : 'Authenticate Access'}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#EEF2F6] p-3 sm:p-6 text-slate-800 relative z-50 flex flex-col font-sans">
      <div className="max-w-7xl w-full mx-auto bg-[#F8F9FD] border border-slate-200/80 rounded-3xl shadow-xl overflow-hidden flex flex-col md:flex-row min-h-[85vh] flex-1">
        
        {/* Left Sidebar (ShapeRex Style) */}
        <aside className="w-full md:w-64 bg-white border-r border-slate-200/70 p-6 flex flex-col justify-between shrink-0">
          <div>
            {/* Brand Logo Header */}
            <div className="flex items-center gap-3 mb-8">
              <div className="w-9 h-9 rounded-xl bg-[#FF8A00] text-white flex items-center justify-center font-bold text-lg shadow-md shadow-orange-500/30">
                <Sparkles className="w-5 h-5 fill-white text-white" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg text-slate-800 leading-tight tracking-tight">LoomAvenue</span>
                <span className="text-[10px] text-slate-400 font-medium tracking-wider uppercase">Control Panel</span>
              </div>
            </div>

            {/* Navigation Items */}
            <nav className="space-y-1.5">
              <button
                onClick={() => setActiveTab('products')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === 'products'
                    ? 'bg-orange-50 text-[#FF8A00] border-l-4 border-[#FF8A00] rounded-r-xl shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Dashboard / Catalog</span>
              </button>

              <button
                onClick={() => setActiveTab('orders')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === 'orders'
                    ? 'bg-orange-50 text-[#FF8A00] border-l-4 border-[#FF8A00] rounded-r-xl shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Orders & Deliveries</span>
              </button>

              <button
                onClick={() => setActiveTab('coupons')}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === 'coupons'
                    ? 'bg-orange-50 text-[#FF8A00] border-l-4 border-[#FF8A00] rounded-r-xl shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Ticket className="w-4 h-4" />
                  <span>Coupons & Promos</span>
                </span>
                {coupons.length > 0 && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-orange-100 text-[#FF8A00]">
                    {coupons.filter(c => c.isActive && !isCouponExpired(c)).length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('announcement')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === 'announcement'
                    ? 'bg-orange-50 text-[#FF8A00] border-l-4 border-[#FF8A00] rounded-r-xl shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <Megaphone className="w-4 h-4" />
                <span>Announcement Bar</span>
              </button>

              <button
                onClick={() => setActiveTab('revenue')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === 'revenue'
                    ? 'bg-orange-50 text-[#FF8A00] border-l-4 border-[#FF8A00] rounded-r-xl shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Analytics & Revenue</span>
              </button>
            </nav>
          </div>

          {/* Bottom Exit Action */}
          <div className="pt-6 border-t border-slate-100">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Exit Admin Panel</span>
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col min-w-0 bg-[#F8F9FD]">
          {/* Top Header Bar */}
          <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/70 px-6 py-4 flex items-center justify-between gap-4 sticky top-0 z-20">
            <div className="flex items-center gap-3">
              <h2 className="font-bold text-lg text-slate-800 capitalize tracking-tight">
                {activeTab === 'products'
                  ? 'Product Catalog'
                  : activeTab === 'orders'
                  ? 'Order Management'
                  : activeTab === 'coupons'
                  ? 'Coupon Campaigns'
                  : activeTab === 'announcement'
                  ? 'Announcement Bar'
                  : 'Revenue Statistics'}
              </h2>
            </div>

            <div className="flex items-center gap-4">
              {/* Search input in top bar */}
              <div className="relative hidden sm:block w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search products..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-100/80 border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-orange-500 transition-all"
                />
              </div>

              {/* Header Badges / Avatar */}
              <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center relative hover:bg-slate-200 transition-colors cursor-pointer">
                  <Bell className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 bg-[#FF8A00] text-white text-[9px] font-bold px-1 rounded-full">24</span>
                </div>
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center relative hover:bg-slate-200 transition-colors cursor-pointer">
                  <Mail className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 bg-blue-500 text-white text-[9px] font-bold px-1 rounded-full">5</span>
                </div>
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-400 to-[#FF8A00] text-white font-bold flex items-center justify-center text-xs shadow-sm ml-1">
                  A
                </div>
              </div>
            </div>
          </header>

          {/* Body Content */}
          <div className="p-6 flex-1 overflow-y-auto">
            {activeTab === 'products' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">All Items ({filteredProducts.length})</h3>
                    <p className="text-xs text-slate-500">Manage catalog inventory, pricing, and bundle offers</p>
                  </div>
                  <button 
                    onClick={handleAddNew} 
                    className="px-4 py-2.5 bg-[#FF8A00] hover:bg-[#e07a00] text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-orange-500/20 flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" /> Add Product
                  </button>
                </div>

                {/* Products Cards */}
                <div className="grid grid-cols-1 gap-4">
                  {filteredProducts.map(product => (
                    <motion.div
                      key={product.id}
                      layoutId={`card-${product.id}`}
                      className={`p-4 sm:p-5 rounded-2xl border transition-all bg-white shadow-xs hover:shadow-md ${
                        editingId === product.id ? 'border-[#FF8A00] ring-2 ring-orange-500/10' : 'border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-4 sm:gap-6">
                        <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-50 border border-slate-100 p-1 flex-shrink-0 flex items-center justify-center">
                          {product.imageUrl ? (
                             <img src={product.imageUrl} alt={product.name} className="w-full h-full object-contain" />
                          ) : (
                             <div className="w-full h-full flex items-center justify-center text-slate-300"><ImageIcon /></div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <h4 className="font-bold text-slate-800 text-base truncate pr-3">{product.name}</h4>
                            <span className="font-mono text-sm font-bold text-orange-600 bg-orange-50 px-2.5 py-1 rounded-lg border border-orange-100">
                              TK {product.price.toFixed(2)}
                            </span>
                          </div>

                          <p className="text-xs text-slate-500 truncate mb-2.5">
                            Category: <span className="font-medium text-slate-700">{product.category}</span> • {product.materials}
                          </p>

                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                              product.inStock 
                                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200/80' 
                                : 'bg-rose-50 text-rose-600 border border-rose-200/80'
                            }`}>
                              <Package className="w-3 h-3" />
                              {product.inStock ? 'In Stock' : 'Stock Out'}
                            </span>

                            {/* Fitted Cap Size Stock Badges */}
                            {(product.category === 'fitted-caps' || product.category?.toLowerCase().includes('fitted')) && (
                              <div className="flex items-center gap-1">
                                {(['56cm', '57cm', '58cm'] as const).map(size => {
                                  const sizeInStock = product.sizeStock?.[size] !== false && product.inStock;
                                  return (
                                    <span
                                      key={size}
                                      className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase border ${
                                        sizeInStock
                                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                                          : 'bg-red-50 text-red-600 border-red-200 line-through'
                                      }`}
                                      title={`Size ${size}: ${sizeInStock ? 'In Stock' : 'Stock Out'}`}
                                    >
                                      {size}: {sizeInStock ? '✓' : '✗'}
                                    </span>
                                  );
                                })}
                              </div>
                            )}

                            {product.offers && product.offers.length > 0 && (
                              <span className="bg-blue-50 text-blue-600 border border-blue-200/80 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase">
                                {product.offers.length} Active Offers
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex-shrink-0 flex items-center gap-2 pl-2">
                          <button 
                            onClick={() => handleEdit(product)}
                            className="p-2.5 bg-slate-100 hover:bg-orange-50 hover:text-orange-600 text-slate-600 rounded-xl transition-all border border-slate-200/80"
                            title="Edit product"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button 
                            onClick={() => handleDelete(product.id)}
                            className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-all border border-rose-200/80"
                            title="Delete product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            ) : activeTab === 'orders' ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                {/* Orders Toolbar */}
                <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Orders Logged ({filteredOrders.length})
                    </span>
                    <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-600 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      LIVE SYNC ACTIVE
                    </span>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      onClick={fetchOrders}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      Sync Now
                    </button>
                    <button
                      onClick={handleCreateSampleOrder}
                      className="px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-[#FF8A00] border border-orange-200/80 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      + Create Test Order
                    </button>
                  </div>
                </div>

                {filteredOrders.length > 0 ? filteredOrders.map(order => (
                  <div key={order.id} className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs hover:shadow-md transition-shadow">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="space-y-1">
                        <div className="flex items-center gap-3 mb-1">
                          <span className="font-mono text-sm font-bold text-slate-800">{order.id}</span>
                          <span className="text-xs text-slate-400 font-medium">{new Date(order.date).toLocaleString()}</span>
                        </div>
                        <div className="font-bold text-slate-800 text-base">{order.customerName}</div>
                        <div className="text-xs text-slate-500">{order.customerEmail}</div>
                        {order.customerPhone && <div className="text-xs text-slate-500">{order.customerPhone}</div>}
                        {order.customerAddress && <div className="text-xs text-slate-500 max-w-xs">{order.customerAddress}</div>}
                        {order.transactionId && (
                          <div className="font-mono text-xs text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded w-fit border border-emerald-100 mt-1">
                            Trx ID: {order.transactionId}
                          </div>
                        )}
                      </div>
                      
                      <div className="flex-1 bg-slate-50 rounded-xl p-4 border border-slate-100">
                        <div className="space-y-3 mb-3">
                          {order.items.map((item, idx) => (
                            <div key={idx} className="flex flex-col text-xs">
                              <div className="flex justify-between items-start gap-2">
                                <div className="text-slate-800 font-medium flex items-center gap-2 flex-wrap">
                                  <span>
                                    <span className="text-slate-400 font-bold mr-1">{item.quantity}x</span> {item.productName}
                                  </span>
                                  {item.selectedSize && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-mono text-[11px] font-black bg-amber-400 text-black border border-amber-500 shadow-xs tracking-wide">
                                      <span className="text-[9px] uppercase font-bold text-amber-950">SIZE:</span>
                                      <span className="underline decoration-black/40 decoration-1 underline-offset-2">{item.selectedSize}</span>
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono text-slate-600 font-semibold shrink-0">
                                  TK {item.originalTotal ? item.originalTotal.toFixed(2) : (item.price * item.quantity).toFixed(2)}
                                </span>
                              </div>
                              {item.selectedOfferName && (
                                <div className="flex justify-between items-center mt-1 pl-4">
                                  <span className="text-[10px] text-orange-700 bg-orange-100 px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider">
                                    {item.selectedOfferName}
                                  </span>
                                  <div className="text-xs font-mono text-right">
                                    {item.savings && item.savings > 0 ? (
                                      <span className="text-emerald-600 font-bold mr-2">SAVE TK {item.savings.toFixed(2)}</span>
                                    ) : null}
                                    <span className="text-slate-800 font-bold">TK {item.finalPaidAmount ? item.finalPaidAmount.toFixed(2) : (item.price * item.quantity).toFixed(2)}</span>
                                  </div>
                                </div>
                              )}
                              {item.bundleSelections && item.bundleSelections.length > 0 && (
                                <div className="pl-4 mt-1 flex flex-col gap-0.5">
                                  {item.bundleSelections.map((sel, idx2) => (
                                    <span key={idx2} className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                                      + {sel}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {item.freeShipping && (
                                <div className="pl-4 mt-1 text-[10px] text-emerald-600 font-mono font-bold tracking-wider uppercase">
                                  + Free Shipping Included
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                        {order.couponCode && (
                          <div className="flex justify-between items-center pt-2 border-t border-slate-200/60 font-mono text-xs text-emerald-700 bg-emerald-50/70 px-2.5 py-1.5 rounded-lg mb-2">
                            <span className="font-semibold flex items-center gap-1.5">
                              <Ticket className="w-3.5 h-3.5 shrink-0" />
                              <span>Applied <strong>{order.couponCode}</strong> (got TK {(order.couponDiscount || 0).toFixed(2)} off)</span>
                            </span>
                            <span className="font-bold shrink-0">-TK {(order.couponDiscount || 0).toFixed(2)}</span>
                          </div>
                        )}
                        {order.shippingFee !== undefined && (
                          <div className="flex justify-between items-center pt-1.5 font-mono text-[11px] text-slate-500">
                            <span>Delivery Fee</span>
                            <span>{order.shippingFee === 0 ? 'FREE' : `TK ${order.shippingFee.toFixed(2)}`}</span>
                          </div>
                        )}
                        <div className="flex justify-between items-center pt-3 mt-2 border-t border-slate-200/80 font-mono text-xs">
                          <span className="text-slate-500 font-bold uppercase tracking-wider">
                            {order.couponCode && (order.couponDiscount || 0) > 0 ? 'Adjusted Order Total' : 'Order Total'}
                          </span>
                          <div className="flex items-center gap-2">
                            {order.couponCode && (order.couponDiscount || 0) > 0 && (
                              <span className="text-slate-400 line-through text-xs">
                                TK {(order.total + (order.couponDiscount || 0)).toFixed(2)}
                              </span>
                            )}
                            <span className="text-orange-600 font-bold text-sm">TK {order.total.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 min-w-[160px]">
                        <div className="flex items-center gap-2 mb-1 text-xs font-bold uppercase tracking-wider text-slate-700">
                          {getStatusIcon(order.status)} {order.status}
                        </div>
                        <select
                          value={order.status}
                          onChange={(e) => updateOrderStatus(order.id, e.target.value as Order['status'])}
                          className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-medium focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 shadow-xs"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Processing">Processing</option>
                          <option value="Shipped">Shipped</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Cancelled">Cancelled</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            sendOrderConfirmation({
                              id: order.id,
                              customerName: order.customerName,
                              customerPhone: order.customerPhone,
                              items: order.items,
                              shippingFee: order.shippingFee,
                              couponCode: order.couponCode,
                              couponDiscount: order.couponDiscount,
                              total: order.total
                            }, () => {
                              alert(`Order #${order.id} confirmation message copied to clipboard! Opening WhatsApp / Phone redirect...`);
                            });
                          }}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl px-3 py-2 text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Send Confirmation
                        </button>
                        <button
                          onClick={() => handleDeleteOrder(order.id)}
                          className="w-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl px-3 py-2 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Order
                        </button>
                      </div>
                    </div>
                  </div>
                )) : (
                  <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 text-slate-400 flex flex-col items-center justify-center p-6">
                    <ShoppingBag className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="text-xs font-semibold text-slate-600 mb-1">No customer orders found</p>
                    <p className="text-[11px] text-slate-400 max-w-sm mb-4">
                      {searchQuery ? `No orders matching "${searchQuery}"` : "Orders placed by customers will automatically appear here in real time."}
                    </p>
                    <button
                      onClick={handleCreateSampleOrder}
                      className="px-4 py-2 bg-[#FF8A00] hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                    >
                      + Generate Test Order
                    </button>
                  </div>
                )}
              </motion.div>
            ) : activeTab === 'coupons' ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-5"
              >
                {/* Header Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">
                      Launched Coupons ({filteredCoupons.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Create promo codes for all products or target specific items individually
                    </p>
                  </div>
                  <button
                    onClick={openLaunchCouponModal}
                    className="px-4 py-2.5 bg-[#FF8A00] hover:bg-[#e07a00] text-white font-semibold text-xs rounded-xl transition-all shadow-md shadow-orange-500/20 flex items-center gap-2 self-start sm:self-auto cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Launch Coupon
                  </button>
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Coupons</div>
                      <div className="text-xl font-bold font-mono text-slate-800 mt-1">
                        {coupons.filter(c => c.isActive && !isCouponExpired(c)).length}
                      </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Ticket className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Product-Specific</div>
                      <div className="text-xl font-bold font-mono text-slate-800 mt-1">
                        {coupons.filter(c => c.applicableProductIds && c.applicableProductIds.length > 0).length}
                      </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#FF8A00] flex items-center justify-center">
                      <Package className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Total Redemptions</div>
                      <div className="text-xl font-bold font-mono text-slate-800 mt-1">
                        {coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0)}
                      </div>
                    </div>
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Coupons List */}
                {filteredCoupons.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4">
                    {filteredCoupons.map(coupon => {
                      const expired = isCouponExpired(coupon);
                      const maxedOut = coupon.maxUses !== undefined && coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses;
                      const isStorewide = !coupon.applicableProductIds || coupon.applicableProductIds.length === 0;
                      const targetedProducts = isStorewide
                        ? []
                        : coupon.applicableProductIds
                            .map(id => products.find(p => p.id === id))
                            .filter((p): p is Product => Boolean(p));

                      return (
                        <div
                          key={coupon.id}
                          className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="space-y-2.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(coupon.code);
                                  setCopiedCouponId(coupon.id);
                                  setTimeout(() => setCopiedCouponId(null), 1500);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 text-white font-mono text-sm font-bold tracking-wider hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Click to copy coupon code"
                              >
                                <Ticket className="w-3.5 h-3.5 text-amber-400" />
                                <span>{coupon.code}</span>
                                {copiedCouponId === coupon.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3 text-slate-400" />
                                )}
                              </button>

                              <span className="px-2.5 py-1 rounded-lg bg-orange-50 text-[#FF8A00] border border-orange-200 font-mono text-xs font-bold">
                                {coupon.discountType === 'percentage'
                                  ? `${coupon.discountValue}% OFF`
                                  : `TK ${coupon.discountValue} OFF`}
                              </span>

                              {expired ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold uppercase">
                                  Expired
                                </span>
                              ) : maxedOut ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold uppercase">
                                  Limit Reached
                                </span>
                              ) : coupon.isActive ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 text-[10px] font-bold uppercase">
                                  Active
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-[10px] font-bold uppercase">
                                  Paused
                                </span>
                              )}

                              <span className="text-[11px] font-mono text-slate-500">
                                Used: <strong className="text-slate-800">{coupon.usedCount}</strong>
                                {coupon.maxUses ? ` / ${coupon.maxUses}` : ''}
                              </span>
                            </div>

                            {coupon.description && (
                              <p className="text-xs text-slate-600">{coupon.description}</p>
                            )}

                            {/* Product Targeting Display */}
                            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                                Valid For:
                              </span>
                              {isStorewide ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold uppercase">
                                  All Products (Storewide)
                                </span>
                              ) : (
                                targetedProducts.map(tp => (
                                  <span
                                    key={tp.id}
                                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold"
                                  >
                                    {tp.imageUrl && (
                                      <img src={tp.imageUrl} alt={tp.name} className="w-3.5 h-3.5 object-contain rounded" />
                                    )}
                                    {tp.name}
                                  </span>
                                ))
                              )}
                              {!isStorewide && targetedProducts.length === 0 && (
                                <span className="text-[11px] text-rose-500 font-medium">
                                  Selected product(s) no longer in catalog
                                </span>
                              )}
                            </div>

                            {/* Optional Rules Row */}
                            {(coupon.minOrderAmount || coupon.expiresAt) && (
                              <div className="flex items-center gap-4 text-[11px] font-mono text-slate-500">
                                {coupon.minOrderAmount && (
                                  <span>Min. Eligible Spend: TK {coupon.minOrderAmount}</span>
                                )}
                                {coupon.expiresAt && (
                                  <span>Expires: {coupon.expiresAt}</span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdateCoupon({ ...coupon, isActive: !coupon.isActive })}
                              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                                coupon.isActive
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200'
                                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                              }`}
                              title={coupon.isActive ? 'Pause coupon' : 'Activate coupon'}
                            >
                              <Power className="w-3.5 h-3.5" />
                              {coupon.isActive ? 'Pause' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCouponModal(coupon)}
                              className="p-2.5 bg-slate-100 hover:bg-orange-50 hover:text-orange-600 text-slate-600 rounded-xl transition-all border border-slate-200/80 cursor-pointer"
                              title="Edit coupon"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete coupon "${coupon.code}"?`)) {
                                  onDeleteCoupon(coupon.id);
                                }
                              }}
                              className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-all border border-rose-200/80 cursor-pointer"
                              title="Delete coupon"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 text-slate-400 flex flex-col items-center justify-center p-6">
                    <Ticket className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="text-xs font-semibold text-slate-600 mb-1">No coupons launched yet</p>
                    <p className="text-[11px] text-slate-400 max-w-sm mb-4">
                      Launch your first promo code and choose whether it applies storewide or only to specific products.
                    </p>
                    <button
                      onClick={openLaunchCouponModal}
                      className="px-4 py-2 bg-[#FF8A00] hover:bg-[#e07a00] text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Launch First Coupon
                    </button>
                  </div>
                )}
              </motion.div>
            ) : activeTab === 'announcement' ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6 max-w-3xl"
              >
                <div>
                  <h3 className="font-bold text-slate-800 text-base">Top Auto-Scroll Announcement Bar</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Edit the scrolling ticker message shown at the very top of your shop page.
                  </p>
                </div>

                {/* Live Preview */}
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Live Preview</span>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full uppercase ${
                      announcementForm.enabled && announcementForm.text.trim()
                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}>
                      {announcementForm.enabled && announcementForm.text.trim() ? 'Visible on Shop' : 'Hidden'}
                    </span>
                  </div>

                  {announcementForm.enabled && announcementForm.text.trim() ? (
                    <div className="w-full bg-slate-900 text-stone-200 py-2.5 overflow-hidden whitespace-nowrap rounded-xl border border-slate-800 select-none">
                      <style>{`
                        @keyframes admin-marquee-preview {
                          0% { transform: translate3d(0, 0, 0); }
                          100% { transform: translate3d(-50%, 0, 0); }
                        }
                        .animate-admin-marquee {
                          display: inline-flex;
                          width: max-content;
                          animation: admin-marquee-preview 30s linear infinite;
                        }
                      `}</style>
                      <div className="animate-admin-marquee flex items-center gap-12 text-[10px] font-mono tracking-[0.22em] uppercase font-semibold pr-12">
                        {[...Array(10)].map((_, i) => (
                          <div key={i} className="flex items-center gap-2 shrink-0">
                            {announcementForm.icon && <span className="text-orange-400">{announcementForm.icon}</span>}
                            <span>{announcementForm.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="w-full bg-slate-50 text-slate-400 text-xs font-mono py-3 text-center rounded-xl border border-dashed border-slate-200">
                      Announcement bar is currently hidden on the storefront.
                    </div>
                  )}
                </div>

                {/* Editor Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpdateAnnouncement({
                      ...announcementForm,
                      text: announcementForm.text.trim(),
                      icon: announcementForm.icon.trim(),
                    });
                    setAnnouncementSaved(true);
                    setTimeout(() => setAnnouncementSaved(false), 2500);
                  }}
                  className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs space-y-5"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Scrolling Text Message
                    </label>
                    <textarea
                      rows={3}
                      value={announcementForm.text}
                      onChange={(e) => setAnnouncementForm({ ...announcementForm, text: e.target.value })}
                      placeholder="e.g. FREE DELIVERY ON ORDERS OVER TK 1,500 • USE CODE LOOM10"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 resize-none"
                    />
                    <p className="text-[11px] text-slate-400 mt-1.5">
                      Tip: Displayed in uppercase monospace across the scrolling bar at the top of the shop.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Leading Icon / Emoji (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={8}
                      value={announcementForm.icon}
                      onChange={(e) => setAnnouncementForm({ ...announcementForm, icon: e.target.value })}
                      placeholder="✨"
                      className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                    />
                  </div>

                  <label className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                    <div>
                      <span className="text-xs font-bold text-slate-700 block">Show Announcement Bar</span>
                      <span className="text-[11px] text-slate-500">Toggle visibility at the top of the storefront</span>
                    </div>
                    <div className="relative flex items-center">
                      <input
                        type="checkbox"
                        checked={announcementForm.enabled}
                        onChange={(e) => setAnnouncementForm({ ...announcementForm, enabled: e.target.checked })}
                        className="sr-only"
                      />
                      <div className={`w-11 h-6 rounded-full transition-colors ${announcementForm.enabled ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                      <div className={`absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform ${announcementForm.enabled ? 'translate-x-5' : 'translate-x-0'} shadow-sm`}></div>
                    </div>
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setAnnouncementForm(defaultAnnouncement)}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset to Default
                    </button>

                    <div className="flex items-center gap-3">
                      {announcementSaved && (
                        <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                          <Check className="w-4 h-4" /> Saved!
                        </span>
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-[#FF8A00] hover:bg-[#e07a00] text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-md shadow-orange-500/20 flex items-center gap-2 cursor-pointer"
                      >
                        <Save className="w-4 h-4" />
                        Save Announcement
                      </button>
                    </div>
                  </div>
                </form>
              </motion.div>
            ) : activeTab === 'revenue' ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                {/* Metric Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs relative overflow-hidden flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Revenue</span>
                      <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#FF8A00] flex items-center justify-center font-bold">
                        <CreditCard className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono text-slate-800">TK {totalRevenue.toFixed(2)}</div>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                          <ArrowUpRight className="w-3 h-3" /> +14.2%
                        </span>
                        <span className="text-[10px] text-slate-400">vs last month</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs relative overflow-hidden flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Completed Orders</span>
                      <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                        <Package className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono text-slate-800">{totalOrders}</div>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                          <CheckCircle2 className="w-3 h-3" /> {orders.length} Total
                        </span>
                        <span className="text-[10px] text-slate-400">orders logged</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs relative overflow-hidden flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Average Order Value</span>
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono text-slate-800">TK {averageOrderValue.toFixed(2)}</div>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                          <Sparkles className="w-3 h-3" /> High Yield
                        </span>
                        <span className="text-[10px] text-slate-400">per transaction</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs relative overflow-hidden flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Items Sold</span>
                      <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center font-bold">
                        <ShoppingBag className="w-4 h-4" />
                      </div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold font-mono text-slate-800">{totalItemsSold} <span className="text-xs font-normal text-slate-400">pcs</span></div>
                      <div className="flex items-center gap-1.5 mt-2">
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-purple-600 font-bold bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100">
                          LoomAvenue Caps
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Main Interactive Smooth Revenue Area Chart */}
                <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
                    <div>
                      <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                        Revenue & Performance Statistics
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Client-computed trajectory based on active order records
                      </p>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-auto">
                      {/* Metric toggle pill */}
                      <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 border border-slate-200/80">
                        <button
                          onClick={() => setAnalyticsMetric('revenue')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            analyticsMetric === 'revenue' 
                              ? 'bg-white text-[#FF8A00] shadow-xs' 
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Revenue (TK)
                        </button>
                        <button
                          onClick={() => setAnalyticsMetric('orders')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                            analyticsMetric === 'orders' 
                              ? 'bg-white text-[#FF8A00] shadow-xs' 
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          Orders Count
                        </button>
                      </div>

                      {/* Year Selector */}
                      <div className="relative">
                        <select
                          value={analyticsYear}
                          onChange={(e) => setAnalyticsYear(e.target.value)}
                          className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:border-orange-500 shadow-xs cursor-pointer"
                        >
                          <option value="2026">2026</option>
                          <option value="2025">2025</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Recharts Smooth Area Curve */}
                  <div className="w-full h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={monthlyTrendData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#FF8A00" stopOpacity={0.35}/>
                            <stop offset="95%" stopColor="#FF8A00" stopOpacity={0.02}/>
                          </linearGradient>
                          <linearGradient id="colorOrders" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35}/>
                            <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                        <XAxis 
                          dataKey="month" 
                          stroke="#94A3B8" 
                          fontSize={11} 
                          tickLine={false} 
                          axisLine={false} 
                          dy={5}
                        />
                        <YAxis 
                          stroke="#94A3B8" 
                          fontSize={11} 
                          tickLine={false} 
                          axisLine={false}
                          tickFormatter={(val) => analyticsMetric === 'revenue' ? `${val}` : `${val}`}
                        />
                        <RechartsTooltip 
                          content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                              const val = payload[0].value as number;
                              return (
                                <div className="bg-slate-900 text-white rounded-xl px-4 py-2.5 shadow-xl text-xs space-y-1">
                                  <div className="font-bold text-slate-300 border-b border-slate-800 pb-1">{label} {analyticsYear}</div>
                                  <div className="text-orange-400 font-mono font-bold text-sm">
                                    {analyticsMetric === 'revenue' ? `TK ${val.toFixed(2)}` : `${val} Orders`}
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey={analyticsMetric} 
                          stroke={analyticsMetric === 'revenue' ? "#FF8A00" : "#3B82F6"} 
                          strokeWidth={3} 
                          fill={analyticsMetric === 'revenue' ? "url(#colorRevenue)" : "url(#colorOrders)"} 
                          dot={{ r: 4, fill: analyticsMetric === 'revenue' ? '#FF8A00' : '#3B82F6', stroke: '#FFF', strokeWidth: 2 }}
                          activeDot={{ r: 7, fill: analyticsMetric === 'revenue' ? '#FF8A00' : '#3B82F6', stroke: '#FFF', strokeWidth: 3 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Secondary Analytics Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Order Status Breakdown (Donut Chart) */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-bold text-slate-800 text-base">Order Status Distribution</h3>
                      <span className="text-[10px] font-mono font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        {orders.length} total
                      </span>
                    </div>

                    <div className="relative w-full h-48 flex items-center justify-center my-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={statusDistributionData}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={75}
                            paddingAngle={4}
                            dataKey="value"
                          >
                            {statusDistributionData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} stroke="#FFFFFF" strokeWidth={2} />
                            ))}
                          </Pie>
                          <RechartsTooltip 
                            content={({ active, payload }) => {
                              if (active && payload && payload.length) {
                                const data = payload[0].payload;
                                return (
                                  <div className="bg-slate-900 text-white rounded-xl px-3 py-1.5 shadow-lg text-xs font-medium">
                                    <span style={{ color: data.color }}>●</span> {data.name}: <span className="font-bold">{data.value}</span>
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>

                      {/* Donut Center Display */}
                      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                        <span className="text-2xl font-bold font-mono text-slate-800">{orders.length}</span>
                        <span className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Orders</span>
                      </div>
                    </div>

                    {/* Status Legend list */}
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      {statusDistributionData.map((item, idx) => {
                        const pct = orders.length > 0 ? ((item.value / orders.length) * 100).toFixed(0) : '0';
                        return (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                              <span className="text-slate-600 font-medium">{item.name}</span>
                            </div>
                            <div className="flex items-center gap-2 font-mono">
                              <span className="text-slate-800 font-bold">{item.value}</span>
                              <span className="text-[10px] text-slate-400">({pct}%)</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Top Performing Products Ranking & Revenue Share */}
                  <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-slate-800 text-base">Top Performing Catalog Items</h3>
                        <p className="text-xs text-slate-500">Revenue and unit distribution across cap designs</p>
                      </div>
                      <span className="text-xs text-[#FF8A00] font-bold bg-orange-50 px-2.5 py-1 rounded-lg border border-orange-100">
                        Top {topProducts.length} Items
                      </span>
                    </div>

                    <div className="space-y-3 flex-1">
                      {topProducts.length > 0 ? topProducts.map((product, idx) => {
                        const pctOfTotal = totalRevenue > 0 ? Math.min(100, Math.round((product.revenue / totalRevenue) * 100)) : 0;
                        return (
                          <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-100 hover:border-slate-200 transition-all">
                            <div className="flex items-center justify-between mb-1.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-6 h-6 rounded-lg bg-orange-100 text-[#FF8A00] font-bold text-xs flex items-center justify-center shrink-0">
                                  #{idx + 1}
                                </span>
                                <span className="font-semibold text-slate-800 text-sm truncate">{product.name}</span>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-mono font-bold text-slate-800 text-sm">TK {product.revenue.toFixed(2)}</span>
                                <span className="text-xs text-slate-400 ml-2 font-mono">({product.quantity} sold)</span>
                              </div>
                            </div>

                            {/* Revenue Share Bar */}
                            <div className="w-full bg-slate-200/80 h-2 rounded-full overflow-hidden flex">
                              <div 
                                className="bg-gradient-to-r from-amber-400 to-[#FF8A00] h-full rounded-full transition-all duration-500" 
                                style={{ width: `${pctOfTotal}%` }}
                              ></div>
                            </div>
                          </div>
                        );
                      }) : (
                        <div className="text-center py-12 text-slate-400 text-xs font-semibold">
                          No product sales recorded yet. Completed orders will automatically populate graph statistics.
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 text-right">
                      <span className="text-[10px] text-slate-400 font-mono">
                        ⚡ Computed instantly from local state • Zero database overhead
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </div>
        </main>
      </div>

      {/* Edit Item Modal */}
      <AnimatePresence>
        {editingId && editForm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="relative w-full max-w-xl bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto text-slate-800"
            >
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-bold text-xl text-slate-800">{isAdding ? 'Add New Product' : 'Edit Product Details'}</h3>
                  <p className="text-xs text-slate-500">Configure catalog information and special quantity offers</p>
                </div>
                <button 
                  onClick={() => { setEditingId(null); setEditForm(null); setIsAdding(false); }} 
                  className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full transition-all text-slate-500 hover:text-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Product Name</label>
                  <input 
                    name="name" 
                    value={editForm.name} 
                    onChange={handleChange}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-xs"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Price (TK)</label>
                  <input 
                    type="number" 
                    name="price" 
                    value={editForm.price} 
                    onChange={handleChange}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 font-mono focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-xs"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Image URL</label>
                  <input 
                    name="imageUrl" 
                    value={editForm.imageUrl} 
                    onChange={handleChange}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Additional Images (One URL per line)</label>
                  <textarea 
                    name="additionalImages" 
                    value={editForm.additionalImages?.join('\n') || ''} 
                    onChange={(e) => {
                      if (!editForm) return;
                      const urls = e.target.value.split('\n');
                      setEditForm({ ...editForm, additionalImages: urls });
                    }}
                    rows={3}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all resize-none shadow-xs"
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select
                    name="category"
                    value={editForm.category}
                    onChange={handleChange}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-xs"
                  >
                    <option value="worn-textiles">Loom Avenue Caps</option>
                    <option value="earth-clay">New Era Mastercopy</option>
                    <option value="fitted-caps">Fitted Caps</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
                  <textarea 
                    name="description" 
                    value={editForm.description} 
                    onChange={handleChange}
                    rows={3}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all resize-none shadow-xs"
                  />
                </div>
                
                <label className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                  <span className="text-xs font-bold text-slate-700">Available in Stock</span>
                  <div className="relative flex items-center">
                    <input 
                      type="checkbox" 
                      name="inStock" 
                      checked={editForm.inStock} 
                      onChange={handleChange}
                      className="sr-only" 
                    />
                    <div className={`w-11 h-6 rounded-full transition-colors ${editForm.inStock ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                    <div className={`absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform ${editForm.inStock ? 'translate-x-5' : 'translate-x-0'} shadow-sm`}></div>
                  </div>
                </label>

                {/* Size Stock Management Section */}
                {(editForm.category === 'fitted-caps' || editForm.category?.toLowerCase().includes('fitted')) ? (
                  <div className="p-4 bg-amber-500/10 border border-amber-300/70 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-800 uppercase flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#FF8A00]" />
                          <span>Fitted Size Stock (56cm, 57cm, 58cm)</span>
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Click each size card to toggle between In Stock and Stock Out.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      {[
                        { size: '56cm', label: 'Circumference 56 cm (~7)' },
                        { size: '57cm', label: 'Circumference 57 cm (~7 1/8)' },
                        { size: '58cm', label: 'Circumference 58 cm (~7 1/4)' }
                      ].map(({ size, label }) => {
                        const inStock = editForm.sizeStock?.[size] !== false && editForm.inStock;

                        return (
                          <div
                            key={size}
                            onClick={() => {
                              const currentStock = editForm.sizeStock || { '56cm': true, '57cm': true, '58cm': true };
                              const nextVal = !inStock;
                              const updatedStock = { ...currentStock, [size]: nextVal };
                              const anyInStock = Object.values(updatedStock).some(v => v === true);
                              setEditForm({
                                ...editForm,
                                sizes: ['56cm', '57cm', '58cm'],
                                sizeStock: updatedStock,
                                inStock: anyInStock
                              });
                            }}
                            className={`p-3 rounded-xl border cursor-pointer transition-all flex flex-col justify-between shadow-xs select-none ${
                              inStock
                                ? 'bg-emerald-50 border-emerald-300 hover:border-emerald-400'
                                : 'bg-red-50 border-red-300 hover:border-red-400'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-sm text-slate-800">Size {size}</span>
                              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                                inStock
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-red-600 text-white'
                              }`}>
                                {inStock ? 'In Stock' : 'Stock Out'}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 mt-1">
                              {label}
                            </span>
                            <div className="mt-2 text-[10px] font-semibold text-slate-600 flex items-center gap-1">
                              <span className="underline">Click to toggle</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-600">Available Sizes (Comma separated)</label>
                    <input
                      value={editForm.sizes.join(', ')}
                      onChange={(e) => {
                        const parsed = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                        setEditForm({ ...editForm, sizes: parsed });
                      }}
                      placeholder="S, M, L, XL or One Size"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20 transition-all shadow-xs"
                    />
                  </div>
                )}

                {/* Offer Management Section */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">Bundle & Special Offers</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!editForm) return;
                        const newOffer: import('../types').Offer = {
                          id: `off-${Date.now()}`,
                          title: 'NEW OFFER',
                          quantity: 2,
                          freeShipping: false
                        };
                        setEditForm({ ...editForm, offers: [...(editForm.offers || []), newOffer] });
                      }}
                      className="text-xs text-orange-600 font-bold hover:text-orange-700 flex items-center gap-1 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-lg border border-orange-200 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Offer
                    </button>
                  </div>

                  {editForm.offers?.map((offer, idx) => (
                    <div key={offer.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 relative group">
                      <button
                        type="button"
                        onClick={() => {
                          const newOffers = editForm.offers?.filter(o => o.id !== offer.id);
                          setEditForm({ ...editForm, offers: newOffers });
                        }}
                        className="absolute top-3 right-3 text-slate-400 hover:text-rose-600 p-1 bg-white rounded-lg border border-slate-200 transition-colors"
                        title="Delete Offer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      
                      <div className="grid grid-cols-2 gap-3 pr-8">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Offer Title</label>
                          <input
                            value={offer.title}
                            onChange={e => {
                              const newOffers = [...(editForm.offers || [])];
                              newOffers[idx].title = e.target.value;
                              setEditForm({ ...editForm, offers: newOffers });
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Total Caps Quantity</label>
                          <input
                            type="number"
                            value={offer.quantity}
                            onChange={e => {
                              const newOffers = [...(editForm.offers || [])];
                              newOffers[idx].quantity = parseInt(e.target.value) || 1;
                              setEditForm({ ...editForm, offers: newOffers });
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Discount %</label>
                          <input
                            type="number"
                            value={offer.discountPercentage || ''}
                            onChange={e => {
                              const newOffers = [...(editForm.offers || [])];
                              newOffers[idx].discountPercentage = e.target.value ? parseFloat(e.target.value) : undefined;
                              setEditForm({ ...editForm, offers: newOffers });
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
                            placeholder="e.g. 15"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Fixed Discount (TK)</label>
                          <input
                            type="number"
                            value={offer.fixedDiscount || ''}
                            onChange={e => {
                              const newOffers = [...(editForm.offers || [])];
                              newOffers[idx].fixedDiscount = e.target.value ? parseFloat(e.target.value) : undefined;
                              setEditForm({ ...editForm, offers: newOffers });
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
                            placeholder="e.g. 200"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Badge Text</label>
                          <input
                            value={offer.badgeText || ''}
                            onChange={e => {
                              const newOffers = [...(editForm.offers || [])];
                              newOffers[idx].badgeText = e.target.value;
                              setEditForm({ ...editForm, offers: newOffers });
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
                            placeholder="e.g. MOST POPULAR 🔥"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Badge Color</label>
                          <input
                            value={offer.badgeColor || ''}
                            onChange={e => {
                              const newOffers = [...(editForm.offers || [])];
                              newOffers[idx].badgeColor = e.target.value;
                              setEditForm({ ...editForm, offers: newOffers });
                            }}
                            className="w-full bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800"
                            placeholder="e.g. bg-black text-white"
                          />
                        </div>
                      </div>
                      
                      <label className="flex items-center gap-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={offer.freeShipping}
                          onChange={e => {
                            const newOffers = [...(editForm.offers || [])];
                            newOffers[idx].freeShipping = e.target.checked;
                            setEditForm({ ...editForm, offers: newOffers });
                          }}
                          className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                        />
                        <span className="text-xs font-semibold text-slate-700">Free Shipping Included</span>
                      </label>
                    </div>
                  ))}
                </div>

              </div>
              
              <button 
                type="button"
                onClick={handleSave}
                className="w-full mt-8 bg-[#FF8A00] hover:bg-[#e07a00] text-white font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl transition-all shadow-md shadow-orange-500/20 flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" /> Save Changes
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Launch / Edit Coupon Modal */}
      <AnimatePresence>
        {couponModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="relative w-full max-w-xl bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto text-slate-800"
            >
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-bold text-xl text-slate-800">
                    {editingCouponId ? 'Edit Coupon Campaign' : 'Launch New Coupon'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configure discount value and choose eligible products
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCouponModalOpen(false)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 rounded-full transition-all text-slate-500 hover:text-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveCoupon} className="space-y-4">
                {/* Code & Generate */}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Coupon Code</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      placeholder="e.g. LOOM20"
                      value={couponForm.code}
                      onChange={e => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase().replace(/\s+/g, '') })}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-mono font-bold uppercase text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00] focus:ring-2 focus:ring-orange-500/20"
                    />
                    <button
                      type="button"
                      onClick={generateRandomCouponCode}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 transition-colors shrink-0 cursor-pointer"
                    >
                      Auto-Generate
                    </button>
                  </div>
                </div>

                {/* Discount Type & Value */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Discount Type</label>
                    <select
                      value={couponForm.discountType}
                      onChange={e => setCouponForm({ ...couponForm, discountType: e.target.value as 'percentage' | 'fixed' })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (TK)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {couponForm.discountType === 'percentage' ? 'Discount (%)' : 'Discount (TK)'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      max={couponForm.discountType === 'percentage' ? '100' : undefined}
                      required
                      value={couponForm.discountValue}
                      onChange={e => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-mono text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                    />
                  </div>
                </div>

                {/* Product Applicability Selector */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <label className="block text-xs font-bold text-slate-700">
                    Which Products Can Use This Coupon?
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCouponForm({ ...couponForm, scope: 'all' })}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        couponForm.scope === 'all'
                          ? 'bg-orange-50 border-[#FF8A00] text-slate-900 ring-2 ring-orange-500/15'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">All Products (Storewide)</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Applies to every item in catalog</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCouponForm({ ...couponForm, scope: 'specific' })}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        couponForm.scope === 'specific'
                          ? 'bg-orange-50 border-[#FF8A00] text-slate-900 ring-2 ring-orange-500/15'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold">Specific Products Only</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Select exact products below</div>
                    </button>
                  </div>

                  {couponForm.scope === 'specific' && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-200/80">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          placeholder="Filter products..."
                          value={couponProductSearch}
                          onChange={e => setCouponProductSearch(e.target.value)}
                          className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-[#FF8A00]"
                        />
                        <button
                          type="button"
                          onClick={() => setCouponForm(prev => ({ ...prev, applicableProductIds: products.map(p => p.id) }))}
                          className="text-[11px] font-semibold text-orange-600 hover:underline px-1.5 cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setCouponForm(prev => ({ ...prev, applicableProductIds: [] }))}
                          className="text-[11px] font-semibold text-slate-500 hover:underline px-1.5 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>

                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                        {products
                          .filter(p => p.name.toLowerCase().includes(couponProductSearch.toLowerCase()))
                          .map(prod => {
                            const selected = couponForm.applicableProductIds.includes(prod.id);
                            return (
                              <label
                                key={prod.id}
                                className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border cursor-pointer transition-all ${
                                  selected
                                    ? 'bg-white border-[#FF8A00] shadow-xs'
                                    : 'bg-white/70 border-slate-200/80 hover:bg-white'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() => toggleCouponProduct(prod.id)}
                                    className="rounded border-slate-300 text-[#FF8A00] focus:ring-[#FF8A00]"
                                  />
                                  {prod.imageUrl && (
                                    <img
                                      src={prod.imageUrl}
                                      alt={prod.name}
                                      className="w-8 h-8 rounded-lg object-contain bg-slate-50 border border-slate-100 shrink-0"
                                    />
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-800 truncate">{prod.name}</div>
                                    <div className="text-[10px] text-slate-400 font-mono">{prod.category}</div>
                                  </div>
                                </div>
                                <span className="text-xs font-mono font-bold text-slate-700 shrink-0">
                                  TK {prod.price.toFixed(0)}
                                </span>
                              </label>
                            );
                          })}
                      </div>

                      <div className="text-[11px] font-mono text-slate-500">
                        Selected: <strong className="text-slate-800">{couponForm.applicableProductIds.length}</strong> product(s)
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional Limits */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Min. Spend (TK)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Optional"
                      value={couponForm.minOrderAmount}
                      onChange={e => setCouponForm({ ...couponForm, minOrderAmount: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Usage Limit</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Unlimited"
                      value={couponForm.maxUses}
                      onChange={e => setCouponForm({ ...couponForm, maxUses: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Expiry Date</label>
                    <input
                      type="date"
                      value={couponForm.expiresAt}
                      onChange={e => setCouponForm({ ...couponForm, expiresAt: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Campaign Note (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Launch week special for Fitted Caps"
                    value={couponForm.description}
                    onChange={e => setCouponForm({ ...couponForm, description: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-xs text-slate-800 focus:outline-none focus:bg-white focus:border-[#FF8A00]"
                  />
                </div>

                <label className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
                  <span className="text-xs font-bold text-slate-700">Activate Coupon Immediately</span>
                  <div className="relative flex items-center">
                    <input
                      type="checkbox"
                      checked={couponForm.isActive}
                      onChange={e => setCouponForm({ ...couponForm, isActive: e.target.checked })}
                      className="sr-only"
                    />
                    <div className={`w-11 h-6 rounded-full transition-colors ${couponForm.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
                    <div className={`absolute left-1 top-1 w-4 h-4 rounded-full bg-white transition-transform ${couponForm.isActive ? 'translate-x-5' : 'translate-x-0'} shadow-sm`}></div>
                  </div>
                </label>

                {couponError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-600">
                    {couponError}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full mt-4 bg-[#FF8A00] hover:bg-[#e07a00] text-white font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl transition-all shadow-md shadow-orange-500/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  {editingCouponId ? 'Update Coupon' : 'Launch Coupon'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
