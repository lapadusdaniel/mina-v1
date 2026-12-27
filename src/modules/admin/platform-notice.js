/** The admin's message in the photographer's language (Romanian when no English text). */
export function platformNoticeText(settings, lang) {
  const ro = String(settings?.globalMessage || '').trim()
  const en = String(settings?.globalMessageEn || '').trim()
  return ro && lang === 'en' && en ? en : ro
}
