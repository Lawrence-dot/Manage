// src/services/suppliers.js
import { db, uid } from './store';

export const suppliersService = {
  list: async () => [...db.suppliers],
  get: async (id) => db.suppliers.find((s) => s.id === id) || null,
  create: async ({ name, phone = '', permanent = true }) => {
    const supplier = {
      id: uid('supp'),
      name: name.trim() || 'Unnamed supplier',
      phone,
      type: permanent ? 'permanent' : 'one-time',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.suppliers.push(supplier);
    return supplier;
  },
  convertToPermanent: async (id) => {
    const supplier = db.suppliers.find((s) => s.id === id);
    if (!supplier) throw new Error('Supplier not found');
    supplier.type = 'permanent';
    return supplier;
  },
};