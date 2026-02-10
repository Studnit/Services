
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { CustomerInfo, ServiceItem, InvoiceData } from './types';
import { SERVICE_OPTIONS } from './constants';

const App: React.FC = () => {
  // 1. SAFE STATE INITIALIZATION
  const getSafeStorage = (key: string, defaultValue: any) => {
    try {
      const saved = localStorage.getItem(key);
      if (saved === null) return defaultValue;
      return JSON.parse(saved);
    } catch (e) {
      console.error(`Error loading ${key} from storage`, e);
      return defaultValue;
    }
  };

  const [invoiceId, setInvoiceId] = useState<number>(() => {
    const saved = localStorage.getItem('ccs_last_id');
    return saved ? parseInt(saved) : 1001;
  });

  const [customer, setCustomer] = useState<CustomerInfo>(() => 
    getSafeStorage('ccs_active_draft_customer', { name: '', vehicleNo: '', mobileNo: '' })
  );

  const [items, setItems] = useState<ServiceItem[]>(() => 
    getSafeStorage('ccs_active_draft_items', [{ id: uuidv4(), description: '', quantity: 1, rate: 0 }])
  );

  const [gstEnabled, setGstEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('ccs_active_draft_gst');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [invoiceDate, setInvoiceDate] = useState<string>(() => 
    localStorage.getItem('ccs_active_draft_date') || 
    new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  );

  const [history, setHistory] = useState<InvoiceData[]>(() => 
    getSafeStorage('ccs_history', [])
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // 2. PERSISTENCE
  useEffect(() => {
    localStorage.setItem('ccs_active_draft_customer', JSON.stringify(customer));
    localStorage.setItem('ccs_active_draft_items', JSON.stringify(items));
    localStorage.setItem('ccs_active_draft_gst', JSON.stringify(gstEnabled));
    localStorage.setItem('ccs_active_draft_date', invoiceDate);
  }, [customer, items, gstEnabled, invoiceDate]);

  useEffect(() => {
    localStorage.setItem('ccs_history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem('ccs_last_id', invoiceId.toString());
  }, [invoiceId]);

  // 3. ROBUST CALCULATIONS
  const subTotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const q = Number(item.quantity) || 0;
      const r = Number(item.rate) || 0;
      return sum + (q * r);
    }, 0);
  }, [items]);

  const taxAmount = useMemo(() => {
    return gstEnabled ? subTotal * 0.18 : 0;
  }, [subTotal, gstEnabled]);

  const grandTotal = subTotal + taxAmount;

  // 4. ACTIONS
  const addRow = () => {
    setItems(prev => [...prev, { id: uuidv4(), description: '', quantity: 1, rate: 0 }]);
  };

  const removeRow = (id: string) => {
    setItems(prev => prev.length > 1 ? prev.filter(item => item.id !== id) : [{ id: uuidv4(), description: '', quantity: 1, rate: 0 }]);
  };

  const updateItem = (id: string, field: keyof ServiceItem, value: any) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const startNewInvoice = () => {
    const lastSavedId = parseInt(localStorage.getItem('ccs_last_id') || '1001');
    setInvoiceId(lastSavedId);
    setCustomer({ name: '', vehicleNo: '', mobileNo: '' });
    setItems([{ id: uuidv4(), description: '', quantity: 1, rate: 0 }]);
    setInvoiceDate(new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }));
    setGstEnabled(true);
    setShowHistory(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    if (window.confirm("Clear current draft? Unsaved changes will be lost.")) {
      startNewInvoice();
    }
  };

  const saveToHistory = useCallback(() => {
    const newRecord: InvoiceData = {
      id: uuidv4(),
      invoiceId,
      date: invoiceDate,
      customer: { ...customer },
      items: [...items],
      gstEnabled,
      grandTotal
    };

    setHistory(prev => {
      const filtered = prev.filter(h => h.invoiceId !== invoiceId);
      return [newRecord, ...filtered].slice(0, 100);
    });
  }, [invoiceId, customer, items, invoiceDate, gstEnabled, grandTotal]);

  const generatePDF = async () => {
    const element = document.getElementById('invoice-capture');
    // @ts-ignore
    const html2pdf = window.html2pdf;

    if (!element || isGenerating) return;
    if (!html2pdf) {
      alert("PDF library not loaded. Please check your internet connection.");
      return;
    }

    if (!customer.name.trim() || !customer.vehicleNo.trim()) {
      alert("Please fill in Customer Name and Vehicle Number.");
      return;
    }

    try {
      setIsGenerating(true);
      
      // Wait for React to potentially re-render if we were to use state-based printing flags
      await new Promise(resolve => setTimeout(resolve, 300));

      const opt = {
        margin: 0,
        filename: `CCS_${invoiceId}_${customer.name.replace(/[^a-z0-9]/gi, '_')}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
          scale: 2, 
          useCORS: true, 
          letterRendering: true,
          scrollY: -window.scrollY // Fix for offset capture
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      await html2pdf().set(opt).from(element).save();
      
      saveToHistory();
      setInvoiceId(prev => prev + 1);
      
      alert(`Invoice #CCS-${invoiceId} generated and saved!`);
    } catch (error) {
      console.error("PDF generation failed:", error);
      alert("Error generating PDF. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  const shareOnWhatsApp = () => {
    if (!customer.mobileNo || customer.mobileNo.length < 10) {
      alert("Please enter a valid 10-digit mobile number.");
      return;
    }
    
    const message = encodeURIComponent(`*CITY CAR SERVICES*\n---------------------------\nHello *${customer.name}*,\nYour Bill #CCS-${invoiceId} is ready.\n\n*Vehicle:* ${customer.vehicleNo}\n*Amount:* ₹${grandTotal.toLocaleString('en-IN')}\n\nPlease find the PDF invoice attached.\n\nThank you!`);
    const cleanPhone = customer.mobileNo.replace(/\D/g, '');
    const finalPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    
    window.open(`https://wa.me/${finalPhone}?text=${message}`, '_blank');
  };

  const loadInvoiceFromHistory = (invoice: InvoiceData) => {
    setInvoiceId(invoice.invoiceId);
    setCustomer(invoice.customer);
    setItems(invoice.items);
    setGstEnabled(invoice.gstEnabled);
    setInvoiceDate(invoice.date);
    setShowHistory(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className={`min-h-screen flex flex-col bg-slate-200 overflow-hidden relative ${isGenerating ? 'is-printing' : ''}`}>
      {/* Sidebar - History Log */}
      <div className={`fixed inset-y-0 left-0 w-80 bg-white z-[60] shadow-2xl transform transition-transform duration-300 ease-in-out no-print border-r-2 border-slate-300 flex flex-col ${showHistory ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h2 className="text-xl font-black text-black tracking-tight flex items-center gap-2">
            <i className="fa-solid fa-clock-rotate-left text-[#0b5fb4]"></i>
            HISTORY
          </h2>
          <button onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-red-500 transition-colors">
            <i className="fa-solid fa-xmark text-2xl"></i>
          </button>
        </div>

        <div className="p-4 bg-slate-50 border-b border-slate-100">
           <button onClick={startNewInvoice} className="w-full bg-[#0b5fb4] text-white font-black text-xs uppercase tracking-widest py-3 rounded-xl shadow-lg hover:shadow-blue-200 transition-all active:scale-95 flex items-center justify-center gap-2">
             <i className="fa-solid fa-plus-circle"></i> NEW INVOICE
           </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-h-scroll p-4 space-y-3">
          {history.length === 0 ? (
            <div className="text-center py-20 opacity-20">
              <i className="fa-solid fa-receipt text-6xl mb-4"></i>
              <p className="text-[10px] font-black uppercase tracking-[0.2em]">No Records Found</p>
            </div>
          ) : (
            history.map((h) => (
              <div 
                key={h.id} 
                onClick={() => loadInvoiceFromHistory(h)} 
                className={`p-4 border-2 rounded-2xl cursor-pointer transition-all relative group ${invoiceId === h.invoiceId ? 'border-[#0b5fb4] bg-blue-50' : 'border-slate-100 hover:border-blue-300 hover:bg-slate-50'}`}
              >
                <div className="flex justify-between items-start mb-2">
                  <span className="text-[9px] font-black text-white bg-black px-2 py-0.5 rounded">#CCS-{h.invoiceId}</span>
                  <button 
                    onClick={(e) => { e.stopPropagation(); if(confirm("Delete?")) setHistory(prev => prev.filter(x => x.id !== h.id)) }} 
                    className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100"
                  >
                    <i className="fa-solid fa-trash-can text-sm"></i>
                  </button>
                </div>
                <h3 className="text-sm font-black text-black truncate uppercase tracking-tighter leading-tight">{h.customer.name || 'Untitled'}</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">{h.customer.vehicleNo || 'No Vehicle'}</p>
                <div className="flex justify-between items-center mt-3 pt-2 border-t border-black/5">
                  <span className="text-[9px] font-bold text-slate-400">{h.date}</span>
                  <span className="text-sm font-black text-[#0b5fb4]">₹{Number(h.grandTotal).toLocaleString('en-IN')}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Control Bar */}
      <header className="no-print sticky top-0 z-50 bg-white border-b-2 border-slate-300 px-6 py-3 flex flex-wrap gap-4 justify-between items-center shadow-md">
        <div className="flex items-center gap-4">
          <button onClick={() => setShowHistory(true)} className="bg-black text-white px-5 py-2.5 rounded-xl hover:bg-slate-800 transition-all flex items-center gap-3 shadow-lg">
            <i className="fa-solid fa-bars-staggered"></i>
            <span className="text-[10px] font-black uppercase tracking-widest">History</span>
          </button>
          <div className="h-8 w-px bg-slate-200 hidden sm:block"></div>
          <div className="flex items-center gap-3">
            <div className="bg-[#0b5fb4] text-white p-2 rounded-xl shadow-inner">
              <i className="fa-solid fa-gas-pump text-lg"></i>
            </div>
            <div className="hidden lg:block">
              <h1 className="text-base font-black text-black leading-none">CITY CAR SERVICES</h1>
              <p className="text-[9px] font-bold text-[#0b5fb4] uppercase tracking-widest mt-0.5">Billing & Operations</p>
            </div>
          </div>
        </div>
        
        <div className="flex gap-2 items-center">
          <button onClick={resetForm} className="text-slate-400 hover:text-red-600 font-black text-[10px] uppercase tracking-wider px-3 py-2">
            Clear
          </button>
          <button onClick={shareOnWhatsApp} className="bg-[#25D366] text-white px-5 py-2.5 rounded-xl font-black text-[10px] tracking-widest transition-all shadow-lg hover:bg-[#128C7E] flex items-center gap-2">
            <i className="fa-brands fa-whatsapp text-lg"></i>
            WHATSAPP
          </button>
          <button 
            onClick={generatePDF}
            disabled={isGenerating}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-black text-[10px] tracking-widest transition-all shadow-lg ${isGenerating ? 'bg-slate-400 text-white cursor-not-allowed' : 'bg-[#0b5fb4] hover:bg-[#094d92] text-white'}`}
          >
            {isGenerating ? <i className="fa-solid fa-circle-notch animate-spin"></i> : <i className="fa-solid fa-print text-lg"></i>}
            {isGenerating ? 'SAVING...' : 'SAVE & PRINT'}
          </button>
        </div>
      </header>

      {/* Canvas Area */}
      <main className="flex-1 overflow-auto p-4 sm:p-8 custom-h-scroll flex justify-center bg-slate-100">
        <div className="pb-20 max-w-full">
          <div id="invoice-capture" className="a4-container bg-white shadow-2xl relative mx-auto flex flex-col border border-slate-300">
            
            {/* Header Banner */}
            <div className="bg-[#0b5fb4] text-white shrink-0">
              <div className="bg-black/20 px-10 py-2.5 flex justify-between text-[10px] font-black tracking-widest uppercase border-b border-white/5">
                <span className="flex items-center gap-2"><i className="fa-solid fa-phone text-[#ffda00]"></i> 8698228740 / 9130172939</span>
                <span className="bg-white text-black px-3 py-0.5 rounded-full font-black text-[9px]">BRANCH-2</span>
                <span>PUNE, MAHARASHTRA</span>
              </div>
              
              <div className="flex items-center px-12 py-12 gap-8">
                <div className="w-24 h-24 bg-white rounded-3xl flex items-center justify-center p-3 shadow-2xl shrink-0 border-2 border-white/20">
                  <img src="https://raw.githubusercontent.com/Studnit/carservice/main/image.png" alt="Logo" className="max-w-full max-h-full object-contain" />
                </div>
                <div className="flex-1 text-center">
                  <h1 className="text-[2.8rem] font-black tracking-tighter leading-none mb-1 text-white">CITY CAR SERVICES</h1>
                  <span className="block text-xl font-bold text-[#ffda00] tracking-widest mb-4 font-marathi leading-none">सिटी कार सर्व्हिसेस</span>
                  <div className="inline-block px-8 py-2 bg-black/10 rounded-xl border border-white/10 text-[10px] font-black uppercase tracking-[0.2em] backdrop-blur-sm">
                    Radha Chowk, Mahalunge Road, Baner, Pune - 411045
                  </div>
                </div>
                <div className="w-24 h-24 shrink-0 hidden lg:block opacity-10">
                   <i className="fa-solid fa-car-burst text-8xl"></i>
                </div>
              </div>
            </div>

            {/* Form Body */}
            <div className="px-14 py-12 flex-1 flex flex-col bg-white">
              
              <div className="flex justify-between items-end mb-12">
                <div>
                  <h2 className="text-black font-black text-3xl tracking-tighter mb-1 uppercase flex items-center gap-3">
                    TAX INVOICE <span className="text-[#0b5fb4] font-thin">/</span> <span className="text-2xl font-marathi">बिल</span>
                  </h2>
                  <p className="text-black font-black text-[11px] uppercase tracking-[0.4em] opacity-40">{invoiceDate}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-black font-black uppercase tracking-[0.2em] block mb-1 opacity-25 font-marathi">बिल क्रमांक</span>
                  <div className="text-4xl font-black text-black tracking-tighter leading-none">#CCS-{invoiceId}</div>
                </div>
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-3 gap-8 pb-10 mb-10 border-b-2 border-black/5">
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-black uppercase tracking-widest">Customer Name <span className="font-marathi text-[9px] ml-1">(नाव)</span></label>
                  <input 
                    type="text"
                    placeholder="NAME"
                    value={customer.name}
                    onChange={(e) => setCustomer({...customer, name: e.target.value.toUpperCase()})}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#0b5fb4] focus:bg-white outline-none px-4 py-3 text-[14px] font-black text-black rounded-xl transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-black uppercase tracking-widest">Vehicle No. <span className="font-marathi text-[9px] ml-1">(गाडी क्र.)</span></label>
                  <input 
                    type="text"
                    placeholder="MH XX 0000"
                    value={customer.vehicleNo}
                    onChange={(e) => setCustomer({...customer, vehicleNo: e.target.value.toUpperCase()})}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#0b5fb4] focus:bg-white outline-none px-4 py-3 text-[14px] font-black text-[#0b5fb4] uppercase rounded-xl transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-[10px] font-black text-black uppercase tracking-widest">Mobile <span className="font-marathi text-[9px] ml-1">(संपर्क)</span></label>
                  <input 
                    type="text"
                    placeholder="91..."
                    value={customer.mobileNo}
                    onChange={(e) => setCustomer({...customer, mobileNo: e.target.value})}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-[#0b5fb4] focus:bg-white outline-none px-4 py-3 text-[14px] font-black text-black rounded-xl transition-all"
                  />
                </div>
              </div>

              {/* Table */}
              <div className="flex-1">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-black text-white text-[10px] font-black uppercase tracking-[0.2em]">
                      <th className="py-4 text-center w-14 border border-black">SR.</th>
                      <th className="py-4 text-left px-8 border border-black min-w-[350px]">Work Description <span className="text-[8px] opacity-70 font-marathi ml-2">/ कामाचा तपशील</span></th>
                      <th className="py-4 text-center w-16 border border-black">Qty</th>
                      <th className="py-4 text-right w-28 px-4 border border-black">Rate</th>
                      <th className="py-4 text-right w-40 pr-8 border border-black">Total (₹)</th>
                      <th className="no-print py-4 w-10 border border-black"></th>
                    </tr>
                  </thead>
                  <tbody className="text-[14px]">
                    {items.map((item, idx) => (
                      <tr key={item.id} className="group hover:bg-slate-50 border-b border-black">
                        <td className="py-4 text-center text-black font-black opacity-30 border-r border-black">{idx + 1}</td>
                        <td className="py-2 px-6 border-r border-black">
                          <input 
                            list="services-list"
                            placeholder="Service name..."
                            value={item.description}
                            onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                            className="w-full bg-transparent border-none outline-none font-bold text-black py-2"
                          />
                        </td>
                        <td className="py-2 border-r border-black">
                          <input 
                            type="number"
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, 'quantity', e.target.value)}
                            className="w-full bg-transparent border-none outline-none text-center font-black text-black"
                          />
                        </td>
                        <td className="py-2 px-2 border-r border-black">
                          <input 
                            type="number"
                            value={item.rate}
                            onChange={(e) => updateItem(item.id, 'rate', e.target.value)}
                            className="w-full bg-transparent border-none outline-none text-right font-black text-black pr-2"
                          />
                        </td>
                        <td className="py-4 text-right font-black text-black pr-8 border-r border-black text-base">
                          { (Number(item.quantity) * Number(item.rate)).toLocaleString('en-IN', { minimumFractionDigits: 2 }) }
                        </td>
                        <td className="no-print py-4 text-center border-r border-black">
                          <button onClick={() => removeRow(item.id)} className="text-slate-200 hover:text-red-500 px-2">
                            <i className="fa-solid fa-circle-xmark text-lg"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button 
                  onClick={addRow}
                  className="no-print mt-8 text-[11px] font-black uppercase tracking-[0.3em] text-white bg-black hover:bg-slate-800 flex items-center gap-3 px-8 py-3.5 rounded-2xl shadow-xl transition-all active:scale-95"
                >
                  <i className="fa-solid fa-plus-circle text-lg"></i> Add New Row
                </button>
              </div>

              {/* Calculations */}
              <div className="mt-14 pt-10 border-t border-black/5 flex gap-14 items-end">
                <div className="flex-1">
                  <div className="bg-slate-50 rounded-[2.5rem] p-8 border border-black/5 text-[11px] leading-relaxed relative overflow-hidden">
                    <h5 className="font-black text-black uppercase tracking-[0.2em] mb-4 border-b border-black/10 pb-2 flex items-center gap-3">
                      <i className="fa-solid fa-file-contract text-[#0b5fb4]"></i>
                      Terms & Conditions <span className="font-marathi text-[9px]">/ अटी आणि शर्ती</span>
                    </h5>
                    <ul className="space-y-2 font-bold text-black opacity-60 list-disc pl-5">
                      <li>Warranty as per official manufacturer terms only.</li>
                      <li>Payment must be settled in full before vehicle delivery.</li>
                      <li>Any dispute subject to Pune jurisdiction only.</li>
                    </ul>
                  </div>
                </div>

                <div className="w-80 space-y-4">
                  <div className="flex justify-between items-center text-[11px] font-black uppercase tracking-widest text-black px-3">
                    <span>Sub-Total <span className="font-marathi text-[8px] opacity-40 ml-1">एकूण</span></span>
                    <span className="text-xl">₹{subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  
                  <div className="flex justify-between items-center text-[11px] font-black uppercase tracking-widest text-black px-3 pb-4 border-b border-black/10">
                    <div className="flex items-center gap-3">
                      <span>GST (18%) <span className="font-marathi text-[8px] opacity-40 ml-1">कर</span></span>
                      <button 
                        onClick={() => setGstEnabled(!gstEnabled)}
                        className={`no-print text-[9px] px-2.5 py-1 rounded-full font-black transition-all ${gstEnabled ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'}`}
                      >
                        {gstEnabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                    <span className={`font-black text-sm ${gstEnabled ? 'text-black' : 'text-slate-200 line-through'}`}>
                      ₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="bg-black text-white p-7 rounded-[2.5rem] shadow-2xl relative overflow-hidden border-b-8 border-[#0b5fb4]">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-1">
                        <span className="text-[11px] font-black uppercase tracking-[0.5em] text-white/40">GRAND TOTAL</span>
                        <i className="fa-solid fa-award text-[#ffda00]"></i>
                      </div>
                      <div className="text-4xl font-black text-[#ffda00] tracking-tighter leading-none">
                        ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[9px] font-black uppercase tracking-[0.2em] text-white/20 mt-2 font-marathi">एकूण देय रक्कम</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer / Signs */}
              <div className="mt-20 flex justify-between px-10 pb-6">
                <div className="text-center w-52">
                  <div className="h-14"></div>
                  <div className="border-t-4 border-black pt-3 text-[12px] font-black uppercase tracking-widest text-black">
                    Customer Sign
                  </div>
                </div>
                <div className="text-center w-64">
                  <div className="h-14 flex items-center justify-center">
                    <div className="bg-blue-50 border-2 border-[#0b5fb4] text-[#0b5fb4] px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                       VALID INVOICE
                    </div>
                  </div>
                  <div className="border-t-4 border-black pt-3 text-[13px] font-black uppercase tracking-widest text-black">
                    For City Car Services
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Strip */}
            <div className="bg-black text-white/40 py-8 px-14 flex justify-between items-center text-[10px] font-black uppercase tracking-[0.4em] shrink-0 border-t-4 border-[#0b5fb4]">
               <span className="flex items-center gap-3">
                 <i className="fa-solid fa-car-rear text-[#ffda00]"></i> All Cars Specialist
               </span>
               <span>Thank you!</span>
               <span>citycarservice.com</span>
            </div>
          </div>
        </div>
      </main>

      <datalist id="services-list">
        {SERVICE_OPTIONS.map((opt, i) => <option key={i} value={opt} />)}
      </datalist>

      <style>{`
        .a4-container { width: 210mm; min-height: 297mm; height: auto; position: relative; }
        .font-marathi { font-family: 'Noto Sans Devanagari', sans-serif; }
        .is-printing .no-print { display: none !important; }
        .is-printing input { border: none !important; background: transparent !important; padding: 0 !important; }
        table { border-collapse: collapse !important; border: 1px solid black; }
        th, td { border: 1px solid black !important; }
        input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      `}</style>
    </div>
  );
};

export default App;
