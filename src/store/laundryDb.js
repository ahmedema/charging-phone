import { reactive, ref, computed } from 'vue';
import { supabase } from '../supabase.js';
import { enqueueLaundry, loadLaundryQueue } from './laundryOfflineQueue.js';

export const laundryLoading = ref(true);

export const laundryStore = reactive({
  customers: [],
  orders: [],
  orderItems: [],
  payments: [],
  prices: {
    clothes_with_powder: 1.0,
    clothes_without_powder: 1.5,
    carpet_default: 20.0,
    blanket_default: 15.0,
  },
});

const LAUNDRY_CACHE_KEY = 'laundry_db_cache';

export const loadLaundryLocalCache = () => {
  try {
    const cached = localStorage.getItem(LAUNDRY_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed.customers) laundryStore.customers = parsed.customers;
      if (parsed.orders) laundryStore.orders = parsed.orders;
      if (parsed.orderItems) laundryStore.orderItems = parsed.orderItems;
      if (parsed.payments) laundryStore.payments = parsed.payments;
      if (parsed.prices) laundryStore.prices = parsed.prices;
      return (parsed.customers?.length > 0 || parsed.orders?.length > 0);
    }
  } catch (e) {
    console.warn('Failed to load laundry cache', e);
  }
  return false;
};

// Hydrate cache immediately at module load so page refreshes open instantly
if (loadLaundryLocalCache()) {
  laundryLoading.value = false;
}

export const saveLaundryLocalCache = () => {
  try {
    localStorage.setItem(LAUNDRY_CACHE_KEY, JSON.stringify({
      customers: laundryStore.customers,
      orders: laundryStore.orders,
      orderItems: laundryStore.orderItems,
      payments: laundryStore.payments,
      prices: laundryStore.prices
    }));
  } catch (e) {
    console.warn('Failed to save laundry cache', e);
  }
};

// ───────── Helpers ─────────
const uid = () => Date.now().toString() + Math.random().toString(36).slice(2, 7);

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

/**
 * Single-pass O(N) map of effective payment state for every order,
 * reconciling each customer's actual `total_debt` against unpaid orders.
 */
export const effectiveOrderStatesMap = computed(() => {
  const map = new Map();
  const custMap = new Map();
  for (const c of laundryStore.customers) {
    custMap.set(c.id, c);
  }

  const unpaidByCust = new Map();
  for (const o of laundryStore.orders) {
    const total = roundMoney(o.total_amount);
    const rawPaid = roundMoney(o.paid_amount);
    const rawRem = roundMoney(o.remaining_debt);

    if (rawRem <= 0.01 || o.payment_status === 'paid') {
      map.set(o.id, { payment_status: 'paid', paid_amount: total, remaining_debt: 0 });
      continue;
    }

    const cust = custMap.get(o.customer_id);
    if (!cust) {
      const status = o.payment_status || (rawPaid > 0.01 ? 'partial' : 'debt');
      map.set(o.id, { payment_status: status, paid_amount: rawPaid, remaining_debt: rawRem });
      continue;
    }

    const actualDebt = Math.max(0, roundMoney(cust.total_debt));
    if (actualDebt <= 0.01) {
      map.set(o.id, { payment_status: 'paid', paid_amount: total, remaining_debt: 0 });
      continue;
    }

    let list = unpaidByCust.get(cust.id);
    if (!list) {
      list = [];
      unpaidByCust.set(cust.id, list);
    }
    list.push(o);
  }

  for (const [custId, list] of unpaidByCust.entries()) {
    const cust = custMap.get(custId);
    const actualDebt = Math.max(0, roundMoney(cust.total_debt));
    list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    let sumUnpaidRem = 0;
    for (const o of list) sumUnpaidRem += roundMoney(o.remaining_debt);
    sumUnpaidRem = roundMoney(sumUnpaidRem);
    let excessPaid = Math.max(0, roundMoney(sumUnpaidRem - actualDebt));

    for (const o of list) {
      const total = roundMoney(o.total_amount);
      const oRem = roundMoney(o.remaining_debt);
      const applied = Math.min(oRem, excessPaid);
      excessPaid = roundMoney(excessPaid - applied);

      const effRem = Math.max(0, roundMoney(oRem - applied));
      const effPaid = Math.max(0, roundMoney(total - effRem));
      const effStatus = effRem <= 0.01 ? 'paid' : (effPaid > 0.01 ? 'partial' : 'debt');

      map.set(o.id, {
        payment_status: effStatus,
        paid_amount: effPaid,
        remaining_debt: effRem <= 0.01 ? 0 : effRem,
      });
    }
  }

  return map;
});

/**
 * Single-pass O(N) map of order count per customer_id.
 */
export const customerOrderCountMap = computed(() => {
  const counts = new Map();
  for (const o of laundryStore.orders) {
    if (o.customer_id) {
      counts.set(o.customer_id, (counts.get(o.customer_id) || 0) + 1);
    }
  }
  return counts;
});

export const getEffectiveOrderState = (order) => {
  if (!order) {
    return { payment_status: 'debt', paid_amount: 0, remaining_debt: 0 };
  }
  return effectiveOrderStatesMap.value.get(order.id) || {
    payment_status: order.payment_status || 'debt',
    paid_amount: roundMoney(order.paid_amount),
    remaining_debt: roundMoney(order.remaining_debt),
  };
};

export const getEffectiveOrderPaymentStatus = (order) => {
  return getEffectiveOrderState(order).payment_status;
};

// ───────── Init ─────────
export const initLaundryData = async () => {
  loadLaundryQueue();

  // عرض البيانات من الذاكرة فوراً لضمان سرعة الفتح وعدم بقاء الشاشة فارغة
  const hasCache = loadLaundryLocalCache();
  if (hasCache) {
    laundryLoading.value = false;
  } else if (laundryStore.customers.length === 0 && laundryStore.orders.length === 0) {
    laundryLoading.value = true;
  }

  try {
    // جلب جميع الجداول بالتوازي لتسريع تحميل المشروع بشكل كبير
    const [pricesRes, customersRes, ordersRes, itemsRes, paymentsRes] = await Promise.all([
      supabase.from('laundry_prices').select('*'),
      supabase.from('laundry_customers').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('laundry_orders').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('laundry_order_items').select('*').order('created_at', { ascending: false }).limit(2000),
      supabase.from('laundry_payments').select('*').order('created_at', { ascending: false }).limit(500),
    ]);

    if (pricesRes.data) {
      pricesRes.data.forEach(p => { laundryStore.prices[p.key] = Number(p.price); });
    }
    if (customersRes.data) laundryStore.customers = customersRes.data;
    if (ordersRes.data) laundryStore.orders = ordersRes.data;
    if (itemsRes.data) laundryStore.orderItems = itemsRes.data;
    if (paymentsRes.data) laundryStore.payments = paymentsRes.data;

    saveLaundryLocalCache();
  } catch (err) {
    console.error('خطأ في تحميل بيانات المغسلة:', err);
  } finally {
    laundryLoading.value = false;
  }
};

// ───────── Customers ─────────
export const addLaundryCustomer = async (data) => {
  const customer = { id: uid(), total_debt: 0, created_at: new Date().toISOString(), ...data };
  laundryStore.customers.unshift(customer);
  saveLaundryLocalCache();
  try {
    const { error } = await supabase.from('laundry_customers').insert(customer);
    if (error) throw error;
  } catch (err) {
    enqueueLaundry('addLaundryCustomer', customer);
  }
  return customer;
};

export const editLaundryCustomer = async (id, data) => {
  const idx = laundryStore.customers.findIndex(c => c.id === id);
  if (idx !== -1) {
    laundryStore.customers[idx] = { ...laundryStore.customers[idx], ...data };
    saveLaundryLocalCache();
    try {
      const { error } = await supabase.from('laundry_customers').update(data).eq('id', id);
      if (error) throw error;
    } catch (err) {
      enqueueLaundry('updateLaundryCustomer', { id, data });
    }
  }
};

export const deleteLaundryCustomer = async (customerId, withOrders = false) => {
  if (withOrders) {
    const orderIds = laundryStore.orders.filter(o => o.customer_id === customerId).map(o => o.id);
    laundryStore.orderItems = laundryStore.orderItems.filter(i => !orderIds.includes(i.order_id));
    laundryStore.orders = laundryStore.orders.filter(o => o.customer_id !== customerId);
    laundryStore.payments = laundryStore.payments.filter(p => p.customer_id !== customerId);

    for (const oid of orderIds) {
      try {
        const { error } = await supabase.from('laundry_order_items').delete().eq('order_id', oid);
        if (error) throw error;
        const { error: e2 } = await supabase.from('laundry_orders').delete().eq('id', oid);
        if (e2) throw e2;
      } catch (err) {
        enqueueLaundry('deleteLaundryOrder', { orderId: oid });
      }
    }
    try {
      await supabase.from('laundry_payments').delete().eq('customer_id', customerId);
    } catch (err) {}
  }
  laundryStore.customers = laundryStore.customers.filter(c => c.id !== customerId);
  saveLaundryLocalCache();

  try {
    const { error } = await supabase.from('laundry_customers').delete().eq('id', customerId);
    if (error) throw error;
  } catch (err) {
    enqueueLaundry('deleteLaundryCustomer', { id: customerId });
  }
};

export const updateLaundryCustomerDebt = async (customerId, debtDelta) => {
  const cust = laundryStore.customers.find(c => c.id === customerId);
  if (cust) {
    const nextDebt = roundMoney(Number(cust.total_debt) + Number(debtDelta));
    cust.total_debt = Math.abs(nextDebt) <= 0.01 ? 0 : nextDebt;
    saveLaundryLocalCache();
    try {
      const { error } = await supabase.from('laundry_customers').update({ total_debt: cust.total_debt }).eq('id', customerId);
      if (error) throw error;
    } catch (err) {
      enqueueLaundry('updateLaundryCustomer', { id: customerId, data: { total_debt: cust.total_debt } });
    }
  }
};

// ───────── Orders ─────────
export const addLaundryOrder = async ({ customer, items, totalAmount, paidAmount, notes, orderStatus }) => {
  let custId = customer.id;
  if (!custId) {
    const newCust = await addLaundryCustomer({ name: customer.name, phone: customer.phone || null });
    custId = newCust.id;
  }

  const remainingDebt = Math.max(0, totalAmount - paidAmount);
  const paymentStatus = remainingDebt === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'debt';

  const order = {
    id: uid(),
    customer_id: custId,
    customer_name: customer.name,
    order_date: new Date().toISOString(),
    total_amount: totalAmount,
    paid_amount: paidAmount,
    remaining_debt: remainingDebt,
    payment_status: paymentStatus,
    order_status: orderStatus || 'new',
    notes: notes || null,
    created_at: new Date().toISOString(),
  };

  const orderItems = items.map(item => ({
    id: uid(),
    order_id: order.id,
    item_type: item.type,
    weight_kg: item.weightKg || null,
    with_powder: item.withPowder ?? null,
    description: item.description || null,
    unit_price: item.unitPrice,
    total_price: item.totalPrice,
    created_at: new Date().toISOString(),
  }));

  laundryStore.orders.unshift(order);
  laundryStore.orderItems.push(...orderItems);

  saveLaundryLocalCache();

  if (remainingDebt > 0) updateLaundryCustomerDebt(custId, remainingDebt);

  try {
    const { error: orderErr } = await supabase.from('laundry_orders').insert(order);
    if (orderErr) throw orderErr;
    if (orderItems.length > 0) {
      const { error: itemsErr } = await supabase.from('laundry_order_items').insert(orderItems);
      if (itemsErr) throw itemsErr;
    }
  } catch (err) {
    enqueueLaundry('addLaundryOrder', { order, orderItems });
  }

  return { order, custId };
};

export const updateLaundryOrder = async (orderId, data) => {
  const idx = laundryStore.orders.findIndex(o => o.id === orderId);
  if (idx !== -1) {
    const old = laundryStore.orders[idx];

    if (old.customer_id) {
      await updateLaundryCustomerDebt(old.customer_id, -Number(old.remaining_debt));
    }

    laundryStore.orders[idx] = { ...old, ...data };
    saveLaundryLocalCache();

    const targetCustId = data.customer_id || old.customer_id;
    const newRemaining = data.remaining_debt !== undefined ? Number(data.remaining_debt) : Number(old.remaining_debt);
    if (targetCustId && newRemaining > 0) {
      await updateLaundryCustomerDebt(targetCustId, newRemaining);
    }

    try {
      const { error } = await supabase.from('laundry_orders').update(data).eq('id', orderId);
      if (error) throw error;
    } catch (err) {
      enqueueLaundry('updateLaundryOrder', { orderId, data });
    }
  }
};

export const updateOrderStatus = async (orderId, orderStatus) => {
  const order = laundryStore.orders.find(o => o.id === orderId);
  if (order) {
    order.order_status = orderStatus;
    saveLaundryLocalCache();
    try {
      const { error } = await supabase.from('laundry_orders').update({ order_status: orderStatus }).eq('id', orderId);
      if (error) throw error;
    } catch (err) {
      enqueueLaundry('updateLaundryOrder', { orderId, data: { order_status: orderStatus } });
    }
  }
};

export const deleteLaundryOrder = async (orderId) => {
  const order = laundryStore.orders.find(o => o.id === orderId);
  if (!order) return;

  if (order.customer_id && order.remaining_debt > 0) {
    updateLaundryCustomerDebt(order.customer_id, -Number(order.remaining_debt));
  }

  laundryStore.orders = laundryStore.orders.filter(o => o.id !== orderId);
  laundryStore.orderItems = laundryStore.orderItems.filter(i => i.order_id !== orderId);
  saveLaundryLocalCache();

  try {
    const { error } = await supabase.from('laundry_order_items').delete().eq('order_id', orderId);
    if (error) throw error;
    const { error: e2 } = await supabase.from('laundry_orders').delete().eq('id', orderId);
    if (e2) throw e2;
  } catch (err) {
    enqueueLaundry('deleteLaundryOrder', { orderId });
  }
};

// ───────── Payments ─────────
export const addLaundryPayment = async ({ customerId, customerName, amount, notes, targetOrderId = null }) => {
  const paidNum = roundMoney(amount);
  const payment = {
    id: uid(),
    customer_id: customerId,
    customer_name: customerName,
    amount: paidNum,
    notes: notes || null,
    payment_date: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  laundryStore.payments.unshift(payment);

  // خصم الدين من حساب الزبون وتحديث حالة الطلبات غير المسددة تلقائياً
  await updateLaundryCustomerDebt(customerId, -paidNum);

  const cust = laundryStore.customers.find(c => c.id === customerId);
  const actualDebt = cust ? Math.max(0, roundMoney(cust.total_debt)) : 0;
  const customerFullySettled = cust && actualDebt <= 0.01;

  let unpaidOrders = laundryStore.orders
    .filter(o => o.customer_id === customerId && (roundMoney(o.remaining_debt) > 0.01 || o.payment_status !== 'paid'))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  // إذا تم الدفع من طلب محدد في السجل، نبدأ بتسديد ذلك الطلب أولاً
  if (targetOrderId) {
    const targetIdx = unpaidOrders.findIndex(o => o.id === targetOrderId);
    if (targetIdx > 0) {
      const [targetOrder] = unpaidOrders.splice(targetIdx, 1);
      unpaidOrders.unshift(targetOrder);
    }
  }

  const sumUnpaidRem = roundMoney(unpaidOrders.reduce((s, o) => s + roundMoney(o.remaining_debt), 0));
  let totalToApply = customerFullySettled
    ? sumUnpaidRem
    : Math.max(paidNum, roundMoney(sumUnpaidRem - actualDebt));

  const orderUpdates = [];

  for (const order of unpaidOrders) {
    const orderRem = roundMoney(order.remaining_debt);
    if (customerFullySettled) {
      const patch = {
        paid_amount: roundMoney(order.total_amount),
        remaining_debt: 0,
        payment_status: 'paid',
      };
      Object.assign(order, patch);
      orderUpdates.push({ orderId: order.id, data: patch });
    } else if (totalToApply > 0.01 && orderRem > 0.01) {
      const applied = Math.min(orderRem, totalToApply);
      const newRemaining = Math.max(0, roundMoney(orderRem - applied));
      const newPaid = roundMoney(Number(order.total_amount) - newRemaining);
      const newStatus = newRemaining <= 0.01 ? 'paid' : (newPaid > 0.01 ? 'partial' : 'debt');
      const patch = {
        paid_amount: newPaid,
        remaining_debt: newRemaining <= 0.01 ? 0 : newRemaining,
        payment_status: newStatus,
      };
      Object.assign(order, patch);
      orderUpdates.push({ orderId: order.id, data: patch });
      totalToApply = roundMoney(totalToApply - applied);
    }
  }

  saveLaundryLocalCache();

  // Persist payment + updated order statuses
  try {
    const { error } = await supabase.from('laundry_payments').insert(payment);
    if (error) throw error;
  } catch (err) {
    enqueueLaundry('addLaundryPayment', { payment });
  }

  for (const upd of orderUpdates) {
    try {
      const { error } = await supabase.from('laundry_orders').update(upd.data).eq('id', upd.orderId);
      if (error) throw error;
    } catch (err) {
      enqueueLaundry('updateLaundryOrder', { orderId: upd.orderId, data: upd.data });
    }
  }

  return payment;
};

// ───────── Prices ─────────
export const updateLaundryPrices = async (newPrices) => {
  for (const key in newPrices) {
    laundryStore.prices[key] = newPrices[key];
    const updated_at = new Date().toISOString();
    saveLaundryLocalCache();

    try {
      const { error } = await supabase.from('laundry_prices').update({ price: newPrices[key], updated_at }).eq('key', key);
      if (error) throw error;
    } catch (err) {
      enqueueLaundry('updateLaundryPrices', { key, price: newPrices[key], updated_at });
    }
  }
};
