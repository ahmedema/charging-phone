<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { supabase } from '../../supabase.js'
import { initLaundryData } from '../../store/laundryDb.js'
import { WashingMachine, Mail, Lock, Eye, EyeOff, ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const email = ref('')
const password = ref('')
const showPass = ref(false)
const loading = ref(false)
const error = ref('')

const handleLogin = async () => {
  error.value = ''
  loading.value = true
  try {
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.value,
      password: password.value,
    })
    if (authError) throw authError
    await initLaundryData()
    router.push('/laundry/')
  } catch (e) {
    error.value = 'البريد أو كلمة المرور غير صحيحة.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen laundry-login-bg flex items-center justify-center p-4 rtl relative overflow-hidden">
    <!-- Background decoration -->
    <div class="absolute inset-0 overflow-hidden pointer-events-none">
      <div class="absolute -top-40 -right-40 w-[28rem] h-[28rem] bg-emerald-300/25 rounded-full blur-3xl"></div>
      <div class="absolute -bottom-40 -left-40 w-[28rem] h-[28rem] bg-teal-300/25 rounded-full blur-3xl"></div>
    </div>

    <div class="relative w-full max-w-md">
      <!-- Card -->
      <div class="bg-white/85 backdrop-blur-2xl rounded-[2.25rem] shadow-[0_20px_60px_rgba(15,23,42,0.12)] border border-white/80 p-8 md:p-10 space-y-6">

        <!-- Logo -->
        <div class="flex flex-col items-center gap-3.5 pb-2">
          <div class="w-20 h-20 rounded-3xl laundry-icon-bg flex items-center justify-center shadow-xl shadow-emerald-600/30 ring-4 ring-emerald-50">
            <WashingMachine class="w-10 h-10 text-white" />
          </div>
          <div class="text-center">
            <h1 class="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">مغسلة المبحوح أبو الفخر</h1>
            <p class="text-slate-500 text-sm font-medium mt-1">نظام إدارة المغسلة الذكي</p>
          </div>
        </div>

        <!-- Error -->
        <transition name="page">
          <div v-if="error" class="bg-red-50 border border-red-200 text-red-700 text-sm font-bold px-4 py-3 rounded-2xl text-center">
            {{ error }}
          </div>
        </transition>

        <!-- Form -->
        <form @submit.prevent="handleLogin" class="space-y-4">
          <div class="space-y-2">
            <label class="block text-sm font-extrabold text-slate-700">البريد الإلكتروني</label>
            <div class="relative">
              <div class="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <Mail class="w-5 h-5" />
              </div>
              <input v-model="email" type="email" required autocomplete="email"
                placeholder="example@email.com"
                class="block w-full pr-11 pl-4 py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 text-slate-800 font-bold text-sm outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all" dir="ltr" />
            </div>
          </div>

          <div class="space-y-2">
            <label class="block text-sm font-extrabold text-slate-700">كلمة المرور</label>
            <div class="relative">
              <div class="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <Lock class="w-5 h-5" />
              </div>
              <input v-model="password" :type="showPass ? 'text' : 'password'" required autocomplete="current-password"
                placeholder="••••••••"
                class="block w-full pr-11 pl-11 py-3.5 rounded-2xl border-2 border-slate-200/80 bg-slate-50/70 text-slate-800 font-bold text-sm outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all" dir="ltr" />
              <button type="button" @click="showPass = !showPass" class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors">
                <EyeOff v-if="showPass" class="w-5 h-5" />
                <Eye v-else class="w-5 h-5" />
              </button>
            </div>
          </div>

          <button type="submit" :disabled="loading"
            class="w-full py-4 rounded-2xl laundry-btn text-white font-black text-base shadow-lg shadow-emerald-600/30 hover:shadow-xl hover:-translate-y-0.5 active:scale-95 transition-all flex items-center justify-center gap-2 mt-2"
            :class="loading ? 'opacity-70 cursor-wait' : ''">
            <span v-if="loading" class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            <span>{{ loading ? 'جاري الدخول...' : 'دخول' }}</span>
            <ArrowLeft v-if="!loading" class="w-4 h-4" />
          </button>
        </form>

        <!-- Footer note -->
        <p class="text-center text-xs text-slate-400 font-medium pt-2">
          🧺 نظام مخصص لإدارة مغسلة المبحوح فقط
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.laundry-login-bg {
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 40%, #f0fdfa 100%);
}
.laundry-icon-bg {
  background: linear-gradient(135deg, #10b981, #0f766e);
}
.laundry-btn {
  background: linear-gradient(135deg, #10b981, #0f766e);
}
</style>
