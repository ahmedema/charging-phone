<script setup>
import { computed, ref } from 'vue'
import { laundryStore, getEffectiveOrderPaymentStatus } from '../../store/laundryDb.js'
import { isToday, isThisWeek, isThisMonth, parseISO } from 'date-fns'
import { Wallet, TrendingDown, Activity, Users, AlertCircle, Clock, CheckCircle, WashingMachine, ArrowUpLeft, PlusCircle } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

const router = useRouter()
const timeFilter = ref('today')

const filters = [
  { val: 'today', label: 'اليوم' },
  { val: 'week', label: 'الأسبوع' },
  { val: 'month', label: 'الشهر' },
]

const filteredOrders = computed(() => {
  return laundryStore.orders.filter(o => {
    if (!o.created_at) return false
    const d = parseISO(o.created_at)
    if (timeFilter.value === 'today') return isToday(d)
    if (timeFilter.value === 'week') return isThisWeek(d)
    if (timeFilter.value === 'month') return isThisMonth(d)
    return true
  })
})

const totalProfit = computed(() => filteredOrders.value.reduce((s, o) => s + Number(o.total_amount || 0), 0))
const totalDebt = computed(() => laundryStore.customers.reduce((s, c) => s + Number(c.total_debt || 0), 0))
const orderCount = computed(() => filteredOrders.value.length)
const customerCount = computed(() => laundryStore.customers.length)

const recentOrders = computed(() => laundryStore.orders.slice(0, 8))

const topDebtors = computed(() =>
  [...laundryStore.customers]
    .filter(c => Number(c.total_debt) > 0)
    .sort((a, b) => Number(b.total_debt) - Number(a.total_debt))
    .slice(0, 5)
)

const statusLabel = (s) => ({ new: 'جديد', washing: 'قيد الغسيل', ready: 'جاهز', delivered: 'تم التسليم' }[s] || s)
const statusClass = (s) => ({
  new: 'bg-blue-50 text-blue-700 border border-blue-200/70',
  washing: 'bg-amber-50 text-amber-700 border border-amber-200/70',
  ready: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
  delivered: 'bg-slate-100 text-slate-600 border border-slate-200/70',
}[s] || 'bg-slate-100 text-slate-600')

const paymentLabel = (p) => ({ paid: 'مدفوع', partial: 'جزئي', debt: 'دين' }[p] || p)
const paymentClass = (p) => ({
  paid: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70',
  partial: 'bg-amber-50 text-amber-700 border border-amber-200/70',
  debt: 'bg-red-50 text-red-700 border border-red-200/70',
}[p] || 'bg-slate-100 text-slate-600')

const formatDate = (iso) => {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('ar-PS', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div class="space-y-6 pb-24 md:pb-0">

    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
          <WashingMachine class="w-6 h-6" />
        </div>
        <div>
          <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">لوحة التحكم</h1>
          <p class="text-sm text-slate-500 font-medium mt-0.5">ملخص نشاط مغسلة المبحوح</p>
        </div>
      </div>

      <!-- Time Filter -->
      <div class="inline-flex w-full md:w-auto bg-white/90 p-1.5 rounded-2xl shadow-sm border border-slate-200/80 backdrop-blur-md overflow-x-auto">
        <button v-for="f in filters" :key="f.val" @click="timeFilter = f.val"
          class="flex-1 md:flex-none px-5 py-2 text-sm font-extrabold rounded-xl transition-all whitespace-nowrap"
          :class="timeFilter === f.val ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/20' : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'">
          {{ f.label }}
        </button>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-5">
      <div class="laundry-card rounded-3xl p-4 md:p-5 flex flex-col gap-3 hover:shadow-[0_12px_32px_rgba(16,185,129,0.12)] transition-all group relative overflow-hidden">
        <div class="absolute -left-5 -top-5 w-24 h-24 bg-emerald-100/70 rounded-full group-hover:scale-125 transition-transform duration-500"></div>
        <div class="p-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white w-fit shadow-md shadow-emerald-500/20 relative z-10"><Wallet class="w-5 h-5" /></div>
        <div class="relative z-10">
          <p class="text-xs font-bold text-slate-500">
            {{ timeFilter === 'today' ? 'ربح اليوم' : timeFilter === 'week' ? 'ربح الأسبوع' : 'ربح الشهر' }}
          </p>
          <div class="flex items-baseline gap-1 mt-1">
            <span class="text-2xl md:text-3xl font-black text-slate-900 tabular-nums" dir="ltr">{{ totalProfit.toFixed(1) }}</span>
            <span class="text-xs font-bold text-slate-500">₪</span>
          </div>
        </div>
      </div>

      <div class="laundry-card rounded-3xl p-4 md:p-5 flex flex-col gap-3 hover:shadow-[0_12px_32px_rgba(239,68,68,0.1)] transition-all group relative overflow-hidden">
        <div class="absolute -left-5 -top-5 w-24 h-24 bg-red-100/70 rounded-full group-hover:scale-125 transition-transform duration-500"></div>
        <div class="p-3 rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-white w-fit shadow-md shadow-red-500/20 relative z-10"><TrendingDown class="w-5 h-5" /></div>
        <div class="relative z-10">
          <p class="text-xs font-bold text-slate-500">إجمالي الديون</p>
          <div class="flex items-baseline gap-1 mt-1">
            <span class="text-2xl md:text-3xl font-black text-red-600 tabular-nums" dir="ltr">{{ totalDebt.toFixed(1) }}</span>
            <span class="text-xs font-bold text-slate-500">₪</span>
          </div>
        </div>
      </div>

      <div class="laundry-card rounded-3xl p-4 md:p-5 flex flex-col gap-3 hover:shadow-[0_12px_32px_rgba(13,148,136,0.12)] transition-all group relative overflow-hidden">
        <div class="absolute -left-5 -top-5 w-24 h-24 bg-teal-100/70 rounded-full group-hover:scale-125 transition-transform duration-500"></div>
        <div class="p-3 rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white w-fit shadow-md shadow-teal-500/20 relative z-10"><Activity class="w-5 h-5" /></div>
        <div class="relative z-10">
          <p class="text-xs font-bold text-slate-500">عدد الطلبات</p>
          <div class="flex items-baseline gap-1.5 mt-1">
            <span class="text-2xl md:text-3xl font-black text-slate-900 tabular-nums">{{ orderCount }}</span>
            <span class="text-xs font-bold text-slate-500">طلب</span>
          </div>
        </div>
      </div>

      <div class="laundry-card rounded-3xl p-4 md:p-5 flex flex-col gap-3 hover:shadow-[0_12px_32px_rgba(139,92,246,0.12)] transition-all group relative overflow-hidden">
        <div class="absolute -left-5 -top-5 w-24 h-24 bg-violet-100/70 rounded-full group-hover:scale-125 transition-transform duration-500"></div>
        <div class="p-3 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white w-fit shadow-md shadow-violet-500/20 relative z-10"><Users class="w-5 h-5" /></div>
        <div class="relative z-10">
          <p class="text-xs font-bold text-slate-500">الزبائن</p>
          <div class="flex items-baseline gap-1.5 mt-1">
            <span class="text-2xl md:text-3xl font-black text-slate-900 tabular-nums">{{ customerCount }}</span>
            <span class="text-xs font-bold text-slate-500">زبون</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Two Columns: Recent Orders + Top Debtors -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">

      <!-- Recent Orders -->
      <div class="lg:col-span-2 laundry-card rounded-3xl p-5 md:p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-base font-black text-slate-800 flex items-center gap-2">
            <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Clock class="w-4 h-4" />
            </span>
            آخر الطلبات
          </h2>
          <button @click="router.push('/laundry/history')" class="inline-flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-xl font-extrabold transition-colors">
            عرض الكل
            <ArrowUpLeft class="w-3.5 h-3.5" />
          </button>
        </div>
        <div v-if="recentOrders.length === 0" class="text-center py-12 text-slate-400">
          <WashingMachine class="w-12 h-12 mx-auto mb-2 opacity-30" />
          <p class="text-sm font-bold">لا توجد طلبات بعد</p>
        </div>
        <div v-else class="space-y-2.5">
          <div v-for="order in recentOrders" :key="order.id"
            class="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50/80 hover:bg-emerald-50/60 border border-slate-100 hover:border-emerald-200/70 transition-all cursor-pointer"
            @click="router.push('/laundry/history')">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-white border border-slate-200/70 text-slate-700 font-black text-sm flex items-center justify-center shrink-0">
                {{ order.customer_name?.charAt(0) || 'ز' }}
              </div>
              <div class="flex flex-col gap-0.5">
                <span class="font-extrabold text-slate-800 text-sm">{{ order.customer_name }}</span>
                <span class="text-[11px] text-slate-400 font-medium">{{ formatDate(order.created_at) }}</span>
              </div>
            </div>
            <div class="flex items-center gap-2 flex-wrap justify-end">
              <span class="text-sm font-black text-slate-800 tabular-nums" dir="ltr">{{ Number(order.total_amount).toFixed(1) }} ₪</span>
              <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg" :class="paymentClass(getEffectiveOrderPaymentStatus(order))">{{ paymentLabel(getEffectiveOrderPaymentStatus(order)) }}</span>
              <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-lg" :class="statusClass(order.order_status)">{{ statusLabel(order.order_status) }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Top Debtors -->
      <div class="laundry-card rounded-3xl p-5 md:p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-base font-black text-slate-800 flex items-center gap-2">
            <span class="w-8 h-8 rounded-xl bg-red-50 text-red-500 flex items-center justify-center">
              <AlertCircle class="w-4 h-4" />
            </span>
            أكثر الديون
          </h2>
          <button @click="router.push('/laundry/customers')" class="text-xs text-slate-500 hover:text-slate-700 font-bold">الكل</button>
        </div>
        <div v-if="topDebtors.length === 0" class="text-center py-12 text-slate-400">
          <CheckCircle class="w-10 h-10 mx-auto mb-2 opacity-40 text-emerald-500" />
          <p class="text-sm font-bold">لا توجد ديون 🎉</p>
        </div>
        <div v-else class="space-y-2.5">
          <div v-for="(cust, i) in topDebtors" :key="cust.id"
            class="flex items-center justify-between p-3.5 rounded-2xl bg-red-50/50 hover:bg-red-50 border border-red-100/80 transition-all cursor-pointer"
            @click="router.push('/laundry/customers')">
            <div class="flex items-center gap-2.5">
              <span class="w-7 h-7 rounded-xl bg-red-100 text-red-700 text-xs font-black flex items-center justify-center">{{ i + 1 }}</span>
              <span class="font-extrabold text-slate-800 text-sm">{{ cust.name }}</span>
            </div>
            <span class="text-red-600 font-black text-sm tabular-nums" dir="ltr">{{ Number(cust.total_debt).toFixed(1) }} ₪</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Quick Action -->
    <div class="rounded-3xl p-6 flex flex-col sm:flex-row gap-4 items-center justify-between bg-gradient-to-l from-slate-900 via-teal-950 to-emerald-950 text-white shadow-xl shadow-slate-900/10">
      <div>
        <p class="font-black text-lg">جاهز لاستقبال طلب جديد؟</p>
        <p class="text-sm text-emerald-200/80 font-medium mt-0.5">أضف طلب غسيل جديد واحسب التكلفة وأرسل الفاتورة مباشرة</p>
      </div>
      <button @click="router.push('/laundry/add-order')"
        class="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-sm shadow-lg shadow-emerald-950/40 transition-all hover:-translate-y-0.5 active:scale-95 shrink-0">
        <PlusCircle class="w-5 h-5" />
        إضافة طلب جديد
      </button>
    </div>
  </div>
</template>

<style scoped>
.laundry-card {
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(16px);
  border: 1px solid rgba(226, 232, 240, 0.75);
  box-shadow: 0 8px 30px rgba(15, 23, 42, 0.04);
}
</style>
