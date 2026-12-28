// Client reviews shown to the photographer. Pure helpers, no Firebase.

function reviewDateMs(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.seconds === 'number') return value.seconds * 1000
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : 0
}

export function formatReviewDate(value, lang = 'ro') {
  const ms = reviewDateMs(value)
  if (!ms) return ''
  return new Date(ms).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ro-RO', {
    day: 'numeric', month: 'long', year: 'numeric',
  })
}
