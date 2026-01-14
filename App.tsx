
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Product, Notification } from './types';
import { INITIAL_PRODUCTS, ADMIN_PASSWORD } from './constants';
import Header from './components/Header';
import Hero from './components/Hero';
import ProductGrid from './components/ProductGrid';
import Footer from './components/Footer';
import WhatsAppButton from './components/WhatsAppButton';
import PasswordModal from './components/PasswordModal';
import AdminPanel from './components/AdminPanel';
import ShoppingCart from './components/ShoppingCart';
import UpdatePrompt from './components/UpdatePrompt';
import DeleteConfirmModal from './components/DeleteConfirmModal';
import NotificationCenter from './components/NotificationCenter';
import Dashboard from './components/Dashboard';
import ProductDetailModal from './components/ProductDetailModal';
import { CheckCircleIcon, InformationCircleIcon, CodeBracketIcon } from './components/Icons';
import { GoogleGenAI, Type } from '@google/genai';
import Chatbot from './components/Chatbot';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const DevModeBanner: React.FC = () => {
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-yellow-500 text-gray-900 px-4 py-2 text-center text-sm z-50 flex items-center justify-center space-x-2 rtl:space-x-reverse">
      <CodeBracketIcon className="w-5 h-5" />
      <p>
        <span className="font-bold">وضع المطورين مفعل.</span>
        <span> اضغط </span>
        <kbd className="px-2 py-1 text-xs font-semibold text-gray-800 bg-gray-100 border border-gray-200 rounded-lg">Alt</kbd>
        <span> + </span>
        <kbd className="px-2 py-1 text-xs font-semibold text-gray-800 bg-gray-100 border border-gray-200 rounded-lg">M</kbd>
        <span> لإخفاء أدوات المشرف.</span>
      </p>
    </div>
  );
};

const App: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cart, setCart] = useState<Map<string, number>>(new Map());
  
  const [showUpdatePrompt, setShowUpdatePrompt] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [visitorCount, setVisitorCount] = useState(0);
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [productToDeleteId, setProductToDeleteId] = useState<string | null>(null);
  const [isDevMode, setIsDevMode] = useState(() => localStorage.getItem('isDevMode') === 'true');
  const [productViews, setProductViews] = useState<Record<string, number>>({});
  const [isSyncing, setIsSyncing] = useState(false);

  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [recommendations, setRecommendations] = useState<Product[]>([]);
  const [isLoadingRecs, setIsLoadingRecs] = useState(false);
  const [isChatbotOpen, setIsChatbotOpen] = useState(false);

  // Function to sync with remote source
  const syncWithServer = useCallback(async (isInitial = false) => {
    setIsSyncing(true);
    try {
      const response = await fetch('products.json', { cache: 'no-store' });
      if (response.ok) {
        const remoteProducts = await response.json();
        const localHash = JSON.stringify(products);
        const remoteHash = JSON.stringify(remoteProducts);

        if (remoteHash !== localHash) {
          setProducts(remoteProducts);
          if (!isInitial) {
            addNotification('تم تحديث قائمة المنتجات تلقائياً من المركز.', 'info');
          }
        }
      }
    } catch (error) {
      console.log('Central sync file not found, using local storage.');
    } finally {
      setIsSyncing(false);
    }
  }, [products]);

  // Initial load and setup polling
  useEffect(() => {
    const loadInitialData = async () => {
      const storedProducts = localStorage.getItem('products');
      if (storedProducts) {
        setProducts(JSON.parse(storedProducts));
      } else {
        setProducts(INITIAL_PRODUCTS);
      }
      await syncWithServer(true);
    };

    loadInitialData();

    const pollInterval = setInterval(() => {
      syncWithServer();
    }, 120000);

    return () => clearInterval(pollInterval);
  }, []);

  // Simplified Service Worker Registration to handle origin/URL issues
  useEffect(() => {
    const registerServiceWorker = async () => {
      if ('serviceWorker' in navigator) {
        try {
          // Register using a relative path which the browser will resolve correctly
          // based on the current page's origin and location.
          const registration = await navigator.serviceWorker.register('service-worker.ts', {
            type: 'module'
          });

          registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  setWaitingWorker(installingWorker);
                  setShowUpdatePrompt(true);
                }
              };
            }
          };
        } catch (error) {
          console.error('Service Worker registration failed:', error);
        }
      }
    };

    if (document.readyState === 'complete') {
      registerServiceWorker();
    } else {
      window.addEventListener('load', registerServiceWorker);
      return () => window.removeEventListener('load', registerServiceWorker);
    }
  }, []);
  
  useEffect(() => {
    localStorage.setItem('isDevMode', String(isDevMode));
  }, [isDevMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'KeyM') {
        e.preventDefault();
        setIsDevMode(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      setShowUpdatePrompt(false);
    }
  };

  useEffect(() => {
    const storedCart = localStorage.getItem('cart');
    if (storedCart) setCart(new Map(JSON.parse(storedCart)));
    
    const storedViews = localStorage.getItem('productViews');
    if(storedViews) setProductViews(JSON.parse(storedViews));

    const hasVisited = localStorage.getItem('dreamweight_has_visited');
    let currentCount = parseInt(localStorage.getItem('dreamweight_visitor_count') || '0', 10);
    if (!hasVisited) {
      localStorage.setItem('dreamweight_has_visited', 'true');
      currentCount++;
      localStorage.setItem('dreamweight_visitor_count', currentCount.toString());
    }
    setVisitorCount(currentCount);
  }, []);

  useEffect(() => {
    localStorage.setItem('products', JSON.stringify(products));
  }, [products]);
  
  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(Array.from(cart.entries())));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('productViews', JSON.stringify(productViews));
  }, [productViews]);

  const addNotification = useCallback((message: string, type: 'success' | 'info' = 'info') => {
    const id = new Date().getTime();
    const icon = type === 'success' 
      ? <CheckCircleIcon className="w-6 h-6 text-green-400" />
      : <InformationCircleIcon className="w-6 h-6 text-blue-400" />;

    setNotifications(prev => [...prev, { id, message, type, icon }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  }, []);

  const handleAdminClick = () => setIsPasswordModalOpen(true);

  const handlePasswordSubmit = (password: string) => {
    if (password === ADMIN_PASSWORD) {
      setIsAdmin(true);
      setIsPasswordModalOpen(false);
      setPasswordError('');
      addNotification('تم تسجيل الدخول كمشرف بنجاح.', 'success');
    } else {
      setPasswordError('كلمة المرور غير صحيحة.');
    }
  };

  const handleLogout = () => {
    setIsAdmin(false);
    addNotification('تم تسجيل الخروج.');
  };

  const handleEditProduct = (product: Product) => {
    setEditingProduct(product);
    setIsAdminPanelOpen(true);
  };

  const handleAddNewProduct = () => {
    setEditingProduct(null);
    setIsAdminPanelOpen(true);
  };

  const handleSaveProduct = (productData: Omit<Product, 'id'> & { id?: string }) => {
    const isEditing = !!productData.id;
    if (isEditing) {
      setProducts(products.map(p => p.id === productData.id ? { ...p, ...productData } as Product : p));
    } else {
      const newProduct: Product = { ...productData, id: new Date().getTime().toString() };
      setProducts([newProduct, ...products]);
    }
    setIsAdminPanelOpen(false);
    setEditingProduct(null);
    addNotification(isEditing ? 'تم تحديث المنتج. تذكر "نشر التغييرات" ليراها الجميع.' : 'تمت إضافة المنتج. تذكر "نشر التغييرات".', 'success');
  };
  
  const handleDeleteProduct = (productId: string) => setProductToDeleteId(productId);
  
  const confirmDeleteProduct = () => {
    if (!productToDeleteId) return;
    setProducts(products.filter(p => p.id !== productToDeleteId));
    setProductToDeleteId(null);
    addNotification('تم حذف المنتج. يرجى "نشر التغييرات" لتحديث المتجر للجميع.', 'success');
  };

  const handleAddToCart = (productId: string) => {
    setCart(prevCart => {
      const newCart = new Map(prevCart);
      const currentQuantity = newCart.get(productId) || 0;
      newCart.set(productId, (currentQuantity as number) + 1);
      return newCart;
    });
  };

  const handleUpdateCartQuantity = (productId: string, quantity: number) => {
    setCart(prevCart => {
      const newCart = new Map(prevCart);
      if (quantity <= 0) newCart.delete(productId);
      else newCart.set(productId, quantity);
      return newCart;
    });
  };

  const handleClearCart = () => {
    setCart(new Map());
    setIsCartOpen(false);
  };
  
  const handleViewProduct = useCallback(async (product: Product) => {
    setProductViews(prevViews => ({ ...prevViews, [product.id]: (prevViews[product.id] || 0) + 1 }));
    setViewingProduct(product);
    setRecommendations([]);
    setIsLoadingRecs(true);
    try {
      const allOtherProducts = products.filter(p => p.id !== product.id).map(p => ({ id: p.id, name: p.name, description: p.description }));
      const prompt = `Based on "${product.name}", suggest 3 similar products. Return JSON object with "recommended_ids" array. Products: ${JSON.stringify(allOtherProducts)}`;
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: { recommended_ids: { type: Type.ARRAY, items: { type: Type.STRING } } }
          }
        }
      });
      const resultJson = JSON.parse(response.text);
      const foundProducts = (resultJson.recommended_ids || []).map((id: string) => products.find(p => p.id === id)).filter(Boolean);
      setRecommendations(foundProducts as Product[]);
    } catch (error) {
      console.error("Recommendations error", error);
    } finally {
      setIsLoadingRecs(false);
    }
  }, [products]);

  const handleGenerateDescription = async (productName: string): Promise<string> => {
    if (!productName) return '';
    setIsGeneratingDescription(true);
    try {
      const prompt = `Write a compelling 50-word product description in Arabic for "${productName}" for a Saudi fitness brand.`;
      const response = await ai.models.generateContent({ model: 'gemini-3-flash-preview', contents: prompt });
      return response.text.trim();
    } catch (error) {
        return '';
    } finally {
        setIsGeneratingDescription(false);
    }
  };

  const handleExportData = () => {
    const dataStr = JSON.stringify(products, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `products.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addNotification('تم إنشاء ملف التزامن. قم برفعه على الاستضافة ليرى الجميع التعديلات.', 'success');
  };

  const handleImportData = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const importedProducts = JSON.parse(e.target?.result as string);
        if (window.confirm('استبدال جميع المنتجات؟')) {
          setProducts(importedProducts);
          addNotification('تم الاستيراد بنجاح.', 'success');
        }
      } catch (error) {
        addNotification('خطأ في الملف.', 'info');
      }
    };
    reader.readAsText(file);
  };

  const cartItemCount = Array.from(cart.values()).reduce((sum: number, quantity: number) => sum + quantity, 0);

  return (
    <div className="bg-gray-900 text-white min-h-screen font-sans" dir="rtl">
      {(isDevMode && isAdmin) || isSyncing ? <NotificationCenter notifications={notifications} /> : null}
      <Header
        onAdminClick={handleAdminClick}
        isAdmin={isAdmin}
        onLogout={handleLogout}
        cartItemCount={cartItemCount}
        onCartClick={() => setIsCartOpen(true)}
        visitorCount={visitorCount}
        onDashboardClick={() => setIsDashboardOpen(true)}
        isDevMode={isDevMode}
        isSyncing={isSyncing}
      />
      <main>
        <Hero />
        <ProductGrid
          products={products}
          isAdmin={isAdmin}
          onEdit={handleEditProduct}
          onDelete={handleDeleteProduct}
          onAddToCart={handleAddToCart}
          onAddNew={handleAddNewProduct}
          cart={cart}
          onUpdateQuantity={handleUpdateCartQuantity}
          isDevMode={isDevMode}
          onView={handleViewProduct}
        />
      </main>
      <Footer />
      {!isChatbotOpen && <WhatsAppButton phoneNumber="966580154064" />}

      {isDevMode && isPasswordModalOpen && <PasswordModal onClose={() => setIsPasswordModalOpen(false)} onSubmit={handlePasswordSubmit} error={passwordError} />}
      {isDevMode && productToDeleteId && <DeleteConfirmModal onClose={() => setProductToDeleteId(null)} onConfirm={confirmDeleteProduct} />}
      {isDevMode && isAdminPanelOpen && <AdminPanel product={editingProduct} onClose={() => setIsAdminPanelOpen(false)} onSave={handleSaveProduct} onGenerateDescription={handleGenerateDescription} isGeneratingDescription={isGeneratingDescription} />}
      {isDevMode && isDashboardOpen && <Dashboard onClose={() => setIsDashboardOpen(false)} stats={{ visitorCount, productCount: products.length, products, productViews }} onExport={handleExportData} onImport={handleImportData} />}
      {viewingProduct && <ProductDetailModal product={viewingProduct} onClose={() => setViewingProduct(null)} cart={cart} onUpdateQuantity={handleUpdateCartQuantity} onViewProduct={handleViewProduct} recommendations={recommendations} isLoadingRecs={isLoadingRecs} />}
      <ShoppingCart isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} cart={cart} products={products} onUpdateQuantity={handleUpdateCartQuantity} onClearCart={handleClearCart} />
      {showUpdatePrompt && <UpdatePrompt onUpdate={handleUpdate} />}
      {isDevMode && <DevModeBanner />}
      <Chatbot products={products} isOpen={isChatbotOpen} onToggle={() => setIsChatbotOpen(prev => !prev)} />
    </div>
  );
};

export default App;
