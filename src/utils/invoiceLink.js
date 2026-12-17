import { getEffectiveOrderPaymentStatus } from '../store/laundryDb.js'

const toBase64Url = (str) => {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (b64) => {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

const summarizeOrderItem = (item) => {
  if (item.item_type === 'clothes') {
    const powder = item.with_powder === false ? 'بدون مسحوق' : 'مع مسحوق'
    return {
      t: 'c',
      w: Number(item.weight_kg || 0),
      p: item.with_powder !== false ? 1 : 0,
      a: Number(item.total_price || 0),
      l: `ملابس: ${item.weight_kg} كيلو (${powder})`
    }
  }
  if (item.item_type === 'carpet') {
    return {
      t: 'r',
      d: item.description || '',
      a: Number(item.unit_price || item.total_price || 0),
      l: item.description ? `سجاد (${item.description})` : 'سجاد'
    }
  }
  return {
    t: 'b',
    d: item.description || '',
    a: Number(item.unit_price || item.total_price || 0),
    l: item.description ? `حرامات (${item.description})` : 'حرامات'
  }
}

/**
 * Builds a shareable public invoice URL for a customer.
 * Includes a compact fallback snapshot in `?d=` so the invoice works immediately
 * even when opened from an unauthenticated device without public DB read access.
 */
export const buildInvoiceUrl = (customer, store) => {
  if (!customer || !customer.id) return ''

  const custOrders = (store?.orders || [])
    .filter(o => o.customer_id === customer.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 20)
    .map(o => {
      const items = (store?.orderItems || [])
        .filter(i => i.order_id === o.id)
        .map(summarizeOrderItem)
      return {
        id: o.id,
        dt: o.created_at,
        tot: Number(o.total_amount || 0),
        pd: Number(o.paid_amount || 0),
        rem: Number(o.remaining_debt || 0),
        ps: getEffectiveOrderPaymentStatus(o),
        os: o.order_status || 'new',
        nt: o.notes || '',
        it: items
      }
    })

  const custPayments = (store?.payments || [])
    .filter(p => p.customer_id === customer.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 15)
    .map(p => ({
      id: p.id,
      dt: p.payment_date || p.created_at,
      am: Number(p.amount || 0),
      nt: p.notes || ''
    }))

  const payload = {
    v: 1,
    n: customer.name || '',
    p: customer.phone || '',
    td: Number(customer.total_debt || 0),
    o: custOrders,
    y: custPayments,
    g: new Date().toISOString()
  }

  const encoded = toBase64Url(JSON.stringify(payload))
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/laundry/invoice/${encodeURIComponent(customer.id)}?d=${encoded}`
}

/**
 * Decodes a `?d=` invoice snapshot back into normalized customer/orders/payments objects.
 */
export const decodeInvoicePayload = (encoded) => {
  if (!encoded) return null
  try {
    const parsed = JSON.parse(fromBase64Url(encoded))
    const customer = {
      name: parsed.n || 'زبون',
      phone: parsed.p || '',
      total_debt: Number(parsed.td || 0)
    }

    const orders = (parsed.o || []).map(o => ({
      id: o.id,
      created_at: o.dt,
      total_amount: Number(o.tot || 0),
      paid_amount: Number(o.pd || 0),
      remaining_debt: Number(o.rem || 0),
      payment_status: o.ps || 'debt',
      order_status: o.os || 'new',
      notes: o.nt || '',
      items: (o.it || []).map(it => ({
        item_type: it.t === 'c' ? 'clothes' : it.t === 'r' ? 'carpet' : 'blanket',
        weight_kg: it.w,
        with_powder: it.p === 1,
        description: it.d || '',
        total_price: Number(it.a || 0),
        label: it.l
      }))
    }))

    const payments = (parsed.y || []).map(p => ({
      id: p.id,
      payment_date: p.dt,
      amount: Number(p.am || 0),
      notes: p.nt || ''
    }))

    return {
      customer,
      orders,
      payments,
      generatedAt: parsed.g || null
    }
  } catch (e) {
    console.warn('Failed to decode invoice payload', e)
    return null
  }
}
