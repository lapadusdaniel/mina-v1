import { useState, useEffect } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Users, Images, CreditCard, MessageSquare,
  Settings, LogOut, X, Search, TrendingUp,
  CheckCircle, Ban, Trash2, Edit3, Eye
} from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import {
  FOUNDER_STRIPE_PRICES,
  REGULAR_STRIPE_PRICES,
  resolvePlanFromConfiguredPriceId,
} from '../modules/billing/pricing.config'
import { getGalleryPublicPath } from '../utils/publicLinks'
import {
  FALLBACK_RATES, B2_FREE_GB, B2_USD_PER_TB, CLOUDFLARE_USD_PER_MONTH,
  activeSubscriptions, countManualPlans, countPlans, monthlyCosts, monthlyIncome, photosByOwner, planKey,
  effectivePlan,
  staleStorageCheckDays,
} from '../modules/admin/admin-stats'
import AdminDeleteUserModal from './AdminDeleteUserModal'
import AdminPromoteModal from './AdminPromoteModal'
import AdminHistory from './AdminHistory'
import './AdminPanel.css'

const appServices = getAppServices()
const adminService = appServices.admin
const authService = appServices.auth

// ── Constante ─────────────────────────────────
function hasAdminAccess(user) {
  if (!user) return false
  return user.role === 'admin' || user.isAdmin === true
}

const PLAN_PRICES = {
  ...Object.fromEntries(
    [...Object.values(FOUNDER_STRIPE_PRICES), ...Object.values(REGULAR_STRIPE_PRICES)]
      .filter(Boolean)
      .map((priceId) => [
        priceId,
        resolvePlanFromConfiguredPriceId(priceId) === 'Esential'
          ? 'Esențial'
          : resolvePlanFromConfiguredPriceId(priceId),
      ])
  ),
  // legacy fallbacks
  [import.meta.env.VITE_STRIPE_PRICE_STARTER || '']: 'Esențial',
  [import.meta.env.VITE_STRIPE_PRICE_PRO     || '']: 'Pro',
  [import.meta.env.VITE_STRIPE_PRICE_STUDIO  || '']: 'Studio',
}

const STRIPE_PRICE_ESENTIAL_MONTHLY = import.meta.env.VITE_STRIPE_PRICE_ESENTIAL_MONTHLY || ''
const STRIPE_PRICE_ESENTIAL_YEARLY  = import.meta.env.VITE_STRIPE_PRICE_ESENTIAL_YEARLY  || ''
const STRIPE_PRICE_PLUS_MONTHLY     = import.meta.env.VITE_STRIPE_PRICE_PLUS_MONTHLY     || ''
const STRIPE_PRICE_PLUS_YEARLY      = import.meta.env.VITE_STRIPE_PRICE_PLUS_YEARLY      || ''
const STRIPE_PRICE_PRO_MONTHLY      = import.meta.env.VITE_STRIPE_PRICE_PRO_MONTHLY      || ''
const STRIPE_PRICE_PRO_YEARLY       = import.meta.env.VITE_STRIPE_PRICE_PRO_YEARLY       || ''
const STRIPE_PRICE_STUDIO_MONTHLY   = import.meta.env.VITE_STRIPE_PRICE_STUDIO_MONTHLY   || ''
const STRIPE_PRICE_STUDIO_YEARLY    = import.meta.env.VITE_STRIPE_PRICE_STUDIO_YEARLY    || ''
const STRIPE_PRICE_ESENTIAL_REGULAR_MONTHLY = import.meta.env.VITE_STRIPE_PRICE_ESENTIAL_REGULAR_MONTHLY || ''
const STRIPE_PRICE_ESENTIAL_REGULAR_YEARLY  = import.meta.env.VITE_STRIPE_PRICE_ESENTIAL_REGULAR_YEARLY || ''
const STRIPE_PRICE_PLUS_REGULAR_MONTHLY     = import.meta.env.VITE_STRIPE_PRICE_PLUS_REGULAR_MONTHLY || ''
const STRIPE_PRICE_PLUS_REGULAR_YEARLY      = import.meta.env.VITE_STRIPE_PRICE_PLUS_REGULAR_YEARLY || ''
const STRIPE_PRICE_PRO_REGULAR_MONTHLY      = import.meta.env.VITE_STRIPE_PRICE_PRO_REGULAR_MONTHLY || ''
const STRIPE_PRICE_PRO_REGULAR_YEARLY       = import.meta.env.VITE_STRIPE_PRICE_PRO_REGULAR_YEARLY || ''
const STRIPE_PRICE_STUDIO_REGULAR_MONTHLY   = import.meta.env.VITE_STRIPE_PRICE_STUDIO_REGULAR_MONTHLY || ''
const STRIPE_PRICE_STUDIO_REGULAR_YEARLY    = import.meta.env.VITE_STRIPE_PRICE_STUDIO_REGULAR_YEARLY || ''

const ADMIN_ACTIVE_SECTION_STORAGE_KEY = 'adminActiveSection'
const ADMIN_ALLOWED_SECTIONS = ['overview', 'users', 'galerii', 'abonamente', 'financiar', 'mesaje', 'setari']

// ── Helpers ───────────────────────────────────
const formatDate = (val) => {
  if (!val) return '—'
  const d = val?.toDate?.() || (typeof val === 'string' ? new Date(val) : val)
  if (!(d instanceof Date) || isNaN(d)) return '—'
  return d.toLocaleDateString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' })
}

// Internal plan names → names sold today. Plus only exists on old subscriptions.
function displayPlanName(plan) {
  const raw = String(plan || '').trim().toLowerCase()
  if (['studio', 'unlimited', 'nelimitat'].includes(raw)) return 'Studio'
  if (['esential', 'esențial', 'starter', 'start'].includes(raw)) return 'Start'
  if (raw === 'plus') return 'Plus (vechi)'
  if (raw === 'pro') return 'Pro'
  return 'Free'
}

function expiryTone(val) {
  const d = val?.toDate?.() || (val ? new Date(val) : null)
  if (!(d instanceof Date) || isNaN(d)) return '#857f77'
  const days = (d.getTime() - Date.now()) / 86400000
  if (days < 0) return '#c0392b'
  if (days <= 7) return '#a8895a'
  return '#857f77'
}

function PlanBadge({ plan }) {
  const normalizedPlan = (plan === 'Unlimited' || plan === 'Studio') ? 'Studio'
    : (plan === 'Starter' || plan === 'Esențial' || plan === 'Esential') ? 'Esențial'
    : plan || 'Free'
  const cls = normalizedPlan === 'Studio'
    ? 'ap-badge-plan--studio'
    : normalizedPlan === 'Pro'
      ? 'ap-badge-plan--pro'
      : normalizedPlan === 'Plus'
        ? 'ap-badge-plan--plus'
        : normalizedPlan === 'Esențial'
          ? 'ap-badge-plan--starter'
          : 'ap-badge-plan--free'
  return <span className={`ap-badge-plan ${cls}`}>{displayPlanName(normalizedPlan)}</span>
}

function StatusBadge({ status }) {
  const map = { active: 'ap-badge-status--active', inactive: 'ap-badge-status--inactive', suspended: 'ap-badge-status--suspended' }
  const label = { active: 'Activ', inactive: 'Inactiv', suspended: 'Suspendat' }
  return <span className={`ap-badge-status ${map[status] || 'ap-badge-status--inactive'}`}>{label[status] || 'Inactiv'}</span>
}

// ── Modal schimbare plan ──────────────────────
function ChangePlanModal({ user, onClose, onSave }) {
  const paidPlan = user.paidPlan || 'Free'
  const manualPlan = user.planOverride || null
  const [plan, setPlan] = useState(planKey(manualPlan) !== 'free' ? manualPlan : 'Esențial')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // A lower manual plan would change nothing: the highest one applies.
  const noEffect = planKey(effectivePlan(plan, paidPlan)) !== planKey(plan)

  const save = async (nextPlan) => {
    setSaving(true)
    setError('')
    try {
      await onSave(user.uid, nextPlan)
      onClose()
    } catch (err) {
      setError(err?.message || 'Nu am putut schimba planul. Încearcă din nou.')
      setSaving(false)
    }
  }

  return (
    <div className="ap-modal-overlay" onClick={onClose}>
      <div className="ap-modal" onClick={e => e.stopPropagation()}>
        <div className="ap-modal-header">
          <h3 className="ap-modal-title">Schimbă planul</h3>
          <button className="ap-modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="ap-modal-body">
          <div style={{ fontSize: '13.5px', color: '#6f6a63', lineHeight: 1.7 }}>
            <div>Utilizator: <strong style={{ color: '#2b2a28', fontWeight: 500 }}>{user.email}</strong></div>
            <div>Din abonament: <strong style={{ color: '#2b2a28', fontWeight: 500 }}>{displayPlanName(paidPlan)}</strong></div>
            <div>Dat manual: <strong style={{ color: '#2b2a28', fontWeight: 500 }}>{manualPlan ? displayPlanName(manualPlan) : 'niciunul'}</strong></div>
          </div>
          <div className="ap-modal-field">
            <label htmlFor="ap-manual-plan">Plan dat manual</label>
            <select id="ap-manual-plan" className="ap-modal-select" value={plan} onChange={e => setPlan(e.target.value)}>
              <option value="Esențial">Start (100 GB)</option>
              <option value="Plus">Plus, plan vechi (500 GB)</option>
              <option value="Pro">Pro (500 GB)</option>
              <option value="Studio">Studio (1,5 TB)</option>
            </select>
          </div>
          <div style={{ padding: '12px 14px', background: '#f7f5f1', borderRadius: '10px', fontSize: '12.5px', color: '#6f6a63' }}>
            {noEffect
              ? `Nu schimbă nimic: abonamentul plătit e mai mare (${displayPlanName(paidPlan)}).`
              : 'Se aplică cel mai mare dintre planul manual și cel plătit. Abonamentul Stripe nu se modifică.'}
          </div>
          {error && <div role="alert" style={{ color: '#c0392b', fontSize: '13.5px' }}>{error}</div>}
        </div>
        <div className="ap-modal-footer" style={{ flexWrap: 'wrap' }}>
          {manualPlan && (
            <button className="ap-btn ap-btn--danger" onClick={() => save(null)} disabled={saving}>Scoate planul manual</button>
          )}
          <button className="ap-btn ap-btn--ghost" onClick={onClose} disabled={saving}>Anulează</button>
          <button className="ap-btn ap-btn--primary" onClick={() => save(plan)} disabled={saving || noEffect}>
            {saving ? 'Se salvează...' : 'Salvează'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Modal detalii utilizator ──────────────────
function UserDetailModal({ user, onClose }) {
  return (
    <div className="ap-modal-overlay" onClick={onClose}>
      <div className="ap-modal" style={{ maxWidth: '560px' }} onClick={e => e.stopPropagation()}>
        <div className="ap-modal-header">
          <h3 className="ap-modal-title">Detalii utilizator</h3>
          <button className="ap-modal-close" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="ap-modal-body">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingBottom: 16, borderBottom: '1px solid rgba(0,0,0,0.06)' }}>
            <div className="ap-user-avatar" style={{ width: 48, height: 48, fontSize: 18 }}>
              {(user.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div>
              <div style={{ fontWeight: 500, fontSize: '15px', color: '#2b2a28', marginBottom: 3 }}>{user.brandName || user.name || '—'}</div>
              <div style={{ fontSize: '13px', fontWeight: 300, color: '#857f77' }}>{user.email}</div>
            </div>
            <div style={{ marginLeft: 'auto' }}><PlanBadge plan={user.plan} /></div>
          </div>

          {[
            ['UID', user.uid],
            ['Nume', user.name || '—'],
            ['Brand', user.brandName || '—'],
            ['Rol', user.isAdmin ? 'admin' : (user.role || 'user')],
            ['Înregistrat', formatDate(user.createdAt)],
            ['Galerii', user.galeriiCount ?? '—'],
            ['Status', user.status || 'active'],
            ['Plan manual', user.planOverride ? displayPlanName(user.planOverride) : 'Nu'],
          ].map(([label, val]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13.5px', paddingBottom: 10, borderBottom: '1px solid rgba(0,0,0,0.04)' }}>
              <span style={{ fontWeight: 300, color: '#857f77' }}>{label}</span>
              <span style={{ fontWeight: 400, color: '#2b2a28' }}>{String(val)}</span>
            </div>
          ))}
        </div>
        <div className="ap-modal-footer">
          <button className="ap-btn ap-btn--ghost" onClick={onClose}>Închide</button>
        </div>
      </div>
    </div>
  )
}

// ── Secțiunea Overview ────────────────────────
function OverviewSection({ stats, users = [] }) {
  const totalStorageBytes = users.reduce((sum, u) => sum + Number(u.storageUsedBytes || 0), 0)
  const totalStorageGb = totalStorageBytes / (1024 ** 3)
  const averageStorageGb = users.length > 0 ? totalStorageGb / users.length : 0
  const formatStorageGb = (value) => value >= 100 ? value.toFixed(0) : value.toFixed(1)

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Overview</h1>
        <p className="ap-page-sub">Situația platformei în timp real</p>
      </div>

      {stats.staleCheckDays !== null && (
        <div className="ap-card" role="alert" style={{ marginBottom: 16, padding: 16, borderColor: 'rgba(192,57,43,0.25)', color: '#c0392b', fontSize: '13.5px', lineHeight: 1.55 }}>
          Verificarea de noapte a stocării nu a mai rulat de {stats.staleCheckDays} zile. Cifrele despre poze și spațiu pot fi vechi,
          iar coșul nu se mai golește singur.
        </div>
      )}

      <div className="ap-stats-grid">
        <div className="ap-stat-card">
          <div className="ap-stat-label"><Users size={13} /> Utilizatori totali</div>
          <div className={`ap-stat-value ${stats.loading ? '' : 'ap-stat-value--gold'}`}>
            {stats.loading ? '...' : stats.totalUsers}
          </div>
          <div className="ap-stat-trend">înregistrați pe platformă</div>
        </div>

        <div className="ap-stat-card">
          <div className="ap-stat-label"><Images size={13} /> Galerii active</div>
          <div className="ap-stat-value">{stats.loading ? '...' : stats.totalGalerii}</div>
          <div className="ap-stat-trend">din {stats.totalGaleriiAll} totale</div>
        </div>

        <div className="ap-stat-card">
          <div className="ap-stat-label"><CreditCard size={13} /> Abonamente plătite</div>
          <div className={`ap-stat-value ${stats.loading ? '' : 'ap-stat-value--green'}`}>
            {stats.loading ? '...' : stats.paidUsers}
          </div>
          <div className="ap-stat-trend">
            <div className="ap-plan-pills">
              <span className="ap-plan-pill ap-plan-pill--starter">Start: {stats.esentialUsers}</span>
              <span className="ap-plan-pill ap-plan-pill--plus">Pro: {stats.proUsers}</span>
              <span className="ap-plan-pill ap-plan-pill--studio">Studio: {stats.studioUsers}</span>
              {stats.plusUsers > 0 && (
                <span className="ap-plan-pill ap-plan-pill--plus">Plus (vechi): {stats.plusUsers}</span>
              )}
              {stats.manualPlans > 0 && (
                <span className="ap-plan-pill ap-plan-pill--free">Date manual, fără plată: {stats.manualPlans}</span>
              )}
            </div>
          </div>
        </div>

        <div className="ap-stat-card">
          <div className="ap-stat-label"><MessageSquare size={13} /> Mesaje noi</div>
          <div className={`ap-stat-value ${stats.newMessages > 0 ? 'ap-stat-value--red' : ''}`}>
            {stats.loading ? '...' : stats.newMessages}
          </div>
          <div className="ap-stat-trend">necitite, din formularul de contact</div>
        </div>

        <div className="ap-stat-card">
          <div className="ap-stat-label"><TrendingUp size={13} /> Stocare totală</div>
          <div className="ap-stat-value">
            {stats.loading ? '...' : `${formatStorageGb(totalStorageGb)} GB`}
          </div>
          <div className="ap-stat-trend">stocare utilizată de toți userii</div>
        </div>

        <div className="ap-stat-card">
          <div className="ap-stat-label"><TrendingUp size={13} /> Stocare medie / user</div>
          <div className="ap-stat-value">
            {stats.loading ? '...' : `${formatStorageGb(averageStorageGb)} GB`}
          </div>
          <div className="ap-stat-trend">media per cont activ</div>
        </div>
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Distribuție planuri</span>
        </div>
        <div style={{ padding: '20px 24px', display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          {[
            { label: 'Free', count: stats.planCounts.free, color: '#ddd7cd' },
            { label: 'Start', count: stats.planCounts.start, color: '#c2a67a' },
            ...(stats.planCounts.plus ? [{ label: 'Plus (vechi)', count: stats.planCounts.plus, color: '#ddd7cd' }] : []),
            { label: 'Pro', count: stats.planCounts.pro, color: '#b5976a' },
            { label: 'Studio', count: stats.planCounts.nelimitat, color: '#a8895a' },
          ].map((row) => ({ ...row, pct: stats.totalUsers ? Math.round((row.count / stats.totalUsers) * 100) : 0 })).map(({ label, count, color, pct }) => (
            <div key={label} style={{ flex: 1, minWidth: 140 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span style={{ fontSize: '13px', fontWeight: 400, color: '#2b2a28' }}>{label}</span>
                <span style={{ fontSize: '13px', fontWeight: 500, color: '#2b2a28' }}>{count} <span style={{ color: '#a8a299', fontWeight: 300 }}>({pct}%)</span></span>
              </div>
              <div style={{ height: 4, background: '#f4f1ec', borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 2, transition: 'width 0.6s' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Secțiunea Utilizatori ─────────────────────
function UsersSection({ users, loading, onChangePlan, onToggleSuspend, onToggleAdmin, onDelete, currentAdminUid, photosByUid = {}, subscriptions = [], adminActions = [] }) {
  const [search, setSearch] = useState('')
  const [filterPlan, setFilterPlan] = useState('all')
  const [selectedUser, setSelectedUser] = useState(null)
  const [changePlanUser, setChangePlanUser] = useState(null)
  const [deleteUser, setDeleteUser] = useState(null)
  const [promoteUser, setPromoteUser] = useState(null)
  const PLAN_STORAGE_LIMITS_GB = {
    free: 15,
    esential: 100,
    'esențial': 100,
    plus: 500,
    pro: 500,
    studio: 1500,
    unlimited: 1500,
    // legacy
    starter: 100,
  }

  const getPlanStorageLimitGb = (plan) => PLAN_STORAGE_LIMITS_GB[String(plan || 'free').toLowerCase()] || 30
  const bytesToGb = (bytes) => {
    const value = Number(bytes || 0)
    if (!Number.isFinite(value) || value <= 0) return 0
    return value / (1024 ** 3)
  }
  const formatGb = (gb) => gb.toFixed(gb >= 100 ? 0 : 1)

  const filtered = users.filter(u => {
    const matchSearch = !search ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      u.brandName?.toLowerCase().includes(search.toLowerCase()) ||
      u.name?.toLowerCase().includes(search.toLowerCase())
    const matchPlan = filterPlan === 'all' || planKey(u.plan) === filterPlan
    return matchSearch && matchPlan
  })

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Utilizatori</h1>
        <p className="ap-page-sub">{users.length} fotografi înregistrați</p>
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Toți fotografii</span>
          <div className="ap-card-actions">
            <div className="ap-search">
              <Search size={13} color="#a8a299" />
              <input placeholder="Caută email, brand sau nume..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="ap-filter-select" value={filterPlan} onChange={e => setFilterPlan(e.target.value)}>
              <option value="all">Toate planurile</option>
              <option value="free">Free</option>
              <option value="start">Start</option>
              <option value="pro">Pro</option>
              <option value="nelimitat">Studio</option>
              <option value="plus">Plus (vechi)</option>
            </select>
          </div>
        </div>

        <div className="ap-table-wrap">
          {loading ? (
            <div className="ap-table-loading">Se încarcă...</div>
          ) : filtered.length === 0 ? (
            <div className="ap-table-empty">Niciun utilizator găsit.</div>
          ) : (
            <table className="ap-table">
              <thead>
                <tr>
                  <th>Utilizator</th>
                  <th>Rol</th>
                  <th>Plan</th>
                  <th>Galerii</th>
                  <th>Poze</th>
                  <th>Status</th>
                  <th>Înregistrat</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(u => (
                  <tr key={u.uid}>
                    <td>
                      <div className="ap-user-info">
                        <div className="ap-user-avatar">{(u.email || 'U').charAt(0).toUpperCase()}</div>
                        <div>
                          <div className="ap-user-name">{u.brandName || u.name || '—'}</div>
                          <div className="ap-user-email">{u.email}</div>
                          {(() => {
                            const usedGb = bytesToGb(u.storageUsedBytes)
                            const limitGb = getPlanStorageLimitGb(u.plan)
                            const usagePct = limitGb > 0 ? Math.min(100, Math.round((usedGb / limitGb) * 100)) : 0
                            return (
                              <div style={{ marginTop: 6 }}>
                                <div style={{ fontSize: '11.5px', color: '#6f6a63', fontWeight: 400, marginBottom: 4 }}>
                                  {`${formatGb(usedGb)} GB / ${limitGb} GB (${usagePct}%)`}
                                </div>
                                <div style={{ height: 4, width: 180, maxWidth: '100%', background: '#ececf0', borderRadius: 999, overflow: 'hidden' }}>
                                  <div
                                    style={{
                                      height: '100%',
                                      width: `${usagePct}%`,
                                      background: usagePct >= 90 ? '#d32f2f' : usagePct >= 75 ? '#f57c00' : '#2e7d32',
                                      transition: 'width 0.3s ease',
                                    }}
                                  />
                                </div>
                              </div>
                            )
                          })()}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`ap-badge-status ${u.isAdmin ? 'ap-badge-status--active' : 'ap-badge-status--inactive'}`}>
                        {u.isAdmin ? 'Admin' : 'User'}
                      </span>
                    </td>
                    <td><PlanBadge plan={u.plan} /></td>
                    <td style={{ fontSize: '13.5px', color: '#4a4641' }}>{u.galeriiCount ?? '—'}</td>
                    <td style={{ fontSize: '13.5px', color: '#4a4641' }}>{photosByUid[u.uid] ?? 0}</td>
                    <td><StatusBadge status={u.status || 'active'} /></td>
                    <td style={{ fontSize: '12.5px', color: '#857f77', fontWeight: 300 }}>{formatDate(u.createdAt)}</td>
                    <td>
                      <div className="ap-row-actions">
                        <button className="ap-row-btn" title="Detalii" onClick={() => setSelectedUser(u)}>
                          <Eye size={14} />
                        </button>
                        <button className="ap-row-btn ap-row-btn--gold" title="Schimbă planul" onClick={() => setChangePlanUser(u)}>
                          <Edit3 size={14} />
                        </button>
                        <button
                          className="ap-row-btn ap-row-btn--danger"
                          title={u.status === 'suspended' ? 'Reactivează' : 'Suspendă'}
                          onClick={() => onToggleSuspend(u)}
                          disabled={u.isAdmin}
                        >
                          {u.status === 'suspended' ? <CheckCircle size={14} /> : <Ban size={14} />}
                        </button>
                        <button
                          className="ap-row-btn ap-row-btn--gold"
                          title={u.isAdmin ? 'Revocă drepturi admin' : 'Promovează admin'}
                          onClick={() => (u.isAdmin ? onToggleAdmin(u, false) : setPromoteUser(u))}
                          disabled={u.uid === currentAdminUid && u.isAdmin}
                        >
                          <Settings size={14} />
                        </button>
                        <button className="ap-row-btn ap-row-btn--danger" title="Șterge cont" onClick={() => setDeleteUser(u)} disabled={u.isAdmin}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <AdminHistory actions={adminActions} />

      {promoteUser && <AdminPromoteModal user={promoteUser} onClose={() => setPromoteUser(null)} onPromote={onToggleAdmin} />}
      {selectedUser && <UserDetailModal user={selectedUser} onClose={() => setSelectedUser(null)} />}
      {changePlanUser && (
        <ChangePlanModal
          user={changePlanUser}
          onClose={() => setChangePlanUser(null)}
          onSave={onChangePlan}
        />
      )}
      {deleteUser && (
        <AdminDeleteUserModal
          user={deleteUser}
          photos={photosByUid[deleteUser.uid] ?? 0}
          hasSubscription={activeSubscriptions(subscriptions).some((sub) => sub.uid === deleteUser.uid)}
          onClose={() => setDeleteUser(null)}
          onDelete={onDelete}
        />
      )}
    </div>
  )
}

// ── Secțiunea Galerii ─────────────────────────
function GaleriiSection({ galerii, loading, users = [], storageReport = null }) {
  const usersByUid = Object.fromEntries(users.map((u) => [u.uid, u]))
  const storageByGallery = storageReport?.galleryStorage || null
  const checkedAt = formatDate(storageReport?.generatedAt)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('active')

  const filtered = galerii.filter(g => {
    const matchSearch = !search || g.nume?.toLowerCase().includes(search.toLowerCase()) || g.slug?.toLowerCase().includes(search.toLowerCase())
    const matchStatus = filterStatus === 'all' || g.status === filterStatus || (!g.status && filterStatus === 'active')
    return matchSearch && matchStatus
  })

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Galerii</h1>
        <p className="ap-page-sub">
          {galerii.length} galerii pe platformă
          {storageByGallery ? ` · poze în stocare verificate la ${checkedAt}` : ' · pozele din stocare apar după prima verificare de noapte'}
        </p>
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Toate galeriile</span>
          <div className="ap-card-actions">
            <div className="ap-search">
              <Search size={13} color="#a8a299" />
              <input placeholder="Caută galerie..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="ap-filter-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="all">Toate</option>
              <option value="active">Active</option>
              <option value="archived">Arhivate</option>
              <option value="trash">Coș de gunoi</option>
            </select>
          </div>
        </div>

        <div className="ap-table-wrap">
          {loading ? (
            <div className="ap-table-loading">Se încarcă...</div>
          ) : filtered.length === 0 ? (
            <div className="ap-table-empty">Nicio galerie găsită.</div>
          ) : (
            <table className="ap-table">
              <thead>
                <tr>
                  <th>Galerie</th>
                  <th>Fotograf</th>
                  <th>Poze</th>
                  <th>În stocare</th>
                  <th>Status</th>
                  <th>Creată</th>
                  <th>Expiră</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(g => (
                  <tr key={g.id}>
                    <td>
                      <div style={{ fontWeight: 500, fontSize: '13.5px', color: '#2b2a28', marginBottom: 2 }}>{g.nume || '—'}</div>
                      {g.slug && <div style={{ fontSize: '11.5px', fontWeight: 300, color: '#a8a299' }}>{g.slug}</div>}
                    </td>
                    <td style={{ fontSize: '12.5px', color: '#4a4641', fontWeight: 400 }}>
                      {usersByUid[g.userId]?.brandName || usersByUid[g.userId]?.name || '—'}
                      <div style={{ fontSize: '11.5px', color: '#a8a299', fontWeight: 300 }}>{usersByUid[g.userId]?.email || `${String(g.userId || '').slice(0, 8)}…`}</div>
                    </td>
                    <td style={{ fontSize: '13.5px', color: '#4a4641' }}>{g.poze ?? '—'}</td>
                    <td style={{ fontSize: '12.5px' }}>
                      {(() => {
                        const real = storageByGallery?.[g.id]
                        if (!real) return <span style={{ color: '#a8a299' }}>—</span>
                        const missing = Number(g.poze || 0) > 0 && real.photos === 0
                        return (
                          <span style={{ color: missing ? '#c0392b' : '#4a4641', fontWeight: missing ? 500 : 400 }}>
                            {missing ? 'Fișierele lipsesc' : `${real.photos} poze · ${(real.bytes / (1024 ** 3)).toFixed(2)} GB`}
                          </span>
                        )
                      })()}
                    </td>
                    <td>
                      <span className={`ap-badge-status ${g.status === 'trash' ? 'ap-badge-status--suspended' : g.status === 'archived' ? 'ap-badge-status--inactive' : 'ap-badge-status--active'}`}>
                        {g.status === 'trash' ? 'Coș' : g.status === 'archived' ? 'Arhivată' : 'Activă'}
                      </span>
                    </td>
                    <td style={{ fontSize: '12.5px', color: '#857f77', fontWeight: 300 }}>{formatDate(g.createdAt)}</td>
                    <td style={{ fontSize: '12.5px', color: expiryTone(g.dataExpirareTs || g.dataExpirare), fontWeight: 300 }}>{formatDate(g.dataExpirareTs || g.dataExpirare)}</td>
                    <td>
                      <div className="ap-row-actions">
                        {g.id && (
                          <a href={getGalleryPublicPath(g)} target="_blank" rel="noreferrer" className="ap-row-btn" title="Deschide">
                            <Eye size={14} />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Secțiunea Abonamente ──────────────────────
function AbonamenteSection({ subscriptions, loading, users = [] }) {
  const usersByUid = Object.fromEntries(users.map((u) => [u.uid, u]))
  const [filterStatus, setFilterStatus] = useState('all')

  const filtered = subscriptions.filter(s =>
    filterStatus === 'all' || s.status === filterStatus
  )

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Abonamente</h1>
        <p className="ap-page-sub">Plăți prin Stripe. Planurile date manual apar la Utilizatori.</p>
      </div>

      <div className="ap-stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {[
          { label: 'Active', value: subscriptions.filter(s => s.status === 'active').length, cls: 'ap-stat-value--green' },
          { label: 'În perioadă de probă', value: subscriptions.filter(s => s.status === 'trialing').length, cls: 'ap-stat-value--gold' },
          { label: 'Anulate', value: subscriptions.filter(s => s.status === 'canceled').length, cls: 'ap-stat-value--red' },
        ].map(({ label, value, cls }) => (
          <div key={label} className="ap-stat-card">
            <div className="ap-stat-label">{label}</div>
            <div className={`ap-stat-value ${cls}`}>{loading ? '...' : value}</div>
          </div>
        ))}
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Toate abonamentele</span>
          <div className="ap-card-actions">
            <select className="ap-filter-select" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="all">Toate</option>
              <option value="active">Active</option>
              <option value="trialing">În probă</option>
              <option value="canceled">Anulate</option>
              <option value="past_due">Plată restantă</option>
            </select>
          </div>
        </div>

        <div className="ap-table-wrap">
          {loading ? (
            <div className="ap-table-loading">Se încarcă...</div>
          ) : filtered.length === 0 ? (
            <div className="ap-table-empty">Niciun abonament găsit.</div>
          ) : (
            <table className="ap-table">
              <thead>
                <tr>
                  <th>Utilizator</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Creat</th>
                  <th>Expiră</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s, i) => (
                  <tr key={i}>
                    <td style={{ fontSize: '12.5px', fontWeight: 300, color: '#4a4641' }}>{usersByUid[s.uid]?.email || `${String(s.uid || '').slice(0, 12)}…`}</td>
                    <td><PlanBadge plan={s.plan} /></td>
                    <td>
                      <span className={`ap-badge-status ${s.status === 'active' || s.status === 'trialing' ? 'ap-badge-status--active' : s.status === 'canceled' ? 'ap-badge-status--suspended' : 'ap-badge-status--inactive'}`}>
                        {({ active: 'activ', trialing: 'în probă', canceled: 'anulat', past_due: 'plată restantă', incomplete: 'incomplet', unpaid: 'neplătit' })[s.status] || s.status}
                      </span>
                    </td>
                    <td style={{ fontSize: '12.5px', color: '#857f77', fontWeight: 300 }}>{formatDate(s.created)}</td>
                    <td style={{ fontSize: '12.5px', color: '#857f77', fontWeight: 300 }}>{formatDate(s.current_period_end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Secțiunea Financiar ──────────────────────
function FinanciarSection({ users, subscriptions, exchangeRates, loadingUsers, loadingSubscriptions }) {
  const rates = exchangeRates || FALLBACK_RATES
  const active = countPlans(activeSubscriptions(subscriptions))
  const income = monthlyIncome(subscriptions, rates)

  const readUserStorageBytes = (userRecord = {}) => {
    const hasOwn = Object.prototype.hasOwnProperty
    const candidates = ['storageUsedBytes', 'storageBytes', 'storageUsed']

    for (const key of candidates) {
      if (!hasOwn.call(userRecord, key)) continue
      const value = Number(userRecord[key])
      if (Number.isFinite(value) && value >= 0) return value
    }

    return 0
  }

  const totalStorageBytes = users.reduce((acc, item) => acc + readUserStorageBytes(item), 0)
  const costs = monthlyCosts(totalStorageBytes, rates)
  const resultLei = income.total - costs.totalLei

  const fmtInt = (value) =>
    new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(value)

  const fmtDecimal = (value, digits = 2) =>
    new Intl.NumberFormat('ro-RO', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)

  const isLoading = loadingUsers || loadingSubscriptions

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Financiar</h1>
        <p className="ap-page-sub">Venitul lunar din abonamente și costurile lunare estimate</p>
      </div>

      <div className="ap-stats-grid" style={{ gridTemplateColumns: `repeat(${active.plus > 0 ? 5 : 4}, 1fr)` }}>
        <div className="ap-stat-card">
          <div className="ap-stat-label">Venit lunar Start</div>
          <div className="ap-stat-value">{isLoading ? '...' : `${fmtInt(income.start)} lei`}</div>
          <div className="ap-stat-trend">{active.start} abonamente active</div>
        </div>
        <div className="ap-stat-card">
          <div className="ap-stat-label">Venit lunar Pro</div>
          <div className="ap-stat-value">{isLoading ? '...' : `${fmtInt(income.pro)} lei`}</div>
          <div className="ap-stat-trend">{active.pro} abonamente active</div>
        </div>
        <div className="ap-stat-card">
          <div className="ap-stat-label">Venit lunar Studio</div>
          <div className="ap-stat-value">{isLoading ? '...' : `${fmtInt(income.nelimitat)} lei`}</div>
          <div className="ap-stat-trend">{active.nelimitat} abonamente active</div>
        </div>
        {active.plus > 0 && (
          <div className="ap-stat-card">
            <div className="ap-stat-label">Venit lunar Plus (vechi)</div>
            <div className="ap-stat-value">{isLoading ? '...' : `${fmtInt(income.plus)} lei`}</div>
            <div className="ap-stat-trend">{active.plus} abonamente active</div>
          </div>
        )}
        <div className="ap-stat-card">
          <div className="ap-stat-label">Venit lunar total</div>
          <div className="ap-stat-value ap-stat-value--green">{isLoading ? '...' : `${fmtInt(income.total)} lei`}</div>
          <div className="ap-stat-trend">Venit recurent lunar estimat</div>
        </div>
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Costuri infrastructură</span>
        </div>
        <div style={{ padding: '20px 24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          {[
            {
              title: 'Stocare ocupată',
              value: `${fmtDecimal(costs.storageGb, 1)} GB`,
              note: `${fmtDecimal(costs.billableGb, 1)} GB peste cei ${B2_FREE_GB} GB gratuiți`,
            },
            {
              title: 'Backblaze B2',
              value: `${fmtDecimal(costs.storageUsd)} USD`,
              note: `${fmtDecimal(B2_USD_PER_TB)} USD pe TB, pe lună`,
            },
            {
              title: 'Cloudflare',
              value: `${fmtDecimal(CLOUDFLARE_USD_PER_MONTH)} USD`,
              note: 'Workers Paid, pentru ZIP-ul făcut de server',
            },
            {
              title: 'Total costuri',
              value: `${fmtDecimal(costs.totalLei)} lei`,
              note: rates.date
                ? `curs BNR din ${formatDate(rates.date)}: 1 USD = ${fmtDecimal(rates.usd)} lei`
                : `curs aproximativ: 1 USD = ${fmtDecimal(rates.usd)} lei`,
            },
          ].map(({ title, value, note }) => (
            <div style={{ padding: 14, borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)', background: '#fff' }} key={title}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#7d776f', marginBottom: 7 }}>{title}</div>
              <div style={{ fontSize: '1.45rem', color: '#2b2a28', fontFamily: 'Cormorant Garamond, Georgia, serif' }}>{isLoading ? '...' : value}</div>
              <div style={{ fontSize: '12px', color: '#7d776f', marginTop: 6 }}>{isLoading ? '' : note}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Ce rămâne pe lună</span>
        </div>
        <div style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontSize: '12.5px', color: '#857f77' }}>Venit lunar minus costurile de mai sus</div>
            <div style={{ fontSize: '11.5px', color: '#a8a299', marginTop: 6 }}>
              {isLoading ? '' : `${fmtDecimal(income.total)} lei - ${fmtDecimal(costs.totalLei)} lei · fără comisioane Stripe, taxe, reclame și alte costuri`}
            </div>
          </div>
          <div className={`ap-stat-value ${resultLei >= 0 ? 'ap-stat-value--green' : 'ap-stat-value--red'}`} style={{ marginBottom: 0 }}>
            {isLoading ? '...' : `${fmtDecimal(resultLei)} lei`}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Secțiunea Mesaje ──────────────────────────
function MesajeSection({ messages, loading, onMarkRead }) {
  const [selected, setSelected] = useState(null)

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Mesaje</h1>
        <p className="ap-page-sub">Trimise prin formularul de contact</p>
      </div>

      <div className="ap-card">
        <div className="ap-card-header">
          <span className="ap-card-title">Inbox ({messages.filter(m => !m.read).length} necitite)</span>
        </div>

        {loading ? (
          <div className="ap-table-loading">Se încarcă...</div>
        ) : messages.length === 0 ? (
          <div className="ap-table-empty">Niciun mesaj încă.</div>
        ) : (
          <div>
            {messages.map(m => (
              <div
                key={m.id}
                className={`ap-message-row ${!m.read ? 'ap-message-row--unread' : ''}`}
                onClick={() => { setSelected(m); if (!m.read) onMarkRead(m.id) }}
              >
                <div>
                  <div className="ap-message-name">{m.name || 'Anonim'}</div>
                  <div className="ap-message-preview">{m.message || m.email}</div>
                </div>
                <div style={{ fontSize: '12px', color: '#a8a299', fontWeight: 300 }}>{m.email}</div>
                <div style={{ fontSize: '12px', color: '#a8a299', fontWeight: 300 }}>{formatDate(m.createdAt)}</div>
                <div>
                  {!m.read && <span className="ap-badge-status ap-badge-status--active">Nou</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="ap-modal-overlay" onClick={() => setSelected(null)}>
          <div className="ap-modal" onClick={e => e.stopPropagation()}>
            <div className="ap-modal-header">
              <h3 className="ap-modal-title">Mesaj de la {selected.name || 'Anonim'}</h3>
              <button className="ap-modal-close" onClick={() => setSelected(null)}><X size={18} /></button>
            </div>
            <div className="ap-modal-body">
              {[['Email', selected.email], ['Telefon', selected.phone], ['Data', formatDate(selected.createdAt)]].map(([l, v]) =>
                v ? <div key={l} style={{ fontSize: '13px', fontWeight: 300, color: '#857f77' }}><strong style={{ color: '#2b2a28', fontWeight: 500 }}>{l}:</strong> {v}</div> : null
              )}
              <div style={{ padding: '14px 16px', background: '#f7f5f1', borderRadius: '12px', fontSize: '14px', fontWeight: 300, color: '#2b2a28', lineHeight: 1.65, marginTop: 4 }}>
                {selected.message || '—'}
              </div>
            </div>
            <div className="ap-modal-footer">
              <a href={`mailto:${selected.email}`} className="ap-btn ap-btn--primary">Răspunde pe email</a>
              <button className="ap-btn ap-btn--ghost" onClick={() => setSelected(null)}>Închide</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Secțiunea Setări platformă ────────────────
function SetariSection() {
  const [settings, setSettings] = useState({ maintenanceMode: false, globalMessage: '', globalMessageEn: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    adminService.getPlatformSettings()
      .then((data) => {
        if (data) setSettings(prev => ({ ...prev, ...data }))
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      await adminService.savePlatformSettings(settings)
      alert('Setările au fost salvate.')
    } catch (err) {
      console.error(err)
      alert('Eroare la salvare.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="ap-spinner">Se încarcă...</div>

  return (
    <div>
      <div className="ap-page-header">
        <h1 className="ap-page-title">Setări platformă</h1>
        <p className="ap-page-sub">Configurări globale Mina</p>
      </div>

      <div className="ap-card" style={{ maxWidth: 560 }}>
        <div className="ap-card-header">
          <span className="ap-card-title">Configurare globală</span>
        </div>
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 18px', background: settings.maintenanceMode ? 'rgba(192,57,43,0.05)' : '#fbfaf7', borderRadius: '12px', border: `1px solid ${settings.maintenanceMode ? 'rgba(192,57,43,0.2)' : 'rgba(0,0,0,0.06)'}` }}>
            <div>
              <div style={{ fontWeight: 500, fontSize: '14px', color: '#2b2a28' }}>Anunț de mentenanță</div>
              <div style={{ fontSize: '12.5px', fontWeight: 300, color: '#857f77', marginTop: 2 }}>Le spune tuturor fotografilor, în dashboard, că se lucrează la Mina. Nu blochează nimic.</div>
            </div>
            <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, flexShrink: 0 }}>
              <input type="checkbox" checked={settings.maintenanceMode} onChange={e => setSettings(p => ({ ...p, maintenanceMode: e.target.checked }))} style={{ opacity: 0, width: 0, height: 0 }} />
              <span style={{ position: 'absolute', cursor: 'pointer', inset: 0, background: settings.maintenanceMode ? '#c0392b' : '#ece8e1', borderRadius: 12, transition: '0.2s' }}>
                <span style={{ position: 'absolute', left: settings.maintenanceMode ? 22 : 2, top: 2, width: 20, height: 20, background: '#fff', borderRadius: '50%', transition: '0.2s', boxShadow: '0 1px 4px rgba(0,0,0,0.2)' }} />
              </span>
            </label>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 500, color: 'rgba(0,0,0,0.45)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 7 }}>
              Mesaj pentru toți fotografii (apare în dashboard)
            </label>
            <textarea
              value={settings.globalMessage || ''}
              onChange={e => setSettings(p => ({ ...p, globalMessage: e.target.value }))}
              placeholder="Ex: Am lansat o funcție nouă! Încearcă-o din Galerii."
              rows={3}
              className="ap-modal-input"
              style={{ resize: 'vertical' }}
            />
            <div style={{ fontSize: '11.5px', fontWeight: 300, color: '#a8a299', marginTop: 6 }}>Lasă gol pentru a nu afișa niciun mesaj.</div>
          </div>

          <div>
            <label htmlFor="ap-message-en" style={{ display: 'block', fontSize: '11px', fontWeight: 500, color: 'rgba(0,0,0,0.6)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 7 }}>
              Același mesaj în engleză (opțional)
            </label>
            <textarea
              id="ap-message-en"
              value={settings.globalMessageEn || ''}
              onChange={e => setSettings(p => ({ ...p, globalMessageEn: e.target.value }))}
              rows={3}
              className="ap-modal-input"
              style={{ resize: 'vertical' }}
            />
            <div style={{ fontSize: '11.5px', color: '#7d776f', marginTop: 6 }}>Fără text aici, fotografii care folosesc Mina în engleză văd mesajul în română.</div>
          </div>

          <button className="ap-btn ap-btn--primary" onClick={handleSave} disabled={saving} style={{ alignSelf: 'flex-start' }}>
            {saving ? 'Se salvează...' : 'Salvează setările'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main AdminPanel ───────────────────────────
export default function AdminPanel({ user }) {
  const navigate = useNavigate()
  const [activeSection, setActiveSection] = useState('overview')

  const [users, setUsers] = useState([])
  const [galerii, setGalerii] = useState([])
  const [storageReport, setStorageReport] = useState(null)
  const [subscriptions, setSubscriptions] = useState([])
  const [messages, setMessages] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [loadingGalerii, setLoadingGalerii] = useState(true)
  const [loadingSubscriptions, setLoadingSubscriptions] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(true)
  const [usersLoadError, setUsersLoadError] = useState('')
  const [exchangeRates, setExchangeRates] = useState(null)
  const [adminActions, setAdminActions] = useState([])
  const canAccessAdmin = hasAdminAccess(user)

  useEffect(() => {
    if (!canAccessAdmin) return
    try {
      const savedSection = sessionStorage.getItem(ADMIN_ACTIVE_SECTION_STORAGE_KEY)
      if (savedSection && ADMIN_ALLOWED_SECTIONS.includes(savedSection)) {
        setActiveSection(savedSection)
      }
    } catch (_) {
      // no-op
    }
  }, [canAccessAdmin])

  useEffect(() => {
    if (!canAccessAdmin) return
    try {
      if (ADMIN_ALLOWED_SECTIONS.includes(activeSection)) {
        sessionStorage.setItem(ADMIN_ACTIVE_SECTION_STORAGE_KEY, activeSection)
      }
    } catch (_) {
      // no-op
    }
  }, [activeSection, canAccessAdmin])

  // ── Load utilizatori din colecția 'users' (creată la Register) ──
  useEffect(() => {
    if (!canAccessAdmin) return
    const load = async () => {
      let snapshot = null
      try {
        // Ensure current user profile doc exists before admin queries.
        await authService.getCurrentUser().catch(() => null)

        snapshot = await adminService.getAdminSnapshot({
          stripePriceEsentialMonthly: STRIPE_PRICE_ESENTIAL_MONTHLY,
          stripePriceEsentialYearly:  STRIPE_PRICE_ESENTIAL_YEARLY,
          stripePricePlusMonthly:     STRIPE_PRICE_PLUS_MONTHLY,
          stripePricePlusYearly:      STRIPE_PRICE_PLUS_YEARLY,
          stripePriceProMonthly:      STRIPE_PRICE_PRO_MONTHLY,
          stripePriceProYearly:       STRIPE_PRICE_PRO_YEARLY,
          stripePriceStudioMonthly:   STRIPE_PRICE_STUDIO_MONTHLY,
          stripePriceStudioYearly:    STRIPE_PRICE_STUDIO_YEARLY,
          stripePriceEsentialRegularMonthly: STRIPE_PRICE_ESENTIAL_REGULAR_MONTHLY,
          stripePriceEsentialRegularYearly:  STRIPE_PRICE_ESENTIAL_REGULAR_YEARLY,
          stripePricePlusRegularMonthly:     STRIPE_PRICE_PLUS_REGULAR_MONTHLY,
          stripePricePlusRegularYearly:      STRIPE_PRICE_PLUS_REGULAR_YEARLY,
          stripePriceProRegularMonthly:      STRIPE_PRICE_PRO_REGULAR_MONTHLY,
          stripePriceProRegularYearly:       STRIPE_PRICE_PRO_REGULAR_YEARLY,
          stripePriceStudioRegularMonthly:   STRIPE_PRICE_STUDIO_REGULAR_MONTHLY,
          stripePriceStudioRegularYearly:    STRIPE_PRICE_STUDIO_REGULAR_YEARLY,
        })
      } catch (listErr) {
        setUsersLoadError('Nu pot citi lista completă de utilizatori (permisiuni Firestore).')
      }

      try {
        let usersBase = Array.isArray(snapshot?.users) ? snapshot.users : []
        if (!Array.isArray(usersBase) || usersBase.length === 0) {
          usersBase = [{
            uid: user.uid,
            email: user.email || user.uid,
            name: user.name || '',
            brandName: user.brandName || '',
            createdAt: new Date().toISOString(),
            status: 'active',
            role: user.role || 'user',
            isAdmin: user.isAdmin === true || user.role === 'admin',
          }]
        }

        const usersData = usersBase.map((userData) => {
          const uid = userData.uid
          const planOverride = snapshot?.planOverrideByUid?.[uid] || null
          const inferredPlanRaw = snapshot?.activePlanByUid?.[uid] || 'Free'
          const inferredPlan = inferredPlanRaw === 'Unlimited' ? 'Studio' : inferredPlanRaw
          const plan = effectivePlan(planOverride, inferredPlan)
          return {
            uid,
            email: userData.email || uid,
            name: userData.name || '',
            brandName: userData.brandName || '',
            createdAt: userData.createdAt || null,
            status: userData.status || 'active',
            storageUsedBytes: Number(userData.storageUsedBytes ?? userData.storageBytes ?? userData.storageUsed ?? 0),
            role: userData.role || 'user',
            isAdmin: userData.isAdmin === true
              || userData.role === 'admin',
            plan,
            paidPlan: inferredPlan,
            planOverride,
            galeriiCount: Number(snapshot?.galleryCountByUid?.[uid] || 0),
          }
        })

        const subscriptionsRaw = Array.isArray(snapshot?.subscriptions) ? snapshot.subscriptions : []
        const allSubs = subscriptionsRaw.map((d) => {
          const price = d.items?.data?.[0]?.price || d.price || {}
          const priceId = price?.id
          return {
            uid: d.uid,
            status: d.status,
            // Catalog plans (inline prices) carry the plan in metadata.
            plan: d.plan === 'Unlimited' ? 'Studio' : (PLAN_PRICES[priceId] || d.metadata?.plan || d.plan || 'Free'),
            priceId,
            unitAmount: Number(price?.unit_amount ?? price?.unitAmount ?? price?.unit_amount_decimal),
            interval: String(price?.recurring?.interval || ''),
            currency: String(price?.currency || d.currency || ''),
            created: d.created,
            current_period_end: d.current_period_end,
          }
        })

        setUsers(usersData)
        setExchangeRates(snapshot?.exchangeRates || null)
        setAdminActions(snapshot?.adminActions || [])
        setSubscriptions(allSubs)
      } catch (err) {
        console.error('Error loading users:', err)
        setUsersLoadError('Eroare la încărcarea utilizatorilor.')
      } finally {
        setLoadingUsers(false)
        setLoadingSubscriptions(false)
      }
    }
    load()
  }, [canAccessAdmin, user?.brandName, user?.email, user?.isAdmin, user?.name, user?.role, user?.uid])

  // ── Load storage report (real photos/bytes per gallery) ──
  useEffect(() => {
    if (!canAccessAdmin) return
    adminService.getStorageReport().then(setStorageReport).catch(() => setStorageReport(null))
  }, [canAccessAdmin])

  // ── Load galerii ──
  useEffect(() => {
    if (!canAccessAdmin) return undefined
    const unsubscribe = adminService.watchGalleries(
      (data) => {
        setGalerii(data)
        setLoadingGalerii(false)
      },
      () => setLoadingGalerii(false)
    )
    return () => unsubscribe()
  }, [canAccessAdmin])

  // ── Load mesaje ──
  useEffect(() => {
    if (!canAccessAdmin) return undefined
    const unsubscribe = adminService.watchContactMessages(
      (data) => {
        setMessages(data)
        setLoadingMessages(false)
      },
      () => setLoadingMessages(false)
    )
    return () => unsubscribe()
  }, [canAccessAdmin])

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (!canAccessAdmin) {
    return (
      <div className="ap-denied">
        <p style={{ fontSize: '2rem' }}>🔒</p>
        <p className="ap-denied-title">Acces restricționat</p>
        <p className="ap-denied-sub">Această pagină este accesibilă doar administratorilor.</p>
        <p className="ap-denied-sub" style={{ marginTop: 6 }}>
          Cont curent: <strong>{user.email || 'fără email'}</strong>
        </p>
        <button className="ap-btn ap-btn--primary" style={{ marginTop: 16 }} onClick={() => navigate('/dashboard')}>
          Înapoi la dashboard
        </button>
      </div>
    )
  }

  // ── Statistici ──
  const paid = countPlans(activeSubscriptions(subscriptions))
  const { start: esentialUsers, plus: plusUsers, pro: proUsers, nelimitat: studioUsers } = paid
  const paidUsers = esentialUsers + plusUsers + proUsers + studioUsers
  const newMessages = messages.filter(m => !m.read).length

  const stats = {
    loading: loadingUsers || loadingGalerii,
    totalUsers: users.length,
    totalGalerii: galerii.filter(g => !g.status || g.status === 'active').length,
    totalGaleriiAll: galerii.length,
    paidUsers, esentialUsers, plusUsers, proUsers, studioUsers,
    planCounts: countPlans(users),
    staleCheckDays: staleStorageCheckDays(storageReport?.generatedAt),
    manualPlans: countManualPlans(users, subscriptions),
    newMessages,
  }

  // ── Acțiuni ──
  const addToHistory = (action) => { if (action) setAdminActions(prev => [action, ...prev]) }

  // Errors are shown by the plan window. newPlan null removes the manual plan.
  const handleChangePlan = async (uid, newPlan) => {
    addToHistory(await adminService.setPlanOverride(uid, newPlan))
    setUsers(prev => prev.map(u => u.uid === uid ? { ...u, plan: effectivePlan(newPlan, u.paidPlan), planOverride: newPlan } : u))
  }

  const handleToggleSuspend = async (targetUser) => {
    const newStatus = targetUser.status === 'suspended' ? 'active' : 'suspended'
    const msg = newStatus === 'suspended' ? `Suspenzi contul ${targetUser.email}?\n\nNu se mai poate conecta, încărca sau șterge fotografii. Galeriile trimise clienților rămân online, iar abonamentul nu se oprește.` : `Reactivezi contul ${targetUser.email}?`
    if (!window.confirm(msg)) return
    try {
      addToHistory(await adminService.setUserStatus(targetUser.uid, newStatus))
      setUsers(prev => prev.map(u => u.uid === targetUser.uid ? { ...u, status: newStatus } : u))
    } catch (err) {
      console.error(err)
      alert(err?.message || 'Nu am putut schimba starea contului. Încearcă din nou.')
    }
  }

  // Promoting is confirmed (and its errors shown) by AdminPromoteModal.
  const handleToggleAdmin = async (targetUser, willBeAdmin, confirmEmail = '') => {
    if (!willBeAdmin && !window.confirm(`Revoci rolul admin pentru ${targetUser.email}?`)) return
    try {
      addToHistory(await adminService.setUserAdmin(targetUser.uid, willBeAdmin, confirmEmail))
      setUsers(prev => prev.map(u => u.uid === targetUser.uid
        ? { ...u, isAdmin: willBeAdmin, role: willBeAdmin ? 'admin' : 'user' }
        : u))
    } catch (err) {
      console.error(err)
      if (willBeAdmin) throw err
      alert(err?.message || 'Eroare la schimbarea rolului admin.')
    }
  }

  // Errors are shown by the confirmation window.
  const handleDeleteUser = async (targetUser, confirmEmail) => {
    const action = await adminService.deleteUser(targetUser.uid, confirmEmail)
    setAdminActions(prev => [action, ...prev.map(a => a.targetUid === targetUser.uid ? { ...a, targetEmail: '' } : a)].filter(Boolean))
    setUsers(prev => prev.filter(u => u.uid !== targetUser.uid))
    setSubscriptions(prev => prev.filter(sub => sub.uid !== targetUser.uid))
  }

  const handleMarkRead = async (id) => {
    try {
      await adminService.markContactMessageRead(id)
      setMessages(prev => prev.map(m => m.id === id ? { ...m, read: true } : m))
    } catch (err) {
      console.error(err)
    }
  }

  const navItems = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'users', label: 'Utilizatori', icon: Users, badge: users.length },
    { key: 'galerii', label: 'Galerii', icon: Images, badge: galerii.length },
    { key: 'abonamente', label: 'Abonamente', icon: CreditCard },
    { key: 'financiar', label: 'Financiar', icon: TrendingUp },
    { key: 'mesaje', label: 'Mesaje', icon: MessageSquare, badge: newMessages || null },
    { key: 'setari', label: 'Setări', icon: Settings },
  ]

  return (
    <div className="ap-root">
      <header className="ap-topbar">
        <div className="ap-topbar-left">
          <a href="/dashboard" className="ap-logo"><span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#2b2a28',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span></a>
          <span className="ap-badge">Admin</span>
        </div>
        <div className="ap-topbar-right">
          <span className="ap-topbar-user">{user.email}</span>
          <a href="/dashboard" className="ap-topbar-exit">
            <LogOut size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
            Dashboard
          </a>
        </div>
      </header>

      <div className="ap-layout">
        <nav className="ap-sidebar">
          <span className="ap-sidebar-label">Navigare</span>
          <div className="ap-sidebar-section">
            {navItems.map(({ key, label, icon: Icon, badge }) => (
              <button
                key={key}
                className={`ap-nav-btn ${activeSection === key ? 'active' : ''}`}
                onClick={() => setActiveSection(key)}
              >
                <Icon size={15} />
                {label}
                {badge ? <span className="ap-nav-indicator">{badge}</span> : null}
              </button>
            ))}
          </div>
        </nav>

        <main className="ap-main">
          {activeSection === 'overview' && <OverviewSection stats={stats} users={users} />}
          {activeSection === 'users' && (
            <>
              {usersLoadError && (
                <div className="ap-card" style={{ marginBottom: 16, borderColor: 'rgba(192,57,43,0.25)' }}>
                  <div style={{ padding: 14, color: '#c0392b', fontSize: '13px' }}>{usersLoadError}</div>
                </div>
              )}
              <UsersSection
                photosByUid={photosByOwner(galerii, storageReport?.galleryStorage)}
                subscriptions={subscriptions}
                users={users}
                loading={loadingUsers}
                onChangePlan={handleChangePlan}
                onToggleSuspend={handleToggleSuspend}
                onToggleAdmin={handleToggleAdmin}
                onDelete={handleDeleteUser}
                adminActions={adminActions}
                currentAdminUid={user?.uid}
              />
            </>
          )}
          {activeSection === 'galerii' && <GaleriiSection galerii={galerii} loading={loadingGalerii} users={users} storageReport={storageReport} />}
          {activeSection === 'abonamente' && <AbonamenteSection subscriptions={subscriptions} loading={loadingSubscriptions} users={users} />}
          {activeSection === 'financiar' && (
            <FinanciarSection
              users={users}
              subscriptions={subscriptions}
              exchangeRates={exchangeRates}
              loadingUsers={loadingUsers}
              loadingSubscriptions={loadingSubscriptions}
            />
          )}
          {activeSection === 'mesaje' && <MesajeSection messages={messages} loading={loadingMessages} onMarkRead={handleMarkRead} />}
          {activeSection === 'setari' && <SetariSection />}
        </main>
      </div>
    </div>
  )
}
