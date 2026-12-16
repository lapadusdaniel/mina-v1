import { useEffect, useRef, useState } from 'react'
import { Instagram, Mail, MessageCircle } from 'lucide-react'
import { tt } from '../i18n'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import './BrandPage.css'

const { auth: authService, media: mediaService, sites: sitesService } = getAppServices()

const LIGHT_LOGO_PATH = (uid) => `branding/${uid}/logo-light.png`

function cleanWebsite(value = '') {
  return String(value || '').trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

// "How clients see you": the photographer's name, logo and contacts, as they
// appear in every gallery, with a live preview of the cover and of the end of
// a gallery.
export default function BrandPage({
  user,
  profileData,
  setProfileData,
  profileLoading,
  profileSaving,
  onSave,
  logoPreview,
  logoUploading,
  onLogoChange,
  logoInputRef,
  sampleGalleryName = '',
}) {
  const [lightLogoPreview, setLightLogoPreview] = useState(null)
  const [lightLogoUploading, setLightLogoUploading] = useState(false)
  const lightLogoInputRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const path = profileData?.logoLightUrl
    if (!path) {
      setLightLogoPreview(null)
      return undefined
    }
    mediaService.getBrandingAsset(path)
      .then((url) => { if (!cancelled) setLightLogoPreview(url) })
      .catch(() => { if (!cancelled) setLightLogoPreview(null) })
    return () => { cancelled = true }
  }, [profileData?.logoLightUrl])

  const setField = (key, value) => setProfileData((prev) => ({ ...prev, [key]: value }))

  const handleLightLogoChange = async (event) => {
    const file = event.target.files?.[0]
    if (!file || !user?.uid) return
    if (!file.type.startsWith('image/')) {
      alert(tt('dash.selecteaza_un_fisier_imagine_png'))
      return
    }
    setLightLogoUploading(true)
    try {
      const path = LIGHT_LOGO_PATH(user.uid)
      const idToken = await authService.getCurrentIdToken()
      await mediaService.uploadFileToPath(file, path, undefined, idToken)
      setLightLogoPreview(await mediaService.getBrandingAsset(path))
      setField('logoLightUrl', path)
      await sitesService.saveProfile(user.uid, { logoLightUrl: path, updatedAt: new Date() }, { merge: true })
    } catch (error) {
      console.error(error)
      alert(tt('dash.eroare_la_incarcarea_logo_ului'))
    } finally {
      setLightLogoUploading(false)
      if (lightLogoInputRef.current) lightLogoInputRef.current.value = ''
    }
  }

  const removeLightLogo = async () => {
    setField('logoLightUrl', '')
    setLightLogoPreview(null)
    if (user?.uid) {
      await sitesService.saveProfile(user.uid, { logoLightUrl: '', updatedAt: new Date() }, { merge: true }).catch(() => {})
    }
  }

  const name = String(profileData?.numeBrand || '').trim()
  const website = cleanWebsite(profileData?.website)
  const showContacts = profileData?.showContactsInGalleries !== false
  const hasContacts = Boolean(profileData?.whatsapp || profileData?.instagram || profileData?.email)
  const coverLogo = lightLogoPreview || logoPreview
  const galleryName = sampleGalleryName || tt('brand.sample_gallery')

  if (profileLoading) {
    return <div className="bp-root"><p className="bp-loading">{tt('dash.se_incarca')}</p></div>
  }

  return (
    <div className="bp-root">
      <header className="bp-head">
        <h2>{tt('brand.title')}</h2>
        <p>{tt('brand.intro')}</p>
      </header>

      <div className="bp-layout">
        <form className="bp-form" onSubmit={onSave}>
          <section className="bp-section">
            <h3>{tt('brand.identity')}</h3>

            <label className="bp-field">
              <span className="bp-label">{tt('brand.name')}</span>
              <input
                type="text"
                value={profileData?.numeBrand || ''}
                onChange={(e) => setField('numeBrand', e.target.value)}
                placeholder={tt('brand.name_placeholder')}
              />
              <span className="bp-hint">{tt('brand.name_hint')}</span>
            </label>

            <div className="bp-field">
              <span className="bp-label">{tt('dash.logo')}</span>
              <div className="bp-logo-row">
                <span className="bp-logo-box">
                  {logoPreview ? <img src={logoPreview} alt="" /> : <span>{tt('dash.fara_logo')}</span>}
                </span>
                <input ref={logoInputRef} type="file" accept="image/*" onChange={onLogoChange} hidden />
                <button type="button" className="bp-btn" onClick={() => logoInputRef.current?.click()} disabled={logoUploading}>
                  {logoUploading ? tt('dash.se_incarca') : (logoPreview ? tt('brand.change_logo') : tt('dash.incarca_logo'))}
                </button>
              </div>
              <span className="bp-hint">{tt('brand.logo_hint')}</span>
            </div>

            <div className="bp-field">
              <span className="bp-label">{tt('brand.light_logo')}</span>
              <div className="bp-logo-row">
                <span className="bp-logo-box bp-logo-box--dark">
                  {lightLogoPreview ? <img src={lightLogoPreview} alt="" /> : <span>{tt('brand.optional')}</span>}
                </span>
                <input ref={lightLogoInputRef} type="file" accept="image/*" onChange={handleLightLogoChange} hidden />
                <button type="button" className="bp-btn" onClick={() => lightLogoInputRef.current?.click()} disabled={lightLogoUploading}>
                  {lightLogoUploading ? tt('dash.se_incarca') : (lightLogoPreview ? tt('brand.change_logo') : tt('dash.incarca_logo'))}
                </button>
                {lightLogoPreview && (
                  <button type="button" className="bp-link" onClick={removeLightLogo}>{tt('brand.remove')}</button>
                )}
              </div>
              <span className="bp-hint">{tt('brand.light_logo_hint')}</span>
            </div>

            <label className="bp-field">
              <span className="bp-label">Website</span>
              <input
                type="text"
                value={profileData?.website || ''}
                onChange={(e) => setField('website', e.target.value)}
                placeholder="numele-tau.ro"
              />
            </label>
          </section>

          <section className="bp-section">
            <h3>{tt('brand.contacts')}</h3>
            <label className="bp-toggle">
              <input
                type="checkbox"
                checked={showContacts}
                onChange={(e) => setField('showContactsInGalleries', e.target.checked)}
              />
              <span>{tt('brand.show_contacts')}</span>
            </label>
            <span className="bp-hint">{tt('brand.show_contacts_hint')}</span>

            <label className="bp-field">
              <span className="bp-label">WhatsApp</span>
              <input
                type="tel"
                value={profileData?.whatsapp || ''}
                onChange={(e) => setField('whatsapp', e.target.value)}
                placeholder="07xx xxx xxx"
              />
            </label>
            <label className="bp-field">
              <span className="bp-label">Instagram</span>
              <input
                type="text"
                value={profileData?.instagram || ''}
                onChange={(e) => setField('instagram', e.target.value)}
                placeholder={tt('dash.username_sau_link_complet')}
              />
            </label>
            <label className="bp-field">
              <span className="bp-label">Email</span>
              <input
                type="email"
                value={profileData?.email || ''}
                onChange={(e) => setField('email', e.target.value)}
                placeholder="contact@numele-tau.ro"
              />
            </label>
          </section>

          <div className="bp-actions">
            <button type="submit" className="bp-btn bp-btn--dark" disabled={profileSaving}>
              {profileSaving ? tt('dash.se_salveaza') : tt('brand.save')}
            </button>
          </div>
        </form>

        <aside className="bp-preview" aria-label={tt('brand.preview')}>
          <p className="bp-preview-label">{tt('brand.preview_cover')}</p>
          <div className="bp-cover">
            <div className="bp-cover-brand">
              {coverLogo ? <img src={coverLogo} alt="" /> : <span>{name || tt('brand.name_placeholder')}</span>}
            </div>
            <div className="bp-cover-center">
              <h4>{galleryName}</h4>
              <span className="bp-cover-btn">{tt('cg.deschide_galeria')}</span>
            </div>
          </div>

          <p className="bp-preview-label">{tt('brand.preview_bar')}</p>
          <div className="bp-bar">
            <span className="bp-bar-studio">{name || tt('brand.name_placeholder')}</span>
            <span className="bp-bar-title">{galleryName}</span>
          </div>

          <p className="bp-preview-label">{tt('brand.preview_end')}</p>
          <div className="bp-end">
            <span className="bp-end-thanks">{tt('cg.thanks')}</span>
            {name && <span className="bp-end-name">{name}</span>}
            {logoPreview && <img className="bp-end-logo" src={logoPreview} alt="" />}
            {website && <span className="bp-end-site">{website}</span>}
            {showContacts && hasContacts && (
              <span className="bp-end-contacts">
                {profileData?.whatsapp && <span><MessageCircle size={15} strokeWidth={1.5} /></span>}
                {profileData?.instagram && <span><Instagram size={15} strokeWidth={1.5} /></span>}
                {profileData?.email && <span><Mail size={15} strokeWidth={1.5} /></span>}
              </span>
            )}
            <span className="bp-end-mina">{tt('cg.galerie_creata_cu_mina')}</span>
          </div>
        </aside>
      </div>
    </div>
  )
}
