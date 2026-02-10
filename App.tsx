
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { CustomerInfo, ServiceItem, InvoiceData } from './types';
import { SERVICE_OPTIONS } from './constants';

const App: React.FC = () => {
  const [invoiceId, setInvoiceId] = useState<number>(() => {
    const saved = localStorage.getItem('ccs_last_id');
    return saved ? parseInt(saved) : 1001;
  });

  const [customer, setCustomer] = useState<CustomerInfo>({
    name: '',
    vehicleNo: '',
    mobileNo: '',
  });

  const [items, setItems] = useState<ServiceItem[]>([
    { id: uuidv4(), description: '', quantity: 1, rate: 0 }
  ]);

  const [gstEnabled, setGstEnabled] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [history, setHistory] = useState<InvoiceData[]>(() => {
    const saved = localStorage.getItem('ccs_history');
    return saved ? JSON.parse(saved) : [];
  });
  const [showHistory, setShowHistory] = useState(false);

  const currentDate = useMemo(() => {
    return new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }, []);

  const subTotal = useMemo(() => {
    return items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
  }, [items]);

  const taxAmount = useMemo(() => {
    return gstEnabled ? subTotal * 0.18 : 0;
  }, [subTotal, gstEnabled]);

  const grandTotal = subTotal + taxAmount;

  const addRow = () => {
    setItems([...items, { id: uuidv4(), description: '', quantity: 1, rate: 0 }]);
  };

  const removeRow = (id: string) => {
    if (items.length > 1) {
      setItems(items.filter(item => item.id !== id));
    } else {
      setItems([{ id: uuidv4(), description: '', quantity: 1, rate: 0 }]);
    }
  };

  const updateItem = (id: string, field: keyof ServiceItem, value: any) => {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const resetForm = () => {
    if (window.confirm("Are you sure you want to clear all data?")) {
      setCustomer({ name: '', vehicleNo: '', mobileNo: '' });
      setItems([{ id: uuidv4(), description: '', quantity: 1, rate: 0 }]);
    }
  };

  const loadInvoice = (invoice: InvoiceData) => {
    setInvoiceId(invoice.invoiceId);
    setCustomer(invoice.customer);
    setItems(invoice.items);
    setGstEnabled(invoice.gstEnabled);
    setShowHistory(false);
  };

  const deleteHistoryItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newHistory = history.filter(h => h.id !== id);
    setHistory(newHistory);
    localStorage.setItem('ccs_history', JSON.stringify(newHistory));
  };

  const generatePDF = useCallback(async () => {
    const element = document.getElementById('invoice-capture');
    if (!element) return;

    setIsGenerating(true);
    element.classList.add('is-printing');

    const opt = {
      margin: 0,
      filename: `CCS_Invoice_${invoiceId}_${customer.name.replace(/\s+/g, '_') || 'Customer'}.pdf`,
      image: { type: 'jpeg', quality: 1.0 },
      html2canvas: { 
        scale: 4, 
        useCORS: true, 
        letterRendering: false,
        backgroundColor: '#ffffff',
        logging: false
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait', compress: true }
    };

    try {
      // @ts-ignore
      await window.html2pdf().set(opt).from(element).save();
      
      // Save to history
      const newRecord: InvoiceData = {
        id: uuidv4(),
        invoiceId,
        date: currentDate,
        customer,
        items,
        gstEnabled,
        grandTotal
      };
      
      const newHistory = [newRecord, ...history].slice(0, 50); // Keep last 50
      setHistory(newHistory);
      localStorage.setItem('ccs_history', JSON.stringify(newHistory));

      const nextId = invoiceId + 1;
      setInvoiceId(nextId);
      localStorage.setItem('ccs_last_id', nextId.toString());
    } catch (error) {
      console.error("PDF Generation failed", error);
    } finally {
      element.classList.remove('is-printing');
      setIsGenerating(false);
    }
  }, [invoiceId, customer, items, history, currentDate, gstEnabled, grandTotal]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-200 overflow-hidden relative">
      {/* History Sidebar */}
      <div className={`fixed inset-y-0 left-0 w-80 bg-white z-[60] shadow-2xl transform transition-transform duration-300 ease-in-out no-print ${showHistory ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 h-full flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black text-black">INVOICE HISTORY</h2>
            <button onClick={() => setShowHistory(false)} className="text-black hover:text-red-500">
              <i className="fa-solid fa-xmark text-xl"></i>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto space-y-4 custom-h-scroll pr-2">
            {history.length === 0 ? (
              <p className="text-black text-sm text-center mt-10 opacity-50 font-bold italic">No history yet.</p>
            ) : (
              history.map((h) => (
                <div 
                  key={h.id} 
                  onClick={() => loadInvoice(h)}
                  className="p-4 border border-slate-300 rounded-xl hover:bg-blue-50 cursor-pointer group transition-all"
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-xs font-black text-black">#CCS-{h.invoiceId}</span>
                    <button onClick={(e) => deleteHistoryItem(h.id, e)} className="text-slate-300 group-hover:text-red-500 transition-colors">
                      <i className="fa-solid fa-trash-can text-[10px]"></i>
                    </button>
                  </div>
                  <h3 className="text-sm font-black text-black truncate">{h.customer.name || 'Unknown'}</h3>
                  <p className="text-[10px] font-bold text-black opacity-70 mb-2">{h.customer.vehicleNo || 'No Plate'}</p>
                  <div className="flex justify-between items-center border-t border-slate-200 pt-2">
                    <span className="text-[9px] font-black text-black">{h.date}</span>
                    <span className="text-xs font-black text-blue-700">₹{h.grandTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Top Navbar */}
      <header className="no-print sticky top-0 z-50 bg-white border-b border-slate-300 px-8 py-3 flex justify-between items-center shadow-md">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowHistory(true)}
            className="bg-black text-white p-2.5 rounded-xl hover:bg-slate-800 transition-all shadow-lg active:scale-95"
          >
            <i className="fa-solid fa-clock-rotate-left"></i>
          </button>
          <div className="bg-[#0b5fb4] text-white p-2.5 rounded-xl shadow-lg">
            <i className="fa-solid fa-car-side text-xl"></i>
          </div>
          <div>
            <h1 className="text-lg font-black text-black leading-none">CITY CAR SERVICES</h1>
            <p className="text-[10px] font-bold text-black uppercase tracking-widest mt-1">Professional Billing Suite</p>
          </div>
        </div>
        
        <div className="flex gap-4 items-center">
          <button 
            onClick={resetForm}
            className="text-black hover:text-red-600 font-black text-xs uppercase tracking-wider transition-colors px-3 py-1"
          >
            Clear Editor
          </button>
          <button 
            onClick={generatePDF}
            disabled={isGenerating || !customer.name}
            className={`flex items-center gap-2 px-8 py-2.5 rounded-full font-black text-xs tracking-widest transition-all ${
              isGenerating || !customer.name
              ? 'bg-slate-300 text-slate-500 cursor-not-allowed' 
              : 'bg-[#0b5fb4] hover:bg-[#094d92] text-white shadow-xl shadow-blue-200 active:scale-95 border-b-4 border-blue-900'
            }`}
          >
            {isGenerating ? <i className="fa-solid fa-spinner animate-spin"></i> : <i className="fa-solid fa-file-pdf"></i>}
            {isGenerating ? 'SAVING...' : 'GENERATE & SAVE'}
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 overflow-auto p-4 md:p-10 custom-h-scroll flex justify-center items-start">
        <div className="min-w-fit mx-auto">
          {/* WYSIWYG Document */}
          <div id="invoice-capture" className="a4-container bg-white shadow-2xl overflow-hidden relative mx-auto flex flex-col">
            
            {/* Header Section */}
            <div className="bg-[#0b5fb4] text-white shrink-0">
              <div className="bg-black/20 px-10 py-2 flex justify-between text-[10px] font-black tracking-widest uppercase">
                <span className="flex items-center gap-2"><i className="fa-solid fa-phone text-[#ffda00]"></i> 8698228740 / 9130172939</span>
                <span className="bg-white text-black px-4 py-0.5 rounded-full font-black border border-black shadow-sm">BRANCH-2</span>
                <span>PUNE, MAHARASHTRA</span>
              </div>
              
              <div className="flex items-center px-12 py-10 gap-10">
                <div className="w-28 h-28 bg-white rounded-3xl flex items-center justify-center p-3 shadow-xl shrink-0 border-2 border-black/10">
                  <img src="https://raw.githubusercontent.com/Studnit/carservice/main/image.png" alt="Logo" className="max-w-full max-h-full object-contain" />
                </div>
                <div className="flex-1 text-center">
                  <h1 className="text-[3rem] font-black tracking-tighter leading-none mb-1 text-white drop-shadow-md">CITY CAR SERVICES</h1>
                  <span className="block text-2xl font-bold text-[#ffda00] tracking-widest mb-3 font-marathi drop-shadow-sm">सिटी कार सर्व्हिसेस</span>
                  <div className="inline-block px-6 py-2 bg-black/10 rounded-full border border-white/20 text-[11px] font-bold uppercase tracking-widest">
                    Radha Chowk, Mahalunge Road, Baner, Pune - 411045
                  </div>
                </div>
                <div className="w-28 h-28 bg-white/10 rounded-3xl flex items-center justify-center p-3 backdrop-blur-sm border border-white/20 shrink-0 invisible lg:visible">
                  <img src="https://raw.githubusercontent.com/Studnit/carservice/main/image.png" alt="Logo" className="max-w-full max-h-full object-contain opacity-30 grayscale brightness-200" />
                </div>
              </div>
            </div>

            {/* Body Section */}
            <div className="px-12 py-10 flex-1 flex flex-col bg-white">
              
              <div className="flex justify-between items-end mb-12">
                <div>
                  <h2 className="text-black font-black text-3xl tracking-tighter mb-1 uppercase">TAX INVOICE <span className="text-[#0b5fb4] font-light mx-2">|</span> <span className="text-xl font-marathi">बिल</span></h2>
                  <p className="text-black font-black text-[11px] uppercase tracking-[0.3em] opacity-60">{currentDate}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-black font-black uppercase tracking-widest block mb-1 opacity-50">Reference ID</span>
                  <div className="text-4xl font-black text-black tracking-tighter">#CCS-{invoiceId}</div>
                </div>
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-3 gap-8 pb-10 mb-8 border-b-2 border-black/5">
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-black uppercase tracking-widest">Customer Name <span className="text-[9px] font-marathi">(नाव)</span></label>
                  <input 
                    type="text"
                    placeholder="Enter Name"
                    value={customer.name}
                    onChange={(e) => setCustomer({...customer, name: e.target.value})}
                    className="w-full bg-white border border-slate-300 focus:border-[#0b5fb4] focus:ring-4 focus:ring-blue-100 outline-none px-3 py-2 text-[14px] font-black text-black rounded-lg transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-black uppercase tracking-widest">Vehicle Number <span className="text-[9px] font-marathi">(गाडी क्र.)</span></label>
                  <input 
                    type="text"
                    placeholder="MH 12 XX 0000"
                    value={customer.vehicleNo}
                    onChange={(e) => setCustomer({...customer, vehicleNo: e.target.value.toUpperCase()})}
                    className="w-full bg-white border border-slate-300 focus:border-[#0b5fb4] focus:ring-4 focus:ring-blue-100 outline-none px-3 py-2 text-[14px] font-black text-blue-700 uppercase rounded-lg transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-black uppercase tracking-widest">Contact Number <span className="text-[9px] font-marathi">(संपर्क)</span></label>
                  <input 
                    type="text"
                    placeholder="98XXXXXXXX"
                    value={customer.mobileNo}
                    onChange={(e) => setCustomer({...customer, mobileNo: e.target.value})}
                    className="w-full bg-white border border-slate-300 focus:border-[#0b5fb4] focus:ring-4 focus:ring-blue-100 outline-none px-3 py-2 text-[14px] font-black text-black rounded-lg transition-all"
                  />
                </div>
              </div>

              {/* Service Items Table */}
              <div className="flex-1">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-black text-white text-[10px] font-black uppercase tracking-[0.2em]">
                      <th className="py-4 text-center w-12 border-r border-white/10">#</th>
                      <th className="py-4 text-left px-6 border-r border-white/10">Service Description <span className="text-[8px] opacity-70 font-marathi">/ कामाचा तपशील</span></th>
                      <th className="py-4 text-center w-20 border-r border-white/10">Qty</th>
                      <th className="py-4 text-right w-32 px-6 border-r border-white/10">Rate (₹)</th>
                      <th className="py-4 text-right w-40 px-6">Total (₹)</th>
                      <th className="no-print py-4 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="text-[13px] border border-black/10">
                    {items.map((item, idx) => (
                      <tr key={item.id} className="border-b border-black/5 group transition-colors hover:bg-slate-50">
                        <td className="py-3 text-center text-black font-black opacity-30">{idx + 1}</td>
                        <td className="py-3 px-4 relative">
                          <input 
                            list="services-list"
                            placeholder="Type or select service..."
                            value={item.description}
                            onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                            className="w-full bg-white border border-slate-200 focus:border-[#0b5fb4] outline-none px-3 py-1.5 font-bold text-black rounded transition-all"
                          />
                        </td>
                        <td className="py-3 px-2">
                          <input 
                            type="number"
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-200 focus:border-[#0b5fb4] outline-none text-center font-black text-black py-1.5 rounded"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input 
                            type="number"
                            value={item.rate}
                            onChange={(e) => updateItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                            className="w-full bg-white border border-slate-200 focus:border-[#0b5fb4] outline-none text-right font-black text-black py-1.5 px-3 rounded"
                          />
                        </td>
                        <td className="py-3 text-right font-black text-black px-6 text-sm">
                          ₹{(item.quantity * item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="no-print py-3 text-center">
                          <button 
                            onClick={() => removeRow(item.id)}
                            className="text-slate-300 hover:text-red-600 transition-colors"
                          >
                            <i className="fa-solid fa-trash-can"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button 
                  onClick={addRow}
                  className="no-print mt-6 text-[10px] font-black uppercase tracking-[0.3em] text-white bg-[#0b5fb4] hover:bg-[#094d92] flex items-center gap-2 px-6 py-2.5 rounded-xl shadow-lg shadow-blue-100 transition-all active:scale-95"
                >
                  <i className="fa-solid fa-plus-circle"></i>
                  Add Line Item
                </button>
              </div>

              {/* Footer Summary */}
              <div className="mt-auto pt-12 flex gap-12 items-end">
                <div className="flex-1">
                  <div className="bg-slate-100 rounded-3xl p-6 border border-black/5 text-[10px] leading-relaxed relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-black/5 rounded-full -mr-12 -mt-12"></div>
                    <h5 className="font-black text-black uppercase tracking-widest mb-4 border-b-2 border-black/10 pb-2 flex items-center gap-2">
                      <i className="fa-solid fa-shield-halved text-[#0b5fb4]"></i>
                      Terms & Conditions <span className="font-marathi">/ अटी आणि शर्ती</span>
                    </h5>
                    <ul className="space-y-2 font-black text-black opacity-70">
                      <li><span className="text-[#0b5fb4] mr-2">•</span> All warranties are subject to original equipment manufacturer's policies.</li>
                      <li><span className="text-[#0b5fb4] mr-2">•</span> Full payment is mandatory prior to the release of the vehicle.</li>
                      <li><span className="text-[#0b5fb4] mr-2">•</span> City Car Services reserves the right to retain vehicle until dues are cleared.</li>
                      <li><span className="text-[#0b5fb4] mr-2">•</span> Disputes will be handled under the jurisdiction of Pune courts only.</li>
                    </ul>
                  </div>
                </div>

                <div className="w-80 space-y-4">
                  <div className="flex justify-between items-center text-[11px] font-black uppercase tracking-widest text-black px-2">
                    <span>Sub-Total <span className="opacity-40 ml-1">एकूण</span></span>
                    <span className="text-black font-black text-lg">₹{subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  
                  <div className="flex justify-between items-center text-[11px] font-black uppercase tracking-widest text-black px-2 pb-4 border-b border-black/10">
                    <div className="flex items-center gap-3">
                      <span>GST (18%) <span className="opacity-40 ml-1">कर</span></span>
                      <button 
                        onClick={() => setGstEnabled(!gstEnabled)}
                        className={`no-print text-[9px] px-2.5 py-1 rounded-full font-black transition-all ${gstEnabled ? 'bg-blue-100 text-blue-700 ring-2 ring-blue-700/20' : 'bg-slate-200 text-slate-500 ring-1 ring-slate-400/20'}`}
                      >
                        {gstEnabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                    <span className={`font-black text-sm ${gstEnabled ? 'text-black' : 'text-slate-200 line-through'}`}>
                      ₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="bg-black text-white p-6 rounded-3xl shadow-2xl shadow-blue-100 relative overflow-hidden border-b-8 border-[#0b5fb4]">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-white/5 rounded-full -mr-12 -mt-12"></div>
                    <div className="relative z-10">
                      <div className="flex justify-between items-start">
                        <span className="text-[10px] font-black uppercase tracking-[0.4em] text-white/40">GRAND TOTAL</span>
                        <i className="fa-solid fa-award text-[#ffda00] text-xl"></i>
                      </div>
                      <div className="text-3xl font-black text-[#ffda00] tracking-tighter mt-1 leading-none">
                        ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[10px] font-black uppercase tracking-[0.1em] text-white/30 mt-2 font-marathi">एकूण देय रक्कम</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Signature Area */}
              <div className="mt-20 flex justify-between px-6 pb-6">
                <div className="text-center w-52">
                  <div className="h-16 flex items-center justify-center italic text-black/10 font-bold">Sign Here</div>
                  <div className="border-t-4 border-black pt-3 text-[11px] font-black uppercase tracking-[0.2em] text-black">
                    Customer Signature
                  </div>
                </div>
                <div className="text-center w-64">
                  <div className="h-16 flex items-center justify-center">
                    <div className="px-5 py-1.5 rounded-full border-2 border-[#0b5fb4] bg-blue-50 text-[10px] font-black text-[#0b5fb4] uppercase tracking-widest flex items-center gap-2">
                      <i className="fa-solid fa-check-double"></i> Verified Billing
                    </div>
                  </div>
                  <div className="border-t-4 border-black pt-3 text-[12px] font-black uppercase tracking-[0.2em] text-black">
                    For City Car Services
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Ribbon */}
            <div className="bg-black text-white py-6 px-12 flex justify-between items-center text-[9px] font-black uppercase tracking-[0.3em]">
               <span className="flex items-center gap-3">
                 <i className="fa-solid fa-shield-heart text-[#ffda00] text-sm"></i>
                 Premium Auto Care Studio
               </span>
               <span className="text-white/50 border-x border-white/10 px-8">Service Excellence Since 2012</span>
               <span className="flex items-center gap-2">
                 <i className="fa-solid fa-map-location-dot"></i>
                 citycarservice.com
               </span>
            </div>

          </div>
        </div>
      </main>

      <datalist id="services-list">
        {SERVICE_OPTIONS.map((opt, i) => (
          <option key={i} value={opt} />
        ))}
      </datalist>

      <style>{`
        .a4-container {
          width: 210mm;
          min-height: 297mm;
          height: 297mm;
          position: relative;
        }

        .font-marathi {
          font-family: 'Noto Sans Devanagari', sans-serif;
        }

        /* Hide interactive UI during PDF generation */
        .is-printing .no-print,
        .is-printing button {
          display: none !important;
        }
        
        /* Ensure inputs look like text in print */
        .is-printing input {
          border: none !important;
          background: transparent !important;
          padding-left: 0 !important;
          padding-right: 0 !important;
        }

        /* Prevent zooming/scaling artifacts in print */
        @media screen {
          #invoice-capture {
            transform-origin: top center;
          }
        }
        
        input::-webkit-outer-spin-button,
        input::-webkit-inner-spin-button {
          -webkit-appearance: none;
          margin: 0;
        }
        
        input[type=number] {
          -moz-appearance: textfield;
        }

        .custom-h-scroll::-webkit-scrollbar {
          width: 6px;
          height: 8px;
        }
        .custom-h-scroll::-webkit-scrollbar-track {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-h-scroll::-webkit-scrollbar-thumb {
          background: #0b5fb4;
          border-radius: 10px;
        }
      `}</style>
    </div>
  );
};

export default App;
