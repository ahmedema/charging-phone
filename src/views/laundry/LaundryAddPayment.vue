<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { laundryStore, addLaundryPayment } from '../../store/laundryDb.js'
import { Wallet, Search, User, CheckCircle, Info, FileText } from 'lucide-vue-next'

const router = useRouter()
const loading = ref(false)

const customerQuery = ref('')
const selectedCustomer = ref(null)

const amount = ref('')
const notes = ref('')

const filteredCustomers = computed(() => {
  if (!customerQuery.value) return []
  return laundryStore.customers.filter(c =>
    c.name.includes(customerQuery.value)
  )
})

const disableSubmit = computed(() => {
  if (loading.value) return true
  if (!selectedCustomer.value) return true
  if (!amount.value || amount.value <= 0) return true
  return false
})

const selectCustomer = (cust) => {
  selectedCustomer.value = cust
  customerQuery.value = cust.name
}

const handleCustomerSearch = () => {
  selectedCustomer.value = null
}

const clearCustomer = () => {
  customerQuery.value = ''
  selectedCustomer.value = null
}

const submitPayment = async () => {
  if (disableSubmit.value) return
  loading.value = true

  try {
    await addLaundryPayment({
      customerId: selectedCustomer.value.id,
      customerName: selectedCustomer.value.name,
      amount: amount.value,
      notes: notes.value
    })

    router.push('/laundry/customers')
  } catch (e) {
    console.error(e)
    alert('حدث خطأ أثناء حفظ الدفعة')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto space-y-6 pb-20">
    <div class="flex items-center gap-3.5 mb-2">
      <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
        <Wallet class="w-6 h-6" />
      </div>
      <div>
        <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">تسديد دفعة</h1>
        <p class="text-slate-500 mt-0.5 text-sm font-medium">تسجيل دفعة نقدية لخصمها من دين الزبون</p>
      </div>
    </div>

    <form @submit.prevent="submitPayment" class="bg-white/90 backdrop-blur-xl border border-slate-200/70 rounded-[2rem] p-5 md:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-6">

      <!-- Customer Search -->
      <div class="space-y-3">
        <label class="block text-sm font-extrabold text-slate-700 flex items-center gap-2">
          <User class="w-4 h-4 text-emerald-600" />
          ابحث عن الزبون (المديونين فقط)
        </label>

        <div class="relative">
          <div class="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
            <Search class="w-5 h-5" />
          </div>
          <input v-model="customerQuery" @input="handleCustomerSearch" type="text" placeholder="اكتب اسم الزبون..."
            class="w-full pr-11 pl-10 py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all font-bold text-slate-800" />
          <button v-if="customerQuery" @click.prevent="clearCustomer" class="absolute inset-y-0 left-0 pl-3.5 text-slate-400 hover:text-slate-600 font-bold text-xl">
            ×
          </button>

          <!-- Autocomplete Dropdown -->
          <div v-if="customerQuery && !selectedCustomer && filteredCustomers.length > 0" class="absolute z-20 w-full mt-2 bg-white border border-slate-200 rounded-2xl shadow-2xl max-h-52 overflow-y-auto divide-y divide-slate-100">
            <div v-for="cust in filteredCustomers" :key="cust.id" @click="selectCustomer(cust)"
              class="px-4 py-3.5 hover:bg-emerald-50/70 cursor-pointer flex justify-between items-center transition-colors">
              <span class="font-extrabold text-slate-800">{{ cust.name }}</span>
              <span v-if="Number(cust.total_debt) > 0" class="text-xs font-extrabold text-red-600 bg-red-50 border border-red-200/60 px-2.5 py-1 rounded-xl tabular-nums" dir="ltr">
                دين: {{ Number(cust.total_debt).toFixed(1) }} ₪
              </span>
              <span v-else class="text-xs font-extrabold text-emerald-600 bg-emerald-50 border border-emerald-200/60 px-2.5 py-1 rounded-xl tabular-nums" dir="ltr">
                رصيد: {{ Math.abs(Number(cust.total_debt)).toFixed(1) }} ₪
              </span>
            </div>
          </div>
          <div v-if="customerQuery && !selectedCustomer && filteredCustomers.length === 0" class="absolute z-20 w-full mt-2 bg-white border border-slate-200 rounded-2xl shadow-lg p-4 text-center text-sm font-bold text-slate-500">
            لا يوجد زبائن بهذا الاسم.
          </div>
        </div>

        <transition name="page">
          <div v-if="selectedCustomer" class="mt-3 border-2 rounded-2xl p-4 flex items-center justify-between"
            :class="Number(selectedCustomer.total_debt) > 0 ? 'bg-red-50/70 border-red-200 text-red-700' : 'bg-emerald-50/70 border-emerald-200 text-emerald-700'">
            <div class="flex items-center gap-2 font-extrabold text-sm">
              <Info class="w-4 h-4" />
              {{ Number(selectedCustomer.total_debt) > 0 ? 'إجمالي الدين الحالي:' : 'الرصيد الدائن الحالي:' }}
            </div>
            <span class="font-black text-lg tabular-nums" :class="Number(selectedCustomer.total_debt) > 0 ? 'text-red-600' : 'text-emerald-600'" dir="ltr">
              {{ Math.abs(Number(selectedCustomer.total_debt)).toFixed(1) }} ₪
            </span>
          </div>
        </transition>
      </div>

      <!-- Payment Amount -->
      <div class="space-y-3 pt-1">
        <label class="block text-sm font-extrabold text-slate-700 flex items-center gap-2">
          <Wallet class="w-4 h-4 text-emerald-600" />
          المبلغ المدفوع
        </label>
        <div class="relative">
          <input v-model.number="amount" type="number" min="1" step="0.5" placeholder="0.0" dir="ltr"
            class="w-full text-center text-2xl py-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 font-mono font-black text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all tabular-nums" />
          <div class="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 font-bold">
            ₪
          </div>
        </div>

        <transition name="page">
          <div v-if="selectedCustomer && amount" class="flex justify-between items-center text-xs font-extrabold px-2 py-2 rounded-xl bg-slate-50 border border-slate-100">
            <span class="text-slate-600">
              {{ (Number(selectedCustomer.total_debt) - amount) > 0 ? 'الدين المتبقي بعد الدفع:' : 'الرصيد الدائن الجديد:' }}
            </span>
            <span class="tabular-nums text-sm" :class="(Number(selectedCustomer.total_debt) - amount) > 0 ? 'text-red-600' : 'text-emerald-600'" dir="ltr">
              {{ Math.abs(Number(selectedCustomer.total_debt) - amount).toFixed(1) }} ₪
            </span>
          </div>
        </transition>
      </div>

      <!-- Notes -->
      <div class="space-y-3 pt-1">
        <label class="block text-sm font-extrabold text-slate-700 flex items-center gap-2">
          <FileText class="w-4 h-4 text-slate-400" />
          ملاحظات (اختياري)
        </label>
        <textarea v-model="notes" rows="2" placeholder="مثال: تحويل بنكي، كاش، محفظة جوال بي..."
          class="w-full p-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 text-sm font-bold transition-all"></textarea>
      </div>

      <!-- Submit -->
      <div class="pt-3">
        <button type="submit" :disabled="disableSubmit"
          class="w-full py-4 rounded-2xl text-white font-black text-lg transition-all flex items-center justify-center gap-2"
          :class="disableSubmit ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-lg shadow-emerald-600/25 hover:-translate-y-0.5 active:scale-95'">
          <span v-if="loading" class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <CheckCircle v-else class="w-5 h-5" />
          {{ loading ? 'جاري الحفظ...' : 'حفظ الدفعة' }}
        </button>
      </div>

    </form>
  </div>
</template>
