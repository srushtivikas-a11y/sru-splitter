// Define types for our data structure
export interface ReceiptItem {
  id: number;
  name: string;
  price: number;
  assignedTo: string[];
}

export interface Bill {
  items: ReceiptItem[];
  tax: number;
  tip: number;
  total: number;
}

export interface PersonOwes {
  [key: string]: number;
}
