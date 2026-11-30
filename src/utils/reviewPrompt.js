// Logica pură pentru momentele în care galeria clientului cere o recenzie.
// Fără dependențe de browser, ca să poată fi testată cu `node --test`.

export const REVIEW_PROMPT_TRIGGERS = Object.freeze({
  DOWNLOAD_ALL: 'download-all',
  DOWNLOAD_SINGLE: 'download-single',
  SELECTION_FINALIZED: 'selection-finalized',
  VIEWING_TIME: 'viewing-time',
  GALLERY_END: 'gallery-end',
  MANUAL: 'manual',
})

// După cât timp de vizualizare activă (tab vizibil) apare invitația discretă.
export const REVIEW_VIEWING_TIME_MS = 2 * 60 * 1000
// După „Mai târziu”, nu mai insistăm automat câteva zile.
export const REVIEW_DISMISS_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000
// După atâtea refuzuri, nu mai cerem automat deloc (butonul rămâne disponibil).
export const REVIEW_MAX_AUTO_DISMISSALS = 3
export const REVIEW_MIN_MESSAGE_LENGTH = 10
export const REVIEW_MAX_MESSAGE_LENGTH = 2000

const STORAGE_PREFIX = 'mina_review_prompt_v1:'

export function reviewPromptStorageKey(galleryId) {
  return `${STORAGE_PREFIX}${String(galleryId || '').trim()}`
}

export function emptyReviewPromptState() {
  return { submitted: false, submittedAt: 0, dismissedAt: 0, dismissCount: 0, lastShownAt: 0 }
}

export function parseReviewPromptState(raw) {
  const base = emptyReviewPromptState()
  if (!raw) return base
  let data = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw)
    } catch {
      return base
    }
  }
  if (!data || typeof data !== 'object') return base
  const num = (value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0)
  return {
    submitted: data.submitted === true,
    submittedAt: num(data.submittedAt),
    dismissedAt: num(data.dismissedAt),
    dismissCount: Math.min(99, Math.floor(num(data.dismissCount))),
    lastShownAt: num(data.lastShownAt),
  }
}

export function markReviewPromptShown(state, now = Date.now()) {
  return { ...parseReviewPromptState(state), lastShownAt: now }
}

export function markReviewPromptDismissed(state, now = Date.now()) {
  const current = parseReviewPromptState(state)
  return { ...current, dismissedAt: now, dismissCount: current.dismissCount + 1 }
}

export function markReviewSubmitted(state, now = Date.now()) {
  return { ...parseReviewPromptState(state), submitted: true, submittedAt: now }
}

/**
 * Decide dacă și cum arătăm cererea de recenzie pentru un anumit moment.
 * Întoarce `null` (nu arătăm) sau `{ variant: 'modal' | 'toast', trigger }`.
 *
 * - descărcare / selecție trimisă = moment de satisfacție maximă → fereastră (modal);
 * - timp de vizualizare = invitație discretă jos (toast), fără să blocheze galeria;
 * - maxim o cerere automată pe vizită, pauză după refuz, oprire după refuzuri repetate.
 */
export function decideReviewPrompt({
  trigger,
  settings = {},
  state,
  now = Date.now(),
  shownThisSession = false,
} = {}) {
  if (settings.allowReviews !== true) return null
  const current = parseReviewPromptState(state)
  if (current.submitted) return null

  if (trigger === REVIEW_PROMPT_TRIGGERS.MANUAL) {
    return { variant: 'modal', trigger }
  }

  const isDownload = trigger === REVIEW_PROMPT_TRIGGERS.DOWNLOAD_ALL
    || trigger === REVIEW_PROMPT_TRIGGERS.DOWNLOAD_SINGLE
  const known = isDownload
    || trigger === REVIEW_PROMPT_TRIGGERS.SELECTION_FINALIZED
    || trigger === REVIEW_PROMPT_TRIGGERS.VIEWING_TIME
    || trigger === REVIEW_PROMPT_TRIGGERS.GALLERY_END
  if (!known) return null
  if (isDownload && settings.askReviewAfterDownload !== true) return null

  if (shownThisSession) return null
  if (current.dismissCount >= REVIEW_MAX_AUTO_DISMISSALS) return null
  if (current.dismissedAt && now - current.dismissedAt < REVIEW_DISMISS_COOLDOWN_MS) return null

  return {
    variant: trigger === REVIEW_PROMPT_TRIGGERS.VIEWING_TIME || trigger === REVIEW_PROMPT_TRIGGERS.GALLERY_END
      ? 'toast'
      : 'modal',
    trigger,
  }
}

export function reviewPromptCopy(trigger, { brandName = '' } = {}) {
  const who = String(brandName || '').trim()
  const forWho = who ? ` pentru ${who}` : ''
  switch (trigger) {
    case REVIEW_PROMPT_TRIGGERS.DOWNLOAD_ALL:
      return {
        title: 'Fotografiile tale sunt descărcate',
        lead: `Cum ți s-au părut? Câteva cuvinte${forWho} contează enorm.`,
      }
    case REVIEW_PROMPT_TRIGGERS.DOWNLOAD_SINGLE:
      return {
        title: 'O amintire salvată',
        lead: `Dacă îți place ce vezi, lasă o recenzie scurtă${forWho}.`,
      }
    case REVIEW_PROMPT_TRIGGERS.SELECTION_FINALIZED:
      return {
        title: 'Selecția a fost trimisă',
        lead: `Până pregătim fotografiile, ne spui cum a fost experiența${forWho}?`,
      }
    case REVIEW_PROMPT_TRIGGERS.GALLERY_END:
      return {
        title: 'Ai văzut toate fotografiile',
        lead: who ? `Cum ți s-au părut? Lasă-i lui ${who} o recenzie — durează un minut.` : 'Cum ți s-au părut? Lasă o recenzie — durează un minut.',
      }
    case REVIEW_PROMPT_TRIGGERS.VIEWING_TIME:
      return {
        title: 'Ți-au plăcut fotografiile?',
        lead: who ? `Lasă-i lui ${who} o recenzie — durează un minut.` : 'Lasă o recenzie — durează un minut.',
      }
    default:
      return {
        title: 'Lasă o recenzie',
        lead: `Părerea ta${forWho} ajută alți clienți să aleagă.`,
      }
  }
}

export function validateReviewDraft({ name, message, rating } = {}) {
  const cleanName = String(name || '').trim()
  const cleanMessage = String(message || '').trim()
  const ratingNumber = Number(rating)
  if (!cleanName) return { ok: false, field: 'name', error: 'Scrie numele tău.' }
  if (!Number.isInteger(ratingNumber) || ratingNumber < 1 || ratingNumber > 5) {
    return { ok: false, field: 'rating', error: 'Alege de la 1 la 5 stele.' }
  }
  if (cleanMessage.length < REVIEW_MIN_MESSAGE_LENGTH) {
    return { ok: false, field: 'message', error: `Scrie cel puțin ${REVIEW_MIN_MESSAGE_LENGTH} caractere.` }
  }
  return {
    ok: true,
    value: {
      name: cleanName.slice(0, 120),
      message: cleanMessage.slice(0, REVIEW_MAX_MESSAGE_LENGTH),
      rating: ratingNumber,
    },
  }
}
