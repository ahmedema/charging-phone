<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '../supabase.js'
import {
  LayoutDashboard, PlusCircle, BookOpen, Users, Wallet, Settings, LogOut,
  WashingMachine, Menu, X, DownloadCloud
} from 'lucide-vue-next'
import { usePwaInstall } from '../composables/usePwaInstall'

const route = useRoute()
const router = useRouter()
const isMobileMenuOpen = ref(false)
const { isInstallable, promptInstall } = usePwaInstall()

const navigation = [
  { name: 'الرئيسية', href: '/laundry/', icon: LayoutDashboard },
  { name: 'إضافة طلب', href: '/laundry/add-order', icon: PlusCircle },
  { name: 'السجل', href: '/laundry/history', icon: BookOpen },
  { name: 'الزبائن', href: '/laundry/customers', icon: Users },
  { name: 'إضافة دفعة', href: '/laundry/add-payment', icon: Wallet },
  { name: 'الأسعار', href: '/laundry/prices', icon: Settings },
]

const isActive = (href) => {
  if (href === '/laundry/') return route.path === '/laundry/' || route.path === '/laundry'
  return route.path.startsWith(href)
}

const handleLogout = async () => {
  await supabase.auth.signOut()
  router.push('/laundry/login')
}

const closeMobile = () => { isMobileMenuOpen.value = false }
</script>

<template>
  <div class="min-h-screen flex flex-col md:flex-row rtl laundry-bg pb-20 md:pb-0 relative">

    <!-- Subtle ambient blobs -->
    <div class="fixed inset-0 pointer-events-none overflow-hidden z-0">
      <div class="absolute -top-32 left-1/4 w-96 h-96 bg-emerald-200/20 rounded-full blur-3xl"></div>
      <div class="absolute bottom-0 right-1/4 w-96 h-96 bg-teal-200/20 rounded-full blur-3xl"></div>
    </div>

    <!-- Mobile Top Bar -->
    <div class="md:hidden flex items-center justify-between px-4 py-3.5 laundry-header sticky top-0 z-40 border-b border-white/10 shadow-lg">
      <div class="flex items-center gap-2.5">
        <div class="w-9 h-9 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-xl flex items-center justify-center shadow-md shadow-emerald-950/30">
          <WashingMachine class="w-5 h-5 text-white" />
        </div>
        <div>
          <span class="font-black text-base text-white tracking-tight block leading-tight">مغسلة المبحوح أبو الفخر</span>
          <span class="text-[10px] font-bold text-emerald-300/80 block">نظام الإدارة الذكي</span>
        </div>
      </div>
      <button @click="isMobileMenuOpen = !isMobileMenuOpen" class="text-white/85 hover:text-white bg-white/10 hover:bg-white/15 p-2 rounded-xl transition-colors">
        <Menu v-if="!isMobileMenuOpen" class="w-5 h-5" />
        <X v-else class="w-5 h-5" />
      </button>
    </div>

    <!-- Mobile Overlay Menu -->
    <transition name="page">
      <div v-if="isMobileMenuOpen" class="md:hidden fixed inset-0 z-50 laundry-sidebar-overlay" @click.self="closeMobile">
        <div class="absolute top-0 right-0 h-full w-72 laundry-sidebar flex flex-col shadow-2xl border-l border-white/10">
          <div class="flex items-center justify-between px-6 py-5 border-b border-white/10">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-950/30">
                <WashingMachine class="w-6 h-6 text-white" />
              </div>
              <div>
                <p class="font-black text-white text-base">مغسلة المبحوح أبو الفخر</p>
                <p class="text-emerald-300/80 text-xs font-medium">نظام إدارة المغسلة</p>
              </div>
            </div>
            <button @click="closeMobile" class="text-white/60 hover:text-white bg-white/10 p-1.5 rounded-xl"><X class="w-5 h-5" /></button>
          </div>
          <nav class="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto">
            <router-link v-for="item in navigation" :key="item.name" :to="item.href" @click="closeMobile"
              class="group flex items-center gap-3 px-4 py-3.5 rounded-2xl font-extrabold text-sm transition-all"
              :class="isActive(item.href) ? 'bg-gradient-to-l from-emerald-500/25 to-teal-500/15 text-white border border-emerald-400/30 shadow-inner' : 'text-white/70 hover:bg-white/10 hover:text-white'">
              <component :is="item.icon" class="w-5 h-5 flex-shrink-0" :class="isActive(item.href) ? 'text-emerald-300' : 'text-white/50 group-hover:text-white/80'" />
              {{ item.name }}
            </router-link>
          </nav>
          <div class="p-4 border-t border-white/10 space-y-2">
            <button v-if="isInstallable" @click="promptInstall" class="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors">
              <DownloadCloud class="w-4 h-4" />
              تثبيت التطبيق
            </button>
            <button @click="handleLogout" class="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 hover:bg-red-500/20 hover:text-red-200 text-white font-bold text-sm transition-colors">
              <LogOut class="w-4 h-4" />
              تسجيل الخروج
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Mobile Bottom Nav -->
    <div class="md:hidden fixed bottom-0 left-0 right-0 z-[60] laundry-bottom-nav border-t border-white/10 shadow-[0_-8px_30px_rgba(15,23,42,0.25)] safe-area-pb">
      <div class="flex justify-around items-center px-1 pt-2 pb-1.5">
        <router-link v-for="item in navigation" :key="item.name" :to="item.href"
          class="flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all"
          :class="isActive(item.href) ? 'text-emerald-300 scale-105' : 'text-white/50 hover:text-white/80'">
          <div :class="isActive(item.href) ? 'bg-emerald-500/20 border border-emerald-400/30 p-1.5 rounded-xl shadow-sm' : 'p-1.5'">
            <component :is="item.icon" class="w-5 h-5" />
          </div>
          <span class="text-[10px] font-extrabold mt-0.5 max-w-full truncate px-0.5 text-center">{{ item.name }}</span>
        </router-link>
      </div>
    </div>

    <!-- Desktop Sidebar -->
    <div class="hidden md:flex md:w-72 md:flex-col laundry-sidebar h-screen sticky top-0 shadow-2xl z-40 border-l border-white/10">
      <div class="flex flex-col flex-grow pt-7 overflow-y-auto">
        <!-- Logo -->
        <div class="flex items-center px-6 gap-3.5 mb-7">
          <div class="w-12 h-12 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-950/40 shrink-0">
            <WashingMachine class="w-7 h-7 text-white" />
          </div>
          <div>
            <p class="font-black text-white text-xl tracking-tight">مغسلة المبحوح أبو الفخر</p>
            <p class="text-emerald-300/80 text-xs font-bold">نظام إدارة المغسلة</p>
          </div>
        </div>

        <!-- Quick Add Button -->
        <div class="px-4 mb-6">
          <router-link to="/laundry/add-order"
            class="flex items-center justify-center gap-2 w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-black text-sm shadow-lg shadow-emerald-950/40 hover:shadow-xl hover:-translate-y-0.5 transition-all active:scale-95">
            <PlusCircle class="w-5 h-5" />
            طلب جديد
          </router-link>
        </div>

        <!-- Navigation -->
        <nav class="flex-1 px-4 space-y-1.5">
          <router-link v-for="item in navigation" :key="item.name" :to="item.href"
            class="group flex items-center gap-3 px-4 py-3.5 text-[15px] font-extrabold rounded-2xl transition-all"
            :class="isActive(item.href) ? 'bg-gradient-to-l from-emerald-500/25 to-teal-500/10 text-white border border-emerald-400/30 shadow-inner' : 'text-white/65 hover:bg-white/10 hover:text-white border border-transparent'">
            <component :is="item.icon" class="w-5 h-5 flex-shrink-0 transition-colors" :class="isActive(item.href) ? 'text-emerald-300' : 'text-white/45 group-hover:text-white/80'" />
            {{ item.name }}
          </router-link>
        </nav>

        <!-- Bottom -->
        <div class="p-5 border-t border-white/10 space-y-3">
          <button v-if="isInstallable" @click="promptInstall" class="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm transition-colors">
            <DownloadCloud class="w-4 h-4" />
            تثبيت التطبيق
          </button>
          <button @click="handleLogout" class="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/10 hover:bg-red-500/20 hover:text-red-200 text-white font-bold text-sm transition-colors">
            <LogOut class="w-4 h-4" />
            تسجيل الخروج
          </button>
          <p class="text-xs text-white/40 font-medium text-center" dir="ltr">Developer <span class="font-bold text-white/65">Ahmed Emad</span></p>
        </div>
      </div>
    </div>

    <!-- Main Content -->
    <main class="flex-1 w-full max-w-7xl mx-auto p-4 md:p-8 overflow-x-hidden relative z-10">
      <router-view v-slot="{ Component }">
        <transition name="page" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
  </div>
</template>

<style scoped>
.laundry-bg {
  background: linear-gradient(135deg, #f8fafc 0%, #f0fdf9 45%, #f1f5f9 100%);
}
.laundry-header {
  background: linear-gradient(90deg, #0f172a, #112432);
}
.laundry-sidebar {
  background: linear-gradient(180deg, #0f172a 0%, #0d1f26 60%, #0a1b1f 100%);
}
.laundry-sidebar-overlay {
  background: rgba(15, 23, 42, 0.65);
  backdrop-filter: blur(8px);
}
.laundry-bottom-nav {
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.96), rgba(10, 27, 31, 0.98));
  backdrop-filter: blur(12px);
}
.safe-area-pb {
  padding-bottom: calc(0.5rem + env(safe-area-inset-bottom, 0px));
}
</style>
