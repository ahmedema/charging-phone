<script setup>
import { ref, computed, watch } from 'vue'
import { editLaundryCustomer } from '../store/laundryDb.js'
import { sanitizePhoneInput, isValidPhone, getPhoneError } from '../utils/phoneValidation.js'
import { X, CheckCircle2, Send, MessageSquare, Phone, Copy, Check, Receipt, ExternalLink } from 'lucide-vue-next'

const props = defineProps({
  show: { type: Boolean, default: false },
  title: { type: String, default: 'تم حفظ الطلب بنجاح!' },
  subtitle: { type: String, default: 'هل تود إرسال الفاتورة للزبون عبر واتساب؟' },
  customerName: { type: String, default: '' },
  customerId: { type: [String, Number], default: null },
  initialPhone: { type: String, default: '' },
  hasSavedPhone: { type: Boolean, default: true },
  initialMessage: { type: String, default: '' },
  invoiceUrl: { type: String, default: '' },
  skipLabel: { type: String, default: 'تخطي، إغلاق النافذة' },
  variant: { type: String, default: 'success' } // 'success' | 'message'
})

const emit = defineEmits(['close'])

const phone = ref('')
const message = ref('')
const copied = ref(false)
const copiedLink = ref(false)

watch(
  () => [props.show, props.initialPhone, props.initialMessage],
  ([isOpen]) => {
    if (isOpen) {
      phone.value = props.initialPhone || ''
      message.value = props.initialMessage || ''
      copied.value = false
      copiedLink.value = false
    }
  },
  { immediate: true }
)

const modalPhoneError = computed(() => {
  if (props.hasSavedPhone) return ''
  return getPhoneError(phone.value, false)
})

const isSendBlocked = computed(() => {
  if (props.hasSavedPhone) return false
  return !isValidPhone(phone.value, true)
})

const persistPhoneIfNeeded = async () => {
  if (!props.hasSavedPhone && phone.value && props.customerId) {
    await editLaundryCustomer(props.customerId, { phone: phone.value.trim() })
  }
}

const sendWhatsApp = async (prefix) => {
  if (isSendBlocked.value) return
  await persistPhoneIfNeeded()

  let targetNumber = ''
  if (phone.value) {
    let cleanPhone = phone.value.replace(/\D/g, '')
    if (cleanPhone.startsWith('05')) {
      cleanPhone = prefix + cleanPhone.substring(1)
    }
    targetNumber = cleanPhone
  }

  const encodedMsg = encodeURIComponent(message.value)
  const url = targetNumber ? `https://wa.me/${targetNumber}?text=${encodedMsg}` : `https://wa.me/?text=${encodedMsg}`
  window.open(url, '_blank')
}

const sendSms = async () => {
  if (isSendBlocked.value) return
  await persistPhoneIfNeeded()

  let targetNumber = ''
  if (phone.value) {
    targetNumber = phone.value.replace(/\D/g, '')
  }

  const encodedMsg = encodeURIComponent(message.value)
  const url = targetNumber ? `sms:${targetNumber}?body=${encodedMsg}` : `sms:?body=${encodedMsg}`
  window.open(url, '_self')
}

const copyInvoiceLink = async () => {
  if (!props.invoiceUrl) return
  try {
    await navigator.clipboard.writeText(props.invoiceUrl)
    copiedLink.value = true
    setTimeout(() => { copiedLink.value = false }, 2000)
  } catch (e) {
    // ignore clipboard errors
  }
}

const copyMessage = async () => {
  try {
    await navigator.clipboard.writeText(message.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch (e) {
    // ignore clipboard errors
  }
}
</script>

<template>
  <transition name="page">
    <div v-if="show" class="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click.self="emit('close')"></div>
      <div class="bg-white rounded-[2rem] shadow-2xl border border-slate-200/80 w-full max-w-md relative z-10 overflow-hidden flex flex-col max-h-[90vh]">

        <!-- Modal Header -->
        <div class="bg-gradient-to-br from-emerald-50 via-teal-50/80 to-emerald-100/50 p-6 flex flex-col items-center justify-center border-b border-emerald-100/80 text-center relative shrink-0">
          <button
            type="button"
            @click="emit('close')"
            class="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-white/90 hover:bg-white rounded-full w-9 h-9 flex items-center justify-center shadow-sm border border-slate-100 transition-all active:scale-95"
          >
            <X class="w-5 h-5" />
          </button>

          <div
            class="w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full flex items-center justify-center text-white shadow-lg shadow-emerald-500/30 mb-3"
            :class="variant === 'success' ? 'animate-bounce' : ''"
          >
            <CheckCircle2 v-if="variant === 'success'" class="w-8 h-8" />
            <Send v-else class="w-7 h-7" />
          </div>

          <h3 class="text-xl font-black text-emerald-900">{{ title }}</h3>
          <p class="text-sm text-emerald-700/80 font-bold mt-1">{{ subtitle }}</p>

          <div
            v-if="hasSavedPhone && phone"
            class="mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-emerald-200/70 shadow-sm text-xs font-extrabold text-emerald-800"
          >
            <Phone class="w-3.5 h-3.5 text-emerald-600" />
            <span v-if="customerName">{{ customerName }} —</span>
            <span dir="ltr" class="tabular-nums">{{ phone }}</span>
          </div>
        </div>

        <!-- Modal Body -->
        <div class="p-5 flex-1 overflow-y-auto space-y-4">

          <!-- Missing Phone Input -->
          <div v-if="!hasSavedPhone" class="bg-amber-50/90 border border-amber-200 p-4 rounded-2xl">
            <label class="block text-xs font-extrabold text-amber-800 mb-2">لا يوجد رقم محفوظ للزبون، أضفه الآن (10 أرقام فقط):</label>
            <div class="relative">
              <input
                v-model="phone"
                @input="phone = sanitizePhoneInput(phone)"
                type="tel"
                inputmode="numeric"
                maxlength="10"
                placeholder="059xxxxxxx"
                dir="ltr"
                class="w-full px-4 py-3 rounded-xl border bg-white outline-none focus:ring-2 font-bold transition-all tabular-nums"
                :class="modalPhoneError ? 'border-red-400 text-red-900 focus:border-red-500 focus:ring-red-500/15' : 'border-amber-300 text-amber-950 focus:border-amber-500 focus:ring-amber-500/15'"
              />
            </div>
            <p v-if="modalPhoneError" class="text-xs font-extrabold text-red-600 mt-1.5">{{ modalPhoneError }}</p>
          </div>

          <!-- Invoice Link Quick Bar -->
          <div v-if="invoiceUrl" class="bg-teal-50/70 border border-teal-200/80 rounded-2xl p-3 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <div class="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Receipt class="w-4 h-4" />
              </div>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-teal-900">رابط الفاتورة جاهز</p>
                <p class="text-[11px] text-teal-700/80 font-medium truncate">مضمّن داخل نص الرسالة للزبون</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                @click="copyInvoiceLink"
                class="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition-colors"
                :class="copiedLink ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-teal-700 border-teal-200 hover:bg-teal-100'"
              >
                {{ copiedLink ? 'تم النسخ ✓' : 'نسخ الرابط' }}
              </button>
              <a
                :href="invoiceUrl"
                target="_blank"
                class="p-1.5 rounded-xl bg-white text-teal-700 border border-teal-200 hover:bg-teal-100 transition-colors"
                title="معاينة الفاتورة"
              >
                <ExternalLink class="w-4 h-4" />
              </a>
            </div>
          </div>

          <!-- Message Editor -->
          <div>
            <div class="flex items-center justify-between mb-2">
              <label class="block text-xs font-bold text-slate-500">نص رسالة الواتساب (يمكنك التعديل)</label>
              <button
                type="button"
                @click="copyMessage"
                class="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-lg border transition-colors"
                :class="copied ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:text-slate-700'"
              >
                <Check v-if="copied" class="w-3 h-3" />
                <Copy v-else class="w-3 h-3" />
                {{ copied ? 'تم النسخ' : 'نسخ النص' }}
              </button>
            </div>
            <textarea
              v-model="message"
              rows="7"
              dir="rtl"
              class="w-full p-4 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 font-medium text-sm text-slate-700 leading-relaxed transition-all"
            ></textarea>
          </div>

          <!-- Send Buttons -->
          <div v-if="!isSendBlocked && phone && phone.replace(/\D/g, '').startsWith('05')" class="flex flex-col gap-2.5 w-full pt-1">
            <div class="flex gap-2.5 w-full">
              <button
                type="button"
                @click="sendWhatsApp('972')"
                class="flex-1 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-500/25 active:scale-95"
              >
                <Send class="w-4 h-4" /> إرسال (972)
              </button>
              <button
                type="button"
                @click="sendWhatsApp('970')"
                class="flex-1 bg-gradient-to-r from-teal-500 to-cyan-600 hover:from-teal-600 hover:to-cyan-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-teal-500/25 active:scale-95"
              >
                <Send class="w-4 h-4" /> إرسال (970)
              </button>
            </div>
            <button
              type="button"
              @click="sendSms()"
              class="w-full bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/25 active:scale-95"
            >
              <MessageSquare class="w-4 h-4" /> رسالة SMS
            </button>
          </div>

          <div v-else-if="!isSendBlocked && phone" class="flex flex-col gap-2.5 w-full pt-1">
            <button
              type="button"
              @click="sendWhatsApp('972')"
              class="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-green-500/25 active:scale-95"
            >
              <Send class="w-4 h-4" /> إرسال واتساب
            </button>
            <button
              type="button"
              @click="sendSms()"
              class="w-full bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white py-3.5 rounded-2xl text-sm font-black flex items-center justify-center gap-2 transition-all shadow-lg shadow-blue-500/25 active:scale-95"
            >
              <MessageSquare class="w-4 h-4" /> رسالة SMS
            </button>
          </div>

          <button
            type="button"
            @click="emit('close')"
            class="w-full bg-white border-2 border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-600 py-3.5 rounded-2xl text-sm font-black transition-all active:scale-95"
          >
            {{ skipLabel }}
          </button>
        </div>

      </div>
    </div>
  </transition>
</template>
