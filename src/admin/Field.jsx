import { createContext, useContext, useState } from 'react'

/**
 * How a field tells the preview what it controls.
 *
 * A context rather than a prop because fields nest four deep: threading a
 * callback through every level is the kind of plumbing that quietly stops
 * being passed down somewhere.
 */
export const FocusReporter = createContext(() => {})

/**
 * Renders one field of the schema, whatever shape it is.
 *
 * Everything the CMS can edit goes through here: the nine widget kinds the
 * content actually uses, nested up to four deep. Writing it as one recursive
 * component rather than a form per page is what keeps the editor in step with
 * the content — add a field to the schema and it appears, with no second place
 * to remember to change.
 */
export default function Field({ field, value, onChange, path = '', onUpload }) {
  const report = useContext(FocusReporter)
  const id = `${path}.${field.name}`
  const points = { onFocus: () => report(value), onClick: () => report(value) }
  const label = field.label || field.name
  const optional = field.required === false

  switch (field.widget) {
    case 'object':
      return (
        <fieldset className="af-group">
          <legend className="af-group__title">{label}</legend>
          {field.hint && <p className="af-hint">{field.hint}</p>}
          <div className="af-group__body">
            {(field.fields ?? []).map((child) => (
              <Field
                key={child.name}
                field={child}
                path={id}
                onUpload={onUpload}
                value={(value ?? {})[child.name]}
                onChange={(next) => onChange({ ...(value ?? {}), [child.name]: next })}
              />
            ))}
          </div>
        </fieldset>
      )

    case 'list':
      return (
        <ListField field={field} value={value} onChange={onChange} path={id} onUpload={onUpload} label={label} />
      )

    case 'image':
    case 'file':
      return (
        <ImageField
          field={field}
          value={value}
          onChange={onChange}
          id={id}
          label={label}
          optional={optional}
          onUpload={onUpload}
          onPoint={report}
        />
      )

    case 'boolean':
      return (
        <div className="af-field af-field--switch">
          <label className="af-switch" htmlFor={id}>
            <input
              id={id}
              type="checkbox"
              checked={value !== false && value !== 'false' && value !== undefined ? Boolean(value) || value === undefined : false}
              onChange={(e) => onChange(e.target.checked)}
            />
            <span className="af-switch__track" aria-hidden="true" />
            <span className="af-label">{label}</span>
          </label>
          {field.hint && <p className="af-hint">{field.hint}</p>}
        </div>
      )

    case 'select':
      return (
        <div className="af-field">
          <label className="af-label" htmlFor={id}>
            {label} {optional && <span className="af-opt">opsional</span>}
          </label>
          <select
            id={id}
            className="af-input"
            value={value ?? field.default ?? ''}
            onChange={(e) => onChange(e.target.value)}
            {...points}
          >
            {(field.options ?? []).map((o) => (
              <option key={String(o.value)} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {field.hint && <p className="af-hint">{field.hint}</p>}
        </div>
      )

    case 'number':
      return (
        <div className="af-field">
          <label className="af-label" htmlFor={id}>
            {label} {optional && <span className="af-opt">opsional</span>}
          </label>
          <input
            id={id}
            className="af-input af-input--short"
            type="number"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
            {...points}
          />
          {field.hint && <p className="af-hint">{field.hint}</p>}
        </div>
      )

    case 'text':
      return (
        <div className="af-field">
          <label className="af-label" htmlFor={id}>
            {label} {optional && <span className="af-opt">opsional</span>}
          </label>
          <textarea
            id={id}
            className="af-input af-textarea"
            rows={4}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            {...points}
          />
          {field.hint && <p className="af-hint">{field.hint}</p>}
        </div>
      )

    default:
      return (
        <div className="af-field">
          <label className="af-label" htmlFor={id}>
            {label} {optional && <span className="af-opt">opsional</span>}
          </label>
          <input
            id={id}
            className="af-input"
            type="text"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            {...points}
          />
          {field.hint && <p className="af-hint">{field.hint}</p>}
        </div>
      )
  }
}

/* ------------------------------------------------------------------- lists */

/** A list of anything — plain strings or whole objects, added and reordered. */
function ListField({ field, value, onChange, path, onUpload, label }) {
  const items = Array.isArray(value) ? value : []
  const item = field.item
  const isObjectList = Boolean(field.fields)
  const [open, setOpen] = useState(() => new Set([0]))

  const update = (i, next) => onChange(items.map((x, n) => (n === i ? next : x)))
  const remove = (i) => onChange(items.filter((_, n) => n !== i))
  const move = (i, by) => {
    const to = i + by
    if (to < 0 || to >= items.length) return
    const next = [...items]
    ;[next[i], next[to]] = [next[to], next[i]]
    onChange(next)
  }
  const add = () => {
    const blank = isObjectList ? {} : item?.widget === 'object' ? {} : ''
    onChange([...items, blank])
    setOpen((s) => new Set(s).add(items.length))
  }
  const toggle = (i) =>
    setOpen((s) => {
      const next = new Set(s)
      next.has(i) ? next.delete(i) : next.add(i)
      return next
    })

  /** The one-line description Decap's `summary` gave each row. */
  const summarise = (row, i) => {
    if (typeof row === 'string') return row || `(kosong)`
    if (field.summary) {
      const text = field.summary.replace(/\{\{\s*fields\.([a-zA-Z0-9_]+)\s*\}\}|\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, a, b) => row?.[a || b] ?? '')
      if (text.replace(/[^\w]/g, '')) return text
    }
    return row?.title || row?.label || row?.name || row?.group || `${field.itemLabel || 'Item'} ${i + 1}`
  }

  return (
    <div className="af-list">
      <div className="af-list__head">
        <span className="af-label">{label}</span>
        <span className="af-count">{items.length}</span>
      </div>
      {field.hint && <p className="af-hint">{field.hint}</p>}

      <ol className="af-list__items">
        {items.map((row, i) => (
          <li key={i} className="af-row">
            <div className="af-row__bar">
              <button type="button" className="af-row__toggle" onClick={() => toggle(i)} aria-expanded={open.has(i)}>
                <span className="af-row__caret" aria-hidden="true">{open.has(i) ? '▾' : '▸'}</span>
                <span className="af-row__summary">{summarise(row, i)}</span>
              </button>
              <div className="af-row__tools">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Naikkan">↑</button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Turunkan">↓</button>
                <button type="button" className="af-row__del" onClick={() => remove(i)} aria-label="Hapus">✕</button>
              </div>
            </div>

            {open.has(i) && (
              <div className="af-row__body">
                {isObjectList ? (
                  field.fields.map((child) => (
                    <Field
                      key={child.name}
                      field={child}
                      path={`${path}.${i}`}
                      onUpload={onUpload}
                      value={(row ?? {})[child.name]}
                      onChange={(next) => update(i, { ...(row ?? {}), [child.name]: next })}
                    />
                  ))
                ) : item && item.widget === 'object' ? (
                  (item.fields ?? []).map((child) => (
                    <Field
                      key={child.name}
                      field={child}
                      path={`${path}.${i}`}
                      onUpload={onUpload}
                      value={(row ?? {})[child.name]}
                      onChange={(next) => update(i, { ...(row ?? {}), [child.name]: next })}
                    />
                  ))
                ) : (
                  <Field
                    field={{ ...(item ?? { widget: 'string' }), label: item?.label || 'Isi' }}
                    path={`${path}.${i}`}
                    onUpload={onUpload}
                    value={row}
                    onChange={(next) => update(i, next)}
                  />
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      <button type="button" className="af-add" onClick={add}>
        + Tambah {field.itemLabel || label}
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ images */

function ImageField({ field, value, onChange, id, label, optional, onUpload, onPoint }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const pick = async (file) => {
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const path = await onUpload({ name: file.name, data, folder: field.folder || 'general' })
      onChange(path)
    } catch (e) {
      setError(e.message || 'Gagal mengunggah')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="af-field">
      <span className="af-label">
        {label} {optional && <span className="af-opt">opsional</span>}
      </span>
      {field.hint && <p className="af-hint">{field.hint}</p>}

      <div className="af-image">
        {value ? (
          <img className="af-image__preview" src={value} alt="" onClick={() => onPoint?.(value)} />
        ) : (
          <span className="af-image__empty">Belum ada</span>
        )}
        <div className="af-image__tools">
          <label className="af-btn af-btn--sm" htmlFor={`${id}-file`}>
            {busy ? 'Mengunggah…' : value ? 'Ganti' : 'Pilih berkas'}
          </label>
          <input
            id={`${id}-file`}
            className="af-file"
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => pick(e.target.files?.[0])}
          />
          {value && (
            <button type="button" className="af-btn af-btn--sm af-btn--ghost" onClick={() => onChange('')}>
              Kosongkan
            </button>
          )}
        </div>
      </div>
      {value && <p className="af-path">{value}</p>}
      {error && <p className="af-error">{error}</p>}
    </div>
  )
}
