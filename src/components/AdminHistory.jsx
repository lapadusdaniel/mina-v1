import { describeAdminAction } from '../modules/admin/admin-stats'

const formatWhen = (value) => {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '—'
}

// Admin → Utilizatori: the last plan, role, status and delete actions.
export default function AdminHistory({ actions = [] }) {
  return (
    <div className="ap-card" style={{ marginTop: 20 }}>
      <div className="ap-card-header">
        <span className="ap-card-title">Istoric modificări</span>
      </div>
      {actions.length === 0 ? (
        <div className="ap-table-empty">Nicio modificare notată încă.</div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: '8px 24px 16px' }}>
          {actions.map((entry, index) => (
            <li key={`${entry.createdAt}-${entry.targetUid}-${index}`} style={{ padding: '10px 0', borderBottom: '1px solid #f4f1ec', fontSize: '13.5px', color: '#2b2a28', overflowWrap: 'anywhere' }}>
              <div>{describeAdminAction(entry)}</div>
              <div style={{ fontSize: '12px', color: '#857f77', marginTop: 2 }}>{formatWhen(entry.createdAt)} · {entry.adminEmail || 'admin'}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
