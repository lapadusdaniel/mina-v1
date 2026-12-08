import { useState } from 'react'
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react'
import { tt } from '../i18n'
import { useGalleryCategories } from '../hooks/useGalleryCategories'
import {
  addCategory,
  categoryLabel,
  categoryOptions,
  cleanCategoryName,
  moveCategory,
  removeCategory,
  renameCategory,
} from '../modules/galleries/gallery-categories'
import './GalleryCategoryField.css'

const ERROR_KEYS = {
  empty: 'gcategories.error_empty',
  duplicate: 'gcategories.error_duplicate',
  limit: 'gcategories.error_limit',
}

function CategoryRow({ name, index, total, busy, onRename, onRemove, onMove }) {
  const label = categoryLabel(name, tt)
  const [draft, setDraft] = useState(label)

  const commit = () => {
    const next = cleanCategoryName(draft)
    if (!next || next === label) {
      setDraft(label)
      return
    }
    onRename(name, next).then((ok) => { if (!ok) setDraft(label) })
  }

  return (
    <li className="gcat-row">
      <input
        type="text"
        className="gallery-config-input gcat-row-input"
        value={draft}
        maxLength={40}
        disabled={busy}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          }
          if (event.key === 'Escape') setDraft(label)
        }}
        aria-label={tt('gcategories.rename_aria', { v0: label })}
      />
      <button type="button" className="gcat-icon" disabled={busy || index === 0} onClick={() => onMove(name, -1)} aria-label={tt('gcategories.move_up')}>
        <ChevronUp size={16} />
      </button>
      <button type="button" className="gcat-icon" disabled={busy || index === total - 1} onClick={() => onMove(name, 1)} aria-label={tt('gcategories.move_down')}>
        <ChevronDown size={16} />
      </button>
      <button type="button" className="gcat-icon gcat-icon--danger" disabled={busy} onClick={() => onRemove(name)} aria-label={tt('gcategories.remove_aria', { v0: label })}>
        <Trash2 size={15} />
      </button>
    </li>
  )
}

export default function GalleryCategoryField({ uid, value, onChange }) {
  const { categories, saveCategories, recategorizeGalleries } = useGalleryCategories(uid)
  const [editing, setEditing] = useState(false)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const options = categoryOptions(categories, value)

  const run = async (task) => {
    setBusy(true)
    setError('')
    try {
      return await task()
    } catch (err) {
      console.error(err)
      setError(tt('gcategories.error_save'))
      return false
    } finally {
      setBusy(false)
    }
  }

  const handleAdd = () => run(async () => {
    const result = addCategory(categories, newName)
    if (result.error) {
      setError(tt(ERROR_KEYS[result.error]))
      return false
    }
    await saveCategories(result.list)
    setNewName('')
    return true
  })

  const handleRename = (from, to) => run(async () => {
    const result = renameCategory(categories, from, to)
    if (result.error) {
      setError(tt(ERROR_KEYS[result.error]))
      return false
    }
    const renamed = cleanCategoryName(to)
    await saveCategories(result.list)
    await recategorizeGalleries(from, renamed)
    if (cleanCategoryName(value) === cleanCategoryName(from)) onChange(renamed)
    return true
  })

  const handleRemove = (name) => {
    const label = categoryLabel(name, tt)
    if (!window.confirm(tt('gcategories.confirm_remove', { v0: label }))) return
    run(async () => {
      await saveCategories(removeCategory(categories, name))
      await recategorizeGalleries(name, '')
      if (cleanCategoryName(value) === cleanCategoryName(name)) onChange('')
      return true
    })
  }

  const handleMove = (name, direction) => run(async () => {
    await saveCategories(moveCategory(categories, name, direction))
    return true
  })

  return (
    <div className="gcat-field">
      <div className="gcat-label-row">
        <label className="gallery-config-label" htmlFor="gallery-category-select">{tt('gcategories.label')}</label>
        <button type="button" className="gcat-edit-link" onClick={() => { setEditing((open) => !open); setError('') }}>
          {editing ? tt('gcategories.done') : tt('gcategories.edit')}
        </button>
      </div>
      <select
        id="gallery-category-select"
        className="gallery-config-input"
        value={cleanCategoryName(value)}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{tt('gcategories.choose')}</option>
        {options.map((name) => (
          <option key={name} value={name}>{categoryLabel(name, tt)}</option>
        ))}
      </select>

      {editing && (
        <div className="gcat-editor">
          <p className="gallery-config-sub-label">{tt('gcategories.editor_hint')}</p>
          {categories.length > 0 ? (
            <ul className="gcat-list">
              {categories.map((name, index) => (
                <CategoryRow
                  key={`${name}-${index}`}
                  name={name}
                  index={index}
                  total={categories.length}
                  busy={busy}
                  onRename={handleRename}
                  onRemove={handleRemove}
                  onMove={handleMove}
                />
              ))}
            </ul>
          ) : (
            <p className="gallery-config-sub-label">{tt('gcategories.empty')}</p>
          )}
          <div className="gcat-add">
            <input
              type="text"
              className="gallery-config-input"
              value={newName}
              maxLength={40}
              disabled={busy}
              placeholder={tt('gcategories.new_placeholder')}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  handleAdd()
                }
              }}
            />
            <button type="button" className="gcat-add-btn" disabled={busy || !cleanCategoryName(newName)} onClick={handleAdd}>
              {tt('gcategories.add')}
            </button>
          </div>
          {error && <p className="gcat-error" role="alert">{error}</p>}
        </div>
      )}
    </div>
  )
}
