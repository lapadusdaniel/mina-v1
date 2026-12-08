// "First steps" checklist for a new photographer (Dec 2026, inspired by
// wfolio's "Recommended to do"). Most steps are read from data Mina already
// has; "preview" and "send" are flags saved when they happen.

export const FIRST_STEP_IDS = ['email', 'brand', 'contacts', 'gallery', 'photos', 'preview', 'send']

const text = (value) => String(value || '').trim()

// galleries: the photographer's galleries (any status but trash counts).
// flags: users/{uid}.onboarding ({ previewAt, sendAt, dismissedAt }).
export function computeFirstSteps({ emailVerified = false, brand = {}, galleries = [], flags = {} } = {}) {
  const list = (Array.isArray(galleries) ? galleries : []).filter((g) => g && g.status !== 'trash')
  const hasPhotos = list.some((g) => Number(g?.poze || 0) > 0)
  // Older accounts: a gallery clients already opened was surely previewed and sent.
  const seenByClients = list.some((g) => Number(g?.vizualizari || 0) > 0)
  const done = {
    email: Boolean(emailVerified),
    brand: Boolean(text(brand?.numeBrand) && text(brand?.logoUrl)),
    contacts: Boolean(text(brand?.whatsapp) || text(brand?.instagram) || text(brand?.website) || text(brand?.email)),
    gallery: list.length > 0,
    photos: hasPhotos,
    preview: Boolean(flags?.previewAt) || seenByClients,
    send: Boolean(flags?.sendAt) || seenByClients,
  }
  const steps = FIRST_STEP_IDS.map((id) => ({ id, done: done[id] }))
  const doneCount = steps.filter((s) => s.done).length
  return {
    steps,
    doneCount,
    total: steps.length,
    allDone: doneCount === steps.length,
    nextId: steps.find((s) => !s.done)?.id || null,
    dismissed: Boolean(flags?.dismissedAt),
  }
}

// The gallery the next steps act on: the first one without photos for
// "photos", otherwise the first one with photos.
export function pickStepGallery(galleries = [], stepId = '') {
  const list = (Array.isArray(galleries) ? galleries : []).filter((g) => g && g.status !== 'trash')
  if (stepId === 'photos') return list.find((g) => !(Number(g?.poze || 0) > 0)) || list[0] || null
  return list.find((g) => Number(g?.poze || 0) > 0) || list[0] || null
}
