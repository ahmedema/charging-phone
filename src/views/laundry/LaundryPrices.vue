<script setup>
import { ref, onMounted } from 'vue'
import { laundryStore, updateLaundryPrices } from '../../store/laundryDb.js'
import { Settings, CheckCircle, WashingMachine, PlusCircle } from 'lucide-vue-next'

const loading = ref(false)
const showSuccess = ref(false)

const pricesForm = ref({
  clothes_with_powder: 1.0,
  clothes_without_powder: 1.5,
  carpet_default: 20.0,
  blanket_default: 15.0
})

onMounted(() => {
  pricesForm.value = { ...laundryStore.prices }
})

const savePrices = async () => {
  loading.value = true
  showSuccess.value = false
  try {
    await updateLaundryPrices(pricesForm.value)
    showSuccess.value = true
    setTimeout(() => { showSuccess.value = false }, 3000)
  } catch (e) {
    console.error(e)
    alert('حدث خطأ أثناء حفظ الأسعار')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-6 pb-20">
    <div class="flex items-center gap-3.5 mb-2">
      <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
        <Settings class="w-6 h-6" />
      </div>
      <div>
        <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">إعدادات الأسعار</h1>
        <p class="text-slate-500 mt-0.5 text-sm font-medium">تعديل أسعار الغسيل المعتمدة في النظام</p>
      </div>
    </div>

    <form @submit.prevent="savePrices" class="space-y-6">

      <!-- Clothes -->
      <div class="bg-white/90 backdrop-blur-xl border border-slate-200/70 rounded-[2rem] p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
        <h2 class="text-lg font-black text-slate-800 flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
          <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
            <WashingMachine class="w-4 h-4" />
          </span>
          أسعار الملابس بالكيلو
        </h2>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label class="block text-sm font-extrabold text-slate-700 mb-2">السعر مع مسحوق (₪)</label>
            <div class="relative">
              <input v-model.number="pricesForm.clothes_with_powder" type="number" step="0.5" min="0" dir="ltr"
                class="w-full text-center py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 font-mono font-black text-lg text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all tabular-nums" />
              <div class="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 font-bold">₪</div>
            </div>
          </div>
          <div>
            <label class="block text-sm font-extrabold text-slate-700 mb-2">السعر بدون مسحوق (₪)</label>
            <div class="relative">
              <input v-model.number="pricesForm.clothes_without_powder" type="number" step="0.5" min="0" dir="ltr"
                class="w-full text-center py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 font-mono font-black text-lg text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all tabular-nums" />
              <div class="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 font-bold">₪</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Others -->
      <div class="bg-white/90 backdrop-blur-xl border border-slate-200/70 rounded-[2rem] p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
        <h2 class="text-lg font-black text-slate-800 flex items-center gap-2.5 border-b border-slate-100 pb-3.5">
          <span class="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <PlusCircle class="w-4 h-4" />
          </span>
          الأسعار المقترحة للقطع الأخرى
        </h2>
        <p class="text-xs text-slate-500 font-bold mb-4">هذه الأسعار تظهر كـ "سعر افتراضي" عند اختيار الصنف ويمكنك تعديلها داخل الطلب.</p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label class="block text-sm font-extrabold text-slate-700 mb-2">سعر السجادة الافتراضي (₪)</label>
            <div class="relative">
              <input v-model.number="pricesForm.carpet_default" type="number" step="1" min="0" dir="ltr"
                class="w-full text-center py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 font-mono font-black text-lg text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all tabular-nums" />
              <div class="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 font-bold">₪</div>
            </div>
          </div>
          <div>
            <label class="block text-sm font-extrabold text-slate-700 mb-2">سعر الحرام الافتراضي (₪)</label>
            <div class="relative">
              <input v-model.number="pricesForm.blanket_default" type="number" step="1" min="0" dir="ltr"
                class="w-full text-center py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 font-mono font-black text-lg text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all tabular-nums" />
              <div class="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 font-bold">₪</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Submit -->
      <div class="pt-2">
        <transition name="page">
          <div v-if="showSuccess" class="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-extrabold px-4 py-3.5 rounded-2xl text-center flex items-center justify-center gap-2">
            <CheckCircle class="w-5 h-5" />
            تم حفظ الأسعار بنجاح!
          </div>
        </transition>

        <button type="submit" :disabled="loading"
          class="w-full py-4 rounded-2xl text-white font-black text-lg transition-all flex items-center justify-center gap-2"
          :class="loading ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-lg shadow-emerald-600/25 hover:-translate-y-0.5 active:scale-95'">
          <span v-if="loading" class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          <CheckCircle v-else class="w-5 h-5" />
          {{ loading ? 'جاري الحفظ...' : 'حفظ الأسعار' }}
        </button>
      </div>

    </form>
  </div>
</template>
