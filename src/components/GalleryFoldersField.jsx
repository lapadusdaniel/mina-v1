import { useState } from 'react'
import { X } from 'lucide-react'
import { tt } from '../i18n'
import './GalleryFoldersField.css'
import { MAX_FOLDER_NAME_LENGTH, addFolderName } from '../modules/galleries/new-gallery-folders'

// Optional folders chosen when a gallery is created. Nothing is filled in for
// the photographer: they type a name and press Enter (or comma), and each name
// becomes a folder of the new gallery, in this order.

export default function GalleryFoldersField({ value = [], onChange, disabled = false }) {
  const [draft, setDraft] = useState('')

  const commitDraft = () => {
    const next = addFolderName(value, draft)
    if (next !== value) onChange?.(next)
    setDraft('')
  }

  const removeAt = (index) => {
    onChange?.(value.filter((_, i) => i !== index))
  }

  return (
    <div className="gfolders-field">
      <label className="gallery-config-label" htmlFor="gfolders-input">{tt('gsettings.foldere_label')}</label>
      {value.length > 0 && (
        <ul className="gfolders-list">
          {value.map((name, index) => (
            <li key={name} className="gfolders-chip">
              <span>{name}</span>
              <button
                type="button"
                onClick={() => removeAt(index)}
                disabled={disabled}
                aria-label={tt('gsettings.foldere_scoate', { name })}
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="gfolders-input"
        type="text"
        value={draft}
        maxLength={MAX_FOLDER_NAME_LENGTH}
        disabled={disabled}
        onChange={(event) => {
          const text = event.target.value
          // A comma ends a name too, so several can be typed in one go.
          if (text.includes(',')) {
            let next = value
            const parts = text.split(',')
            parts.slice(0, -1).forEach((part) => { next = addFolderName(next, part) })
            if (next !== value) onChange?.(next)
            setDraft(parts[parts.length - 1])
            return
          }
          setDraft(text)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commitDraft()
          } else if (event.key === 'Backspace' && !draft && value.length > 0) {
            removeAt(value.length - 1)
          }
        }}
        onBlur={commitDraft}
        className="gallery-config-input"
        placeholder={tt('gsettings.foldere_placeholder')}
      />
      <p className="gallery-config-sub-label">{tt('gsettings.foldere_hint')}</p>
    </div>
  )
}
