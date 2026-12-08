import { createPortal } from 'react-dom'
import { Check, Loader2, Smartphone, Image as ImageIcon } from 'lucide-react'
import { tt } from '../i18n'
import { PHOTO_VARIANTS, isAppleMobileDevice } from '../modules/galleries/photo-save'
import './PhotoSaveSheet.css'

// Sheet for downloading one photo; state comes from usePhotoSave.

export default function PhotoSaveSheet({ state, onChoose, onChange, onSaveReady, onClose }) {
  if (!state || state.status === 'closed') return null

  // Choice already made earlier in the visit: a small notice instead of the sheet.
  if (state.quiet && (state.status === 'preparing' || state.status === 'done')) {
    const variantLabel = state.variant === PHOTO_VARIANTS.phone ? tt('cg.save_variant_phone') : tt('cg.save_variant_original')
    return createPortal((
      <div className="cg-photo-save-notice" role="status">
        {state.status === 'preparing'
          ? <Loader2 size={15} strokeWidth={1.5} className="cg-photo-save-spin" aria-hidden="true" />
          : <Check size={15} strokeWidth={1.8} aria-hidden="true" />}
        <span>{(state.status === 'preparing' ? tt('cg.save_notice_preparing') : tt('cg.save_notice_done')).replace('{variant}', variantLabel)}</span>
        {onChange && <button type="button" onClick={onChange}>{tt('cg.save_change')}</button>}
      </div>
    ), document.body)
  }
  const onApple = isAppleMobileDevice()
  const busy = state.status === 'preparing'

  // Rendered straight into <body>: the photo viewer marks everything else on
  // the page as inert while it is open, which made this sheet unclickable.
  return createPortal((
    <div
      className="cg-photo-save-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="cg-photo-save" role="dialog" aria-modal="true" aria-labelledby="cg-photo-save-title">
        {state.status === 'choose' && (
          <>
            <h3 id="cg-photo-save-title" className="cg-photo-save-title">{tt('cg.save_title')}</h3>
            <div className="cg-photo-save-options">
              <button type="button" className="cg-photo-save-option" onClick={() => onChoose(PHOTO_VARIANTS.phone)}>
                <Smartphone size={20} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <strong>{tt('cg.save_phone')}</strong>
                  <small>{tt('cg.save_phone_note')}</small>
                </span>
              </button>
              <button type="button" className="cg-photo-save-option" onClick={() => onChoose(PHOTO_VARIANTS.original)}>
                <ImageIcon size={20} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <strong>{tt('cg.save_original')}</strong>
                  <small>{tt('cg.save_original_note')}</small>
                </span>
              </button>
            </div>
            {onApple && <p className="cg-photo-save-hint">{tt('cg.save_ios_hint')}</p>}
            <button type="button" className="cg-photo-save-cancel" onClick={onClose}>{tt('cg.anuleaza')}</button>
          </>
        )}

        {busy && (
          <div className="cg-photo-save-busy" role="status">
            <Loader2 size={22} strokeWidth={1.5} className="cg-photo-save-spin" aria-hidden="true" />
            <p>{tt('cg.save_preparing')}</p>
            <button type="button" className="cg-photo-save-cancel" onClick={onClose}>{tt('cg.anuleaza')}</button>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <h3 id="cg-photo-save-title" className="cg-photo-save-title">{tt('cg.save_ready')}</h3>
            <button type="button" className="cg-photo-save-primary" onClick={onSaveReady}>
              {tt('cg.save_to_photos')}
            </button>
            <p className="cg-photo-save-hint">{tt('cg.save_ios_hint')}</p>
            <button type="button" className="cg-photo-save-cancel" onClick={onClose}>{tt('cg.inchide')}</button>
          </>
        )}

        {state.status === 'error' && (
          <>
            <p className="cg-photo-save-error">{tt('cg.save_error')}</p>
            <button type="button" className="cg-photo-save-cancel" onClick={onClose}>{tt('cg.inchide')}</button>
          </>
        )}
      </div>
    </div>
  ), document.body)
}
