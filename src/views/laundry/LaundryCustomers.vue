<script setup>
import { computed, ref, watch } from 'vue'
import { laundryStore, deleteLaundryCustomer, editLaundryCustomer, getEffectiveOrderPaymentStatus, customerOrderCountMap } from '../../store/laundryDb.js'
import LaundryMessageModal from '../../components/LaundryMessageModal.vue'
import { sanitizePhoneInput, isValidPhone, getPhoneError } from '../../utils/phoneValidation.js'
import { buildInvoiceUrl } from '../../utils/invoiceLink.js'
import { useIsDesktop } from '../../composables/useIsDesktop.js'
import { formatArDateTime } from '../../utils/formatters.js'
import { Users, Search, Trash2, Edit2, AlertTriangle, Phone, X, Filter, Eye, Clock, Truck, CheckCircle2, Check, ShoppingBag, Wallet, Send, Receipt } from 'lucide-vue-next'

const { isDesktop } = useIsDesktop()
const PAGE_SIZE = 40
const searchQuery = ref('')
const showDebtorsOnly = ref(false)
const visibleLimit = ref(PAGE_SIZE)

watch([searchQuery, showDebtorsOnly], () => {
  visibleLimit.value = PAGE_SIZE
})
const customerToDelete = ref(null)
const deleteWithOrders = ref(false)

const customerToEdit = ref(null)
const editFormData = ref({ name: '', phone: '' })

// Profile State
const customerProfile = ref(null)

// Message Modal State
const messageModalData = ref(null)

const profileOrders = computed(() => {
  if (!customerProfile.value) return []
  return laundryStore.orders
    .filter(o => o.customer_id === customerProfile.value.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
})

const activeOrders = computed(() => {
  return profileOrders.value.filter(o => ['new', 'washing', 'ready'].includes(o.order_status))
})

const pastOrders = computed(() => {
  return profileOrders.value.filter(o => o.order_status === 'delivered')
})

const profilePayments = computed(() => {
  if (!customerProfile.value) return []
  return (laundryStore.payments || [])
    .filter(p => p.customer_id === customerProfile.value.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
})

const openCustomerProfile = (cust) => {
  customerProfile.value = cust
}

const statusOptions = {
  new: { name: 'جديد', icon: Clock, color: 'text-slate-600 bg-slate-100 border-slate-200' },
  washing: { name: 'قيد الغسيل', icon: Truck, color: 'text-indigo-600 bg-indigo-100 border-indigo-200' },
  ready: { name: 'جاهز', icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-100 border-emerald-200' },
  delivered: { name: 'تم التسليم', icon: Check, color: 'text-slate-500 bg-slate-100 border-slate-200' }
}

const paymentLabel = (p) => ({ paid: 'مدفوع كامل', partial: 'دفع جزئي', debt: 'دين' }[p] || p)
const paymentClass = (p) => ({
  paid: 'text-emerald-700 bg-emerald-50 border border-emerald-200/60',
  partial: 'text-amber-700 bg-amber-50 border border-amber-200/60',
  debt: 'text-red-700 bg-red-50 border border-red-200/60',
}[p] || 'text-slate-600 bg-slate-50')

const filteredCustomers = computed(() => {
  let list = laundryStore.customers

  if (showDebtorsOnly.value) {
    list = [...list]
      .filter(c => Number(c.total_debt) > 0)
      .sort((a, b) => Number(b.total_debt) - Number(a.total_debt))
  }

  if (!searchQuery.value) return list
  const q = searchQuery.value.toLowerCase()
  return list.filter(c => c.name.toLowerCase().includes(q))
})

const formatDate = (isoStr) => formatArDateTime(isoStr, 'غير معروف')

const getOrderCount = (custId) => {
  return customerOrderCountMap.value.get(custId) || 0
}

const displayedCustomerRows = computed(() => {
  return filteredCustomers.value.slice(0, visibleLimit.value).map(cust => ({
    cust,
    orderCount: getOrderCount(cust.id),
    dateLabel: formatDate(cust.created_at)
  }))
})

const hasMoreCustomers = computed(() => filteredCustomers.value.length > visibleLimit.value)
const showMoreCustomers = () => { visibleLimit.value += PAGE_SIZE }
const showAllCustomers = () => { visibleLimit.value = filteredCustomers.value.length }

const confirmDelete = (cust) => {
  customerToDelete.value = cust
  deleteWithOrders.value = false
}

const handleDelete = async () => {
  if (!customerToDelete.value) return
  await deleteLaundryCustomer(customerToDelete.value.id, deleteWithOrders.value)
  customerToDelete.value = null
}

const openEditCustomer = (cust) => {
  customerToEdit.value = cust
  editFormData.value = { name: cust.name, phone: cust.phone || '' }
}

const editPhoneError = computed(() => getPhoneError(editFormData.value.phone))

const saveCustomerEdit = async () => {
  if (!editFormData.value.name.trim()) return
  if (!isValidPhone(editFormData.value.phone)) return
  await editLaundryCustomer(customerToEdit.value.id, {
    name: editFormData.value.name.trim(),
    phone: editFormData.value.phone.trim() || null
  })
  customerToEdit.value = null
}

const openCustomerMessageModal = (cust) => {
  const debt = Number(cust.total_debt || 0)
  const invoiceUrl = buildInvoiceUrl(cust, laundryStore)

  let msg = `مرحباً ${cust.name}،\n`
  if (debt > 0) {
    msg += `نود تذكيرك بوجود رصيد مستحق (دين) في مغسلة المبحوح أبو الفخر بقيمة: *${debt.toFixed(1)} ₪*\n\n`
  } else if (debt < 0) {
    msg += `تحية طيبة من مغسلة المبحوح أبو الفخر.\n📈 رصيدك الدائن الحالي لدينا: *${Math.abs(debt).toFixed(1)} ₪*\n\n`
  } else {
    msg += `تحية طيبة من مغسلة المبحوح أبو الفخر.\n✅ حسابك مصفر، لا يوجد ديون مستحقة.\n\n`
  }
  msg += `📱 تحويل محفظة + جوال بي: 05997194386\n`
  if (invoiceUrl) {
    msg += `\n📄 رابط فاتورتك ومعاملاتك:\n${invoiceUrl}\n`
  }
  msg += `شكراً لتعاملك معنا! 🌹`

  messageModalData.value = {
    customer: cust,
    phone: cust.phone || '',
    hasSavedPhone: Boolean(cust.phone && cust.phone.trim()),
    message: msg,
    invoiceUrl
  }
}

const openCustomerInvoice = (cust) => {
  const url = buildInvoiceUrl(cust, laundryStore)
  if (url) window.open(url, '_blank')
}
</script>

<template>
  <div class="max-w-6xl mx-auto space-y-6 pb-20">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
          <Users class="w-6 h-6" />
        </div>
        <div>
          <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">سجل الزبائن</h1>
          <p class="text-slate-500 mt-0.5 text-sm font-medium">إدارة زبائن المغسلة، الديون، وإرسال الرسائل</p>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
        <label class="flex items-center justify-center sm:justify-start gap-2.5 px-4 py-2.5 bg-white/90 backdrop-blur-md border-2 rounded-2xl cursor-pointer transition-all shadow-sm select-none"
               :class="showDebtorsOnly ? 'border-red-300 bg-red-50/70 text-red-700' : 'border-slate-200/80 hover:bg-slate-50 text-slate-700'">
          <input type="checkbox" v-model="showDebtorsOnly" class="w-4 h-4 rounded text-red-600 focus:ring-red-500 accent-red-600" />
          <span class="text-sm font-extrabold flex items-center gap-1.5">
            <Filter class="w-4 h-4" :class="showDebtorsOnly ? 'text-red-500' : 'text-slate-400'" />
            ديون فقط
          </span>
        </label>

        <div class="relative w-full md:w-72">
          <div class="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
            <Search class="w-4 h-4" />
          </div>
          <input v-model="searchQuery" type="text" placeholder="بحث باسم الزبون..."
            class="w-full pr-10 pl-4 py-2.5 rounded-2xl border-2 border-slate-200/80 bg-white/90 backdrop-blur-md shadow-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 text-sm font-bold text-slate-700 transition-all" />
        </div>
      </div>
    </div>

    <!-- Desktop View -->
    <div v-if="isDesktop" class="bg-white/95 rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-200/70 overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm text-right">
          <thead class="bg-slate-50/90 text-slate-600 text-xs uppercase font-extrabold border-b border-slate-200/80">
            <tr>
              <th class="px-5 py-4">اسم الزبون</th>
              <th class="px-5 py-4">رقم الهاتف</th>
              <th class="px-5 py-4 text-center">عدد الطلبات</th>
              <th class="px-5 py-4 text-center">إجمالي الدين</th>
              <th class="px-5 py-4">تاريخ الإضافة</th>
              <th class="px-5 py-4 text-center">إجراءات</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="{ cust, orderCount, dateLabel } in displayedCustomerRows" :key="cust.id" class="hover:bg-emerald-50/30 transition-colors">
              <td class="px-5 py-4">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-700 font-black text-sm flex items-center justify-center shrink-0">
                    {{ cust.name?.charAt(0) || 'ز' }}
                  </div>
                  <span class="font-extrabold text-slate-800">{{ cust.name }}</span>
                </div>
              </td>
              <td class="px-5 py-4 text-slate-500" dir="ltr">
                <div v-if="cust.phone" class="inline-flex items-center gap-2">
                  <a :href="'tel:' + cust.phone" class="hover:text-emerald-600 font-bold tabular-nums transition-colors">
                    {{ cust.phone }}
                  </a>
                  <button
                    type="button"
                    @click="openCustomerMessageModal(cust)"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/70 text-xs font-extrabold transition-all active:scale-95"
                    title="إرسال رسالة للزبون"
                  >
                    <Send class="w-3.5 h-3.5" />
                    <span>إرسال</span>
                  </button>
                </div>
                <button
                  v-else
                  type="button"
                  @click="openCustomerMessageModal(cust)"
                  class="text-xs font-bold text-slate-400 hover:text-emerald-600 transition-colors"
                >
                  + إضافة رقم وإرسال
                </button>
              </td>
              <td class="px-5 py-4 text-center">
                <span class="inline-flex items-center justify-center min-w-[2rem] px-2.5 py-1 rounded-xl bg-slate-100 font-extrabold text-slate-700 text-xs tabular-nums">
                  {{ orderCount }}
                </span>
              </td>
              <td class="px-5 py-4 text-center font-black tabular-nums" dir="ltr">
                <span v-if="Number(cust.total_debt) < 0" class="inline-block px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/60 text-xs">
                  {{ Math.abs(Number(cust.total_debt)).toFixed(1) }} ₪ (رصيد)
                </span>
                <span v-else-if="Number(cust.total_debt) > 0" class="inline-block px-3 py-1 rounded-xl bg-red-50 text-red-600 border border-red-200/60 text-xs">
                  {{ Number(cust.total_debt).toFixed(1) }} ₪
                </span>
                <span v-else class="inline-block px-3 py-1 rounded-xl bg-slate-50 text-slate-500 text-xs">
                  0.0 ₪
                </span>
              </td>
              <td class="px-5 py-4 text-slate-400 text-xs font-medium">{{ dateLabel }}</td>
              <td class="px-5 py-4 text-center">
                <div class="flex justify-center items-center gap-1.5">
                  <button
                    @click="openCustomerMessageModal(cust)"
                    class="p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200/50 transition-all active:scale-95"
                    title="إرسال رسالة واتساب / SMS"
                  >
                    <Send class="w-4 h-4" />
                  </button>
                  <button
                    @click="openCustomerInvoice(cust)"
                    class="p-2 rounded-xl bg-teal-50 text-teal-600 hover:bg-teal-100 border border-teal-200/50 transition-all active:scale-95"
                    title="عرض صفحة الفاتورة"
                  >
                    <Receipt class="w-4 h-4" />
                  </button>
                  <button @click="openCustomerProfile(cust)" class="p-2 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200/50 transition-all active:scale-95" title="ملف الزبون والحركة">
                    <Eye class="w-4 h-4" />
                  </button>
                  <button @click="openEditCustomer(cust)" class="p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200/50 transition-all active:scale-95" title="تعديل الزبون">
                    <Edit2 class="w-4 h-4" />
                  </button>
                  <button @click="confirmDelete(cust)" class="p-2 rounded-xl bg-red-50 text-red-500 hover:bg-red-100 border border-red-200/50 transition-all active:scale-95" title="حذف الزبون">
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="filteredCustomers.length === 0">
              <td colspan="6" class="px-5 py-14 text-center text-slate-400 font-bold">لا يوجد زبائن مطابقين</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Mobile View -->
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div v-for="{ cust, orderCount } in displayedCustomerRows" :key="'mob-'+cust.id" class="bg-white/95 rounded-3xl shadow-[0_6px_24px_rgb(0,0,0,0.04)] border border-slate-200/80 p-5 relative">
        <div class="absolute top-4 left-4 flex gap-1.5">
          <button
            @click="openCustomerMessageModal(cust)"
            class="p-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 border border-emerald-200/60 transition-all active:scale-95"
            title="إرسال رسالة"
          >
            <Send class="w-4 h-4" />
          </button>
          <button
            @click="openCustomerInvoice(cust)"
            class="p-2 rounded-xl bg-teal-50 text-teal-600 hover:bg-teal-100 border border-teal-200/60 transition-all active:scale-95"
            title="عرض الفاتورة"
          >
            <Receipt class="w-4 h-4" />
          </button>
          <button @click="openCustomerProfile(cust)" class="p-2 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200/60 transition-all active:scale-95">
            <Eye class="w-4 h-4" />
          </button>
          <button @click="openEditCustomer(cust)" class="p-2 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 border border-blue-200/60 transition-all active:scale-95">
            <Edit2 class="w-4 h-4" />
          </button>
          <button @click="confirmDelete(cust)" class="p-2 rounded-xl bg-red-50 text-red-500 hover:bg-red-100 border border-red-200/60 transition-all active:scale-95">
            <Trash2 class="w-4 h-4" />
          </button>
        </div>

        <div class="flex items-center gap-3 mb-2 pl-28">
          <div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 text-teal-800 font-black text-base flex items-center justify-center shrink-0">
            {{ cust.name?.charAt(0) || 'ز' }}
          </div>
          <div class="min-w-0">
            <h3 class="font-extrabold text-slate-900 text-base truncate">{{ cust.name }}</h3>
            <div class="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
              <button
                v-if="cust.phone"
                type="button"
                @click="openCustomerMessageModal(cust)"
                class="flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-bold tabular-nums"
                dir="ltr"
              >
                <Phone class="w-3 h-3" /> {{ cust.phone }}
              </button>
              <span v-else class="flex items-center gap-1 text-slate-400"><Phone class="w-3 h-3" /> لا يوجد رقم</span>
            </div>
          </div>
        </div>

        <div class="mt-4 flex items-center justify-between bg-slate-50/90 p-3 rounded-2xl border border-slate-100">
          <div class="text-center flex-1 border-l border-slate-200">
            <p class="text-[10px] font-bold text-slate-500">الطلبات</p>
            <p class="font-black text-slate-800 tabular-nums">{{ orderCount }}</p>
          </div>
          <div class="text-center flex-1">
            <p class="text-[10px] font-bold text-slate-500">الدين / الرصيد</p>
            <p class="font-black text-sm tabular-nums" :class="Number(cust.total_debt) > 0 ? 'text-red-600' : 'text-emerald-600'" dir="ltr">
              <span v-if="Number(cust.total_debt) < 0">
                {{ Math.abs(Number(cust.total_debt)).toFixed(1) }} ₪ (رصيد)
              </span>
              <span v-else>
                {{ Number(cust.total_debt).toFixed(1) }} ₪
              </span>
            </p>
          </div>
        </div>
      </div>
      <div v-if="filteredCustomers.length === 0" class="sm:col-span-2 text-center py-12 text-slate-400 bg-white rounded-3xl border border-dashed border-slate-200 font-bold">
        لا يوجد زبائن مطابقين
      </div>
    </div>

    <!-- Pagination Bar -->
    <div v-if="hasMoreCustomers" class="flex flex-wrap items-center justify-center gap-3 pt-2">
      <button
        type="button"
        @click="showMoreCustomers"
        class="px-6 py-3 rounded-2xl bg-white border-2 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50 text-emerald-800 font-extrabold text-sm shadow-sm transition-all active:scale-95"
      >
        عرض المزيد ({{ displayedCustomerRows.length }} من {{ filteredCustomers.length }})
      </button>
      <button
        type="button"
        @click="showAllCustomers"
        class="px-4 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all"
      >
        عرض الكل
      </button>
    </div>

    <!-- Delete Modal -->
    <transition name="page">
      <div v-if="customerToDelete" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="customerToDelete = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-sm relative z-10 overflow-hidden">
          <div class="bg-red-50 p-6 flex flex-col items-center justify-center border-b border-red-100 text-center">
            <div class="w-14 h-14 bg-white rounded-full flex items-center justify-center text-red-500 shadow-sm mb-3">
              <AlertTriangle class="w-7 h-7" />
            </div>
            <h3 class="text-lg font-black text-red-700">تأكيد حذف الزبون</h3>
            <p class="text-sm text-red-600/80 font-medium mt-1">هل أنت متأكد من حذف <span class="font-bold">{{ customerToDelete.name }}</span>؟</p>
          </div>
          <div class="p-5 space-y-4">

            <label class="flex items-start gap-3 p-3.5 bg-red-50/50 border border-red-100 rounded-2xl cursor-pointer">
              <input type="checkbox" v-model="deleteWithOrders" class="mt-1 w-4 h-4 rounded text-red-600 focus:ring-red-500" />
              <div class="text-xs">
                <span class="font-bold text-slate-800 block">حذف جميع حركاته أيضاً؟</span>
                <span class="text-slate-500 block mt-0.5">إذا لم تختر هذا، ستبقى طلباته مسجلة في السجل لكن بدون ارتباط بهذا الزبون.</span>
              </div>
            </label>

            <div class="flex gap-3 pt-2">
              <button @click="handleDelete" class="flex-1 bg-red-500 hover:bg-red-600 text-white font-extrabold py-3 rounded-2xl transition-all shadow-lg shadow-red-500/20">نعم، احذف</button>
              <button @click="customerToDelete = null" class="flex-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold py-3 rounded-2xl transition-all">إلغاء</button>
            </div>
          </div>
        </div>
      </div>
    </transition>

    <!-- Edit Customer Modal -->
    <transition name="page">
      <div v-if="customerToEdit" class="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="customerToEdit = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-sm relative z-10 overflow-hidden">
          <div class="bg-gradient-to-br from-emerald-50 to-teal-50 p-6 flex flex-col items-center justify-center border-b border-emerald-100 text-center relative">
            <button @click="customerToEdit = null" class="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-white rounded-full p-1.5 shadow-sm"><X class="w-5 h-5"/></button>
            <div class="w-14 h-14 bg-white rounded-full flex items-center justify-center text-teal-600 shadow-sm mb-3">
              <Edit2 class="w-7 h-7" />
            </div>
            <h3 class="text-lg font-black text-teal-900">تعديل بيانات الزبون</h3>
          </div>
          <form @submit.prevent="saveCustomerEdit" class="p-5 space-y-4">

            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1.5">اسم الزبون</label>
              <input v-model="editFormData.name" type="text" required class="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50/50 outline-none focus:border-emerald-500 focus:bg-white font-bold text-slate-700 transition-all" />
            </div>

            <div>
              <label class="block text-xs font-bold text-slate-500 mb-1.5">رقم الهاتف (10 أرقام فقط)</label>
              <input v-model="editFormData.phone" @input="editFormData.phone = sanitizePhoneInput(editFormData.phone)" type="tel" inputmode="numeric" maxlength="10" placeholder="059xxxxxxx" dir="ltr"
                class="w-full px-4 py-3 rounded-2xl border-2 outline-none focus:bg-white font-bold text-slate-700 text-left transition-all tabular-nums"
                :class="editPhoneError ? 'border-red-400 bg-red-50/40 focus:border-red-500' : 'border-slate-200 bg-slate-50/50 focus:border-emerald-500'" />
              <p v-if="editPhoneError" class="text-xs font-extrabold text-red-600 mt-1.5">{{ editPhoneError }}</p>
            </div>

            <div class="flex gap-3 pt-4 border-t border-slate-100">
              <button type="submit" :disabled="!isValidPhone(editFormData.phone)"
                class="flex-1 text-white font-extrabold py-3 rounded-2xl transition-all"
                :class="!isValidPhone(editFormData.phone) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-lg shadow-emerald-600/20'">حفظ التعديلات</button>
              <button type="button" @click="customerToEdit = null" class="flex-1 bg-white border-2 border-slate-200 hover:bg-slate-50 text-slate-700 font-extrabold py-3 rounded-2xl transition-all">إلغاء</button>
            </div>
          </form>
        </div>
      </div>
    </transition>

    <!-- Customer Profile / History Modal -->
    <transition name="page">
      <div v-if="customerProfile" class="fixed inset-0 z-[110] flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="customerProfile = null"></div>
        <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200 w-full max-w-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh]">

          <!-- Header -->
          <div class="bg-gradient-to-br from-slate-900 via-teal-900 to-emerald-900 p-6 flex flex-col relative shrink-0 overflow-hidden text-white">
            <div class="absolute top-0 right-0 w-64 h-64 bg-emerald-400/15 rounded-full blur-3xl -mr-20 -mt-20"></div>
            <button @click.stop="customerProfile = null" class="absolute top-4 left-4 text-white/70 hover:text-white bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-full w-10 h-10 flex items-center justify-center transition-all z-30 shadow-sm active:scale-95"><X class="w-5 h-5"/></button>

            <div class="flex flex-wrap items-center gap-4 z-10">
              <div class="w-16 h-16 bg-white/15 backdrop-blur-xl rounded-2xl flex items-center justify-center border border-white/25 shadow-inner shrink-0">
                <Users class="w-8 h-8 text-white" />
              </div>
              <div class="flex-1 min-w-[160px]">
                <h3 class="text-2xl font-black text-white">{{ customerProfile.name }}</h3>
                <p v-if="customerProfile.phone" class="text-emerald-100 font-medium mt-1 flex items-center gap-1.5 text-sm tabular-nums" dir="ltr">
                  <Phone class="w-3.5 h-3.5" /> {{ customerProfile.phone }}
                </p>
                <p v-else class="text-white/60 font-medium mt-1 text-xs">لا يوجد رقم هاتف</p>
              </div>

              <div class="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  @click="openCustomerInvoice(customerProfile)"
                  class="px-3.5 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 text-white border border-white/20 font-extrabold text-xs flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <Receipt class="w-4 h-4" />
                  الفاتورة
                </button>
                <button
                  type="button"
                  @click="openCustomerMessageModal(customerProfile)"
                  class="px-3.5 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-950/30 transition-all active:scale-95"
                >
                  <Send class="w-4 h-4" />
                  إرسال رسالة
                </button>
                <div class="bg-white/10 backdrop-blur-md border border-white/20 p-3 rounded-2xl text-center min-w-[100px]">
                  <p class="text-[10px] font-bold text-emerald-100 uppercase mb-0.5">
                    {{ Number(customerProfile.total_debt) > 0 ? 'الديون المستحقة' : 'الرصيد الدائن' }}
                  </p>
                  <p class="text-xl font-black text-white tabular-nums" dir="ltr">
                    {{ Math.abs(Number(customerProfile.total_debt)).toFixed(1) }} <span class="text-xs">₪</span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          <!-- Scrollable Content -->
          <div class="p-5 flex-1 overflow-y-auto bg-slate-50">

            <!-- Active Orders -->
            <div v-if="activeOrders.length > 0" class="mb-8">
              <h4 class="text-sm font-black text-slate-800 mb-4 flex items-center gap-2">
                <ShoppingBag class="w-4 h-4 text-emerald-600" />
                الطلبات النشطة ({{ activeOrders.length }})
              </h4>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div v-for="order in activeOrders" :key="order.id"
                     class="bg-white rounded-2xl p-4 border-2 shadow-sm transition-all relative overflow-hidden"
                     :class="order.order_status === 'ready' ? 'border-emerald-200 shadow-emerald-500/5' : 'border-indigo-200 shadow-indigo-500/5'">

                  <div class="absolute top-0 right-0 w-full h-1" :class="order.order_status === 'ready' ? 'bg-emerald-400' : 'bg-indigo-400'"></div>

                  <div class="flex justify-between items-start mb-3 mt-1">
                    <span class="px-2.5 py-1 text-[10px] font-bold rounded-lg border flex items-center gap-1.5"
                          :class="statusOptions[order.order_status]?.color">
                      <component :is="statusOptions[order.order_status]?.icon" class="w-3.5 h-3.5" />
                      {{ statusOptions[order.order_status]?.name }}
                    </span>
                    <span class="text-xs font-bold text-slate-400" dir="ltr">{{ formatDate(order.created_at).split(' - ')[0] }}</span>
                  </div>

                  <div class="flex justify-between items-end mt-4">
                    <div>
                      <p class="text-[10px] font-bold text-slate-500 mb-0.5">تكلفة الطلب</p>
                      <p class="font-black text-slate-800 text-lg tabular-nums" dir="ltr">{{ Number(order.total_amount).toFixed(1) }} ₪</p>
                    </div>
                    <span class="px-2.5 py-1 text-[10px] font-bold rounded-lg" :class="paymentClass(getEffectiveOrderPaymentStatus(order))">
                      {{ paymentLabel(getEffectiveOrderPaymentStatus(order)) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Payments History -->
            <div class="mb-8">
              <h4 class="text-sm font-black text-slate-800 mb-4 flex items-center gap-2">
                <Wallet class="w-4 h-4 text-emerald-500" />
                سجل الدفعات المالية المسددة ({{ profilePayments.length }})
              </h4>

              <div v-if="profilePayments.length === 0" class="text-center py-6 bg-white rounded-2xl border border-dashed border-slate-200">
                <p class="text-xs text-slate-400 font-medium">لا توجد دفعات مسجلة لهذا الزبون.</p>
              </div>

              <div v-else class="space-y-2">
                <div v-for="pay in profilePayments" :key="pay.id"
                     class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-sm flex items-center justify-between hover:border-emerald-200 transition-colors">
                  <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Check class="w-5 h-5 stroke-[3]" />
                    </div>
                    <div>
                      <p class="font-extrabold text-slate-700 text-sm">تسديد دفعة نقدية</p>
                      <p class="text-[10px] text-slate-400 mt-0.5" dir="ltr">{{ formatDate(pay.payment_date) }}</p>
                      <p v-if="pay.notes" class="text-xs text-slate-500 mt-1 font-bold bg-slate-50 px-2 py-0.5 rounded border border-slate-100 w-fit">
                        📝 {{ pay.notes }}
                      </p>
                    </div>
                  </div>
                  <div class="text-left">
                    <span class="text-emerald-600 font-black text-base tabular-nums" dir="ltr">+ {{ Number(pay.amount).toFixed(1) }} ₪</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Timeline for Past Orders -->
            <div>
              <h4 class="text-sm font-black text-slate-800 mb-4 flex items-center gap-2">
                <Clock class="w-4 h-4 text-slate-400" />
                سجل الطلبات السابقة ({{ pastOrders.length }})
              </h4>

              <div v-if="pastOrders.length === 0" class="text-center py-8 bg-white rounded-2xl border border-dashed border-slate-200">
                <p class="text-sm text-slate-400 font-medium">لا توجد طلبات سابقة لهذا الزبون.</p>
              </div>

              <div v-else class="space-y-3 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 before:to-transparent">
                <div v-for="order in pastOrders" :key="order.id" class="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">

                  <!-- Timeline Dot -->
                  <div class="flex items-center justify-center w-10 h-10 rounded-full border-4 border-slate-50 bg-white text-slate-400 group-hover:text-emerald-500 group-hover:border-emerald-100 transition-colors shadow-sm shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                    <Check class="w-4 h-4" />
                  </div>

                  <!-- Timeline Content -->
                  <div class="w-[calc(100%-3rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-2xl bg-white border border-slate-200 shadow-sm transition-all hover:shadow-md hover:border-slate-300">
                    <div class="flex justify-between items-start mb-2">
                      <p class="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md" dir="ltr">{{ formatDate(order.created_at) }}</p>
                      <span class="px-2 py-0.5 text-[9px] font-bold rounded" :class="paymentClass(getEffectiveOrderPaymentStatus(order))">
                        {{ paymentLabel(getEffectiveOrderPaymentStatus(order)) }}
                      </span>
                    </div>
                    <div class="flex justify-between items-end">
                      <div>
                        <p class="text-[10px] font-bold text-slate-500 mb-0.5">الإجمالي</p>
                        <p class="font-black text-slate-700 text-sm tabular-nums" dir="ltr">{{ Number(order.total_amount).toFixed(1) }} ₪</p>
                      </div>
                      <div class="text-left">
                        <p class="text-[10px] font-bold text-slate-500 mb-0.5">المدفوع</p>
                        <p class="font-black text-emerald-600 text-sm tabular-nums" dir="ltr">{{ Number(order.paid_amount).toFixed(1) }} ₪</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </transition>

    <!-- Customer WhatsApp / SMS Message Modal -->
    <LaundryMessageModal
      :show="Boolean(messageModalData)"
      title="إرسال رسالة للزبون"
      subtitle="يمكنك تعديل نص الرسالة وإرسالها عبر واتساب أو SMS"
      :customer-name="messageModalData?.customer?.name || ''"
      :customer-id="messageModalData?.customer?.id"
      :initial-phone="messageModalData?.phone || ''"
      :has-saved-phone="Boolean(messageModalData?.hasSavedPhone)"
      :initial-message="messageModalData?.message || ''"
      :invoice-url="messageModalData?.invoiceUrl || ''"
      skip-label="إغلاق النافذة"
      variant="message"
      @close="messageModalData = null"
    />

  </div>
</template>
