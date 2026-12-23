<script setup>
import { computed, ref, watch } from 'vue'
import { laundryStore, deleteLaundryOrder, updateOrderStatus, updateLaundryOrder, addLaundryPayment, getEffectiveOrderState } from '../../store/laundryDb.js'
import { buildInvoiceUrl } from '../../utils/invoiceLink.js'
import { useIsDesktop } from '../../composables/useIsDesktop.js'
import { formatArDateTime } from '../../utils/formatters.js'
import { BookOpen, Search, Trash2, Edit, AlertTriangle, X, Check, CheckCircle, Clock, Truck, MessageSquare, Send, Wallet } from 'lucide-vue-next'

const { isDesktop } = useIsDesktop()
const PAGE_SIZE = 40
const searchQuery = ref('')
const visibleLimit = ref(PAGE_SIZE)
const orderToDelete = ref(null)

watch(searchQuery, () => {
  visibleLimit.value = PAGE_SIZE
})

const statusOptions = [
  { id: 'new', name: 'جديد', icon: Clock },
  { id: 'washing', name: 'قيد الغسيل', icon: Truck },
  { id: 'ready', name: 'جاهز', icon: CheckCircle },
  { id: 'delivered', name: 'تم التسليم', icon: Check }
]

const filteredOrders = computed(() => {
  if (!searchQuery.value) return laundryStore.orders
  const q = searchQuery.value.toLowerCase()
  return laundryStore.orders.filter(o =>
    (o.customer_name && o.customer_name.toLowerCase().includes(q))
  )
})

const formatDate = (isoStr) => formatArDateTime(isoStr, '')

const displayedOrderRows = computed(() => {
  return filteredOrders.value.slice(0, visibleLimit.value).map(order => ({
    order,
    eff: getEffectiveOrderState(order),
    dateLabel: formatDate(order.created_at)
  }))
})

const hasMoreOrders = computed(() => filteredOrders.value.length > visibleLimit.value)
const showMoreOrders = () => { visibleLimit.value += PAGE_SIZE }
const showAllOrders = () => { visibleLimit.value = filteredOrders.value.length }

const paymentLabel = (p) => ({ paid: 'مدفوع كامل', partial: 'دفع جزئي', debt: 'دين' }[p] || p)
const paymentClass = (p) => ({
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-700 border-amber-200',
  debt: 'bg-red-50 text-red-700 border-red-200',
}[p] || 'bg-slate-100 text-slate-600')

const statusClass = (s) => ({
  new: 'bg-slate-100 text-slate-700 border-slate-200',
  washing: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  delivered: 'bg-slate-100 text-slate-400 border-slate-200 opacity-75'
}[s] || 'bg-white text-slate-700')

const readyModalOrder = ref(null)

const orderToSettle = ref(null)
const settlingOrder = ref(false)

const confirmSettleOrder = (order) => {
  orderToSettle.value = order
}

const handleSettleOrder = async () => {
  if (!orderToSettle.value || settlingOrder.value) return
  settlingOrder.value = true
  try {
    const order = orderToSettle.value
    const eff = getEffectiveOrderState(order)
    const amountDue = eff.remaining_debt > 0 ? eff.remaining_debt : Math.max(0, Number(order.total_amount) - Number(order.paid_amount || 0))

    if (order.customer_id && amountDue > 0) {
      await addLaundryPayment({
        customerId: order.customer_id,
        customerName: order.customer_name,
        amount: amountDue,
        notes: 'تسديد طلب من السجل',
        targetOrderId: order.id
      })
    } else {
      await updateLaundryOrder(order.id, {
        paid_amount: Number(order.total_amount),
        remaining_debt: 0,
        payment_status: 'paid'
      })
    }
    orderToSettle.value = null
  } catch (e) {
    console.error(e)
    alert('حدث خطأ أثناء تسجيل الدفع')
  } finally {
    settlingOrder.value = false
  }
}

const orderToEdit = ref(null)
const editOrderData = ref({ total_amount: 0, paid_amount: 0, notes: '' })

const openEditOrder = (order) => {
  const eff = getEffectiveOrderState(order)
  orderToEdit.value = order
  editOrderData.value = {
    total_amount: Number(order.total_amount),
    paid_amount: eff.paid_amount,
    notes: order.notes || ''
  }
}

const saveOrderEdit = async () => {
  if (!orderToEdit.value) return

  const total = Number(editOrderData.value.total_amount)
  const paid = Number(editOrderData.value.paid_amount)
  const remaining = Math.max(0, total - paid)

  const paymentStatus = remaining === 0 ? 'paid' : (paid > 0 ? 'partial' : 'debt')

  await updateLaundryOrder(orderToEdit.value.id, {
    total_amount: total,
    paid_amount: paid,
    remaining_debt: remaining,
    payment_status: paymentStatus,
    notes: editOrderData.value.notes
  })

  orderToEdit.value = null
}

const handleStatusChange = async (order, newStatus) => {
  await updateOrderStatus(order.id, newStatus)
  if (newStatus === 'ready') {
    const cust = laundryStore.customers.find(c => c.id === order.customer_id)
    if (cust && cust.phone) {
      readyModalOrder.value = { order, cust }
    }
  }
}

const sendReadyWhatsApp = (prefix = '972') => {
  if (!readyModalOrder.value) return
  const { order, cust } = readyModalOrder.value

  let msg = `مرحباً ${cust.name}، 🌹\n`
  msg += `نود إعلامك بأن طلبك في مغسلة المبحوح قد أصبح *جاهزاً للاستلام*! ✨\n\n`

  if (Number(order.remaining_debt) > 0) {
    msg += `المتبقي للدفع عند الاستلام: ${Number(order.remaining_debt).toFixed(1)} ₪\n`
  }
  msg += `📱 تحويل محفظة + جوال بي: 05997194386\n`
  const invUrl = buildInvoiceUrl(cust, laundryStore)
  if (invUrl) {
    msg += `📄 رابط فاتورتك:\n${invUrl}\n`
  }
  msg += `\nنحن في انتظارك، أهلاً وسهلاً بك! 🧺`

  let targetNumber = cust.phone.replace(/\D/g, '')
  if (targetNumber.startsWith('05')) {
    targetNumber = prefix + targetNumber.substring(1)
  }

  const encodedMsg = encodeURIComponent(msg)
  const url = `https://wa.me/${targetNumber}?text=${encodedMsg}`
  window.open(url, '_blank')

  readyModalOrder.value = null
}

const sendReadySms = () => {
  if (!readyModalOrder.value) return
  const { order, cust } = readyModalOrder.value

  let msg = `مرحباً ${cust.name}،\n`
  msg += `نود إعلامك بأن طلبك في مغسلة المبحوح قد أصبح جاهزاً للاستلام!\n\n`

  if (Number(order.remaining_debt) > 0) {
    msg += `المتبقي للدفع عند الاستلام: ${Number(order.remaining_debt).toFixed(1)} ₪\n`
  }
  msg += `تحويل محفظة + جوال بي: 05997194386\n`
  msg += `\nنحن في انتظارك، أهلاً وسهلاً بك!`

  let targetNumber = cust.phone.replace(/\D/g, '')
  const encodedMsg = encodeURIComponent(msg)
  const url = targetNumber ? `sms:${targetNumber}?body=${encodedMsg}` : `sms:?body=${encodedMsg}`
  window.open(url, '_self')

  readyModalOrder.value = null
}

const confirmDelete = (order) => {
  orderToDelete.value = order
}

const handleDelete = async () => {
  if (!orderToDelete.value) return
  await deleteLaundryOrder(orderToDelete.value.id)
  orderToDelete.value = null
}

const sendWhatsAppReceipt = (order, prefix = '972') => {
  const cust = laundryStore.customers.find(c => c.id === order.customer_id)
  if (!cust || !cust.phone) {
    alert('لا يوجد رقم هاتف محفوظ لهذا الزبون في السجلات.')
    return
  }

  const items = laundryStore.orderItems.filter(i => i.order_id === order.id)

  let msg = `مرحباً ${order.customer_name}،\n`
  msg += `هذه نسخة من فاتورة طلبك في مغسلة المبحوح.\n\n`

  items.forEach(item => {
    if (item.item_type === 'clothes') {
      msg += `👕 ملابس: ${item.weight_kg} كيلو (${Number(item.total_price).toFixed(1)} ₪)\n`
    }
    if (item.item_type === 'carpet') {
      msg += `🪶 سجاد: ${Number(item.unit_price).toFixed(1)} ₪\n`
    }
    if (item.item_type === 'blanket') {
      msg += `🛌 حرامات: ${Number(item.unit_price).toFixed(1)} ₪\n`
    }
  })

  msg += `\n`
  msg += `💰 المجموع: ${Number(order.total_amount).toFixed(1)} ₪\n`
  msg += `💳 المدفوع: ${Number(order.paid_amount).toFixed(1)} ₪\n`
  if (Number(order.remaining_debt) > 0) {
    msg += `📉 المتبقي (دين): ${Number(order.remaining_debt).toFixed(1)} ₪\n`
  }
  msg += `\nحالة الطلب: ${statusOptions.find(s => s.id === order.order_status)?.name || 'غير محدد'}\n`
  msg += `📱 تحويل محفظة + جوال بي: 05997194386\n`
  const invUrl = buildInvoiceUrl(cust, laundryStore)
  if (invUrl) {
    msg += `📄 رابط فاتورتك:\n${invUrl}\n`
  }
  msg += `شكراً لاختيارك مغسلة المبحوح أبو الفخر! 🌹`

  let targetNumber = cust.phone.replace(/\D/g, '')
  if (targetNumber.startsWith('05')) {
    targetNumber = prefix + targetNumber.substring(1)
  }

  const encodedMsg = encodeURIComponent(msg)
  const url = `https://wa.me/${targetNumber}?text=${encodedMsg}`
  window.open(url, '_blank')
}

const sendSmsReceipt = (order) => {
  const cust = laundryStore.customers.find(c => c.id === order.customer_id)
  if (!cust || !cust.phone) {
    alert('لا يوجد رقم هاتف محفوظ لهذا الزبون في السجلات.')
    return
  }

  const items = laundryStore.orderItems.filter(i => i.order_id === order.id)

  let msg = `مرحباً ${order.customer_name}،\n`
  msg += `هذه نسخة من فاتورة طلبك في مغسلة المبحوح.\n\n`

  items.forEach(item => {
    if (item.item_type === 'clothes') {
      msg += `ملابس: ${item.weight_kg} كيلو (${Number(item.total_price).toFixed(1)} ₪)\n`
    }
    if (item.item_type === 'carpet') {
      msg += `سجاد: ${Number(item.unit_price).toFixed(1)} ₪\n`
    }
    if (item.item_type === 'blanket') {
      msg += `حرامات: ${Number(item.unit_price).toFixed(1)} ₪\n`
    }
  })

  msg += `\n`
  msg += `المجموع: ${Number(order.total_amount).toFixed(1)} ₪\n`
  msg += `المدفوع: ${Number(order.paid_amount).toFixed(1)} ₪\n`
  if (Number(order.remaining_debt) > 0) {
    msg += `المتبقي (دين): ${Number(order.remaining_debt).toFixed(1)} ₪\n`
  }
  msg += `تحويل محفظة + جوال بي: 05997194386\n`
  msg += `\nشكراً لاختيارك مغسلة المبحوح!`

  let targetNumber = cust.phone.replace(/\D/g, '')
  const encodedMsg = encodeURIComponent(msg)
  const url = `sms:${targetNumber}?body=${encodedMsg}`
  window.open(url, '_self')
}
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-6 pb-20">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
          <BookOpen class="w-6 h-6" />
        </div>
        <div>
          <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">سجل الطلبات</h1>
          <p class="text-slate-500 mt-0.5 text-sm font-medium">عرض وإدارة جميع طلبات المغسلة</p>
        </div>
      </div>

      <div class="relative w-full md:w-72">
        <div class="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
          <Search class="w-4 h-4" />
        </div>
        <input v-model="searchQuery" type="text" placeholder="بحث باسم الزبون..."
          class="w-full pr-10 pl-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white/90 backdrop-blur-md shadow-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 text-sm font-bold text-slate-700 transition-all" />
      </div>
    </div>

    <!-- Desktop View (Table) -->
    <div v-if="isDesktop" class="bg-white/95 rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-200/70 overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-right">
          <thead class="bg-slate-50/90 text-slate-600 text-xs uppercase font-extrabold border-b border-slate-200/80">
            <tr>
              <th class="px-5 py-4">التاريخ</th>
              <th class="px-5 py-4">الزبون</th>
              <th class="px-5 py-4 text-center">الإجمالي</th>
              <th class="px-5 py-4 text-center">المدفوع</th>
              <th class="px-5 py-4 text-center">الدين</th>
              <th class="px-5 py-4 text-center">الدفع</th>
              <th class="px-5 py-4 text-center">حالة الطلب</th>
              <th class="px-5 py-4 text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="{ order, eff, dateLabel } in displayedOrderRows" :key="order.id" class="hover:bg-emerald-50/30 transition-colors">
              <td class="px-5 py-4 text-slate-500 font-mono text-xs whitespace-nowrap" dir="ltr">{{ dateLabel }}</td>
              <td class="px-5 py-4 font-extrabold text-slate-800">{{ order.customer_name }}</td>
              <td class="px-5 py-4 text-center font-black text-teal-700 tabular-nums" dir="ltr">{{ Number(order.total_amount).toFixed(1) }}</td>
              <td class="px-5 py-4 text-center font-extrabold text-emerald-600 tabular-nums" dir="ltr">{{ eff.paid_amount.toFixed(1) }}</td>
              <td class="px-5 py-4 text-center font-extrabold text-red-500 tabular-nums" dir="ltr">{{ eff.remaining_debt.toFixed(1) }}</td>
              <td class="px-5 py-4 text-center">
                <span class="px-2.5 py-1 text-[10px] font-extrabold rounded-xl border" :class="paymentClass(eff.payment_status)">
                  {{ paymentLabel(eff.payment_status) }}
                </span>
              </td>
              <td class="px-5 py-4 text-center">
                <select :value="order.order_status" @change="e => handleStatusChange(order, e.target.value)"
                  class="text-xs font-extrabold border rounded-xl px-2.5 py-1.5 outline-none cursor-pointer transition-colors"
                  :class="statusClass(order.order_status)">
                  <option v-for="opt in statusOptions" :key="opt.id" :value="opt.id">{{ opt.name }}</option>
                </select>
              </td>
              <td class="px-5 py-4 text-center">
                <div class="flex justify-center items-center gap-1.5">
                  <div class="relative group">
                    <button class="p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200/50 transition-all" title="إرسال فاتورة">
                      <Send class="w-4 h-4" />
                    </button>
                    <!-- Dropdown for actions -->
                    <div class="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 hidden group-hover:flex flex-col gap-1 bg-white border border-slate-200 p-1.5 rounded-2xl shadow-xl z-20 w-32">
                      <button @click="sendWhatsAppReceipt(order, '972')" class="text-xs font-extrabold text-slate-700 bg-slate-50 hover:bg-green-50 hover:text-green-700 py-1.5 px-2 rounded-xl transition-colors">واتساب (972)</button>
                      <button @click="sendWhatsAppReceipt(order, '970')" class="text-xs font-extrabold text-slate-700 bg-slate-50 hover:bg-teal-50 hover:text-teal-700 py-1.5 px-2 rounded-xl transition-colors">واتساب (970)</button>
                      <button @click="sendSmsReceipt(order)" class="text-xs font-extrabold text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 py-1.5 px-2 rounded-xl transition-colors">رسالة SMS</button>
                    </div>
                  </div>
                  <button
                    v-if="eff.payment_status !== 'paid'"
                    @click="confirmSettleOrder(order)"
                    class="p-2 rounded-xl bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/60 transition-all"
                    title="تسديد قيمة هذا الطلب"
                  >
                    <Wallet class="w-4 h-4" />
                  </button>
                  <button @click="openEditOrder(order)" class="p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200/50 transition-all" title="تعديل الطلب">
                    <Edit class="w-4 h-4" />
                  </button>
                  <button @click="confirmDelete(order)" class="p-2 rounded-xl bg-red-50 text-red-500 hover:bg-red-100 border border-red-200/50 transition-all" title="حذف الطلب">
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="filteredOrders.length === 0">
              <td colspan="8" class="px-5 py-14 text-center text-slate-400 font-bold">لا توجد طلبات مطابقة</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile View (Cards) -->
    <div v-else class="space-y-3.5">
      <div v-for="{ order, eff, dateLabel } in displayedOrderRows" :key="'mob-'+order.id" class="bg-white/95 rounded-3xl shadow-[0_6px_24px_rgb(0,0,0,0.04)] border border-slate-200/80 p-4 space-y-3 relative">

        <div class="absolute top-4 left-4 flex gap-1.5">
          <div class="relative group">
            <button class="text-emerald-600 hover:text-emerald-700 bg-emerald-50 border border-emerald-200/60 p-2 rounded-xl">
              <Send class="w-4 h-4" />
            </button>
            <div class="absolute top-full left-0 mt-1 hidden group-hover:flex flex-col gap-1 bg-white border border-slate-200 p-1.5 rounded-2xl shadow-xl z-20 w-32">
              <button @click="sendWhatsAppReceipt(order, '972')" class="text-xs font-extrabold text-slate-700 bg-slate-50 hover:bg-green-50 hover:text-green-700 py-1.5 rounded-xl">واتساب (972)</button>
              <button @click="sendWhatsAppReceipt(order, '970')" class="text-xs font-extrabold text-slate-700 bg-slate-50 hover:bg-teal-50 hover:text-teal-700 py-1.5 rounded-xl">واتساب (970)</button>
              <button @click="sendSmsReceipt(order)" class="text-xs font-extrabold text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 py-1.5 rounded-xl">رسالة SMS</button>
            </div>
          </div>
          <button
            v-if="eff.payment_status !== 'paid'"
            @click="confirmSettleOrder(order)"
            class="text-teal-700 bg-teal-50 border border-teal-200/60 p-2 rounded-xl"
            title="تسديد الطلب"
          >
            <Wallet class="w-4 h-4" />
          </button>
          <button @click="openEditOrder(order)" class="text-blue-600 bg-blue-50 border border-blue-200/60 p-2 rounded-xl">
            <Edit class="w-4 h-4" />
          </button>
          <button @click="confirmDelete(order)" class="text-red-500 bg-red-50 border border-red-200/60 p-2 rounded-xl">
            <Trash2 class="w-4 h-4" />
          </button>
        </div>

        <div class="pl-28">
          <h3 class="font-extrabold text-slate-900">{{ order.customer_name }}</h3>
          <p class="text-[11px] text-slate-400 mt-0.5 font-medium" dir="ltr">{{ dateLabel }}</p>
        </div>

        <div class="grid grid-cols-3 gap-2 bg-slate-50/90 rounded-2xl p-2.5 border border-slate-100 text-center">
          <div>
            <p class="text-[10px] font-bold text-slate-500">الإجمالي</p>
            <p class="font-black text-teal-700 text-xs tabular-nums" dir="ltr">{{ Number(order.total_amount).toFixed(1) }}</p>
          </div>
          <div class="border-x border-slate-200">
            <p class="text-[10px] font-bold text-slate-500">المدفوع</p>
            <p class="font-black text-emerald-600 text-xs tabular-nums" dir="ltr">{{ eff.paid_amount.toFixed(1) }}</p>
          </div>
          <div>
            <p class="text-[10px] font-bold text-slate-500">الباقي (دين)</p>
            <p class="font-black text-red-500 text-xs tabular-nums" dir="ltr">{{ eff.remaining_debt.toFixed(1) }}</p>
          </div>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-slate-100">
          <span class="px-2.5 py-1 text-[10px] font-extrabold rounded-xl border" :class="paymentClass(eff.payment_status)">
            {{ paymentLabel(eff.payment_status) }}
          </span>
          <select :value="order.order_status" @change="e => handleStatusChange(order, e.target.value)"
            class="text-xs font-extrabold border rounded-xl px-2.5 py-1 outline-none transition-colors"
            :class="statusClass(order.order_status)">
            <option v-for="opt in statusOptions" :key="opt.id" :value="opt.id">{{ opt.name }}</option>
          </select>
        </div>
      </div>
      <div v-if="filteredOrders.length === 0" class="text-center py-12 text-slate-400 bg-white rounded-3xl border border-dashed border-slate-200 font-bold">
        لا توجد طلبات مطابقة
      </div>
    </div>

    <!-- Pagination Bar -->
    <div v-if="hasMoreOrders" class="flex flex-wrap items-center justify-center gap-3 pt-2">
      <button
        type="button"
        @click="showMoreOrders"
        class="px-6 py-3 rounded-2xl bg-white border-2 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50 text-emerald-800 font-extrabold text-sm shadow-sm transition-all active:scale-95"
      >
        عرض المزيد ({{ displayedOrderRows.length }} من {{ filteredOrders.length }})
      </button>
      <button
        type="button"
        @click="showAllOrders"
        class="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all"
      >
        عرض الكل
      </button>
    </div>

    <!-- Settle Order Modal -->
    <transition name="page">
      <div v-if="orderToSettle" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="orderToSettle = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-sm relative z-10 overflow-hidden">
          <div class="bg-gradient-to-br from-emerald-50 to-teal-50 p-6 flex flex-col items-center justify-center border-b border-emerald-100 text-center relative">
            <button @click="orderToSettle = null" class="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-white rounded-full p-1.5 shadow-sm"><X class="w-5 h-5"/></button>
            <div class="w-14 h-14 bg-emerald-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-emerald-500/30 mb-3">
              <Wallet class="w-7 h-7" />
            </div>
            <h3 class="text-lg font-black text-emerald-900">تأكيد تسديد الطلب</h3>
            <p class="text-sm text-emerald-700/80 font-bold mt-1">
              الزبون: <span class="font-black">{{ orderToSettle.customer_name }}</span>
            </p>
          </div>
          <div class="p-5 space-y-4 text-center">
            <div class="bg-slate-50 rounded-2xl p-4 border border-slate-200">
              <p class="text-xs font-bold text-slate-500">المبلغ المتبقي للتسديد</p>
              <p class="text-2xl font-black text-emerald-600 mt-1 tabular-nums" dir="ltr">
                {{ getEffectiveOrderState(orderToSettle).remaining_debt.toFixed(1) }} ₪
              </p>
            </div>
            <p class="text-xs text-slate-500 font-bold">سيتم تسجيل دفعة بالمبلغ وتحويل حالة الطلب إلى مدفوع كامل تلقائياً.</p>
            <div class="flex gap-3">
              <button @click="handleSettleOrder" :disabled="settlingOrder" class="flex-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold py-3 rounded-2xl transition-all shadow-lg shadow-emerald-600/20">
                {{ settlingOrder ? 'جاري التسديد...' : 'نعم، تم الدفع' }}
              </button>
              <button @click="orderToSettle = null" class="flex-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold py-3 rounded-2xl transition-all">إلغاء</button>
            </div>
          </div>
        </div>
      </div>
    </transition>

    <!-- Delete Confirmation Modal -->
    <transition name="page">
      <div v-if="orderToDelete" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="orderToDelete = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-sm relative z-10 overflow-hidden">
          <div class="bg-red-50 p-6 flex flex-col items-center justify-center border-b border-red-100 text-center">
            <div class="w-14 h-14 bg-white rounded-full flex items-center justify-center text-red-500 shadow-sm mb-3">
              <AlertTriangle class="w-7 h-7" />
            </div>
            <h3 class="text-lg font-black text-red-700">تأكيد الحذف</h3>
            <p class="text-sm text-red-600/80 font-medium mt-1">هل أنت متأكد من حذف هذا الطلب للزبون <span class="font-bold">{{ orderToDelete.customer_name }}</span>؟</p>
          </div>
          <div class="p-5">
            <p class="text-xs text-slate-500 font-bold mb-4 text-center bg-slate-50 p-3 rounded-2xl border border-slate-200">
              ⚠️ سيتم إرجاع أي دين مسجل على الزبون بسبب هذا الطلب (عكس العملية).
            </p>
            <div class="flex gap-3">
              <button @click="handleDelete" class="flex-1 bg-red-500 hover:bg-red-600 text-white font-extrabold py-3 rounded-2xl transition-all shadow-lg shadow-red-500/20">نعم، احذف</button>
              <button @click="orderToDelete = null" class="flex-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold py-3 rounded-2xl transition-all">إلغاء</button>
            </div>
          </div>
        </div>
      </div>
    </transition>

    <!-- Ready WhatsApp Modal -->
    <transition name="page">
      <div v-if="readyModalOrder" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="readyModalOrder = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-sm relative z-10 overflow-hidden">
          <div class="bg-gradient-to-br from-emerald-50 to-teal-50 p-6 flex flex-col items-center justify-center border-b border-emerald-100 text-center relative">
            <button @click="readyModalOrder = null" class="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-white rounded-full p-1.5 shadow-sm"><X class="w-5 h-5"/></button>
            <div class="w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full flex items-center justify-center text-white shadow-lg shadow-emerald-500/30 mb-3 animate-bounce">
              <CheckCircle class="w-8 h-8" />
            </div>
            <h3 class="text-lg font-black text-emerald-900">الطلب أصبح جاهزاً! 🎉</h3>
            <p class="text-sm text-emerald-700/80 font-bold mt-1">هل تود إرسال رسالة للزبون <span class="font-black">{{ readyModalOrder.cust.name }}</span> ليأتي لاستلامه؟</p>
          </div>
          <div class="p-5 flex flex-col gap-2.5">
            <div v-if="readyModalOrder.cust.phone.replace(/\D/g, '').startsWith('05')" class="flex flex-col gap-2.5 w-full">
              <div class="flex gap-2.5 w-full">
                <button @click="sendReadyWhatsApp('972')" class="flex-1 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-500/20 active:scale-95">
                  <Send class="w-4 h-4" /> إرسال (972)
                </button>
                <button @click="sendReadyWhatsApp('970')" class="flex-1 bg-gradient-to-r from-teal-500 to-cyan-600 hover:from-teal-600 hover:to-cyan-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-teal-500/20 active:scale-95">
                  <Send class="w-4 h-4" /> إرسال (970)
                </button>
              </div>
              <button @click="sendReadySms()" class="w-full bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/20 active:scale-95">
                <MessageSquare class="w-4 h-4" /> رسالة SMS
              </button>
            </div>
            <div v-else class="flex flex-col gap-2.5 w-full">
              <button @click="sendReadyWhatsApp('972')" class="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-500/20 active:scale-95">
                <Send class="w-4 h-4" /> إرسال عبر واتساب
              </button>
              <button @click="sendReadySms()" class="w-full bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/20 active:scale-95">
                <MessageSquare class="w-4 h-4" /> رسالة SMS
              </button>
            </div>

            <button @click="readyModalOrder = null" class="w-full mt-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-600 py-3 rounded-2xl text-sm font-black transition-all active:scale-95">
              إلغاء
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Edit Order Modal -->
    <transition name="page">
      <div v-if="orderToEdit" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="orderToEdit = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-sm relative z-10 overflow-hidden">
          <div class="bg-gradient-to-br from-emerald-50 to-teal-50 p-6 flex flex-col items-center justify-center border-b border-emerald-100 text-center relative">
            <button @click="orderToEdit = null" class="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-white rounded-full p-1.5 shadow-sm"><X class="w-5 h-5"/></button>
            <div class="w-14 h-14 bg-white rounded-full flex items-center justify-center text-teal-600 shadow-sm mb-3">
              <Edit class="w-7 h-7" />
            </div>
            <h3 class="text-lg font-black text-teal-900">تعديل محاسبة الطلب</h3>
            <p class="text-xs text-teal-700 font-bold mt-1">سيتم إعادة حساب الدين تلقائياً</p>
          </div>
          <form @submit.prevent="saveOrderEdit" class="p-5 space-y-4">

            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1.5">الإجمالي (₪)</label>
              <input v-model.number="editOrderData.total_amount" type="number" step="0.5" min="0" required class="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50/50 outline-none focus:border-emerald-500 focus:bg-white font-black text-slate-700 tabular-nums" />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1.5">المدفوع (₪)</label>
              <input v-model.number="editOrderData.paid_amount" type="number" step="0.5" min="0" required class="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50/50 outline-none focus:border-emerald-500 focus:bg-white font-black text-slate-700 tabular-nums" />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1.5">ملاحظات الطلب</label>
              <textarea v-model="editOrderData.notes" rows="2" class="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50/50 outline-none focus:border-emerald-500 focus:bg-white font-bold text-slate-700"></textarea>
            </div>

            <div class="flex gap-3 pt-4 border-t border-slate-100">
              <button type="submit" class="flex-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold py-3 rounded-2xl transition-all shadow-lg shadow-emerald-600/20">حفظ التعديلات</button>
              <button type="button" @click="orderToEdit = null" class="flex-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold py-3 rounded-2xl transition-all">إلغاء</button>
            </div>
          </form>
        </div>
      </div>
    </transition>

  </div>
</template>
