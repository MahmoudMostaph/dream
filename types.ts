
import { ReactNode } from "react";

export type ProductCategory = 'slimming' | 'athlete';

export interface Product {
  id: string;
  name:string;
  description: string;
  imageUrl: string;
  price: number;
  salePrice?: number;
  category: ProductCategory;
  stock: number; // الكمية المتاحة في المخزن
}

export interface Notification {
  id: number;
  message: string;
  type: 'success' | 'info';
  icon: ReactNode;
}
