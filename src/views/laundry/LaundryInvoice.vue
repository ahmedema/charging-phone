<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { supabase } from '../../supabase.js'
import { laundryStore, loadLaundryLocalCache } from '../../store/laundryDb.js'
import { decodeInvoicePayload } from '../../utils/invoiceLink.js'
import {
  WashingMachine, Phone, User, Calendar, CheckCircle2, AlertCircle,
  Wallet, ShoppingBag, Printer, Copy, Check, Clock, Truck, Sparkles, Receipt
} from 'lucide-vue-next'
import { format } from 'date-fns'
import { ar } from 'date-fns/locale'

const route = useRoute()
const loading = ref(true)
const copiedPhone = ref(false)
const invoiceData = ref(null)

const TRANSFER_PHONE = '05997194386'

const statusMeta = {
  new: { label: 'جديد', icon: Clock, cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  washing: { label: 'قيد الغسيل', icon: Truck, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  ready: { label: 'جاهز للاستلام', icon: Sparkles, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  delivered: { label: 'تم التسليم', icon: CheckCircle2, cls: 'bg-teal-50 text-teal-700 border-teal-200' }
}

const paymentMeta = {
  paid: { label: 'مدفوع كامل', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  partial: { label: 'دفع جزئي', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  debt: { label: 'دين', cls: 'bg-red-50 text-red-700 border-red-200' }
}

const normalizeLiveCustomerData = (customer, orders, orderItems, payments) => {
  const actualDebt = Math.max(0, Math.round((Number(customer.total_debt || 0)) * 100) / 100)
  const sortedAsc = (orders || [])
    .slice()
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))

  const unpaidOrders = sortedAsc.filter(o => Number(o.remaining_debt || 0) > 0.01 && o.payment_status !== 'paid')
  const sumUnpaid = unpaidOrders.reduce((s, o) => s + Number(o.remaining_debt || 0), 0)
  let excessPaid = Math.max(0, Math.round((sumUnpaid - actualDebt) * 100) / 100)
  const effMap = {}

  for (const o of unpaidOrders) {
    const oRem = Number(o.remaining_debt || 0)
    const applied = actualDebt <= 0.01 ? oRem : Math.min(oRem, excessPaid)
    excessPaid = Math.max(0, Math.round((excessPaid - applied) * 100) / 100)
    const effRem = Math.max(0, Math.round((oRem - applied) * 100) / 100)
    const effPaid = Math.max(0, Math.round((Number(o.total_amount || 0) - effRem) * 100) / 100)
    effMap[o.id] = {
      paid_amount: effPaid,
      remaining_debt: effRem <= 0.01 ? 0 : effRem,
      payment_status: effRem <= 0.01 ? 'paid' : (effPaid > 0.01 ? 'partial' : 'debt')
    }
  }

  const mappedOrders = (orders || [])
    .slice()
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .map(o => {
      const items = (orderItems || [])
        .filter(i => i.order_id === o.id)
        .map(it => {
          let label = 'حرامات'
          if (it.item_type === 'clothes') {
            label = `ملابس: ${it.weight_kg} كيلو (${it.with_powder === false ? 'بدون مسحوق' : 'مع مسحوق'})`
          } else if (it.item_type === 'carpet') {
            label = it.description ? `سجاد (${it.description})` : 'سجاد'
          } else if (it.description) {
            label = `حرامات (${it.description})`
          }
          return {
            ...it,
            label
          }
        })

      const eff = effMap[o.id] || {
        paid_amount: Number(o.remaining_debt || 0) <= 0.01 || o.payment_status === 'paid' ? Number(o.total_amount || 0) : Number(o.paid_amount || 0),
        remaining_debt: Number(o.remaining_debt || 0) <= 0.01 || o.payment_status === 'paid' ? 0 : Number(o.remaining_debt || 0),
        payment_status: Number(o.remaining_debt || 0) <= 0.01 || o.payment_status === 'paid' ? 'paid' : (o.payment_status || 'debt')
      }

      return {
        ...o,
        paid_amount: eff.paid_amount,
        remaining_debt: eff.remaining_debt,
        payment_status: eff.payment_status,
        items
      }
    })

  const mappedPayments = (payments || [])
    .slice()
    .sort((a, b) => new Date(b.payment_date || b.created_at) - new Date(a.payment_date || a.created_at))

  return {
    customer,
    orders: mappedOrders,
    payments: mappedPayments,
    isLive: true
  }
}

onMounted(async () => {
  const customerId = route.params.customerId
  const snapshotParam = route.query.d

  // 1. Try public RPC on Supabase first (if installed) for live data
  try {
    const { data: rpcData, error: rpcErr } = await supabase.rpc('get_customer_invoice', {
      p_customer_id: customerId
    })
    if (!rpcErr && rpcData && rpcData.customer) {
      invoiceData.value = normalizeLiveCustomerData(
        rpcData.customer,
        rpcData.orders,
        rpcData.order_items,
        rpcData.payments
      )
      loading.value = false
      return
    }
  } catch (e) {
    // RPC not installed or offline - continue to next source
  }

  // 2. If user is authenticated (e.g. shop owner opening from same browser), check live/cached store
  try {
    loadLaundryLocalCache()
    const localCust = laundryStore.customers.find(c => c.id === customerId)
    if (localCust) {
      invoiceData.value = normalizeLiveCustomerData(
        localCust,
        laundryStore.orders.filter(o => o.customer_id === customerId),
        laundryStore.orderItems,
        laundryStore.payments.filter(p => p.customer_id === customerId)
      )
      loading.value = false
      return
    }
  } catch (e) {
    // ignore
  }

  // 3. Fallback to compact snapshot embedded in URL `?d=...`
  if (snapshotParam) {
    const decoded = decodeInvoicePayload(String(snapshotParam))
    if (decoded) {
      invoiceData.value = { ...decoded, isLive: false }
      loading.value = false
      return
    }
  }

  loading.value = false
})

const totalBilled = computed(() => {
  if (!invoiceData.value) return 0
  return invoiceData.value.orders.reduce((s, o) => s + Number(o.total_amount || 0), 0)
})

const totalPaidOnOrders = computed(() => {
  if (!invoiceData.value) return 0
  const fromPayments = invoiceData.value.payments.reduce((s, p) => s + Number(p.amount || 0), 0)
  const fromOrders = invoiceData.value.orders.reduce((s, o) => s + Number(o.paid_amount || 0), 0)
  return Math.max(fromPayments, fromOrders)
})

const customerDebt = computed(() => Number(invoiceData.value?.customer?.total_debt || 0))

const formatDate = (iso) => {
  if (!iso) return ''
  try {
    return format(new Date(iso), 'dd MMM yyyy • hh:mm a', { locale: ar })
  } catch (e) {
    return iso
  }
}

const copyTransferPhone = async () => {
  try {
    await navigator.clipboard.writeText(TRANSFER_PHONE)
    copiedPhone.value = true
    setTimeout(() => { copiedPhone.value = false }, 2200)
  } catch (e) {
    // ignore
  }
}

const printInvoice = () => {
  window.print()
}
</script>

<template>
  <div class="min-h-screen invoice-bg py-6 px-3 sm:px-6 rtl">

    <!-- Loading Splash -->
    <div v-if="loading" class="min-h-[80vh] flex flex-col items-center justify-center gap-4">
      <div class="relative w-20 h-20 flex items-center justify-center">
        <div class="absolute inset-0 rounded-3xl bg-emerald-500/20 animate-ping"></div>
        <div class="w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-xl shadow-emerald-600/30 relative z-10">
          <WashingMachine class="w-10 h-10 animate-pulse" />
        </div>
      </div>
      <p class="text-lg font-black text-slate-800">مغسلة المبحوح أبو الفخر</p>
      <p class="text-xs font-bold text-slate-500">جاري تجهيز الفاتورة...</p>
    </div>

    <!-- Not Found -->
    <div v-else-if="!invoiceData" class="max-w-lg mx-auto mt-16 bg-white rounded-[2rem] shadow-xl border border-slate-200 p-8 text-center space-y-4">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
        <AlertCircle class="w-8 h-8" />
      </div>
      <h1 class="text-xl font-black text-slate-900">تعذر عرض الفاتورة</h1>
      <p class="text-sm text-slate-500 font-medium leading-relaxed">
        رابط الفاتورة غير مكتمل أو لم تعد البيانات متوفرة. يرجى طلب رابط جديد من <span class="font-extrabold text-slate-700">مغسلة المبحوح أبو الفخر</span>.
      </p>
    </div>

    <!-- Invoice Document -->
    <div v-else class="max-w-3xl mx-auto space-y-5 pb-12">

      <!-- Top Action Bar (hidden in print) -->
      <div class="flex items-center justify-between print:hidden px-1">
        <div class="inline-flex items-center gap-2 text-xs font-extrabold text-slate-500 bg-white/80 backdrop-blur px-3 py-1.5 rounded-full border border-slate-200/80 shadow-sm">
          <Receipt class="w-3.5 h-3.5 text-emerald-600" />
          فاتورة إلكترونية للزبون
        </div>
        <button
          type="button"
          @click="printInvoice"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-md transition-all active:scale-95"
        >
          <Printer class="w-4 h-4" />
          طباعة / حفظ PDF
        </button>
      </div>

      <!-- Main Invoice Card -->
      <div class="bg-white rounded-[2.25rem] shadow-[0_20px_60px_rgba(15,23,42,0.08)] border border-slate-200/80 overflow-hidden">

        <!-- Branded Header -->
        <div class="bg-gradient-to-br from-slate-900 via-teal-950 to-emerald-950 p-6 sm:p-8 text-white relative overflow-hidden">
          <div class="absolute -top-24 -left-24 w-64 h-64 bg-emerald-400/15 rounded-full blur-3xl"></div>
          <div class="absolute -bottom-24 -right-24 w-64 h-64 bg-teal-400/15 rounded-full blur-3xl"></div>

          <div class="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div class="flex items-center gap-4">
              <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-950/50 shrink-0 ring-4 ring-white/10">
                <WashingMachine class="w-9 h-9 text-white" />
              </div>
              <div>
                <h1 class="text-2xl sm:text-3xl font-black tracking-tight text-white">مغسلة المبحوح أبو الفخر</h1>
                <p class="text-emerald-200/90 text-xs sm:text-sm font-bold mt-1">كشف حساب ومعاملات الزبون التفصيلي</p>
              </div>
            </div>

            <div class="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 text-right sm:text-left shrink-0">
              <p class="text-[11px] font-bold text-emerald-200/80">تاريخ الكشف</p>
              <p class="text-xs font-extrabold text-white mt-0.5 flex items-center sm:justify-end gap-1.5">
                <Calendar class="w-3.5 h-3.5 text-emerald-300" />
                {{ formatDate(new Date().toISOString()).split(' • ')[0] }}
              </p>
            </div>
          </div>

          <!-- Customer Info Strip -->
          <div class="relative z-10 mt-6 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
                <User class="w-5 h-5 text-emerald-200" />
              </div>
              <div>
                <p class="text-[11px] text-emerald-200/75 font-bold">اسم الزبون</p>
                <p class="text-lg font-black text-white">{{ invoiceData.customer.name }}</p>
              </div>
            </div>

            <div v-if="invoiceData.customer.phone" class="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-xl border border-white/15">
              <Phone class="w-4 h-4 text-emerald-300" />
              <span class="font-bold text-sm tabular-nums" dir="ltr">{{ invoiceData.customer.phone }}</span>
            </div>
          </div>
        </div>

        <!-- Body -->
        <div class="p-5 sm:p-8 space-y-6">

          <!-- Debt / Balance Status Banner -->
          <div v-if="customerDebt > 0" class="rounded-3xl border-2 border-red-200 bg-gradient-to-br from-red-50 via-rose-50/70 to-amber-50/50 p-5 sm:p-6 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div class="flex items-center gap-3.5">
                <div class="w-12 h-12 rounded-2xl bg-red-500 text-white flex items-center justify-center shadow-lg shadow-red-500/25 shrink-0">
                  <AlertCircle class="w-6 h-6" />
                </div>
                <div>
                  <p class="text-xs font-extrabold text-red-700">إجمالي الدين المستحق عليك</p>
                  <p class="text-3xl font-black text-red-600 tabular-nums mt-0.5" dir="ltr">{{ customerDebt.toFixed(1) }} <span class="text-base">₪</span></p>
                </div>
              </div>
              <span class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-100 text-red-700 text-xs font-black w-fit">
                بانتظار السداد
              </span>
            </div>

            <!-- Payment Transfer Details Box -->
            <div class="bg-white/95 rounded-2xl border border-red-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div class="space-y-1">
                <p class="text-xs font-extrabold text-slate-600">للدفع والتسديد إلكترونياً عبر:</p>
                <p class="text-sm font-black text-slate-900">تحويل محفظة أو جوال بي (Jawwal Pay)</p>
                <p class="text-lg font-black text-emerald-700 tracking-wider tabular-nums" dir="ltr">📱 {{ TRANSFER_PHONE }}</p>
              </div>
              <button
                type="button"
                @click="copyTransferPhone"
                class="print:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-extrabold text-xs transition-all active:scale-95 shrink-0"
                :class="copiedPhone ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'"
              >
                <Check v-if="copiedPhone" class="w-4 h-4" />
                <Copy v-else class="w-4 h-4" />
                {{ copiedPhone ? 'تم نسخ الرقم' : 'نسخ رقم الجوال' }}
              </button>
            </div>
          </div>

          <div v-else-if="customerDebt < 0" class="rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-5 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3.5">
              <div class="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <Wallet class="w-6 h-6" />
              </div>
              <div>
                <p class="text-xs font-extrabold text-emerald-700">رصيدك الدائن المتوفر في المغسلة</p>
                <p class="text-2xl font-black text-emerald-700 tabular-nums mt-0.5" dir="ltr">{{ Math.abs(customerDebt).toFixed(1) }} <span class="text-sm">₪</span></p>
              </div>
            </div>
            <span class="px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">رصيد دائن ✓</span>
          </div>

          <div v-else class="rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-5 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3.5">
              <div class="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
                <CheckCircle2 class="w-6 h-6" />
              </div>
              <div>
                <p class="text-base font-black text-emerald-900">حسابك مصفّر بالكامل</p>
                <p class="text-xs font-bold text-emerald-700 mt-0.5">لا توجد أي ديون مستحقة عليك. شكراً لالتزامك!</p>
              </div>
            </div>
            <span class="px-3.5 py-1.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">خالص ✓</span>
          </div>

          <!-- Summary KPIs -->
          <div class="grid grid-cols-3 gap-3">
            <div class="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 text-center">
              <p class="text-[11px] font-bold text-slate-500">عدد الطلبات</p>
              <p class="text-xl font-black text-slate-900 mt-1 tabular-nums">{{ invoiceData.orders.length }}</p>
            </div>
            <div class="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 text-center">
              <p class="text-[11px] font-bold text-slate-500">إجمالي الفواتير</p>
              <p class="text-xl font-black text-teal-700 mt-1 tabular-nums" dir="ltr">{{ totalBilled.toFixed(1) }} <span class="text-xs">₪</span></p>
            </div>
            <div class="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 text-center">
              <p class="text-[11px] font-bold text-slate-500">إجمالي المدفوع</p>
              <p class="text-xl font-black text-emerald-600 mt-1 tabular-nums" dir="ltr">{{ totalPaidOnOrders.toFixed(1) }} <span class="text-xs">₪</span></p>
            </div>
          </div>

          <!-- Orders / Transactions Section -->
          <div class="space-y-3.5">
            <h2 class="text-base font-black text-slate-900 flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <ShoppingBag class="w-4 h-4" />
              </span>
              سجل الطلبات والمعاملات ({{ invoiceData.orders.length }})
            </h2>

            <div v-if="invoiceData.orders.length === 0" class="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-sm font-bold text-slate-400">
              لا توجد طلبات مسجلة حتى الآن.
            </div>

            <div v-else class="space-y-3">
              <div
                v-for="order in invoiceData.orders"
                :key="order.id"
                class="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-3 hover:border-teal-200 transition-colors"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-bold text-slate-500">{{ formatDate(order.created_at) }}</span>
                  <div class="flex items-center gap-1.5">
                    <span
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold"
                      :class="(statusMeta[order.order_status] || statusMeta.new).cls"
                    >
                      <component :is="(statusMeta[order.order_status] || statusMeta.new).icon" class="w-3 h-3" />
                      {{ (statusMeta[order.order_status] || statusMeta.new).label }}
                    </span>
                    <span
                      class="px-2.5 py-1 rounded-lg border text-[11px] font-extrabold"
                      :class="(paymentMeta[order.payment_status] || paymentMeta.debt).cls"
                    >
                      {{ (paymentMeta[order.payment_status] || paymentMeta.debt).label }}
                    </span>
                  </div>
                </div>

                <!-- Order Items -->
                <div v-if="order.items && order.items.length > 0" class="bg-white rounded-xl border border-slate-200/70 divide-y divide-slate-100">
                  <div v-for="(item, idx) in order.items" :key="idx" class="px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{{ item.label }}</span>
                    <span class="font-black text-slate-900 tabular-nums" dir="ltr">{{ Number(item.total_price || 0).toFixed(1) }} ₪</span>
                  </div>
                </div>

                <p v-if="order.notes" class="text-xs font-bold text-slate-500 bg-white px-3 py-2 rounded-xl border border-slate-100">
                  📝 {{ order.notes }}
                </p>

                <!-- Order Financial Breakdown -->
                <div class="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div class="bg-white rounded-xl py-2 px-2 border border-slate-100">
                    <span class="block text-[10px] font-bold text-slate-400">الإجمالي</span>
                    <span class="font-black text-sm text-slate-900 tabular-nums" dir="ltr">{{ Number(order.total_amount).toFixed(1) }} ₪</span>
                  </div>
                  <div class="bg-white rounded-xl py-2 px-2 border border-slate-100">
                    <span class="block text-[10px] font-bold text-slate-400">المدفوع</span>
                    <span class="font-black text-sm text-emerald-600 tabular-nums" dir="ltr">{{ Number(order.paid_amount).toFixed(1) }} ₪</span>
                  </div>
                  <div class="bg-white rounded-xl py-2 px-2 border border-slate-100">
                    <span class="block text-[10px] font-bold text-slate-400">المتبقي</span>
                    <span class="font-black text-sm tabular-nums" :class="(order.payment_status === 'paid' || Number(order.remaining_debt) === 0) ? 'text-slate-400' : 'text-red-600'" dir="ltr">
                      {{ order.payment_status === 'paid' ? '0.0' : Number(order.remaining_debt).toFixed(1) }} ₪
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Payments History Section -->
          <div class="space-y-3.5 pt-2">
            <h2 class="text-base font-black text-slate-900 flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Wallet class="w-4 h-4" />
              </span>
              سجل الدفعات المسددة ({{ invoiceData.payments.length }})
            </h2>

            <div v-if="invoiceData.payments.length === 0" class="text-center py-6 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs font-bold text-slate-400">
              لا توجد دفعات مالية إضافية مسجلة.
            </div>

            <div v-else class="space-y-2">
              <div
                v-for="pay in invoiceData.payments"
                :key="pay.id"
                class="flex items-center justify-between p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/70"
              >
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                    <Check class="w-4 h-4 stroke-[3]" />
                  </div>
                  <div>
                    <p class="font-extrabold text-slate-800 text-sm">دفعة مسددة</p>
                    <p class="text-[11px] font-medium text-slate-500">{{ formatDate(pay.payment_date || pay.created_at) }}</p>
                    <p v-if="pay.notes" class="text-xs font-bold text-slate-600 mt-0.5">📝 {{ pay.notes }}</p>
                  </div>
                </div>
                <span class="text-base font-black text-emerald-700 tabular-nums" dir="ltr">+ {{ Number(pay.amount).toFixed(1) }} ₪</span>
              </div>
            </div>
          </div>

        </div>

        <!-- Footer -->
        <div class="bg-slate-50 border-t border-slate-200/80 px-6 py-4 text-center space-y-1">
          <p class="text-xs font-black text-slate-700">مغسلة المبحوح أبو الفخر — شكراً لثقتكم بنا 🌹</p>
          <p v-if="customerDebt > 0" class="text-[11px] font-bold text-slate-500">
            تحويل محفظة أو جوال بي: <span class="font-black text-emerald-700 tabular-nums" dir="ltr">{{ TRANSFER_PHONE }}</span>
          </p>
        </div>

      </div>
    </div>
  </div>
</template>

<style scoped>
.invoice-bg {
  background: linear-gradient(135deg, #f8fafc 0%, #ecfdf5 50%, #f1f5f9 100%);
}
</style>
