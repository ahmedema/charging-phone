const arDateTimeFmt = new Intl.DateTimeFormat('ar-EG', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * Fast cached date-time formatter using native Intl.DateTimeFormat.
 */
export const formatArDateTime = (isoStr, fallback = '') => {
  if (!isoStr) return fallback
  try {
    const d = new Date(isoStr)
    if (Number.isNaN(d.getTime())) return isoStr
    return arDateTimeFmt.format(d)
  } catch (e) {
    return isoStr
  }
}
