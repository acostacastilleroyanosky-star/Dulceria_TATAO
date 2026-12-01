import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { ProductsListTab } from './products/ProductsListTab';
import { RecipesTab } from './products/RecipesTab';
import { Cake, BookOpen } from 'lucide-react';

type SubMenuTab = 'dulces' | 'recetas';

export const ProductsView: React.FC = () => {
  const { data, currentModule, outOfStockRecetasCount } = useApp();

  const [activeTab, setActiveTab] = useState<SubMenuTab>(() => {
    if (currentModule === 'Recetas') return 'recetas';
    return 'dulces';
  });

  // Keep activeTab in sync with sidebar navigation
  useEffect(() => {
    if (currentModule === 'Recetas') setActiveTab('recetas');
    else if (currentModule === 'Productos') setActiveTab('dulces');
  }, [currentModule]);

  const totalProductos = data.productos.length;
  const totalRecetas = (data.recetas || []).length;

  return (
    <div className="space-y-4 pb-12">
      {/* Sub-navegación: 2 Submenús (Productos y Recetas) */}
      <div className="bg-white border border-gray-200 rounded-lg p-1.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('dulces')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'dulces'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-slate-100'
            }`}
          >
            <Cake className="w-4 h-4" />
            <span>Productos</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/70 text-gray-800">
              {totalProductos}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('recetas')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'recetas'
                ? 'bg-amber-500 text-slate-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Recetas</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/70 text-gray-800">
              {totalRecetas}
            </span>
            {outOfStockRecetasCount > 0 && (
              <span
                className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-rose-600 text-white"
                title={`${outOfStockRecetasCount} receta(s) con material agotado`}
              >
                {outOfStockRecetasCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Render modular tab content */}
      {activeTab === 'dulces' && <ProductsListTab />}
      {activeTab === 'recetas' && <RecipesTab />}
    </div>
  );
};
