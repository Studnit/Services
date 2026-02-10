
export interface ServiceItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface CustomerInfo {
  name: string;
  vehicleNo: string;
  mobileNo: string;
}

export interface InvoiceData {
  id: string;
  invoiceId: number;
  date: string;
  customer: CustomerInfo;
  items: ServiceItem[];
  gstEnabled: boolean;
  grandTotal: number;
}
