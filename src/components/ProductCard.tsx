/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { Plus, Eye, ShoppingBag } from 'lucide-react';
import { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onView: (product: Product) => void;
  onQuickAdd: (product: Product, size: string) => void;
  key?: string;
}

export default function ProductCard({ product, onView, onQuickAdd }: ProductCardProps) {
  const defaultSize = product.sizes[0] || 'One Size';
  // Compute fake original price for the UI based on 7% discount (product.price is the 93%)
  const originalPrice = product.price / 0.93;

  return (
    <motion.div
      layout
      id={`product-card-${product.id}`}
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.6, ease: [0.215, 0.61, 0.355, 1] }}
      className="group relative flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden cursor-pointer shadow-2xl hover:shadow-[0_0_40px_rgba(255,255,255,0.1)] hover:border-white/30 transition-all duration-500"
      onClick={() => onView(product)}
    >
      {/* Target Image Container */}
      <div className="relative w-full aspect-[4/5] sm:aspect-square bg-white/5 flex flex-col justify-center items-center">
        {/* Prominent Stock Out Badge */}
        {!product.inStock && (
          <div className="absolute top-3.5 left-3.5 z-20">
            <span className="px-3 py-1.5 bg-red-600 text-white text-[10px] sm:text-[11px] font-mono font-bold tracking-widest uppercase rounded-lg shadow-xl border border-red-400/40 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              Stock Out
            </span>
          </div>
        )}

        <img
          src={product.imageUrl}
          alt={product.name}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-contain p-6 sm:p-8 transition-transform duration-700 ease-out group-hover:scale-110 drop-shadow-2xl ${
            !product.inStock ? 'opacity-70 grayscale-[25%]' : ''
          }`}
          loading="lazy"
        />

        {/* Hover Fast Actions Bar */}
        <div className="absolute bottom-4 left-4 right-4 flex items-center justify-center gap-2 translate-y-8 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300 z-10">
          {product.inStock ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onQuickAdd(product, defaultSize);
              }}
              className="px-6 py-3 bg-white/10 backdrop-blur-xl border border-white/20 text-white text-[10px] sm:text-xs font-mono tracking-widest uppercase rounded-xl shadow-xl hover:bg-white/20 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 flex items-center gap-2 w-full justify-center"
            >
              <Plus className="w-4 h-4" />
              <span>Add to Cart</span>
            </button>
          ) : (
            <span className="px-6 py-3 bg-red-600/90 backdrop-blur-xl border border-red-400/30 text-white text-[10px] sm:text-xs font-mono font-bold tracking-widest uppercase rounded-xl shadow-xl w-full text-center">
              Stock Out
            </span>
          )}
        </div>
      </div>

      {/* Info labels */}
      <div className="p-5 flex-1 flex flex-col justify-between bg-gradient-to-b from-transparent to-black/40">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[9px] font-mono text-white/40 tracking-widest uppercase block truncate">
              {product.category.replace('-', ' ')}
            </span>
            {!product.inStock && (
              <span className="px-2 py-0.5 bg-red-600 text-white text-[9px] font-mono font-bold tracking-wider uppercase rounded shrink-0 shadow-xs">
                Stock Out
              </span>
            )}
          </div>
          <h3 className="font-serif italic text-base sm:text-lg text-white/90 leading-tight mb-3 line-clamp-2">
            {product.name}
          </h3>
        </div>

        <div className="flex items-center justify-between gap-2.5 flex-wrap pt-3 border-t border-white/10">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs sm:text-sm text-white/40 line-through">
              TK {originalPrice.toFixed(0)}
            </span>
            <span className="font-mono font-bold text-sm sm:text-base text-[#e8dcc4]">
              NOW TK {product.price.toFixed(0)}
            </span>
          </div>
          {!product.inStock && (
            <span className="text-[10px] font-mono font-bold text-red-400 uppercase tracking-wider">
              Out of Stock
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
