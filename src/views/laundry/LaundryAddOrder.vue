<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { laundryStore, addLaundryOrder, editLaundryCustomer } from '../../store/laundryDb.js'
import LaundryMessageModal from '../../components/LaundryMessageModal.vue'
import { sanitizePhoneInput, isValidPhone, getPhoneError } from '../../utils/phoneValidation.js'
import { buildInvoiceUrl } from '../../utils/invoiceLink.js'
import { Plus, Minus, Search, User, WashingMachine, CheckCircle, Smartphone, Edit3, X, FileText, Check, Sparkles, Layers, Phone } from 'lucide-vue-next'

const router = useRouter()
const loading = ref(false)

// Customer Form
const customerQuery = ref('')
const selectedCustomer = ref(null)
const isNewCustomer = ref(false)
const newCustomerPhone = ref('')
const selectedCustomerPhone = ref('')
const isEditingSelectedPhone = ref(false)
const savingPhone = ref(false)
const phoneSavedToast = ref(false)
const searchInputRef = ref(null)

// Items Form
const items = ref([
  { id: Date.now(), type: 'clothes', weightKg: 1, withPowder: true, unitPrice: laundryStore.prices.clothes_with_powder, description: '' }
])

// Payment Form
const paidAmount = ref('')
const orderNotes = ref('')
const paymentMode = ref('debt') // paid, partial, debt

// WhatsApp Modal State
const showSuccessModal = ref(false)
const savedOrder = ref(null)
const whatsappMessage = ref('')
const whatsappPhone = ref('')
const invoiceUrl = ref('')

// Computed
const filteredCustomers = computed(() => {
  if (!customerQuery.value) return []
  return laundryStore.customers.filter(c => c.name.includes(customerQuery.value))
})

const totalOrderPrice = computed(() => {
  return items.value.reduce((total, item) => {
    let itemTotal = 0
    if (item.type === 'clothes') {
      const pricePerKg = item.withPowder ? laundryStore.prices.clothes_with_powder : laundryStore.prices.clothes_without_powder
      itemTotal = (item.weightKg || 0) * pricePerKg
    } else {
      itemTotal = Number(item.unitPrice || 0)
    }
    return total + itemTotal
  }, 0)
})

const remainingDebt = computed(() => {
  const paid = Number(paidAmount.value || 0)
  return Math.max(0, totalOrderPrice.value - paid)
})

const selectedPhoneError = computed(() => {
  if (!selectedCustomer.value || isNewCustomer.value) return ''
  return getPhoneError(selectedCustomerPhone.value)
})

const newPhoneError = computed(() => {
  if (!isNewCustomer.value) return ''
  return getPhoneError(newCustomerPhone.value)
})

const disableSubmit = computed(() => {
  if (loading.value) return true
  if (!selectedCustomer.value && !isNewCustomer.value) return true
  if (isNewCustomer.value && !customerQuery.value.trim()) return true
  if (isNewCustomer.value && !isValidPhone(newCustomerPhone.value)) return true
  if (selectedCustomer.value && !isValidPhone(selectedCustomerPhone.value)) return true
  if (items.value.length === 0) return true
  if (totalOrderPrice.value <= 0) return true
  return false
})

// Actions
const selectCustomer = (cust) => {
  selectedCustomer.value = cust
  customerQuery.value = cust.name
  isNewCustomer.value = false
  selectedCustomerPhone.value = cust.phone || ''
  isEditingSelectedPhone.value = !cust.phone
  phoneSavedToast.value = false
}

const selectNewCustomer = () => {
  if (customerQuery.value.trim().length > 0) {
    isNewCustomer.value = true
  }
}

const resetCustomer = () => {
  selectedCustomer.value = null
  isNewCustomer.value = false
  customerQuery.value = ''
  newCustomerPhone.value = ''
  selectedCustomerPhone.value = ''
  isEditingSelectedPhone.value = false
  phoneSavedToast.value = false
  setTimeout(() => searchInputRef.value?.focus(), 100)
}

const saveSelectedCustomerPhone = async () => {
  if (!selectedCustomer.value || savingPhone.value) return
  if (!isValidPhone(selectedCustomerPhone.value, true)) return
  savingPhone.value = true
  try {
    const cleaned = selectedCustomerPhone.value.trim()
    await editLaundryCustomer(selectedCustomer.value.id, { phone: cleaned })
    selectedCustomer.value = { ...selectedCustomer.value, phone: cleaned }
    isEditingSelectedPhone.value = false
    phoneSavedToast.value = true
    setTimeout(() => { phoneSavedToast.value = false }, 2500)
  } catch (e) {
    console.error(e)
    alert('حدث خطأ أثناء حفظ رقم الهاتف')
  } finally {
    savingPhone.value = false
  }
}

const addItem = (type) => {
  const newItem = { id: Date.now(), type, description: '' }
  if (type === 'clothes') {
    newItem.weightKg = 1
    newItem.withPowder = true
  } else if (type === 'carpet') {
    newItem.unitPrice = laundryStore.prices.carpet_default
  } else if (type === 'blanket') {
    newItem.unitPrice = laundryStore.prices.blanket_default
  }
  items.value.unshift(newItem)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const removeItem = (id) => {
  items.value = items.value.filter(i => i.id !== id)
}

const adjustWeight = (item, delta) => {
  const newVal = (item.weightKg || 0) + delta
  if (newVal >= 0.5) {
    item.weightKg = Number(newVal.toFixed(1))
  }
}

const setPaymentMode = (mode) => {
  paymentMode.value = mode
  if (mode === 'paid') paidAmount.value = totalOrderPrice.value
  else if (mode === 'debt') paidAmount.value = 0
  else paidAmount.value = '' // partial
}

const submitOrder = async () => {
  if (disableSubmit.value) return
  loading.value = true

  try {
    let customer = null
    if (selectedCustomer.value) {
      const trimmedPhone = selectedCustomerPhone.value.trim()
      const currentPhone = (selectedCustomer.value.phone || '').trim()
      if (trimmedPhone !== currentPhone) {
        await editLaundryCustomer(selectedCustomer.value.id, { phone: trimmedPhone || null })
        selectedCustomer.value = { ...selectedCustomer.value, phone: trimmedPhone || null }
      }
      customer = { ...selectedCustomer.value, phone: trimmedPhone }
    } else {
      customer = {
        name: customerQuery.value.trim(),
        phone: newCustomerPhone.value.trim()
      }
    }

    const processedItems = items.value.map(item => {
      let unitPrice = 0
      let totalPrice = 0
      if (item.type === 'clothes') {
        unitPrice = item.withPowder ? laundryStore.prices.clothes_with_powder : laundryStore.prices.clothes_without_powder
        totalPrice = (item.weightKg || 0) * unitPrice
      } else {
        unitPrice = Number(item.unitPrice || 0)
        totalPrice = unitPrice
      }
      return { ...item, unitPrice, totalPrice }
    })

    const result = await addLaundryOrder({
      customer,
      items: processedItems,
      totalAmount: totalOrderPrice.value,
      paidAmount: Number(paidAmount.value || 0),
      notes: orderNotes.value,
      orderStatus: 'washing'
    })

    // Setup Success Modal
    savedOrder.value = { ...result.order, customer_phone: customer.phone, customer_name: customer.name }
    whatsappPhone.value = customer.phone || ''

    const updatedCust = laundryStore.customers.find(c => c.id === result.custId)
    const finalTotalDebt = updatedCust ? Number(updatedCust.total_debt) : 0
    const generatedInvoiceUrl = updatedCust ? buildInvoiceUrl(updatedCust, laundryStore) : ''
    invoiceUrl.value = generatedInvoiceUrl

    let msg = `مرحباً ${customer.name}،\n`
    msg += `تم تسجيل طلبك في مغسلة المبحوح أبو الفخر.\n\n`

    processedItems.forEach(item => {
      if (item.type === 'clothes') {
        msg += `👕 ملابس: ${item.weightKg} كيلو (${item.totalPrice.toFixed(1)} ₪)\n`
      }
      if (item.type === 'carpet') {
        msg += `🪶 سجاد: ${item.unitPrice.toFixed(1)} ₪\n`
      }
      if (item.type === 'blanket') {
        msg += `🛌 حرامات: ${item.unitPrice.toFixed(1)} ₪\n`
      }
    })

    msg += `\n`
    msg += `💰 تكلفة الطلب: ${totalOrderPrice.value.toFixed(1)} ₪\n`
    msg += `💳 المدفوع الآن: ${Number(paidAmount.value || 0).toFixed(1)} ₪\n`

    if (finalTotalDebt > 0) {
      msg += `\n📉 إجمالي ديونك المستحقة: ${finalTotalDebt.toFixed(1)} ₪\n`
    } else if (finalTotalDebt < 0) {
      msg += `\n📈 رصيدك الدائن الحالي: ${Math.abs(finalTotalDebt).toFixed(1)} ₪\n`
    } else {
      msg += `\n✅ حسابك مصفر، لا يوجد ديون.\n`
    }

    msg += `\nحالة الطلب: قيد الغسيل ⏳\n`
    msg += `📱 تحويل محفظة + جوال بي: 05997194386\n`
    if (generatedInvoiceUrl) {
      msg += `\n📄 رابط فاتورتك ومعاملاتك:\n${generatedInvoiceUrl}\n`
    }
    msg += `شكراً لاختيارك مغسلة المبحوح أبو الفخر! 🌹`

    whatsappMessage.value = msg

    if (!customer.phone || !customer.phone.trim()) {
      router.push('/laundry/history')
    } else {
      showSuccessModal.value = true
    }

  } catch (e) {
    console.error(e)
    alert('حدث خطأ أثناء الحفظ')
  } finally {
    loading.value = false
  }
}

const finishAndGoToHistory = () => {
  showSuccessModal.value = false
  router.push('/laundry/history')
}
</script>

<template>
  <div class="max-w-4xl mx-auto pb-40 md:pb-10 relative">

    <!-- Page Header -->
    <div class="mb-7 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div class="flex items-center gap-3.5">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
          <Plus class="w-6 h-6 stroke-[2.75]" />
        </div>
        <div>
          <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">إضافة طلب جديد</h1>
          <p class="text-slate-500 mt-0.5 text-sm font-medium">قم بإعداد الطلب، حساب التكلفة، وإدارة الدفع بسهولة</p>
        </div>
      </div>

      <div class="hidden md:flex items-center gap-2 bg-white/85 backdrop-blur-md border border-slate-200/80 px-4 py-2.5 rounded-2xl shadow-sm">
        <span class="text-xs font-bold text-slate-500">إجمالي الطلب:</span>
        <span class="text-lg font-black text-emerald-600 tabular-nums" dir="ltr">{{ totalOrderPrice.toFixed(1) }} ₪</span>
      </div>
    </div>

    <form @submit.prevent="submitOrder" class="space-y-6">

      <!-- 1. Customer Section -->
      <div class="bg-white/90 backdrop-blur-xl border border-slate-200/70 rounded-[2rem] p-5 md:p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-300 relative z-20">
        <div class="flex items-center gap-2 mb-3.5">
          <span class="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 text-xs font-black flex items-center justify-center">1</span>
          <h2 class="text-sm font-extrabold text-slate-700">اختيار الزبون</h2>
        </div>

        <!-- Search Mode -->
        <div v-if="!selectedCustomer && !isNewCustomer" class="relative">
          <div class="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400">
            <Search class="w-5 h-5" />
          </div>
          <input
            ref="searchInputRef"
            v-model="customerQuery"
            type="text"
            placeholder="ابحث عن اسم الزبون أو اكتب اسماً جديداً..."
            class="w-full pr-12 pl-4 py-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all font-bold text-slate-800 text-base md:text-lg"
          />
          <!-- Dropdown -->
          <div v-if="customerQuery" class="absolute z-30 w-full mt-2 bg-white border border-slate-200 rounded-2xl shadow-2xl max-h-60 overflow-y-auto divide-y divide-slate-100">
            <div v-for="cust in filteredCustomers" :key="cust.id" @click="selectCustomer(cust)"
              class="px-5 py-3.5 hover:bg-emerald-50/70 cursor-pointer flex justify-between items-center transition-colors">
              <div class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 font-black text-sm flex items-center justify-center">
                  {{ cust.name?.charAt(0) || 'ز' }}
                </div>
                <div>
                  <span class="font-extrabold text-slate-800 text-sm block">{{ cust.name }}</span>
                  <span v-if="cust.phone" class="text-[11px] text-slate-400 font-medium" dir="ltr">{{ cust.phone }}</span>
                </div>
              </div>
              <span v-if="Number(cust.total_debt) > 0" class="text-xs font-extrabold text-red-600 bg-red-50 border border-red-200/70 px-2.5 py-1 rounded-xl tabular-nums" dir="ltr">
                دين: {{ Number(cust.total_debt).toFixed(1) }} ₪
              </span>
              <span v-else-if="Number(cust.total_debt) < 0" class="text-xs font-extrabold text-emerald-600 bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-xl tabular-nums" dir="ltr">
                رصيد: {{ Math.abs(Number(cust.total_debt)).toFixed(1) }} ₪
              </span>
            </div>

            <div v-if="!filteredCustomers.find(c => c.name === customerQuery.trim())"
                 @click="selectNewCustomer"
                 class="px-5 py-4 hover:bg-emerald-50 cursor-pointer flex items-center gap-2.5 text-emerald-700 transition-colors bg-emerald-50/40">
              <div class="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center">
                <Plus class="w-4 h-4" />
              </div>
              <span class="font-extrabold text-sm">إضافة زبون جديد: "{{ customerQuery }}"</span>
            </div>
          </div>
        </div>

        <!-- Selected / New Customer Mode -->
        <transition name="page">
          <div v-if="selectedCustomer || isNewCustomer" class="flex flex-col gap-3">
            <div class="flex items-center justify-between p-4 rounded-2xl border-2 transition-all"
                 :class="(selectedCustomer && Number(selectedCustomer.total_debt) > 0) ? 'bg-red-50/60 border-red-200' : (selectedCustomer && Number(selectedCustomer.total_debt) < 0) ? 'bg-emerald-50/60 border-emerald-200' : 'bg-teal-50/60 border-teal-200'">

              <div class="flex items-center gap-3.5">
                <div class="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                     :class="(selectedCustomer && Number(selectedCustomer.total_debt) > 0) ? 'bg-red-100 text-red-600' : (selectedCustomer && Number(selectedCustomer.total_debt) < 0) ? 'bg-emerald-100 text-emerald-600' : 'bg-teal-100 text-teal-700'">
                  <User class="w-6 h-6" />
                </div>
                <div>
                  <h3 class="font-black text-lg text-slate-900">{{ selectedCustomer?.name || customerQuery }}</h3>
                  <p v-if="isNewCustomer" class="text-xs font-extrabold text-emerald-700 flex items-center gap-1 mt-0.5">
                    <CheckCircle class="w-3.5 h-3.5" /> زبون جديد
                  </p>
                  <p v-else-if="Number(selectedCustomer.total_debt) > 0" class="text-xs font-extrabold text-red-600 flex items-center gap-1 mt-0.5 tabular-nums" dir="ltr">
                    تنبيه: دين سابق بقيمة {{ Number(selectedCustomer.total_debt).toFixed(1) }} ₪
                  </p>
                  <p v-else-if="Number(selectedCustomer.total_debt) < 0" class="text-xs font-extrabold text-emerald-600 flex items-center gap-1 mt-0.5 tabular-nums" dir="ltr">
                    رصيد سابق متوفر بقيمة {{ Math.abs(Number(selectedCustomer.total_debt)).toFixed(1) }} ₪
                  </p>
                  <p v-else class="text-xs font-bold text-slate-500 mt-0.5">زبون حالي (لا يوجد ديون أو رصيد)</p>
                </div>
              </div>

              <button @click.prevent="resetCustomer" type="button" class="text-slate-500 hover:text-slate-700 bg-white p-2.5 rounded-xl shadow-sm border border-slate-200 hover:border-slate-300 transition-all active:scale-95" title="تغيير الزبون">
                <Edit3 class="w-4 h-4" />
              </button>
            </div>

            <!-- Existing Customer Phone (Add / Edit directly) -->
            <transition name="page">
              <div v-if="selectedCustomer && !isNewCustomer" class="animate-fade-in">
                <div v-if="!isEditingSelectedPhone && selectedCustomer.phone" class="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-slate-50/80 border border-slate-200/80">
                  <div class="flex items-center gap-2 text-sm font-bold text-slate-700">
                    <Phone class="w-4 h-4 text-emerald-600" />
                    <span dir="ltr" class="tabular-nums">{{ selectedCustomer.phone }}</span>
                    <span v-if="phoneSavedToast" class="text-[11px] font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg">تم الحفظ ✓</span>
                  </div>
                  <button type="button" @click="isEditingSelectedPhone = true" class="text-xs font-extrabold text-teal-700 hover:text-teal-800 bg-white px-3 py-1.5 rounded-xl border border-slate-200 hover:border-teal-300 transition-all">
                    تعديل الرقم
                  </button>
                </div>

                <div v-else class="space-y-1.5">
                  <div class="flex items-center gap-2">
                    <div class="relative flex-1">
                      <div class="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400">
                        <Smartphone class="w-5 h-5" />
                      </div>
                      <input
                        v-model="selectedCustomerPhone"
                        @input="selectedCustomerPhone = sanitizePhoneInput(selectedCustomerPhone)"
                        type="tel"
                        inputmode="numeric"
                        maxlength="10"
                        :placeholder="selectedCustomer.phone ? 'تعديل رقم هاتف الزبون (10 أرقام)...' : 'أضف رقم هاتف الزبون (10 أرقام فقط)...'"
                        dir="ltr"
                        class="w-full pr-12 pl-4 py-3 rounded-2xl border-2 outline-none focus:bg-white focus:ring-4 text-base font-bold transition-all tabular-nums"
                        :class="selectedPhoneError ? 'border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/10' : 'border-amber-200/80 bg-amber-50/40 focus:border-emerald-500 focus:ring-emerald-500/10'"
                      />
                    </div>
                    <button
                      type="button"
                      @click="saveSelectedCustomerPhone"
                      :disabled="savingPhone || !isValidPhone(selectedCustomerPhone, true)"
                      class="px-4 py-3 rounded-2xl text-white font-extrabold text-sm shadow-sm transition-all shrink-0"
                      :class="(savingPhone || !isValidPhone(selectedCustomerPhone, true)) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-500 active:scale-95'"
                    >
                      {{ savingPhone ? '...' : 'حفظ الرقم' }}
                    </button>
                    <button
                      v-if="selectedCustomer.phone"
                      type="button"
                      @click="isEditingSelectedPhone = false; selectedCustomerPhone = selectedCustomer.phone"
                      class="p-3 rounded-2xl bg-white border border-slate-200 text-slate-500 hover:text-slate-700 transition-all"
                      title="إلغاء"
                    >
                      <X class="w-4 h-4" />
                    </button>
                  </div>
                  <p v-if="selectedPhoneError" class="text-xs font-extrabold text-red-600 px-1">{{ selectedPhoneError }}</p>
                </div>
              </div>
            </transition>

            <!-- New Customer Phone -->
            <transition name="page">
              <div v-if="isNewCustomer" class="space-y-1.5 animate-fade-in">
                <div class="relative">
                  <div class="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400">
                    <Smartphone class="w-5 h-5" />
                  </div>
                  <input v-model="newCustomerPhone" @input="newCustomerPhone = sanitizePhoneInput(newCustomerPhone)" type="tel" inputmode="numeric" maxlength="10" placeholder="رقم الهاتف للزبون الجديد - 10 أرقام (اختياري)" dir="ltr"
                    class="w-full pr-12 pl-4 py-3.5 rounded-2xl border-2 outline-none focus:bg-white focus:ring-4 text-base font-bold transition-all tabular-nums"
                    :class="newPhoneError ? 'border-red-400 bg-red-50/40 focus:border-red-500 focus:ring-red-500/10' : 'border-slate-200/80 bg-slate-50/70 focus:border-emerald-500 focus:ring-emerald-500/10'" />
                </div>
                <p v-if="newPhoneError" class="text-xs font-extrabold text-red-600 px-1">{{ newPhoneError }}</p>
              </div>
            </transition>
          </div>
        </transition>
      </div>

      <!-- 2. Quick Add Action Bar -->
      <div class="flex items-center gap-3 overflow-x-auto hide-scrollbar pb-1">
        <button type="button" @click="addItem('clothes')"
          class="flex-shrink-0 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-white border-2 border-teal-200/70 shadow-sm hover:border-teal-400 hover:bg-teal-50/70 text-slate-800 font-extrabold transition-all active:scale-95">
          <div class="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
            <WashingMachine class="w-4 h-4" />
          </div>
          <span>+ ملابس بالكيلو</span>
        </button>

        <button type="button" @click="addItem('carpet')"
          class="flex-shrink-0 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-white border-2 border-indigo-200/70 shadow-sm hover:border-indigo-400 hover:bg-indigo-50/70 text-slate-800 font-extrabold transition-all active:scale-95">
          <div class="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <Layers class="w-4 h-4" />
          </div>
          <span>+ سجاد</span>
        </button>

        <button type="button" @click="addItem('blanket')"
          class="flex-shrink-0 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-white border-2 border-rose-200/70 shadow-sm hover:border-rose-400 hover:bg-rose-50/70 text-slate-800 font-extrabold transition-all active:scale-95">
          <div class="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
            <Sparkles class="w-4 h-4" />
          </div>
          <span>+ حرامات</span>
        </button>
      </div>

      <!-- 3. Items List -->
      <div v-if="items.length === 0" class="bg-white/70 border-2 border-dashed border-slate-200 rounded-[2rem] p-10 flex flex-col items-center justify-center text-center">
        <WashingMachine class="w-16 h-16 text-slate-300 mb-3" />
        <p class="text-slate-600 font-extrabold text-lg">الطلب فارغ حالياً</p>
        <p class="text-slate-400 text-sm mt-1">اضغط على الأزرار في الأعلى لإضافة قطع للغسيل</p>
      </div>

      <div class="space-y-4">
        <transition-group name="page">
          <div v-for="item in items" :key="item.id"
               class="bg-white rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] border-2 p-5 md:p-6 relative overflow-hidden transition-all duration-300"
               :class="{'border-teal-200/80': item.type === 'clothes', 'border-indigo-200/80': item.type === 'carpet', 'border-rose-200/80': item.type === 'blanket'}">

            <div class="absolute top-0 right-0 left-0 h-1"
                 :class="{'bg-gradient-to-l from-teal-500 to-emerald-500': item.type === 'clothes', 'bg-gradient-to-l from-indigo-500 to-violet-500': item.type === 'carpet', 'bg-gradient-to-l from-rose-500 to-pink-500': item.type === 'blanket'}"></div>

            <!-- Delete Item -->
            <button type="button" @click="removeItem(item.id)" class="absolute top-5 left-5 w-8 h-8 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-all z-10">
              <X class="w-4 h-4" />
            </button>

            <!-- Item Type Header -->
            <div class="flex items-center gap-2 mb-4">
              <span class="px-3.5 py-1.5 rounded-xl text-xs font-black"
                    :class="{'bg-teal-100 text-teal-800': item.type === 'clothes', 'bg-indigo-100 text-indigo-800': item.type === 'carpet', 'bg-rose-100 text-rose-800': item.type === 'blanket'}">
                {{ item.type === 'clothes' ? '👕 ملابس بالكيلو' : item.type === 'carpet' ? '🪶 سجاد' : '🛌 حرامات' }}
              </span>
            </div>

            <!-- Clothes Editor -->
            <div v-if="item.type === 'clothes'" class="flex flex-col md:flex-row md:items-end justify-between gap-5">

              <div class="flex-1 space-y-4">
                <!-- Weight Stepper -->
                <div>
                  <label class="block text-xs font-bold text-slate-500 mb-2">الوزن الكلي (كيلو)</label>
                  <div class="flex items-center gap-3">
                    <button type="button" @click="adjustWeight(item, -0.5)" class="w-12 h-12 rounded-2xl bg-slate-50 border-2 border-slate-200 flex items-center justify-center hover:bg-slate-100 active:scale-95 transition-all text-slate-700">
                      <Minus class="w-5 h-5" />
                    </button>
                    <input v-model.number="item.weightKg" type="number" step="0.5" min="0.5" class="w-24 h-12 text-center rounded-2xl bg-white border-2 border-slate-200 font-black text-xl text-slate-800 outline-none focus:border-teal-500 shadow-sm tabular-nums" />
                    <button type="button" @click="adjustWeight(item, 0.5)" class="w-12 h-12 rounded-2xl bg-teal-50 border-2 border-teal-200 flex items-center justify-center hover:bg-teal-100 active:scale-95 transition-all text-teal-700">
                      <Plus class="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <!-- Powder Toggle -->
                <label class="flex items-center gap-3 px-4 py-3 bg-slate-50/70 border-2 rounded-2xl cursor-pointer transition-all w-fit"
                       :class="item.withPowder ? 'border-teal-500 bg-teal-50/60 shadow-sm' : 'border-slate-200'">
                  <div class="w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors"
                       :class="item.withPowder ? 'border-teal-600 bg-teal-600' : 'border-slate-300 bg-white'">
                    <Check v-if="item.withPowder" class="w-4 h-4 text-white" />
                  </div>
                  <input type="checkbox" v-model="item.withPowder" class="hidden" />
                  <span class="text-sm font-extrabold" :class="item.withPowder ? 'text-teal-800' : 'text-slate-600'">مع مسحوق غسيل</span>
                </label>
              </div>

              <!-- Clothes Total -->
              <div class="bg-gradient-to-br from-slate-50 to-teal-50/40 px-6 py-4 rounded-2xl border border-slate-200/80 text-center min-w-[150px]">
                <p class="text-xs font-bold text-slate-400 mb-1">المجموع</p>
                <p class="font-black text-2xl text-slate-900 tabular-nums" dir="ltr">
                  {{ ((item.weightKg||0) * (item.withPowder ? laundryStore.prices.clothes_with_powder : laundryStore.prices.clothes_without_powder)).toFixed(1) }} <span class="text-sm text-slate-500">₪</span>
                </p>
              </div>
            </div>

            <!-- Carpet / Blanket Editor -->
            <div v-else class="flex flex-col md:flex-row md:items-end justify-between gap-5">
              <div class="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-bold text-slate-500 mb-2">وصف أو ملاحظة (اختياري)</label>
                  <input v-model="item.description" type="text" placeholder="مثال: سجادة لون أحمر..." class="w-full px-4 py-3.5 rounded-2xl bg-slate-50/70 border-2 border-slate-200 font-bold text-slate-700 outline-none focus:border-indigo-400 focus:bg-white transition-all" />
                </div>
                <div>
                  <label class="block text-xs font-bold text-slate-500 mb-2">السعر (₪)</label>
                  <input v-model.number="item.unitPrice" type="number" min="0" class="w-full px-4 py-3.5 rounded-2xl bg-slate-50/70 border-2 border-slate-200 font-black text-lg text-slate-800 outline-none focus:border-indigo-400 focus:bg-white transition-all tabular-nums" />
                </div>
              </div>

              <!-- Other Total -->
              <div class="bg-slate-50 px-6 py-4 rounded-2xl border border-slate-200/80 text-center min-w-[150px]">
                <p class="text-xs font-bold text-slate-400 mb-1">المجموع</p>
                <p class="font-black text-2xl text-slate-900 tabular-nums" dir="ltr">
                  {{ Number(item.unitPrice||0).toFixed(1) }} <span class="text-sm text-slate-500">₪</span>
                </p>
              </div>
            </div>

          </div>
        </transition-group>
      </div>

      <!-- 4. Payment Segmented Control -->
      <div class="bg-white/90 backdrop-blur-xl border border-slate-200/70 rounded-[2rem] p-5 md:p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
        <div class="flex items-center gap-2">
          <span class="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 text-xs font-black flex items-center justify-center">2</span>
          <label class="block text-sm font-extrabold text-slate-700">حالة الدفع</label>
        </div>

        <div class="flex p-1.5 bg-slate-100/90 rounded-2xl gap-1.5">
          <button type="button" @click="setPaymentMode('paid')" class="flex-1 py-3.5 text-sm font-extrabold rounded-xl transition-all duration-300"
            :class="paymentMode === 'paid' ? 'bg-white shadow-sm border border-emerald-200 text-emerald-600' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'">مدفوع</button>
          <button type="button" @click="setPaymentMode('partial')" class="flex-1 py-3.5 text-sm font-extrabold rounded-xl transition-all duration-300"
            :class="paymentMode === 'partial' ? 'bg-white shadow-sm border border-amber-200 text-amber-600' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'">جزئي</button>
          <button type="button" @click="setPaymentMode('debt')" class="flex-1 py-3.5 text-sm font-extrabold rounded-xl transition-all duration-300"
            :class="paymentMode === 'debt' ? 'bg-white shadow-sm border border-red-200 text-red-600' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'">دين كامل</button>
        </div>

        <transition name="page">
          <div v-if="paymentMode === 'partial'" class="pt-1 animate-fade-in">
             <label class="block text-xs font-bold text-slate-500 mb-2">المبلغ المدفوع (₪)</label>
             <input v-model.number="paidAmount" type="number" min="0" :max="totalOrderPrice" class="w-full p-4 rounded-2xl border-2 border-amber-200 bg-amber-50/70 font-black text-xl text-amber-900 outline-none focus:border-amber-400 focus:bg-white transition-colors tabular-nums" />
          </div>
        </transition>

        <div v-if="paymentMode !== 'paid'" class="flex justify-between items-center bg-red-50/80 p-4 rounded-2xl border border-red-200/70">
          <span class="text-red-700 font-extrabold text-sm">الباقي (يضاف كدين):</span>
          <span class="font-black text-red-600 text-xl tabular-nums" dir="ltr">{{ remainingDebt.toFixed(1) }} ₪</span>
        </div>

        <div>
          <label class="block text-xs font-bold text-slate-500 mb-2">ملاحظات الطلب (اختياري)</label>
          <textarea v-model="orderNotes" rows="2" placeholder="مستعجل، حساس، موعد التسليم..." class="w-full p-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 text-sm font-bold transition-all"></textarea>
        </div>
      </div>

      <!-- Desktop Submit (Hidden on Mobile) -->
      <div class="hidden md:block">
        <button type="submit" :disabled="disableSubmit"
          class="w-full py-5 rounded-2xl text-white font-black text-xl transition-all flex items-center justify-center gap-3 shadow-xl"
          :class="disableSubmit ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none' : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 hover:-translate-y-0.5 shadow-emerald-600/25'">
          <span v-if="loading" class="w-6 h-6 border-4 border-white border-t-transparent rounded-full animate-spin"></span>
          <CheckCircle v-else class="w-6 h-6" />
          {{ loading ? 'جاري حفظ الطلب...' : `حفظ الطلب (${totalOrderPrice.toFixed(1)} ₪)` }}
        </button>
      </div>

    </form>

    <!-- 5. Sticky Action Bar (Mobile Only) -->
    <div class="md:hidden fixed bottom-16 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200/70 p-4 shadow-[0_-10px_25px_rgba(0,0,0,0.06)] safe-area-pb transition-transform"
         :class="{'translate-y-full opacity-0': items.length === 0 || showSuccessModal}">
      <div class="flex items-center justify-between gap-4 max-w-lg mx-auto">
        <div class="flex flex-col">
          <span class="text-[10px] font-black text-slate-400 uppercase tracking-wider">الإجمالي</span>
          <span class="font-black text-2xl text-slate-900 leading-none tabular-nums" dir="ltr">{{ totalOrderPrice.toFixed(1) }} <span class="text-sm font-bold text-slate-500">₪</span></span>
        </div>
        <button @click="submitOrder" :disabled="disableSubmit"
          class="flex-1 py-4 rounded-2xl text-white font-black text-base transition-all flex items-center justify-center gap-2"
          :class="disableSubmit ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-gradient-to-r from-emerald-600 to-teal-600 active:scale-95 shadow-lg shadow-emerald-600/25'">
          <span v-if="loading" class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <span v-else>حفظ الطلب</span>
        </button>
      </div>
    </div>

    <!-- 6. Success & WhatsApp Modal -->
    <LaundryMessageModal
      :show="showSuccessModal"
      title="تم حفظ الطلب بنجاح!"
      subtitle="هل تود إرسال الفاتورة للزبون عبر واتساب؟"
      :customer-name="savedOrder?.customer_name || ''"
      :customer-id="savedOrder?.customer_id"
      :initial-phone="whatsappPhone"
      :has-saved-phone="Boolean(savedOrder?.customer_phone)"
      :initial-message="whatsappMessage"
      :invoice-url="invoiceUrl"
      skip-label="تخطي، إغلاق النافذة"
      variant="success"
      @close="finishAndGoToHistory"
    />

  </div>
</template>

<style scoped>
.safe-area-pb {
  padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
}

.hide-scrollbar::-webkit-scrollbar {
  display: none;
}
.hide-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
