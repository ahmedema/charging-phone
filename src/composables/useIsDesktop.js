import { ref, onMounted, onUnmounted } from 'vue'

/**
 * Tracks `(min-width: 768px)` so heavy desktop tables and mobile cards
 * never mount duplicate DOM trees at the same time.
 */
export const useIsDesktop = () => {
  const isDesktop = ref(
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  )

  let mql = null
  const onChange = (e) => {
    isDesktop.value = e.matches
  }

  onMounted(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      mql = window.matchMedia('(min-width: 768px)')
      isDesktop.value = mql.matches
      if (mql.addEventListener) mql.addEventListener('change', onChange)
      else if (mql.addListener) mql.addListener(onChange)
    }
  })

  onUnmounted(() => {
    if (mql) {
      if (mql.removeEventListener) mql.removeEventListener('change', onChange)
      else if (mql.removeListener) mql.removeListener(onChange)
    }
  })

  return { isDesktop }
}
