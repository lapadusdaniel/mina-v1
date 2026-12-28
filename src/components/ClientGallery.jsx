import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { tt, getLocale, useLocale, setGalleryLanguage } from '../i18n'
import { Link, useParams, useNavigate } from 'react-router-dom';
import Lightbox, { useLightboxState } from 'yet-another-react-lightbox';
import 'yet-another-react-lightbox/styles.css';
import { Zoom, Thumbnails } from 'yet-another-react-lightbox/plugins';
import 'yet-another-react-lightbox/plugins/thumbnails.css';
import { getAppServices } from '../core/bootstrap/appBootstrap';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../firebase';
import Masonry from 'react-masonry-css';
import { CheckCircle2, ChevronDown, ChevronUp, Download, Heart, Instagram, Loader2, LockKeyhole, Mail, MessageCircle, Send, Share2 } from 'lucide-react';
import { trackEvent } from '../services/analytics';
import GalleryCoverImage from './GalleryCoverImage';
import { useEnterOnScroll } from '../hooks/useEnterOnScroll';
import { useInRange } from '../hooks/useInRange';
import { sortGalleryPhotos } from '../modules/galleries/photo-sort';
import { photosFromMetadata, resolveCoverKey } from '../modules/galleries/gallery-photo-list';
import { galleryExpiryInfo } from '../modules/galleries/gallery-expiry';
import './ClientGalleryFineArt.css';
import PhotoSaveSheet from './PhotoSaveSheet';
import { usePhotoSave } from '../hooks/usePhotoSave';
import { gallerySubtitle } from '../modules/galleries/gallery-subtitle';
import { usePhotoLongPress } from '../hooks/usePhotoLongPress';
import {
  buildPhotoLink,
  clientFileName,
  findPhotoIndexByFileName,
  readPhotoLinkParam,
  removePhotoLinkParam,
} from '../modules/galleries/photo-save';
import {
  buildVisibleFolderSections,
  orderPhotosByFolders,
  visibleCountForFolder,
} from '../modules/galleries/client-folder-flow';
import { centerTabHorizontally } from '../modules/galleries/horizontal-tab-scroll';
import {
  getLightboxWindowKeys,
  partitionLightboxUrls,
} from '../modules/galleries/lightbox-memory-window';
import {
  getNextLightboxControlsVisibility,
  shouldCloseLightboxOnBackdrop,
} from '../modules/galleries/lightbox-interaction';
import {
  createDownloadQueue,
  downloadQueueSnapshot,
  formatDownloadBytes,
  processDownloadQueue,
  ZIP_PARALLEL_DOWNLOADS,
} from '../modules/galleries/download-queue';
import {
  createZipSession,
  ZIP_PART_LIMIT_DESKTOP,
  ZIP_PART_LIMIT_MOBILE,
} from '../modules/galleries/zip-download';
import { requestServerZip, startServerZip } from '../modules/galleries/server-zip';
import {
  createSelectionSaver,
  dropMissingPhotos,
  missingClientDetail,
  selectionErrorKind,
  togglePhotoInLists,
} from '../modules/galleries/selection-sync';
import { buildSelectionLink, readSelectionLink } from '../modules/galleries/selection-link';
import { useBackToClose } from '../hooks/useBackToClose';
import GalleryUnavailable from './GalleryUnavailable';

const VALID_THEMES = ['minimal'];
const BATCH_SIZE = 24;
const INITIAL_VISIBLE = 24;
const SELECTION_NAME_STORAGE_KEY = 'mina_nume_client';
const LEGACY_SELECTION_NAME_STORAGE_KEY = 'fotolio_nume_client';
const GALLERY_UNLOCK_STORAGE_KEY_PREFIX = 'mina_gallery_unlock_';
const LIGHTBOX_PRELOAD_OFFSETS_DESKTOP = [0, -1, 1];
const LIGHTBOX_PRELOAD_OFFSETS_MOBILE = [0, -1, 1];
const MAX_URL_CACHE_ENTRIES = 400;
const DEFAULT_FOLDER_ID = 'default';
const DEFAULT_FOLDER_NAME = 'Galeria mea';
const DEFAULT_SELECTION_LIST_ID = 'default';
const DEFAULT_SELECTION_LIST_NAME = 'Favorite';
const EMPTY_DOWNLOAD_MANAGER = {
  visible: false,
  collapsed: false,
  status: 'idle',
  totalCount: 0,
  totalBytes: 0,
  completedCount: 0,
  completedBytes: 0,
  currentName: '',
  failures: [],
};

const urlCache = new Map();
const { galleries: galleriesService, media: mediaService, sites: sitesService } = getAppServices();
const getPhotoBlobForSave = (photoKey, type, options) => mediaService.getPhotoBlob(photoKey, type, options);

function isBlobUrl(value) {
  return typeof value === 'string' && value.startsWith('blob:');
}

function getCachedUrl(key) {
  return urlCache.get(key) || null;
}

function cacheUrl(key, value) {
  if (!key || !value) return;
  if (!urlCache.has(key)) {
    urlCache.set(key, value);
  } else {
    const existing = urlCache.get(key);
    if (existing === value) return;
    urlCache.set(key, value);
  }

  if (urlCache.size <= MAX_URL_CACHE_ENTRIES) return;

  const oldestKey = urlCache.keys().next().value;
  if (!oldestKey || oldestKey === key) return;
  // Keep eviction cheap and avoid revoking URLs that can still be used by mounted images.
  urlCache.delete(oldestKey);
}

function clearAllCachedUrls() {
  for (const value of urlCache.values()) {
    if (isBlobUrl(value)) {
      try {
        URL.revokeObjectURL(value);
      } catch (_) {}
    }
  }
  urlCache.clear();
}

function readStoredSelectionName() {
  const current = localStorage.getItem(SELECTION_NAME_STORAGE_KEY);
  if (current) return current;
  return localStorage.getItem(LEGACY_SELECTION_NAME_STORAGE_KEY) || '';
}

function persistSelectionName(name) {
  localStorage.setItem(SELECTION_NAME_STORAGE_KEY, name);
  // Keep writing legacy key too so old clients stay compatible.
  localStorage.setItem(LEGACY_SELECTION_NAME_STORAGE_KEY, name);
}

function clearStoredSelectionName() {
  localStorage.removeItem(SELECTION_NAME_STORAGE_KEY);
  localStorage.removeItem(LEGACY_SELECTION_NAME_STORAGE_KEY);
}

function getGalleryUnlockStorageKey(galleryId) {
  return `${GALLERY_UNLOCK_STORAGE_KEY_PREFIX}${galleryId || ''}`;
}

function sanitizeSelectionKeys(keys = []) {
  if (!Array.isArray(keys)) return [];
  return Array.from(new Set(keys.filter((key) => typeof key === 'string' && key.trim())));
}

function sanitizeSelectionListName(name = '') {
  const normalized = String(name || '').trim().slice(0, 80);
  return normalized || DEFAULT_SELECTION_LIST_NAME;
}

function buildSelectionListId(name = '') {
  const slug = sanitizeSelectionListName(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const unique = Date.now().toString(36);
  return slug ? `list_${slug}_${unique}` : `list_${unique}`;
}

function aggregateSelectionKeys(lists = []) {
  return sanitizeSelectionKeys(
    lists.flatMap((list) => sanitizeSelectionKeys(list?.keys || []))
  );
}

function normalizeSelectionLists(lists = [], fallbackKeys = []) {
  const seenIds = new Set();
  const normalized = (Array.isArray(lists) ? lists : [])
    .map((list, index) => {
      const name = sanitizeSelectionListName(list?.name || '');
      let id = String(list?.id || '').trim().slice(0, 120);
      if (!id) {
        id = index === 0 ? DEFAULT_SELECTION_LIST_ID : buildSelectionListId(name);
      }
      while (seenIds.has(id)) {
        id = `${id}_${seenIds.size + 1}`;
      }
      seenIds.add(id);
      return {
        id,
        name,
        keys: sanitizeSelectionKeys(list?.keys || []),
      };
    });

  if (normalized.length > 0) return normalized;

  return [{
    id: DEFAULT_SELECTION_LIST_ID,
    name: DEFAULT_SELECTION_LIST_NAME,
    keys: sanitizeSelectionKeys(fallbackKeys),
  }];
}

// The first list is stored as "Favorite"; the client sees it in their language.
function selectionListLabel(list) {
  const name = list?.name || DEFAULT_SELECTION_LIST_NAME;
  return name === DEFAULT_SELECTION_LIST_NAME ? tt('cg.favorites') : name;
}

function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= breakpoint);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [breakpoint]);
  return isMobile;
}

async function downloadOriginalImage(pozaKey, filename, options = {}) {
  const blob = await mediaService.getPhotoBlob(pozaKey, 'original', { signal: options.signal });
  const safeName = filename || pozaKey.split('/').pop() || 'image';

  const blobUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeName.includes('.') ? safeName : `${safeName}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  }
  return blob.size;
}

function LazyGalleryImage({
  pozaKey,
  isFav,
  onFavoriteClick,
  onClick,
  accentColor,
  allowPhotoSelection = true,
  allowOriginalDownloads = true,
  watermarkEnabled = false,
  watermarkLabel = 'Mina',
  quality = 'thumb',
  favoritePicker = null,
  onDownloaded,
  onRequestDownload,
  keepLoaded = false,
}) {
  const [url, setUrl] = useState(() => getCachedUrl(`${quality}:${pozaKey}`) || null);
  // Photos are fetched only near the screen and let go once far away, so a
  // phone never holds hundreds of them at once (Safari on iPhone closes the page).
  const itemRef = useRef(null);
  const inRange = useInRange(itemRef, { rootMargin: '3200px 0px' });
  const [isDownloading, setIsDownloading] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [naturalRatio, setNaturalRatio] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef(null);

  // Reset when quality changes (e.g. user switches grid mode while component stays mounted).
  useEffect(() => {
    setUrl(getCachedUrl(`${quality}:${pozaKey}`) || null);
    setNaturalRatio(null);
    setIsLoaded(false);
    setRetryCount(0);
  }, [quality, pozaKey]);

  // Covers the case where the browser resolves the image synchronously from
  // cache before React attaches onLoad — in that case onLoad never fires.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setNaturalRatio(`${img.naturalWidth} / ${img.naturalHeight}`);
      setIsLoaded(true);
    }
  }, [url]);

  useEffect(() => {
    if (url || !inRange) return;
    let cancelled = false;

    const cachedUrl = getCachedUrl(`${quality}:${pozaKey}`);
    if (cachedUrl) {
      setUrl(cachedUrl);
      return () => { cancelled = true; };
    }

    const loadUrl = async () => {
      try {
        const loaded = await mediaService.getPhotoUrl(pozaKey, quality);
        if (cancelled) return;
        cacheUrl(`${quality}:${pozaKey}`, loaded);
        setUrl(loaded);
        setRetryCount(0);
      } catch (_) {
        // Keep placeholder when URL is unavailable.
      }
    };

    loadUrl();
    return () => { cancelled = true; };
  }, [inRange, pozaKey, quality, url]);

  // Far from the screen: free the photo (the space it takes stays the same).
  // Not while the large view is open, which may be showing this same copy.
  useEffect(() => {
    if (inRange || keepLoaded || !url) return;
    const cKey = `${quality}:${pozaKey}`;
    if (getCachedUrl(cKey) === url) urlCache.delete(cKey);
    if (isBlobUrl(url)) {
      try { URL.revokeObjectURL(url); } catch (_) {}
    }
    setIsLoaded(false);
    setUrl(null);
  }, [inRange, keepLoaded, pozaKey, quality, url]);

  const handleImgLoad = useCallback((e) => {
    const { naturalWidth: w, naturalHeight: h } = e.target;
    if (w && h) setNaturalRatio(`${w} / ${h}`);
    setIsLoaded(true);
  }, []);

  const handleThumbError = useCallback(() => {
    if (!url) return;
    if (retryCount >= 2) return;
    const cKey = `${quality}:${pozaKey}`;
    if (getCachedUrl(cKey) === url) {
      urlCache.delete(cKey);
    }
    setIsLoaded(false);
    setRetryCount((prev) => prev + 1);
    setUrl(null);
  }, [pozaKey, quality, retryCount, url]);

  const handleDownload = useCallback(async () => {
    if (onRequestDownload) {
      onRequestDownload(pozaKey);
      return;
    }
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadOriginalImage(pozaKey, clientFileName(pozaKey));
      onDownloaded?.(1, [pozaKey]);
    } catch (e) {
      console.error(e);
    } finally {
      setIsDownloading(false);
    }
  }, [pozaKey, isDownloading, onDownloaded, onRequestDownload]);

  const handleImageClick = useCallback(() => {
    onClick?.();
  }, [onClick]);

  // Far from the screen: just a plain box of the same size. The moving
  // placeholder and the blurred buttons each cost the phone a graphics layer,
  // and hundreds of them at once made the page close on iPhone.
  if (!inRange) {
    return (
      <div
        ref={itemRef}
        className="cg-item cg-item--far"
        style={{ aspectRatio: naturalRatio || '3 / 4' }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div ref={itemRef} className="cg-item" style={{ aspectRatio: naturalRatio || '3 / 4' }}>
      <div className={`cg-item-inner ${isLoaded ? 'cg-item-inner--loaded' : 'cg-item-inner--loading'}`}>
        {url && (
          <img
            ref={imgRef}
            src={url}
            alt=""
            className={`cg-item-img ${isLoaded ? 'cg-item-img--loaded' : ''}`}
            loading="lazy"
            onClick={handleImageClick}
            onLoad={handleImgLoad}
            onError={handleThumbError}
          />
        )}
        {!isLoaded && <div className="cg-item-placeholder" aria-hidden="true" />}
        {watermarkEnabled && (
          <div className="cg-watermark" aria-hidden="true">
            {watermarkLabel}
          </div>
        )}
        <div className={`cg-item-overlay ${isFav ? 'cg-item-overlay--selected' : ''} ${favoritePicker?.isOpen ? 'cg-item-overlay--open' : ''}`}>
          <div className="cg-item-actions">
            {allowPhotoSelection && (
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onFavoriteClick(pozaKey, 'grid'); }}
                className={`cg-action-btn cg-action-btn--favorite ${isFav ? 'cg-action-btn--active' : ''}`}
                aria-label={isFav ? tt('cg.elimina_din_selectie') : tt('cg.adauga_la_selectie')}
                style={{ color: isFav ? (accentColor || '#a8895a') : 'rgba(255,255,255,0.9)' }}
              >
                {/* Filled with the same gold as its outline (a dark brand colour vanished on the dark button). */}
                <Heart size={20} fill={isFav ? 'currentColor' : 'none'} strokeWidth={1.5} />
              </button>
            )}
            {allowOriginalDownloads && (
              <button
                type="button"
                className="cg-action-btn"
                aria-label="Download"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleDownload(); }}
                disabled={isDownloading}
              >
                {isDownloading ? <Loader2 size={20} strokeWidth={1.5} style={{ animation: 'cg-spin 0.8s linear infinite' }} /> : <Download size={20} strokeWidth={1.5} />}
              </button>
            )}
          </div>
          {favoritePicker?.isOpen && (
            <FavoriteListPicker
              photoKey={pozaKey}
              className="cg-fav-picker--inline"
              lists={favoritePicker.lists}
              activeListId={favoritePicker.activeListId}
              newListName={favoritePicker.newListName}
              creatingNewList={favoritePicker.creatingNewList}
              inputRef={favoritePicker.inputRef}
              onListClick={favoritePicker.onListClick}
              onCreateNewListClick={favoritePicker.onCreateNewListClick}
              onNewListNameChange={favoritePicker.onNewListNameChange}
              onNewListConfirm={favoritePicker.onNewListConfirm}
              onNewListBlur={favoritePicker.onNewListBlur}
              onNewListCancel={favoritePicker.onNewListCancel}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function FavoriteListPicker({
  photoKey,
  lists = [],
  activeListId = DEFAULT_SELECTION_LIST_ID,
  newListName = '',
  creatingNewList = false,
  inputRef = null,
  onListClick,
  onCreateNewListClick,
  onNewListNameChange,
  onNewListConfirm,
  onNewListBlur,
  onNewListCancel,
  className = '',
}) {
  return (
    <div
      className={`cg-fav-picker ${className}`.trim()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className="cg-fav-picker-list">
        {lists.map((list) => {
          const hasPhoto = Array.isArray(list?.keys) && list.keys.includes(photoKey);
          return (
            <button
              key={list.id}
              type="button"
              className={`cg-fav-picker-item ${hasPhoto ? 'is-active' : ''} ${activeListId === list.id ? 'is-current' : ''}`}
              onClick={() => onListClick?.(list.id)}
            >
              <span className="cg-fav-picker-item-name">{selectionListLabel(list)}</span>
              <span className="cg-fav-picker-item-meta">
                {hasPhoto ? tt('cg.selectata') : tt('cg.list_keys_length_0_poze', { v0: list.keys?.length || 0 })}
              </span>
            </button>
          );
        })}
      </div>
      {creatingNewList ? (
        <div className="cg-fav-picker-new">
          <input
            ref={inputRef}
            autoFocus
            type="text"
            value={newListName}
            placeholder={tt('cg.nume_lista')}
            className="cg-fav-picker-input"
            onChange={(event) => onNewListNameChange?.(event.target.value)}
            onBlur={() => onNewListBlur?.()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                onNewListConfirm?.();
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onNewListCancel?.();
              }
            }}
          />
        </div>
      ) : (
        <button type="button" className="cg-fav-picker-create" onClick={onCreateNewListClick}>
          {tt('cg.lista_noua')}
        </button>
      )}
    </div>
  );
}

// WhatsApp links need the country code: a Romanian "0722 123 456" becomes 40722123456.
function whatsappDigits(value = '') {
  const digits = String(value || '').replace(/\D/g, '');
  if (/^0\d{9}$/.test(digits)) return `4${digits}`;
  if (digits.startsWith('00')) return digits.slice(2);
  return digits;
}

const normalizeUrl = (url) => {
  if (!url || typeof url !== 'string') return '#';
  const trimmed = url.trim();
  if (!trimmed) return '#';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
};

/** Parse expiryDate (Firebase Timestamp or ISO string) and return Date or null */
function parseExpiryDate(val) {
  if (val == null) return null;
  if (typeof val?.toDate === 'function') return val.toDate();
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

/** Returns true if gallery has an expiryDate and current date is strictly past it */
function isGalleryExpired(galleryData) {
  const expiryDate = parseExpiryDate(galleryData?.expiryDate ?? galleryData?.dataExpirare);
  if (!expiryDate) return false;
  return new Date() > expiryDate;
}

function LightboxFavoriteButton({ galerie, pozeAfisate, onFavoriteClick, onInteract }) {
  const { currentIndex } = useLightboxState();
  const poza = pozeAfisate[currentIndex];
  const isFav = poza && galerie?.favorite?.includes(poza.key);
  // Gold, like the hearts in the grid (a dark brand colour vanished on the dark view).
  const heartColor = '#a8895a';
  if (!poza) return null;
  return (
    <button
      type="button"
      className="yarl__button"
      onClick={(event) => {
        event.stopPropagation();
        onInteract?.();
        onFavoriteClick(poza.key, 'lightbox');
      }}
      aria-label={tt('cg.favorites')}
      style={{ color: isFav ? heartColor : 'rgba(255,255,255,0.75)', background: 'none', border: 'none', cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <Heart size={22} fill={isFav ? heartColor : 'none'} strokeWidth={1.5} />
    </button>
  );
}

function LightboxSelectionCounter({ count = 0, limit = null, selectionTitle = tt('cg.selectie'), accentColor }) {
  const limitColor = accentColor || '#a8895a';
  return (
    <div key="lightbox-selection-counter" style={{ display: 'flex', alignItems: 'center', padding: '8px 12px', color: 'rgba(255,255,255,0.9)', fontSize: '13px', fontFamily: "'Jost', sans-serif", fontWeight: 400, marginRight: 'auto' }}>
      {limit != null ? (
        <span style={{ background: count >= limit ? limitColor : 'rgba(255,255,255,0.12)', padding: '4px 12px', borderRadius: '100px', border: '1px solid rgba(255,255,255,0.15)', fontSize: '13px', fontWeight: 500 }}>
          {count} / {limit}
        </span>
      ) : (
        <span style={{ color: 'rgba(255,255,255,0.65)' }}>{selectionTitle}: <strong style={{ color: '#fff', fontWeight: 500 }}>{count}</strong> {tt('cg.photos_word')}</span>
      )}
    </div>
  );
}

function LightboxShareButton({ pozeAfisate, onInteract, onShare }) {
  const { currentIndex } = useLightboxState();
  const poza = pozeAfisate[currentIndex];
  if (!poza) return null;

  return (
    <button
      type="button"
      className="yarl__button"
      onClick={(event) => {
        event?.stopPropagation();
        onInteract?.();
        onShare?.(poza.key);
      }}
      aria-label={tt('cg.share_photo')}
      title={tt('cg.share_photo')}
      style={{ color: 'rgba(255,255,255,0.75)', background: 'none', border: 'none', cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      <Share2 size={22} strokeWidth={1.5} />
    </button>
  );
}

function LightboxDownloadButton({ pozeAfisate, isDownloading, setDownloading, onInteract, onDownloaded, onRequestDownload }) {
  const { currentIndex } = useLightboxState();
  const [localDownloading, setLocalDownloading] = useState(false);
  const downloading = isDownloading ?? localDownloading;
  const setDownloadingState = setDownloading ?? setLocalDownloading;
  const poza = pozeAfisate[currentIndex];
  if (!poza) return null;

  const handleDownload = async (event) => {
    event?.stopPropagation();
    onInteract?.();
    if (onRequestDownload) {
      onRequestDownload(poza.key);
      return;
    }
    if (downloading) return;
    setDownloadingState(true);
    try {
      await downloadOriginalImage(poza.key, clientFileName(poza.key) || poza.nume || 'image');
      onDownloaded?.(1, [poza.key]);
    } catch (e) {
      console.error(e);
    } finally {
      setDownloadingState(false);
    }
  };

  return (
    <button
      type="button"
      className="yarl__button"
      onClick={handleDownload}
      disabled={downloading}
      aria-label="Download"
      style={{ color: 'rgba(255,255,255,0.75)', background: 'none', border: 'none', cursor: downloading ? 'wait' : 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
    >
      {downloading ? <Loader2 size={22} strokeWidth={1.5} style={{ animation: 'cg-spin 0.8s linear infinite' }} /> : <Download size={22} strokeWidth={1.5} />}
    </button>
  );
}

const ClientGallery = ({ resolvedGalleryId = null }) => {
  useLocale();
  const { slug, id: galleryId } = useParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile(768);

  useEffect(() => {
    if (!slug && !galleryId && !resolvedGalleryId) { navigate('/', { replace: true }); }
  }, [slug, galleryId, resolvedGalleryId, navigate]);

  const [galerie, setGalerie] = useState(null);
  const [poze, setPoze] = useState([]);
  const [clientFolders, setClientFolders] = useState([]);
  const [activeClientFolderId, setActiveClientFolderId] = useState('all');
  const [coverThumbUrl, setCoverThumbUrl] = useState(null);
  const [coverMediumUrl, setCoverMediumUrl] = useState(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const [lightboxMediumUrls, setLightboxMediumUrls] = useState({});
  const [loading, setLoading] = useState(true);
  // The cover shows as soon as the gallery is known; the photo list loads behind it.
  const [photosLoading, setPhotosLoading] = useState(false);
  const [eroare, setEroare] = useState(null);
  // 'closed' (expired, stopped, deleted) or 'load' (can be tried again).
  const [errorKind, setErrorKind] = useState('load');
  const [reloadKey, setReloadKey] = useState(0);
  const [showScrollTopButton, setShowScrollTopButton] = useState(false);
  const loadMoreRef = useRef(null);

  const [coverVisible, setCoverVisible] = useState(true);
  // The cover already shows the title, date and count, so the page goes straight
  // to the photos; the bar keeps the gallery name and turns slimmer (icons only)
  // once the client scrolls.
  const [toolbarCompact, setToolbarCompact] = useState(false);
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameInputValue, setNameInputValue] = useState('');
  const [emailInputValue, setEmailInputValue] = useState('');
  const [phoneInputValue, setPhoneInputValue] = useState('');
  const [additionalInfoInputValue, setAdditionalInfoInputValue] = useState('');
  const [commentInputValue, setCommentInputValue] = useState('');
  const [selectionTitleInputValue, setSelectionTitleInputValue] = useState('');
  const [pendingFavAction, setPendingFavAction] = useState(null);
  const [nameError, setNameError] = useState('');
  const [nameChecking, setNameChecking] = useState(false);
  const nameAttemptRef = useRef(0);
  const [selectionLists, setSelectionLists] = useState(() => normalizeSelectionLists());
  const [selectionStatus, setSelectionStatus] = useState('draft');
  const [selectionFinalizedAt, setSelectionFinalizedAt] = useState(null);
  const [showFinalizeSelectionModal, setShowFinalizeSelectionModal] = useState(false);
  const [selectionFinalizing, setSelectionFinalizing] = useState(false);
  const [selectionFinalizeError, setSelectionFinalizeError] = useState('');
  const [activeSelectionListId, setActiveSelectionListId] = useState(DEFAULT_SELECTION_LIST_ID);
  const [favoriteMenuState, setFavoriteMenuState] = useState(null);
  const [creatingFavoriteList, setCreatingFavoriteList] = useState(false);
  const [newFavoriteListName, setNewFavoriteListName] = useState('');
  const [favoriteListMenuId, setFavoriteListMenuId] = useState(null);
  const [editingFavoriteListId, setEditingFavoriteListId] = useState(null);
  const [editingFavoriteListName, setEditingFavoriteListName] = useState('');
  const [selectedImage, setSelectedImage] = useState(null);
  const [lightboxDownloading, setLightboxDownloading] = useState(false);
  const [lightboxControlsVisible, setLightboxControlsVisible] = useState(true);
  const [countPop, setCountPop] = useState(false);
  // Short message after a heart tap: "Saved to Favourites · 3 photos" + Undo.
  const [favToast, setFavToast] = useState(null);
  const favToastTimerRef = useRef(null);
  const [privacyUnlocked, setPrivacyUnlocked] = useState(true);
  const [privacyPasswordInput, setPrivacyPasswordInput] = useState('');
  const [privacyError, setPrivacyError] = useState('');
  const [reviewName, setReviewName] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewNudge, setReviewNudge] = useState(false);

  const [numeSelectie, setNumeSelectie] = useState(() => readStoredSelectionName());
  const [doarFavorite, setDoarFavorite] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadManager, setDownloadManager] = useState(EMPTY_DOWNLOAD_MANAGER);
  const [profile, setProfile] = useState({
    brandName: '', logoUrl: '', instagramUrl: '', whatsappNumber: '',
    websiteUrl: '', accentColor: '#a8895a', logoPreviewUrl: null
  });
  // Kept for the public card (no longer linked from the gallery footer).
  // eslint-disable-next-line no-unused-vars
  const [hasPublicCardProfile, setHasPublicCardProfile] = useState(false);

  const contentRef = useRef(null);
  const reviewSectionRef = useRef(null);
  const newFavoriteListInputRef = useRef(null);
  const newFavoriteListHandledRef = useRef(false);
  const clientFolderSectionRefs = useRef(new Map());
  const clientFolderTabRefs = useRef(new Map());
  const lightboxMediumUrlsRef = useRef({});
  const lightboxOwnedMediumUrlsRef = useRef(new Map());
  const lightboxMediumRequestsRef = useRef(new Map());
  const lightboxKeepKeysRef = useRef(new Set());
  const downloadQueueRef = useRef(null);
  const downloadAbortRef = useRef(null);
  const downloadRunnerActiveRef = useRef(false);
  const lightboxControlsTimerRef = useRef(null);
  const lightboxOpen = selectedImage !== null;
  const lightboxIndex = selectedImage ?? 0;
  const effectiveActiveClientFolderId = useMemo(() => {
    if (!clientFolders.length) return 'all';
    return clientFolders.some((folder) => folder.id === activeClientFolderId)
      ? activeClientFolderId
      : clientFolders[0].id;
  }, [activeClientFolderId, clientFolders]);
  const pozeOrdonatePeFoldere = useMemo(() => {
    // In file-name order (camera numbering), whatever order they were uploaded in.
    return orderPhotosByFolders(sortGalleryPhotos(poze, 'name'), clientFolders);
  }, [clientFolders, poze]);

  const photoKeySet = useMemo(() => new Set(poze.map((poza) => poza.key)), [poze]);
  const normalizedSelectionLists = useMemo(
    () => dropMissingPhotos(normalizeSelectionLists(selectionLists, galerie?.favorite || []), photoKeySet),
    [galerie?.favorite, photoKeySet, selectionLists]
  );
  const allFavoriteKeys = useMemo(
    () => aggregateSelectionKeys(normalizedSelectionLists),
    [normalizedSelectionLists]
  );
  const allFavoriteKeySet = useMemo(() => new Set(allFavoriteKeys), [allFavoriteKeys]);
  const activeSelectionList = useMemo(() => {
    if (!normalizedSelectionLists.length) return null;
    return normalizedSelectionLists.find((list) => list.id === activeSelectionListId) || normalizedSelectionLists[0];
  }, [activeSelectionListId, normalizedSelectionLists]);
  const activeFavoriteKeys = useMemo(
    () => sanitizeSelectionKeys(activeSelectionList?.keys || []),
    [activeSelectionList]
  );
  const activeFavoriteKeySet = useMemo(() => new Set(activeFavoriteKeys), [activeFavoriteKeys]);

  const pozeAfisate = useMemo(
    () => (galerie
      ? (doarFavorite
          ? pozeOrdonatePeFoldere.filter((p) => activeFavoriteKeySet.has(p.key))
          : pozeOrdonatePeFoldere)
      : []),
    [activeFavoriteKeySet, galerie, doarFavorite, pozeOrdonatePeFoldere]
  );

  // Stops the lining-up of the previous folder jump (see below).
  const stopFolderAlignRef = useRef(null);
  const handleClientFolderTabClick = useCallback((folderId) => {
    stopFolderAlignRef.current?.();
    stopFolderAlignRef.current = null;
    setActiveClientFolderId(folderId);
    setVisibleCount((current) => visibleCountForFolder({
      photos: pozeAfisate,
      folders: clientFolders,
      folderId,
      current,
      batchSize: BATCH_SIZE,
    }));

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const target = clientFolderSectionRefs.current.get(folderId);
        if (!target) return;
        // The folder starts right under the sticky bar, not hidden behind it.
        const offsetFromTop = () => target.getBoundingClientRect().top
          - (document.querySelector('.cg-toolbar')?.getBoundingClientRect().bottom || 0);
        // Always one jump ('instant': the site's CSS makes 'auto' scroll smoothly).
        // A smooth scroll would pass (and load) hundreds of photos, and the folder
        // may not have its final place yet.
        window.scrollTo({ top: window.scrollY + offsetFromTop(), behavior: 'instant' });

        // Photos just above get their real height as they load and push the folder
        // around (Safari does not correct for it). For a few seconds, line it up
        // again whenever the gallery changes height, unless the visitor scrolls.
        const gallery = target.closest('.cg-gallery');
        if (!gallery || typeof ResizeObserver === 'undefined') return;
        const events = ['touchstart', 'wheel', 'keydown'];
        let finished = false;
        let observer = null;
        let timer = 0;
        const finish = () => {
          if (finished) return;
          finished = true;
          observer?.disconnect();
          window.clearTimeout(timer);
          events.forEach((name) => window.removeEventListener(name, finish));
        };
        observer = new ResizeObserver(() => {
          const drift = offsetFromTop();
          if (Math.abs(drift) > 2) window.scrollTo({ top: window.scrollY + drift, behavior: 'instant' });
        });
        observer.observe(gallery);
        stopFolderAlignRef.current = finish;
        events.forEach((name) => window.addEventListener(name, finish, { passive: true }));
        timer = window.setTimeout(finish, 8000);
      });
    });
  }, [clientFolders, pozeAfisate]);
  const gallerySettings = galerie?.settings || {};
  const mainSettings = gallerySettings.main || {};
  const favoritesSettings = gallerySettings.favorites || {};
  const reviewsSettings = gallerySettings.reviews || {};
  const contactsSettings = gallerySettings.contacts || {};
  const privacySettings = gallerySettings.privacy || {};

  const allowOriginalDownloads = mainSettings.allowOriginalDownloads !== false;
  const watermarkEnabled = mainSettings.watermarkEnabled === true;
  const allowPhotoSelection = favoritesSettings.allowPhotoSelection !== false;
  const allowReviews = reviewsSettings.allowReviews === true;
  const askReviewAfterDownload = reviewsSettings.askReviewAfterDownload === true;
  const reviewMessage = String(reviewsSettings.reviewMessage || tt('cg.lasa_o_recenzie_daca_ti'));
  const showShareButton = contactsSettings.showShareButton !== false;
  const showBusinessCardWidget = contactsSettings.showBusinessCardWidget !== false;
  const showNameWebsiteOnCover = contactsSettings.showNameWebsiteOnCover !== false;
  const isPasswordProtected = privacySettings.passwordProtected === true;
  const watermarkLabel = (profile?.brandName || 'Mina').slice(0, 64);

  const selectionTitle = favoritesSettings.favoritesName || galerie?.numeSelectieClient || tt('cg.selectie');
  const visibleClientName = String(numeSelectie || '').trim();
  const requiresEmail = favoritesSettings.requireEmail === true;
  const requiresPhone = favoritesSettings.requirePhoneNumber === true;
  const requiresAdditionalInfo = favoritesSettings.requireAdditionalInfo === true;
  const allowSelectionComments = favoritesSettings.allowComments === true;
  const settingsLimitEnabled = favoritesSettings.limitSelectedPhotos === true;
  const settingsMaxSelected = Number(favoritesSettings.maxSelectedPhotos || 0);
  const limit = settingsLimitEnabled && settingsMaxSelected > 0
    ? settingsMaxSelected
    : (galerie?.limitSelectie ?? galerie?.maxSelectie ?? null);
  const selectionLocked = selectionStatus === 'finalized';
  const canEditSelection = allowPhotoSelection && !selectionLocked;
  // Newest state, readable right away by the next tap (before React redraws).
  const listsRef = useRef(null);
  const confirmedListsRef = useRef(null);
  const loadedSelectionRef = useRef({ key: '', state: '' });
  const loadingSelectionRef = useRef({ key: '', promise: null });
  const galerieRef = useRef(null);
  const photoKeySetRef = useRef(null);
  const selectionTitleRef = useRef('');
  useEffect(() => { galerieRef.current = galerie; }, [galerie]);
  useEffect(() => { photoKeySetRef.current = photoKeySet; }, [photoKeySet]);
  useEffect(() => { selectionTitleRef.current = selectionTitle; }, [selectionTitle]);
  const readSelectionLists = () => dropMissingPhotos(
    listsRef.current || normalizedSelectionLists,
    photoKeySetRef.current
  );

  const applySelectionListsLocally = useCallback((lists, options = {}) => {
    const normalizedLists = normalizeSelectionLists(lists);
    listsRef.current = normalizedLists;
    const aggregatedKeys = aggregateSelectionKeys(normalizedLists);
    const preferredActiveId = options.activeListId;
    const nextActiveId = normalizedLists.some((list) => list.id === preferredActiveId)
      ? preferredActiveId
      : (normalizedLists.some((list) => list.id === activeSelectionListId)
          ? activeSelectionListId
          : normalizedLists[0]?.id || DEFAULT_SELECTION_LIST_ID);

    setSelectionLists(normalizedLists);
    setActiveSelectionListId(nextActiveId);
    setGalerie((prev) => (prev ? { ...prev, favorite: aggregatedKeys } : prev));
  }, [activeSelectionListId]);

  const buildClientSelectionMeta = useCallback((latestSelection = null, metaOverride = null) => ({
    clientEmail: String(metaOverride?.clientEmail ?? latestSelection?.clientEmail ?? emailInputValue ?? '').trim(),
    clientPhone: String(metaOverride?.clientPhone ?? latestSelection?.clientPhone ?? phoneInputValue ?? '').trim(),
    clientAdditionalInfo: String(metaOverride?.clientAdditionalInfo ?? latestSelection?.clientAdditionalInfo ?? additionalInfoInputValue ?? '').trim(),
    clientComment: String(metaOverride?.clientComment ?? latestSelection?.clientComment ?? commentInputValue ?? '').trim(),
  }), [additionalInfoInputValue, commentInputValue, emailInputValue, phoneInputValue]);

  // One saver for the page: requests go one at a time, always with the newest lists.
  const [selectionSaver] = useState(() => createSelectionSaver({
    save: async (job) => {
      await galleriesService.saveClientSelectionLists(job.galleryId, job.clientName, job.lists, job.title, job.meta);
      if (loadedSelectionRef.current.key === job.key) confirmedListsRef.current = job.lists;
    },
  }));

  const showFavToast = useCallback((toast) => {
    window.clearTimeout(favToastTimerRef.current);
    setFavToast(toast);
    favToastTimerRef.current = window.setTimeout(() => setFavToast(null), toast.long ? 9000 : 4000);
  }, []);

  const selectionErrorText = useCallback((kind, clientName) => ({
    taken: tt('cg.name_taken', { name: clientName }),
    closed: tt('cg.fav_error_closed'),
    sent: tt('cg.fav_error_sent'),
  }[kind] || tt('cg.fav_error_network')), []);

  // Shows the change at once and saves it. If it cannot be saved, the hearts go
  // back to what the server has, and the client is told why.
  const saveSelectionLists = useCallback(async (lists, metaOverride = null, options = {}) => {
    // options.clientName: the name just typed, before the state has caught up.
    const clientName = options.clientName || numeSelectie;
    if (!galerie?.id || !clientName) return null;

    const key = `${galerie.id}|${clientName}`;
    const normalizedLists = normalizeSelectionLists(lists);
    applySelectionListsLocally(normalizedLists, { activeListId: options.activeListId });
    try {
      await selectionSaver.push({
        key,
        galleryId: galerie.id,
        clientName,
        lists: normalizedLists,
        title: selectionTitleRef.current || selectionTitle,
        meta: buildClientSelectionMeta(null, metaOverride),
      });
      return normalizedLists;
    } catch (error) {
      const kind = selectionErrorKind(error);
      if (loadedSelectionRef.current.key === key) {
        applySelectionListsLocally(confirmedListsRef.current || []);
        if (kind === 'sent') setSelectionStatus('finalized');
      }
      showFavToast({ text: selectionErrorText(kind, clientName), long: true });
      throw error;
    }
  }, [applySelectionListsLocally, buildClientSelectionMeta, galerie?.id, numeSelectie, selectionErrorText, selectionSaver, selectionTitle, showFavToast]);

  // Loads what this name has already chosen. Nothing is saved before this
  // succeeds, so an earlier selection is never overwritten by an empty one.
  // Returns 'draft', 'finalized' or an error kind ('taken', 'closed', 'network').
  const ensureSelectionLoaded = useCallback((clientName, typed = null) => {
    const galleryId = galerie?.id;
    const key = `${galleryId}|${clientName}`;
    if (loadedSelectionRef.current.key === key) return Promise.resolve(loadedSelectionRef.current.state);
    if (loadingSelectionRef.current.key === key) return loadingSelectionRef.current.promise;

    const load = async () => {
      let selection = await galleriesService.getClientSelection(galleryId, clientName).catch(() => null);
      if (!selection) {
        try {
          selection = await galleriesService.getClientSelectionAccess(galleryId, clientName);
        } catch (error) {
          if (loadingSelectionRef.current.key === key) loadingSelectionRef.current = { key: '', promise: null };
          return selectionErrorKind(error);
        }
      }
      if (loadingSelectionRef.current.key !== key) return 'cancelled';
      loadingSelectionRef.current = { key: '', promise: null };

      const legacy = galerieRef.current?.selectii?.[clientName];
      const fallbackKeys = Array.isArray(legacy) && legacy.length > 0 ? legacy : (galerieRef.current?.favorite || []);
      const lists = normalizeSelectionLists(selection?.lists || [], fallbackKeys);
      const state = selection?.status === 'finalized' ? 'finalized' : 'draft';
      loadedSelectionRef.current = { key, state };
      confirmedListsRef.current = lists;
      applySelectionListsLocally(lists);
      setEmailInputValue(String(typed?.clientEmail || selection?.clientEmail || ''));
      setPhoneInputValue(String(typed?.clientPhone || selection?.clientPhone || ''));
      setAdditionalInfoInputValue(String(typed?.clientAdditionalInfo || selection?.clientAdditionalInfo || ''));
      setCommentInputValue(String(typed?.clientComment || selection?.clientComment || ''));
      setSelectionStatus(state);
      setSelectionFinalizedAt(selection?.finalizedAt || null);
      return state;
    };
    const promise = load();
    loadingSelectionRef.current = { key, promise };
    return promise;
  }, [applySelectionListsLocally, galerie?.id]);

  const resetNewFavoriteListFlow = useCallback(() => {
    newFavoriteListHandledRef.current = false;
    setCreatingFavoriteList(false);
    setNewFavoriteListName('');
  }, []);

  const getCurrentNewFavoriteListName = useCallback(() => (
    String(newFavoriteListInputRef.current?.value ?? newFavoriteListName ?? '').trim()
  ), [newFavoriteListName]);

  const closeFavoriteMenus = useCallback(() => {
    setFavoriteMenuState(null);
    resetNewFavoriteListFlow();
    setFavoriteListMenuId(null);
  }, [resetNewFavoriteListFlow]);

  const openFavoriteMenu = useCallback((pozaKey, source = 'grid') => {
    if (!canEditSelection || !pozaKey) return;
    setFavoriteListMenuId(null);
    setEditingFavoriteListId(null);
    setEditingFavoriteListName('');
    resetNewFavoriteListFlow();
    setFavoriteMenuState((prev) => (
      prev?.photoKey === pozaKey && prev?.source === source
        ? null
        : { photoKey: pozaKey, source }
    ));
  }, [canEditSelection, resetNewFavoriteListFlow]);

  const releaseOwnedLightboxUrl = useCallback((photoKey, url) => {
    const ownedUrl = lightboxOwnedMediumUrlsRef.current.get(photoKey);
    if (!ownedUrl || ownedUrl !== url) return;
    lightboxOwnedMediumUrlsRef.current.delete(photoKey);
    if (isBlobUrl(url)) URL.revokeObjectURL(url);
  }, []);

  const setLightboxMemoryWindow = useCallback((centerIndex) => {
    const keepKeys = getLightboxWindowKeys(pozeAfisate, centerIndex, 1);
    lightboxKeepKeysRef.current = keepKeys;

    const { kept, removed } = partitionLightboxUrls(lightboxMediumUrlsRef.current, keepKeys);
    removed.forEach(([photoKey, url]) => releaseOwnedLightboxUrl(photoKey, url));
    lightboxMediumUrlsRef.current = kept;
    setLightboxMediumUrls(kept);
  }, [pozeAfisate, releaseOwnedLightboxUrl]);

  const clearLightboxMemory = useCallback(() => {
    lightboxKeepKeysRef.current = new Set();
    for (const [photoKey, url] of lightboxOwnedMediumUrlsRef.current.entries()) {
      releaseOwnedLightboxUrl(photoKey, url);
    }
    lightboxMediumUrlsRef.current = {};
    setLightboxMediumUrls({});
  }, [releaseOwnedLightboxUrl]);

  const revealLightboxControls = useCallback(() => {
    if (lightboxControlsTimerRef.current) window.clearTimeout(lightboxControlsTimerRef.current);
    setLightboxControlsVisible(true);
    lightboxControlsTimerRef.current = window.setTimeout(() => {
      setLightboxControlsVisible(false);
      lightboxControlsTimerRef.current = null;
    }, 2800);
  }, []);

  const toggleLightboxControls = useCallback(() => {
    if (!getNextLightboxControlsVisibility(lightboxControlsVisible)) {
      if (lightboxControlsTimerRef.current) window.clearTimeout(lightboxControlsTimerRef.current);
      lightboxControlsTimerRef.current = null;
      setLightboxControlsVisible(false);
      return;
    }
    revealLightboxControls();
  }, [lightboxControlsVisible, revealLightboxControls]);

  const closeLightbox = useCallback(() => {
    if (lightboxControlsTimerRef.current) window.clearTimeout(lightboxControlsTimerRef.current);
    lightboxControlsTimerRef.current = null;
    clearLightboxMemory();
    setSelectedImage(null);
    setLightboxDownloading(false);
  }, [clearLightboxMemory]);

  useBackToClose(lightboxOpen, closeLightbox);

  const preloadMediumForLightbox = useCallback(async (photoKey) => {
    if (!photoKey) return null;

    const alreadyResolved = lightboxMediumUrlsRef.current[photoKey];
    if (alreadyResolved) return alreadyResolved;

    const cached = getCachedUrl(`medium:${photoKey}`);
    if (cached) {
      if (!lightboxKeepKeysRef.current.has(photoKey)) return cached;
      const next = { ...lightboxMediumUrlsRef.current, [photoKey]: cached };
      lightboxMediumUrlsRef.current = next;
      setLightboxMediumUrls(next);
      return cached;
    }

    const pending = lightboxMediumRequestsRef.current.get(photoKey);
    if (pending) return pending;

    const request = mediaService.getPhotoUrl(photoKey, 'medium')
      .then((medium) => {
        if (!lightboxKeepKeysRef.current.has(photoKey)) {
          if (isBlobUrl(medium)) URL.revokeObjectURL(medium);
          return null;
        }

        lightboxOwnedMediumUrlsRef.current.set(photoKey, medium);
        const next = { ...lightboxMediumUrlsRef.current, [photoKey]: medium };
        lightboxMediumUrlsRef.current = next;
        setLightboxMediumUrls(next);
        return medium;
      })
      .catch(() => null)
      .finally(() => {
        lightboxMediumRequestsRef.current.delete(photoKey);
      });

    lightboxMediumRequestsRef.current.set(photoKey, request);
    return request;
  }, []);
  const seedLightboxSources = useCallback((centerIndex) => {
    if (!Number.isInteger(centerIndex) || centerIndex < 0 || !pozeAfisate.length) return;
    const preloadOffsets = isMobile ? LIGHTBOX_PRELOAD_OFFSETS_MOBILE : LIGHTBOX_PRELOAD_OFFSETS_DESKTOP;
    for (const offset of preloadOffsets) {
      const idx = centerIndex + offset;
      if (idx < 0 || idx >= pozeAfisate.length) continue;
      const key = pozeAfisate[idx]?.key;
      if (!key) continue;
      if (!getCachedUrl(`thumb:${key}`)) {
        mediaService.getPhotoUrl(key, 'thumb').then((url) => cacheUrl(`thumb:${key}`, url)).catch(() => {});
      }
    }
  }, [isMobile, pozeAfisate]);

  const resolveLightboxSrc = useCallback((key) => {
    if (!key) return '';
    if (isMobile) {
      return (
        lightboxMediumUrls[key]
        || getCachedUrl(`medium:${key}`)
        || getCachedUrl(`thumb:${key}`)
        || ''
      );
    }
    return (
      lightboxMediumUrls[key]
      || getCachedUrl(`medium:${key}`)
      || getCachedUrl(`original:${key}`)
      || getCachedUrl(`thumb:${key}`)
      || ''
    );
  }, [isMobile, lightboxMediumUrls]);

  const loadGalleryPhotos = useCallback(async (galleryData) => {
    if (!galleryData?.id) {
      setPoze([]);
      setClientFolders([]);
      setCoverThumbUrl(null);
      setCoverMediumUrl(null);
      return;
    }

    // Photos recorded by Mina are the list (one read instead of two, and copies
    // left by interrupted uploads never show). Galleries without records fall
    // back to listing the storage.
    const [foldersRaw, photoMetadataRaw] = await Promise.all([
      galleriesService.getFolders(galleryData.id).catch(() => []),
      galleriesService.listPhotoMetadata(galleryData.id).catch(() => []),
    ]);
    const recordedPhotos = photosFromMetadata(photoMetadataRaw);
    const pozeRaw = recordedPhotos.length > 0
      ? recordedPhotos
      : await mediaService.listGalleryPhotos(galleryData.id, galleryData.userId);

    const explicitFolders = (Array.isArray(foldersRaw) ? foldersRaw : [])
      .filter((folder) => folder?.id && folder.id !== DEFAULT_FOLDER_ID);
    const validFolderIds = new Set(explicitFolders.map((folder) => folder.id));
    const photoMetaByKey = new Map(
      (Array.isArray(photoMetadataRaw) ? photoMetadataRaw : [])
        .filter((meta) => meta?.key)
        .map((meta) => [
          meta.key,
          meta.folderId === DEFAULT_FOLDER_ID
            ? DEFAULT_FOLDER_ID
            : (validFolderIds.has(meta.folderId) ? meta.folderId : DEFAULT_FOLDER_ID),
        ])
    );

    const pozeKeys = (Array.isArray(pozeRaw) ? pozeRaw : [])
      .map((p) => {
        const key = p.key || p.Key;
        if (!key) return null;
        return {
          key,
          size: p.size ?? p.Size,
          folderId: photoMetaByKey.get(key) || DEFAULT_FOLDER_ID,
        };
      })
      .filter((p) => p?.key);
    const hasDefaultFolder = pozeKeys.some((photo) => photo.folderId === DEFAULT_FOLDER_ID);
    const nextFolders = hasDefaultFolder
      ? [{ id: DEFAULT_FOLDER_ID, name: String(galleryData?.defaultFolderName || '').trim() || tt('gallery.default_folder') || DEFAULT_FOLDER_NAME }, ...explicitFolders]
      : explicitFolders;

    setClientFolders(nextFolders);
    setPoze(pozeKeys);
    setActiveClientFolderId((prev) => {
      if (!nextFolders.length) return 'all';
      return nextFolders.some((folder) => folder.id === prev)
        ? prev
        : (nextFolders[0]?.id || 'all');
    });

    if (pozeKeys[0] && resolveCoverKey(galleryData.coverKey, pozeKeys) !== galleryData.coverKey) {
      const coverKey = pozeKeys[0].key;
      mediaService.getPhotoUrl(coverKey, 'thumb').then((url) => {
        setCoverThumbUrl(url);
        cacheUrl(`thumb:${coverKey}`, url);
      }).catch(() => {});
    } else if (!pozeKeys[0]) {
      setCoverThumbUrl(null);
      setCoverMediumUrl(null);
    }
  }, []);

  useEffect(() => {
    const fetchDate = async () => {
      setLoading(true);
      setEroare(null);
      setErrorKind('load');
      setActiveClientFolderId('all');
      setClientFolders([]);
      setHasPublicCardProfile(false);
      try {
        const effectiveGalleryId = resolvedGalleryId || galleryId
        const dateGal = effectiveGalleryId
          ? await galleriesService.getGalleryById(effectiveGalleryId)
          : await galleriesService.getGalleryBySlug(slug);
        if (!dateGal) {
          setErrorKind('closed');
          setEroare(tt('cg.galeria_nu_a_fost_gasita'));
          setLoading(false);
          return;
        }

        if (dateGal.status === 'trash' || dateGal.statusActiv === false) setErrorKind('closed');
        if (dateGal.status === 'trash') throw new Error(tt('cg.aceasta_galerie_a_fost_stearsa'));
        if (dateGal.statusActiv === false) throw new Error(tt('cg.aceasta_galerie_este_inactiva'));

        const normalizedGallery = {
          ...dateGal,
          favorite: Array.isArray(dateGal?.favorite) ? dateGal.favorite : [],
        };
        setGalerie(normalizedGallery);
        // Language chosen by the photographer for this gallery (otherwise the visitor's).
        const clientLanguage = normalizedGallery?.settings?.main?.clientLanguage;
        if (clientLanguage === 'ro' || clientLanguage === 'en') setGalleryLanguage(clientLanguage);

        // Increment view counter once per session per gallery
        const viewKey = `mina_viewed_${normalizedGallery.id}`;
        if (!sessionStorage.getItem(viewKey)) {
          sessionStorage.setItem(viewKey, '1');
          void galleriesService.recordGalleryActivity(normalizedGallery.id, 'view');
        }

        if (normalizedGallery.status === 'archived') {
          setPoze([]);
          setClientFolders([]);
          setCoverThumbUrl(null);
          setCoverMediumUrl(null);
          return;
        }

        // Branding loads alongside the rest instead of before it.
        const brandingDone = (async () => {
        if (dateGal.userId) {
          const userId = dateGal.userId;

          // Single fetch sequence for branding + public card availability.
          try {
            const [profileData, cardData] = await Promise.all([
              sitesService.getProfile(userId),
              sitesService.getCardProfile(userId).catch(() => null),
            ]);

            const hasCardData = Boolean(
              cardData
              && [
                cardData.numeBrand,
                cardData.slogan,
                cardData.whatsapp,
                cardData.instagram,
                cardData.email,
                cardData.website,
                cardData.logoUrl,
              ].some((value) => String(value || '').trim().length > 0)
            );
            setHasPublicCardProfile(hasCardData);

            // Apply photographer theme.
            const theme = profileData?.theme;
            if (theme && VALID_THEMES.includes(theme)) {
              document.documentElement.setAttribute('data-theme', theme);
            }

            // Apply branding used inside gallery.
            if (profileData) {
              let logoPreviewUrl = null;
              if (profileData.logoUrl) {
                try { logoPreviewUrl = await mediaService.getBrandingAsset(profileData.logoUrl); } catch (_) {}
              }
              // A white logo for the dark cover, if the photographer added one.
              let logoLightPreviewUrl = null;
              if (profileData.logoLightUrl) {
                try { logoLightPreviewUrl = await mediaService.getBrandingAsset(profileData.logoLightUrl); } catch (_) {}
              }
              setProfile({
                logoLightPreviewUrl,
                emailContact: profileData.emailContact || cardData?.email || '',
                showContacts: profileData.showContactsInGalleries !== false,
                brandName: profileData.brandName || cardData?.numeBrand || '',
                logoUrl: profileData.logoUrl || cardData?.logoUrl || '',
                instagramUrl: profileData.instagramUrl || cardData?.instagram || '',
                whatsappNumber: profileData.whatsappNumber || cardData?.whatsapp || '',
                websiteUrl: profileData.websiteUrl || cardData?.website || '',
                accentColor: profileData.accentColor || cardData?.accentColor || '#a8895a',
                logoPreviewUrl,
              });
            } else if (cardData) {
              let logoPreviewUrl = null;
              if (cardData.logoUrl) {
                try { logoPreviewUrl = await mediaService.getBrandingAsset(cardData.logoUrl); } catch (_) {}
              }
              setProfile((p) => ({
                ...p,
                brandName: cardData.numeBrand || '',
                logoUrl: cardData.logoUrl || '',
                instagramUrl: cardData.instagram || '',
                whatsappNumber: cardData.whatsapp || '',
                websiteUrl: cardData.website || '',
                accentColor: cardData.accentColor || p.accentColor,
                logoPreviewUrl,
              }));
            } else {
              const legacy = await sitesService.getLegacySettings(userId);
              if (legacy) {
                setProfile((p) => ({
                  ...p,
                  brandName: legacy.numeBrand || p.brandName,
                  instagramUrl: legacy.instagram || '',
                  websiteUrl: legacy.website || '',
                }));
              }
            }
          } catch (e) {
            console.error(e);
            setHasPublicCardProfile(false);
          }
        }
        })();

        const needsPassword = normalizedGallery?.settings?.privacy?.passwordProtected === true;

        if (needsPassword) {
          let unlocked = false;
          try {
            const savedToken = sessionStorage.getItem(getGalleryUnlockStorageKey(normalizedGallery.id)) || '';
            if (savedToken) {
              const checkFn = httpsCallable(functions, 'checkGalleryUnlockToken');
              const result = await checkFn({ galleryId: normalizedGallery.id, token: savedToken });
              unlocked = result?.data?.valid === true;
              if (!unlocked) {
                // Token expired or invalid — clear it
                try { sessionStorage.removeItem(getGalleryUnlockStorageKey(normalizedGallery.id)); } catch (_) {}
              }
            }
          } catch (_) {
            unlocked = false;
          }
          setPrivacyUnlocked(unlocked);
          if (!unlocked) {
            setPoze([]);
            setCoverThumbUrl(null);
            setCoverMediumUrl(null);
            await brandingDone;
            setLoading(false);
            return;
          }
        } else {
          setPrivacyUnlocked(true);
        }

        // Show the cover now; the photo list keeps loading behind it.
        if (normalizedGallery.coverKey && !normalizedGallery.coverUrl) {
          const coverKey = normalizedGallery.coverKey;
          mediaService.getPhotoUrl(coverKey, 'thumb').then((url) => {
            setCoverThumbUrl(url);
            cacheUrl(`thumb:${coverKey}`, url);
          }).catch(() => {});
        }
        setPhotosLoading(true);
        setLoading(false);
        try {
          await loadGalleryPhotos(normalizedGallery);
        } finally {
          setPhotosLoading(false);
        }
        await brandingDone;
      } catch (err) {
        // The database refuses galleries that are closed or expired.
        if (err?.code === 'permission-denied') {
          setErrorKind('closed');
          setEroare(tt('cg.closed_text'));
        } else {
          console.error(err);
          setEroare(tt('cg.load_failed_text'));
        }
      } finally {
        setLoading(false);
      }
    };

    if (slug || galleryId || resolvedGalleryId) fetchDate();
  }, [slug, galleryId, resolvedGalleryId, loadGalleryPhotos, reloadKey]);

  // Opened from the personal link: continue the same selection on this device.
  useEffect(() => {
    if (!galerie?.id) return;
    const link = readSelectionLink(window.location.hash);
    if (!link) return;
    try {
      window.history.replaceState(window.history.state, '', window.location.href.split('#')[0]);
    } catch (_) {}
    galleriesService.adoptSelectionAccessToken(galerie.id, link.name, link.token);
    persistSelectionName(link.name);
    setNumeSelectie(link.name);
  }, [galerie?.id]);

  useEffect(() => {
    if (!galerie?.id) return undefined;

    if (!numeSelectie) {
      loadedSelectionRef.current = { key: '', state: '' };
      confirmedListsRef.current = null;
      applySelectionListsLocally(normalizeSelectionLists([], []), { activeListId: DEFAULT_SELECTION_LIST_ID });
      setSelectionStatus('draft');
      setSelectionFinalizedAt(null);
      setEmailInputValue('');
      setPhoneInputValue('');
      setAdditionalInfoInputValue('');
      setCommentInputValue('');
      return undefined;
    }

    let cancelled = false;
    void ensureSelectionLoaded(numeSelectie).then((state) => {
      if (cancelled || state !== 'taken') return;
      // The remembered name belongs to someone else here: ask again at the first heart.
      setNumeSelectie('');
      setNameInputValue(numeSelectie);
      setNameError(tt('cg.name_taken', { name: numeSelectie }));
    });
    return () => { cancelled = true; };
    // Runs for a new gallery or a new name, not after every heart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [galerie?.id, numeSelectie]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE);
  }, [doarFavorite]);

  useEffect(() => {
    if (!normalizedSelectionLists.some((list) => list.id === activeSelectionListId)) {
      setActiveSelectionListId(normalizedSelectionLists[0]?.id || DEFAULT_SELECTION_LIST_ID);
    }
  }, [activeSelectionListId, normalizedSelectionLists]);

  useEffect(() => {
    if (!favoriteMenuState && !favoriteListMenuId && !editingFavoriteListId) return undefined;

    const handlePointerDown = (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (creatingFavoriteList) return;
      if (
        target.closest('.cg-fav-picker')
        || target.closest('.cg-action-btn--favorite')
        || target.closest('.cg-favorite-list-menu')
        || target.closest('.cg-favorite-list-menu-toggle')
        || target.closest('.cg-favorite-list-input')
      ) {
        return;
      }

      closeFavoriteMenus();
      setEditingFavoriteListId(null);
      setEditingFavoriteListName('');
    };

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      closeFavoriteMenus();
      setEditingFavoriteListId(null);
      setEditingFavoriteListName('');
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeFavoriteMenus, creatingFavoriteList, editingFavoriteListId, favoriteListMenuId, favoriteMenuState]);

  useEffect(() => {
    if (!clientFolders.length) {
      if (activeClientFolderId !== 'all') setActiveClientFolderId('all');
      return;
    }

    if (!clientFolders.some((folder) => folder.id === activeClientFolderId)) {
      setActiveClientFolderId(clientFolders[0]?.id || 'all');
    }
  }, [activeClientFolderId, clientFolders]);

  useEffect(() => {
    if (!clientFolders.length || coverVisible) return undefined;

    let frameId = null;
    const updateActiveFolderFromScroll = () => {
      frameId = null;
      // Just under the sticky bar, where a folder lands after its tab is pressed.
      const activationLine = (document.querySelector('.cg-toolbar')?.getBoundingClientRect().bottom || 76) + 24;
      let nextFolderId = clientFolders[0]?.id || 'all';

      for (const folder of clientFolders) {
        const section = clientFolderSectionRefs.current.get(folder.id);
        if (!section) continue;
        if (section.getBoundingClientRect().top <= activationLine) {
          nextFolderId = folder.id;
        } else {
          break;
        }
      }

      setActiveClientFolderId((current) => (current === nextFolderId ? current : nextFolderId));
    };

    const handleScroll = () => {
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(updateActiveFolderFromScroll);
    };

    updateActiveFolderFromScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [clientFolders, coverVisible, doarFavorite, visibleCount]);

  useEffect(() => {
    if (activeClientFolderId === 'all') return;
    const tab = clientFolderTabRefs.current.get(activeClientFolderId);
    const scrollContainer = tab?.closest('.cg-toolbar-left');
    if (!tab || !scrollContainer) return;

    centerTabHorizontally(tab, scrollContainer);
  }, [activeClientFolderId]);

  useEffect(() => {
    if (!privacyUnlocked || loading) return;
    const coverKey = resolveCoverKey(galerie?.coverKey, poze);
    if (!coverKey || getCachedUrl(`medium:${coverKey}`)) return;
    mediaService.getPhotoUrl(coverKey, 'medium').then((url) => { cacheUrl(`medium:${coverKey}`, url); setCoverMediumUrl(url); }).catch(() => {});
  }, [poze, galerie?.coverKey, privacyUnlocked, loading]);

  useEffect(() => {
    if (!galerie?.nume) return;
    document.title = galerie.nume;
  }, [galerie?.nume]);

  useEffect(() => {
    const ownedMediumUrls = lightboxOwnedMediumUrlsRef.current;
    return () => {
      if (downloadQueueRef.current) {
        downloadQueueRef.current.stopRequested = true;
        // Leaving the gallery: do not save a half-built ZIP afterwards.
        downloadQueueRef.current.discardZip = true;
      }
      downloadAbortRef.current?.abort();
      if (lightboxControlsTimerRef.current) window.clearTimeout(lightboxControlsTimerRef.current);
      for (const url of ownedMediumUrls.values()) {
        if (isBlobUrl(url)) URL.revokeObjectURL(url);
      }
      ownedMediumUrls.clear();
      lightboxMediumUrlsRef.current = {};
      lightboxKeepKeysRef.current = new Set();
      clearAllCachedUrls();
    };
  }, []);

  useEffect(() => {
    if (!galerie?.id) return;
    setPrivacyPasswordInput('');
    setPrivacyError('');
    setReviewSubmitted(false);
    setReviewText('');
    setReviewName((prev) => prev || readStoredSelectionName() || '');
  }, [galerie?.id]);

  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || pozeAfisate.length === 0) return;
    const io = new IntersectionObserver((entries) => { if (entries[0]?.isIntersecting) setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, pozeAfisate.length)); }, { rootMargin: '200px', threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [pozeAfisate.length]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    revealLightboxControls();
    return () => {
      if (lightboxControlsTimerRef.current) window.clearTimeout(lightboxControlsTimerRef.current);
      lightboxControlsTimerRef.current = null;
    };
  }, [lightboxOpen, revealLightboxControls]);

  useEffect(() => {
    if (!lightboxOpen || isMobile) return undefined;
    const handleActivity = () => revealLightboxControls();
    window.addEventListener('pointermove', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity);
    return () => {
      window.removeEventListener('pointermove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
    };
  }, [isMobile, lightboxOpen, revealLightboxControls]);

  useEffect(() => {
    if (!lightboxOpen || !pozeAfisate.length) return;
    setLightboxMemoryWindow(lightboxIndex);
    seedLightboxSources(lightboxIndex);
    const preloadOffsets = isMobile ? LIGHTBOX_PRELOAD_OFFSETS_MOBILE : LIGHTBOX_PRELOAD_OFFSETS_DESKTOP;
    const indices = preloadOffsets
      .map((offset) => lightboxIndex + offset)
      .filter((i) => i >= 0 && i < pozeAfisate.length);
    indices.forEach((i) => {
      const key = pozeAfisate[i].key;
      void preloadMediumForLightbox(key);
    });
  }, [isMobile, lightboxOpen, lightboxIndex, pozeAfisate, preloadMediumForLightbox, seedLightboxSources, setLightboxMemoryWindow]);

  useEffect(() => {
    if (!lightboxOpen) return;
    if (!pozeAfisate.length) {
      closeLightbox();
      return;
    }
    if (lightboxIndex >= pozeAfisate.length) {
      setSelectedImage(pozeAfisate.length - 1);
    }
  }, [lightboxOpen, lightboxIndex, pozeAfisate.length, closeLightbox]);

  useEffect(() => {
    if (!lightboxOpen && favoriteMenuState?.source === 'lightbox') {
      closeFavoriteMenus();
    }
  }, [closeFavoriteMenus, favoriteMenuState, lightboxOpen]);

  useEffect(() => {
    if (!lightboxOpen) return undefined
    const scrollY = window.scrollY
    document.documentElement.style.scrollBehavior = 'auto'
    document.body.dataset.scrollY = scrollY
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      document.documentElement.style.scrollBehavior = ''
      const savedY = parseInt(document.body.dataset.scrollY || '0', 10)
      delete document.body.dataset.scrollY
      window.scrollTo({ top: savedY, behavior: 'instant' })
    }
  }, [lightboxOpen])

  // A photo link (?foto=IMG_1234.jpg) opens the gallery straight on that photo.
  const photoLinkHandledRef = useRef(false);
  useEffect(() => {
    if (photoLinkHandledRef.current || !privacyUnlocked || !pozeAfisate.length) return;
    photoLinkHandledRef.current = true;
    const fileName = readPhotoLinkParam(window.location.search);
    if (!fileName) return;
    try {
      window.history.replaceState(window.history.state, '', removePhotoLinkParam(window.location.href));
    } catch (_) {}
    const index = findPhotoIndexByFileName(pozeAfisate, fileName);
    if (index < 0) return;
    setCoverVisible(false);
    revealLightboxControls();
    setLightboxMemoryWindow(index);
    setSelectedImage(index);
    setLightboxDownloading(false);
    seedLightboxSources(index);
    void preloadMediumForLightbox(pozeAfisate[index].key);
  }, [pozeAfisate, preloadMediumForLightbox, privacyUnlocked, revealLightboxControls, seedLightboxSources, setLightboxMemoryWindow]);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTopButton(window.scrollY > 400);
      setToolbarCompact(window.scrollY > 80);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleEnterGallery = () => {
    setCoverVisible(false);
    setTimeout(() => { contentRef.current?.scrollIntoView({ behavior: 'smooth' }); }, 100);
  };

  // A simple scroll or swipe on the cover opens the gallery too.
  useEnterOnScroll({
    active: coverVisible && !loading && Boolean(galerie) && privacyUnlocked,
    onEnter: handleEnterGallery,
  });

  const handleScrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleShare = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: galerie?.nume, url: window.location.href }); }
      else { await navigator.clipboard.writeText(window.location.href); alert(tt('cg.link_copied')); }
    } catch (err) { console.log('Share canceled'); }
  };

  const handleFavoriteClick = (pozaKey, source = 'grid') => {
    if (!canEditSelection) return;
    if (!numeSelectie) {
      setPendingFavAction({ photoKey: pozaKey, source });
      setShowNameModal(true);
      return;
    }
    // Several lists: ask which one. Otherwise the tap itself saves the photo.
    if (normalizedSelectionLists.length > 1) {
      openFavoriteMenu(pozaKey, source);
      return;
    }
    void toggleFavoriteWithFeedback(pozaKey, numeSelectie);
  };

  const missingDetailText = (meta) => {
    const missing = missingClientDetail(meta, {
      email: requiresEmail,
      phone: requiresPhone,
      info: requiresAdditionalInfo,
    });
    if (!missing) return '';
    return {
      email: tt('cg.email_ul_este_obligatoriu_pentru'),
      'email-invalid': tt('cg.email_invalid'),
      phone: tt('cg.numarul_de_telefon_este_obligatoriu'),
      info: tt('cg.completeaza_campul_de_informatii_aditionale'),
    }[missing];
  };

  const closeNameModal = () => {
    nameAttemptRef.current += 1;
    setNameChecking(false);
    setNameError('');
    setShowNameModal(false);
    setPendingFavAction(null);
    setSelectionTitleInputValue('');
  };

  const handleSaveName = async () => {
    const cleanName = nameInputValue.trim();
    if (!cleanName || nameChecking) return;
    const typedMeta = currentClientMeta();
    const missingText = missingDetailText(typedMeta);
    if (missingText) {
      setNameError(missingText);
      return;
    }

    // The name may already belong to a selection made on another device.
    const attempt = nameAttemptRef.current + 1;
    nameAttemptRef.current = attempt;
    setNameError('');
    setNameChecking(true);
    const state = await ensureSelectionLoaded(cleanName, typedMeta);
    if (nameAttemptRef.current !== attempt) {
      // Cancelled meanwhile: let go of what was loaded for that name.
      if (!numeSelectie) {
        loadedSelectionRef.current = { key: '', state: '' };
        applySelectionListsLocally([]);
        setSelectionStatus('draft');
      }
      return;
    }
    setNameChecking(false);
    if (state !== 'draft' && state !== 'finalized') {
      setNameError(selectionErrorText(state, cleanName));
      return;
    }

    persistSelectionName(cleanName);
    setNumeSelectie(cleanName);
    setShowNameModal(false);
    const titleToSave = selectionTitleInputValue.trim() || tt('cg.selectie');
    if (!favoritesSettings?.favoritesName && !galerie?.numeSelectieClient && titleToSave) {
      selectionTitleRef.current = titleToSave;
      setGalerie(prev => (prev ? { ...prev, numeSelectieClient: titleToSave } : prev));
    }
    setSelectionTitleInputValue('');
    if (pendingFavAction) {
      setPendingFavAction(null);
      // The photo they tapped is saved right away, no extra step.
      const lists = readSelectionLists();
      if (state === 'finalized') {
        showFavToast({ text: tt('cg.fav_error_sent'), long: true });
      } else if (lists.length > 1) {
        openFavoriteMenu(pendingFavAction.photoKey, pendingFavAction.source || 'grid');
      } else {
        void toggleFavoriteWithFeedback(pendingFavAction.photoKey, cleanName, lists[0]?.id, true, typedMeta);
      }
    }
  };

  const handleClearClientName = () => {
    // The selection stays saved under this name; say so before letting go of it.
    if (!window.confirm(tt('cg.clear_name_confirm', { name: numeSelectie }))) return;
    loadedSelectionRef.current = { key: '', state: '' };
    loadingSelectionRef.current = { key: '', promise: null };
    clearStoredSelectionName();
    setNumeSelectie('');
    setNameInputValue('');
    setSelectionStatus('draft');
    setSelectionFinalizedAt(null);
    applySelectionListsLocally(normalizeSelectionLists([], []), { activeListId: DEFAULT_SELECTION_LIST_ID });
    closeFavoriteMenus();
  };

  const handleOpenFinalizeSelection = () => {
    if (!numeSelectie || favCount <= 0 || selectionLocked) return;
    setSelectionFinalizeError('');
    setShowFinalizeSelectionModal(true);
  };

  const handleFinalizeSelection = async () => {
    if (!galerie?.id || !numeSelectie || favCount <= 0 || selectionLocked || selectionFinalizing) return;

    setSelectionFinalizing(true);
    setSelectionFinalizeError('');
    try {
      // Everything on screen (last hearts, the comment) is saved before sending.
      const saved = await saveSelectionLists(readSelectionLists(), currentClientMeta());
      if (!saved) throw new Error('selection not saved');
      const result = await galleriesService.finalizeClientSelection(galerie.id, numeSelectie);
      setSelectionStatus('finalized');
      setSelectionFinalizedAt(result?.finalizedAt || new Date().toISOString());
      setShowFinalizeSelectionModal(false);
      closeFavoriteMenus();
      trackEvent('selection_completed', { photo_count: favCount });
    } catch (error) {
      console.error(error);
      const kind = selectionErrorKind(error);
      setSelectionFinalizeError(kind === 'network' ? tt('cg.selectia_nu_a_putut_fi') : selectionErrorText(kind, numeSelectie));
    } finally {
      setSelectionFinalizing(false);
    }
  };

  // wanted: true puts the photo in, false takes it out; left out, it switches.
  const executeFavoriteToggle = async (pozaKey, numeClient, metaOverride = null, listId = activeSelectionListId, wanted = undefined) => {
    if (!canEditSelection || !galerie?.id || !numeClient) return null;
    const clientMeta = buildClientSelectionMeta(null, metaOverride);
    const missingText = missingDetailText(clientMeta);
    if (missingText) {
      // The tapped photo waits and is saved once the details are filled in.
      setNameInputValue(numeClient);
      setNameError(missingText);
      setPendingFavAction({ photoKey: pozaKey, source: 'grid' });
      setShowNameModal(true);
      return null;
    }

    const currentLists = readSelectionLists();
    const targetList = currentLists.find((list) => list.id === listId) || currentLists[0];
    const wasIn = (targetList.keys || []).includes(pozaKey);
    const nextLists = togglePhotoInLists(currentLists, targetList.id, pozaKey, wanted);
    const currentCount = aggregateSelectionKeys(currentLists).length;
    const nextCount = aggregateSelectionKeys(nextLists).length;
    if (limit != null && Number(limit) > 0 && nextCount > currentCount && nextCount > Number(limit)) {
      alert(tt('cg.ai_atins_limita_de_limit', { v0: limit }));
      return null;
    }

    closeFavoriteMenus();
    if (nextCount > currentCount) {
      setCountPop(true);
      setTimeout(() => setCountPop(false), 450);
    }
    try {
      const saved = await saveSelectionLists(nextLists, clientMeta, { activeListId: targetList.id, clientName: numeClient });
      if (!saved) return null;
      return {
        action: (wanted ?? !wasIn) ? 'added' : 'removed',
        listId: targetList.id,
        listName: selectionListLabel(targetList),
        count: nextCount,
      };
    } catch (error) {
      console.error(error);
      return null;
    }
  };

  // One tap on the heart saves the photo (or takes it out) and says so.
  const currentClientMeta = () => ({
    clientEmail: emailInputValue,
    clientPhone: phoneInputValue,
    clientAdditionalInfo: additionalInfoInputValue,
    clientComment: commentInputValue,
  });

  // The heart changes at once; saving takes a moment. If saving does not
  // happen, it goes back and a message says why.
  const toggleFavoriteWithFeedback = async (pozaKey, numeClient, listId = activeSelectionListId, wanted = undefined, meta = null) => {
    const state = await ensureSelectionLoaded(numeClient);
    if (state !== 'draft') {
      if (state !== 'cancelled') {
        showFavToast({ text: selectionErrorText(state === 'finalized' ? 'sent' : state, numeClient), long: true });
      }
      return;
    }
    const result = await executeFavoriteToggle(pozaKey, numeClient, meta || currentClientMeta(), listId, wanted);
    if (!result) return;
    showFavToast({
      text: result.action === 'added'
        ? tt('cg.fav_saved', { list: result.listName, n: result.count })
        : tt('cg.fav_removed', { list: result.listName }),
      undo: { photoKey: pozaKey, clientName: numeClient, listId: result.listId, wanted: result.action !== 'added' },
    });
  };

  const handleUndoFavorite = async () => {
    const undo = favToast?.undo;
    window.clearTimeout(favToastTimerRef.current);
    setFavToast(null);
    if (!undo) return;
    await executeFavoriteToggle(undo.photoKey, undo.clientName, currentClientMeta(), undo.listId, undo.wanted);
  };

  // Personal link: the same selection, continued on another phone or computer.
  const handleContinueElsewhere = async () => {
    const token = galleriesService.getSelectionAccessToken(galerie?.id, numeSelectie);
    const link = buildSelectionLink(window.location.href, numeSelectie, token);
    if (!link) return;
    try {
      if (isMobile && typeof navigator.share === 'function') {
        await navigator.share({ title: galerie?.nume || '', url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      showFavToast({ text: tt('cg.other_device_copied'), long: true });
    } catch (error) {
      if (error?.name !== 'AbortError') window.prompt(tt('cg.other_device'), link);
    }
  };

  const handleCreateFavoriteList = async (photoKey = favoriteMenuState?.photoKey || null, explicitName = '') => {
    if (!canEditSelection) return;
    const rawName = String(explicitName || getCurrentNewFavoriteListName() || '').trim();
    if (!rawName) {
      resetNewFavoriteListFlow();
      return;
    }
    const cleanName = sanitizeSelectionListName(rawName);

    const nextListId = buildSelectionListId(cleanName);
    const nextKeys = photoKey ? sanitizeSelectionKeys([photoKey]) : [];
    const currentLists = readSelectionLists();
    const currentCount = aggregateSelectionKeys(currentLists).length;
    const nextLists = [
      ...currentLists,
      { id: nextListId, name: cleanName, keys: nextKeys },
    ];
    const nextFavoriteKeys = aggregateSelectionKeys(nextLists);

    if (limit != null && Number(limit) > 0 && nextFavoriteKeys.length > Number(limit) && nextFavoriteKeys.length > currentCount) {
      alert(tt('cg.ai_atins_limita_de_limit', { v0: limit }));
      return;
    }

    try {
      await saveSelectionLists(nextLists, null, { activeListId: nextListId });
      if (nextFavoriteKeys.length > currentCount) {
        setCountPop(true);
        setTimeout(() => setCountPop(false), 450);
      }
      closeFavoriteMenus();
      setActiveSelectionListId(nextListId);
    } catch (error) {
      console.error(error);
    } finally {
      newFavoriteListHandledRef.current = false;
    }
  };

  const handleStartFavoriteListCreation = useCallback(() => {
    if (!canEditSelection) return;
    newFavoriteListHandledRef.current = false;
    setCreatingFavoriteList(true);
    setNewFavoriteListName('');
  }, [canEditSelection]);

  const handleCancelFavoriteListCreation = useCallback(() => {
    newFavoriteListHandledRef.current = true;
    resetNewFavoriteListFlow();
    requestAnimationFrame(() => {
      newFavoriteListHandledRef.current = false;
    });
  }, [resetNewFavoriteListFlow]);

  const handleConfirmFavoriteListCreation = useCallback((photoKey) => {
    if (newFavoriteListHandledRef.current) return;
    newFavoriteListHandledRef.current = true;
    void handleCreateFavoriteList(photoKey);
  }, [handleCreateFavoriteList]);

  const handleBlurFavoriteListCreation = useCallback((photoKey) => {
    if (newFavoriteListHandledRef.current) {
      newFavoriteListHandledRef.current = false;
      return;
    }
    void handleCreateFavoriteList(photoKey);
  }, [handleCreateFavoriteList]);

  const handleStartRenameFavoriteList = (listId) => {
    const list = normalizedSelectionLists.find((item) => item.id === listId);
    if (!list) return;
    setFavoriteListMenuId(null);
    setEditingFavoriteListId(listId);
    setEditingFavoriteListName(list.name);
  };

  const handleRenameFavoriteList = async (listId) => {
    if (!canEditSelection) return;
    const list = normalizedSelectionLists.find((item) => item.id === listId);
    if (!list) return;
    const rawName = String(editingFavoriteListName || '').trim();
    const cleanName = sanitizeSelectionListName(rawName || list.name);

    try {
      await saveSelectionLists(
        readSelectionLists().map((item) => (
          item.id === listId ? { ...item, name: cleanName } : item
        )),
        null,
        { activeListId: listId }
      );
      setEditingFavoriteListId(null);
      setEditingFavoriteListName('');
    } catch (error) {
      console.error(error);
    }
  };

  const handleDeleteFavoriteList = async (listId) => {
    if (!canEditSelection) return;
    const list = normalizedSelectionLists.find((item) => item.id === listId);
    if (!list) return;
    const confirmed = window.confirm(tt('cg.stergi_lista_list_name', { v0: list.name }));
    if (!confirmed) return;

    const remainingLists = readSelectionLists().filter((item) => item.id !== listId);
    const nextLists = remainingLists.length > 0
      ? remainingLists
      : normalizeSelectionLists([], []);
    const nextActiveId = nextLists.some((item) => item.id === activeSelectionListId)
      ? activeSelectionListId
      : (nextLists[0]?.id || DEFAULT_SELECTION_LIST_ID);

    try {
      await saveSelectionLists(nextLists, null, { activeListId: nextActiveId });
      setFavoriteListMenuId(null);
      setEditingFavoriteListId(null);
      setEditingFavoriteListName('');
    } catch (error) {
      console.error(error);
    }
  };

  // Photos downloaded, one by one or in a ZIP, count towards the gallery's
  // downloads shown to the photographer.
  const galleryIdForStats = galerie?.id || '';
  // options: { source: 'bulk', bulkStart } for the whole gallery / favourites;
  // photos saved one by one count as 'single'.
  const recordPhotoDownloads = useCallback((count = 1, photoKeys = [], options = { source: 'single' }) => {
    if (!galleryIdForStats || !(count > 0)) return;
    void galleriesService.recordGalleryActivity(galleryIdForStats, 'download', count, photoKeys, options);
  }, [galleryIdForStats]);

  // Single photo: choose full quality or phone size; on iPhone it goes to Photos.
  const photoSave = usePhotoSave({ getPhotoBlob: getPhotoBlobForSave, onSaved: recordPhotoDownloads });
  const requestPhotoDownload = photoSave.open;
  usePhotoLongPress({
    enabled: lightboxOpen && allowOriginalDownloads,
    selector: '.yarl__slide_image',
    onLongPress: () => {
      const key = pozeAfisate[lightboxIndex]?.key;
      if (key) requestPhotoDownload(key);
    },
  });

  // Single photo link: the gallery link with ?foto=<file name>.
  const [photoLinkToast, setPhotoLinkToast] = useState(false);
  const photoLinkToastTimerRef = useRef(null);
  useEffect(() => () => window.clearTimeout(photoLinkToastTimerRef.current), []);
  const handleSharePhoto = useCallback(async (photoKey) => {
    const link = buildPhotoLink(window.location.href, photoKey);
    try {
      if (isMobile && typeof navigator.share === 'function') {
        await navigator.share({ title: galerie?.nume || '', url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setPhotoLinkToast(true);
      window.clearTimeout(photoLinkToastTimerRef.current);
      photoLinkToastTimerRef.current = window.setTimeout(() => setPhotoLinkToast(false), 2200);
    } catch (_) {
      // Share sheet closed or clipboard refused: nothing to do.
    }
  }, [galerie?.nume, isMobile]);

  const runDownloadSession = useCallback(async (queue) => {
    if (!queue || downloadRunnerActiveRef.current) return;
    downloadRunnerActiveRef.current = true;
    // A retried or resumed queue starts with photos already counted.
    if (queue.reportedCount === undefined) queue.reportedCount = queue.completedCount;
    setDownloadingAll(true);
    setDownloadManager((prev) => ({
      ...prev,
      ...downloadQueueSnapshot(queue, 'running'),
      visible: true,
      collapsed: false,
    }));

    // One controller for the whole run: "Stop" cancels every photo on its way.
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    try {
      const result = await processDownloadQueue(queue, {
        // For a ZIP, several photos are fetched at once and added in order.
        loadItem: queue.zip
          ? (item) => mediaService.getPhotoBlob(item.key, 'original', { signal: controller.signal })
          : undefined,
        parallelLoads: ZIP_PARALLEL_DOWNLOADS,
        downloadItem: async (item, blob) => {
          if (queue.zip) {
            if (queue.stopRequested) throw new Error('stopped');
            const added = await queue.zip.addFile(clientFileName(item.key), blob);
            (queue.doneKeys ||= []).push(item.key);
            return added;
          }
          const saved = await downloadOriginalImage(item.key, clientFileName(item.key), { signal: controller.signal });
          (queue.doneKeys ||= []).push(item.key);
          return saved;
        },
        onProgress: (snapshot) => {
          setDownloadManager((prev) => ({ ...prev, ...snapshot, visible: true }));
        },
        // Files go into the ZIP in memory, so no pause is needed between them.
        waitBetweenItems: queue.zip
          ? () => Promise.resolve()
          : () => new Promise((resolve) => window.setTimeout(resolve, 350)),
      });

      // Save what was collected: the whole selection, or what was ready when stopped.
      if (queue.zip && !queue.discardZip) {
        try {
          queue.zip.finish();
        } catch (zipError) {
          console.error('ZIP finish failed:', zipError);
          result.status = 'warning';
          result.failures = [...(result.failures || []), { item: null, message: String(zipError?.message || 'ZIP') }];
        }
      }

      const newlyDownloaded = queue.completedCount - queue.reportedCount;
      queue.reportedCount = queue.completedCount;
      const doneKeys = queue.doneKeys || [];
      const newKeys = doneKeys.slice(queue.reportedKeyCount || 0);
      queue.reportedKeyCount = doneKeys.length;
      if (!queue.discardZip && newlyDownloaded > 0) {
        // The gallery download counts once, however many times it is resumed.
        const bulkStart = !queue.galleryDownloadCounted;
        queue.galleryDownloadCounted = true;
        recordPhotoDownloads(newlyDownloaded, newKeys, { source: 'bulk', bulkStart });
      }

      setDownloadManager((prev) => ({ ...prev, ...result, visible: true }));
      if (result.status === 'complete' && allowReviews && askReviewAfterDownload) {
        setReviewNudge(true);
        window.setTimeout(() => setReviewNudge(false), 1800);
      }
    } finally {
      downloadAbortRef.current = null;
      downloadRunnerActiveRef.current = false;
      setDownloadingAll(false);
    }
  }, [allowReviews, askReviewAfterDownload, recordPhotoDownloads]);

  const handleDownload = async () => {
    if (!allowOriginalDownloads || downloadingAll) return;
    const targets = doarFavorite ? poze.filter((p) => activeFavoriteKeySet.has(p.key)) : poze;
    if (targets.length === 0) return;
    const accepted = window.confirm(
      tt('cg.descarci_targets_length_fotografii_browserul', { v0: targets.length })
    );
    if (!accepted) return;

    const zipName = `${galerie?.nume || 'galerie'}${doarFavorite ? ` - ${selectionTitle}` : ''}`;
    // First choice: one ZIP made by the server, downloaded like any other file.
    setDownloadingAll(true);
    let serverZip;
    try {
      serverZip = await requestServerZip({
        galleryId: galerie?.id,
        name: zipName,
        photoKeys: doarFavorite ? targets.map((p) => p.key) : null,
      });
    } finally {
      setDownloadingAll(false);
    }
    if (serverZip) {
      setDownloadManager({
        ...EMPTY_DOWNLOAD_MANAGER,
        visible: true,
        status: 'server',
        totalCount: serverZip.count,
        totalBytes: serverZip.bytes,
      });
      startServerZip(serverZip.url);
      recordPhotoDownloads(serverZip.count, targets.map((p) => p.key), { source: 'bulk', bulkStart: true });
      if (allowReviews && askReviewAfterDownload) {
        setReviewNudge(true);
        window.setTimeout(() => setReviewNudge(false), 1800);
      }
      return;
    }

    // Otherwise the page builds the ZIP itself.
    const queue = createDownloadQueue(targets);
    const onPhone = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 768px)').matches;
    const partLimitBytes = onPhone ? ZIP_PART_LIMIT_MOBILE : ZIP_PART_LIMIT_DESKTOP;
    queue.zip = createZipSession({
      baseName: zipName,
      partLimitBytes,
      multiPart: queue.totalBytes > partLimitBytes,
    });
    downloadQueueRef.current = queue;
    await runDownloadSession(queue);
  };

  const handleStopDownload = useCallback(() => {
    const queue = downloadQueueRef.current;
    if (!queue) return;
    queue.stopRequested = true;
    downloadAbortRef.current?.abort();
  }, []);

  const handleResumeDownload = useCallback(() => {
    const queue = downloadQueueRef.current;
    if (!queue || downloadRunnerActiveRef.current) return;
    queue.stopRequested = false;
    void runDownloadSession(queue);
  }, [runDownloadSession]);

  const handleRetryFailedDownloads = useCallback(() => {
    const previousQueue = downloadQueueRef.current;
    const failedItems = previousQueue?.failures?.map((failure) => failure.item).filter(Boolean) || [];
    if (!previousQueue || failedItems.length === 0 || downloadRunnerActiveRef.current) return;

    const retryQueue = createDownloadQueue(failedItems, {
      completedCount: previousQueue.completedCount,
      completedBytes: previousQueue.completedBytes,
      totalCount: previousQueue.totalCount,
      totalBytes: previousQueue.totalBytes,
    });
    // Retried photos go into a new, numbered archive of the same download.
    retryQueue.zip = previousQueue.zip;
    downloadQueueRef.current = retryQueue;
    void runDownloadSession(retryQueue);
  }, [runDownloadSession]);

  const handleUnlockGallery = useCallback(async () => {
    if (!galerie?.id || !isPasswordProtected) return;
    const typedPassword = String(privacyPasswordInput || '').trim();
    if (!typedPassword) {
      setPrivacyError(tt('cg.enter_password'));
      return;
    }

    try {
      const verifyFn = httpsCallable(functions, 'verifyGalleryPassword');
      const result = await verifyFn({ galleryId: galerie.id, password: typedPassword });
      const token = result?.data?.token;
      if (!token) {
        setPrivacyError(tt('cg.parola_incorecta'));
        return;
      }

      try {
        sessionStorage.setItem(getGalleryUnlockStorageKey(galerie.id), token);
      } catch (_) {
      }

      setPrivacyError('');
      setPrivacyUnlocked(true);
      setLoading(true);
      try {
        await loadGalleryPhotos(galerie);
      } catch (loadError) {
        console.error(loadError);
        setErrorKind('load');
        setEroare(tt('cg.load_failed_text'));
      }
    } catch (err) {
      const msg = err?.code === 'functions/permission-denied'
        ? tt('cg.parola_incorecta')
        : (err?.code === 'functions/resource-exhausted'
            ? tt('cg.prea_multe_incercari_incearca_din')
            : tt('cg.nu_am_putut_verifica_parola'));
      setPrivacyError(msg);
    } finally {
      setLoading(false);
    }
  }, [galerie, isPasswordProtected, loadGalleryPhotos, privacyPasswordInput]);

  const handleSubmitReview = useCallback(async (event) => {
    event.preventDefault();
    if (!allowReviews || !galerie?.id || reviewSubmitting) return;

    const cleanName = String(reviewName || '').trim();
    const cleanMessage = String(reviewText || '').trim();
    if (!cleanName) {
      alert(tt('cg.introdu_numele_tau'));
      return;
    }
    if (!cleanMessage) {
      alert(tt('cg.write_review_msg'));
      return;
    }

    setReviewSubmitting(true);
    try {
      await galleriesService.submitGalleryReview(galerie.id, {
        name: cleanName,
        message: cleanMessage,
      });
      setReviewSubmitted(true);
      setReviewText('');
    } catch (error) {
      console.error(error);
      alert(tt('cg.nu_am_putut_salva_recenzia'));
    } finally {
      setReviewSubmitting(false);
    }
  }, [allowReviews, galerie?.id, reviewName, reviewSubmitting, reviewText]);

  // Lightbox plugins — no Thumbnails on mobile (they stack vertically and break layout)
  const lightboxPlugins = isMobile ? [Zoom] : [Zoom, Thumbnails];

  if (!slug && !galleryId && !resolvedGalleryId) return null;

  // Loading state
  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#fff', fontFamily: "'Jost', sans-serif" }}>
        <p style={{ margin: '0 0 12px' }}><span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#2b2a28',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span></p>
        <p style={{ fontSize: '13px', color: '#a8a299', fontWeight: 300 }}>{tt('cg.se_incarca_galeria')}</p>
      </div>
    );
  }

  // Public brand and contacts of the photographer, for a gallery that is closed.
  const getPhotographer = async () => {
    const ownerId = galerie?.userId || await galleriesService.getSlugOwnerId(slug);
    return ownerId ? sitesService.getProfile(ownerId) : null;
  };

  if (eroare) {
    return (
      <GalleryUnavailable
        kind={errorKind}
        message={eroare}
        getPhotographer={getPhotographer}
        onRetry={() => setReloadKey((key) => key + 1)}
        whatsappDigits={whatsappDigits}
      />
    );
  }

  if (!galerie) return null;

  if (isPasswordProtected && !privacyUnlocked) {
    return (
      <div className="cg-root">
        <div className="cg-privacy-shell">
          <div className="cg-privacy-card">
            <p className="cg-privacy-brand"><span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#2b2a28',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span></p>
            <h2 className="cg-privacy-title">{tt('cg.galerie_protejata')}</h2>
            <p className="cg-privacy-subtitle">{tt('cg.introdu_parola_primita_de_la')}</p>
            <input
              type="password"
              value={privacyPasswordInput}
              onChange={(e) => {
                setPrivacyPasswordInput(e.target.value);
                if (privacyError) setPrivacyError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleUnlockGallery();
                }
              }}
              className="cg-privacy-input"
              placeholder={tt('cg.parola_galerie')}
              autoFocus
            />
            {privacyError ? <p className="cg-privacy-error">{privacyError}</p> : null}
            <div className="cg-privacy-actions">
              <button type="button" className="cg-privacy-btn cg-privacy-btn--ghost" onClick={() => navigate('/')}>
                {tt('cg.acasa')}
              </button>
              <button type="button" className="cg-privacy-btn" onClick={handleUnlockGallery}>
                {tt('cg.deschide_galeria')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const coverImageUrl = galerie.coverUrl || coverMediumUrl || coverThumbUrl;
  const coverIsBlurred = !galerie.coverUrl && coverThumbUrl && !coverMediumUrl;
  // When the gallery stops being available, shown to the client under the title.
  const expiryInfo = galleryExpiryInfo(galerie?.expiryDate ?? galerie?.dataExpirare);
  const expiryLabel = !expiryInfo
    ? ''
    : !expiryInfo.soon
      ? tt('cg.expires_on', { date: expiryInfo.date.toLocaleDateString(getLocale().lang === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'short', year: 'numeric' }) })
      : expiryInfo.daysLeft === 0
        ? tt('cg.expires_today')
        : expiryInfo.daysLeft === 1
          ? tt('cg.expires_tomorrow')
          : tt('cg.expires_in_days', { n: expiryInfo.daysLeft });
  const coverPhotoCount = photosLoading && poze.length === 0 ? Math.max(0, Number(galerie?.poze || 0)) : poze.length;
  const subtitleText = gallerySubtitle(galerie);
  const coverFocalPoint = galerie?.coverFocalPoint;
  const rawGridLayout = galerie?.gridLayout || '4col';
  const gridLayout = rawGridLayout === '2col' ? '4col' : rawGridLayout;
  const coverObjectPosition = (Number.isFinite(Number(coverFocalPoint?.x)) && Number.isFinite(Number(coverFocalPoint?.y)))
    ? Math.max(0, Math.min(100, Number(coverFocalPoint.x))) + '% ' + Math.max(0, Math.min(100, Number(coverFocalPoint.y))) + '%'
    : 'center';
  const pozeVizibile = pozeAfisate.slice(0, visibleCount);
  const clientGallerySections = buildVisibleFolderSections({
    folders: clientFolders,
    allPhotos: pozeAfisate,
    visiblePhotos: pozeVizibile,
    visibleCount,
  });
  const favCount = allFavoriteKeys.length;
  const selectionFinalizedDate = selectionFinalizedAt?.toDate?.() || (selectionFinalizedAt ? new Date(selectionFinalizedAt) : null);
  const selectionFinalizedLabel = selectionFinalizedDate && !Number.isNaN(selectionFinalizedDate.getTime())
    ? selectionFinalizedDate.toLocaleDateString(getLocale().lang === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  // Photo count per folder, shown small next to each folder tab.
  // Counts what is shown (all photos, or the favorites when only those are on).
  const folderPhotoCounts = new Map();
  if (clientFolders.length > 1) {
    clientFolders.forEach((folder) => folderPhotoCounts.set(folder.id, 0));
    pozeAfisate.forEach((photo) => {
      if (folderPhotoCounts.has(photo?.folderId)) {
        folderPhotoCounts.set(photo.folderId, folderPhotoCounts.get(photo.folderId) + 1);
      }
    });
  }
  const activeClientFolder = clientFolders.find((folder) => folder.id === effectiveActiveClientFolderId) || null;
  const activeClientFolderName = activeClientFolder?.name || '';
  const isArchived = galerie?.status === 'archived';
  const isExpired = isGalleryExpired(galerie);

  if (isArchived || isExpired) {
    return <GalleryUnavailable kind="closed" getPhotographer={getPhotographer} whatsappDigits={whatsappDigits} />;
  }

  return (
    <div className="cg-root">

      {/* ── COVER CINEMATIC ── */}
      <div className={`cg-cover cg-cover--enter ${!coverVisible ? 'cg-cover--hidden' : ''}`}>
        {/* Dark background first, then the photo fades in over it (no jumps). */}
        <div className="cg-cover-fallback" />
        <GalleryCoverImage
          imageUrl={coverImageUrl}
          previewUrl={galerie.coverUrl ? null : coverThumbUrl}
          isPreviewOnly={coverIsBlurred}
          objectPosition={coverObjectPosition}
        />

        <div className="cg-cover-overlay">
          {/* Brand logo */}
          {showNameWebsiteOnCover && (profile.logoPreviewUrl || profile.brandName) && (
            <div className="cg-cover-brand">
              {(profile.logoLightPreviewUrl || profile.logoPreviewUrl) ? (
                <img src={profile.logoLightPreviewUrl || profile.logoPreviewUrl} alt={profile.brandName || 'Logo'} className="cg-cover-logo" />
              ) : (
                <span className="cg-cover-brand-name">{profile.brandName}</span>
              )}
            </div>
          )}

          {/* Title */}
          <div className="cg-cover-center">
            <h1 className="cg-cover-title">{galerie.nume}</h1>
            {subtitleText && <p className="cg-cover-subtitle">{subtitleText}</p>}
            {(galerie.dataEveniment || galerie.data) && (() => {
              const raw = galerie.dataEveniment || galerie.data;
              const d = raw?.toDate ? raw.toDate() : new Date(raw);
              if (isNaN(d.getTime())) return null;
              const formatted = d.toLocaleDateString(getLocale().lang === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
              return <p className="cg-cover-meta" style={{ color: '#fff', marginTop: '10px' }}>{formatted}</p>;
            })()}
            <button onClick={handleEnterGallery} className="cg-cover-btn">
              {tt('cg.deschide_galeria')}
              <ChevronDown size={16} strokeWidth={1.5} />
            </button>
          </div>

          {/* Photo count */}
          <div className="cg-cover-count">
            {coverPhotoCount === 1 ? tt('cg.n_photos_one') : tt('cg.n_photos', { n: coverPhotoCount })}
          </div>
        </div>
      </div>

      {/* ── MAIN ── */}
      <div ref={contentRef} className={`cg-main ${coverVisible ? 'cg-main--hidden' : ''}`}>

        <>
        {/* Sticky Toolbar */}
        <div className={`cg-toolbar cg-toolbar--fine is-title-shown${toolbarCompact ? ' is-compact' : ''}`}>
          <div className="cg-toolbar-row">
            <div className="cg-toolbar-studio">{profile.brandName || ''}</div>
            <div className="cg-toolbar-title">
              {galerie.nume}
              {(galerie.dataEveniment || galerie.data) && (() => {
                const raw = galerie.dataEveniment || galerie.data;
                const d = raw?.toDate ? raw.toDate() : new Date(raw);
                if (isNaN(d.getTime())) return null;
                const formatted = d.toLocaleDateString(getLocale().lang === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric' });
                return <span className="cg-toolbar-date">{formatted}</span>;
              })()}
            </div>
            <div className="cg-toolbar-right">
              {visibleClientName && (
                <div className="cg-client-name-indicator">
                  <span>{tt('cg.buna_visibleclientname', { v0: visibleClientName })}</span>
                  <button
                    type="button"
                    className="cg-client-name-clear"
                    onClick={handleClearClientName}
                    aria-label={tt('cg.sterge_numele_clientului')}
                    title={tt('cg.sterge_numele')}
                  >
                    ✕
                  </button>
                </div>
              )}
              {allowPhotoSelection && (
                <button
                  type="button"
                  onClick={() => setDoarFavorite(!doarFavorite)}
                  className={`cg-toolbar-btn cg-toolbar-btn--favorites ${doarFavorite ? 'cg-toolbar-btn--active' : ''}`}
                  aria-pressed={doarFavorite}
                >
                  <Heart
                    size={16}
                    strokeWidth={1.6}
                    fill={doarFavorite ? (profile.accentColor || '#2b2a28') : 'none'}
                    style={{ color: doarFavorite ? (profile.accentColor || '#2b2a28') : '#6f6a63' }}
                  />
                  <span>{tt('cg.favorites')}</span>
                  {favCount > 0 && (
                    <span className={`cg-toolbar-fav-badge ${countPop ? "cg-count-pop" : ""}`}>
                      ({favCount})
                    </span>
                  )}
                </button>
              )}

              {showShareButton && (
                <button type="button" onClick={handleShare} className="cg-toolbar-btn">
                  <Share2 size={16} strokeWidth={1.6} />
                  <span>{tt('cg.distribuie')}</span>
                </button>
              )}

              {expiryLabel && expiryInfo.soon && (
                <span className={`cg-toolbar-expiry${expiryInfo.soon ? ' is-soon' : ''}`}>{expiryLabel}</span>
              )}

              {allowOriginalDownloads && (
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloadingAll}
                  className="cg-toolbar-btn cg-toolbar-btn--download"
                >
                  <Download size={16} strokeWidth={1.6} />
                  <span>{downloadingAll ? tt('cg.se_descarca') : (doarFavorite ? tt('cg.download_selection_short') : tt('cg.descarca'))}</span>
                </button>
              )}
            </div>
          </div>
          {clientFolders.length > 1 && (
              <div className="cg-toolbar-left">
                <div className="cg-toolbar-tabs" role="tablist" aria-label={tt('cg.foldere_galerie')}>
                  {clientFolders.map((folder) => (
                    <button
                      key={folder.id}
                      ref={(node) => {
                        if (node) clientFolderTabRefs.current.set(folder.id, node);
                        else clientFolderTabRefs.current.delete(folder.id);
                      }}
                      type="button"
                      className={`cg-tab-all ${effectiveActiveClientFolderId === folder.id ? 'is-active' : ''}`}
                      onClick={() => handleClientFolderTabClick(folder.id)}
                      aria-pressed={effectiveActiveClientFolderId === folder.id}
                    >
                      {folder.name}
                      {folderPhotoCounts.has(folder.id) && (
                        <span className="cg-tab-count">{folderPhotoCounts.get(folder.id)}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
          )}
        </div>

        {/* The expiry shows only in the last days; on phones, under the bar. */}
        {expiryLabel && expiryInfo.soon && (
          <p className="cg-expiry-note">{expiryLabel}</p>
        )}

        {allowPhotoSelection && doarFavorite && (
          <button
            type="button"
            className="cg-favorites-back"
            onClick={() => {
              setDoarFavorite(false);
              window.requestAnimationFrame(() => {
                contentRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
              });
            }}
          >
            ← {tt('cg.back_to_all_photos')}
          </button>
        )}
        {allowPhotoSelection && doarFavorite && (
          <p className="cg-favorites-heading">
            {favCount === 1 ? tt('cg.your_favorites_one') : tt('cg.your_favorites', { n: favCount })}
          </p>
        )}
        {/* The client takes their chosen photos with them, in a ZIP like the whole gallery. */}
        {allowPhotoSelection && doarFavorite && allowOriginalDownloads && activeFavoriteKeys.length > 0 && (
          <button
            type="button"
            className="cg-favorites-download"
            onClick={handleDownload}
            disabled={downloadingAll}
          >
            <Download size={15} strokeWidth={1.6} />
            {downloadingAll
              ? tt('cg.se_descarca')
              : (activeFavoriteKeys.length === 1 ? tt('cg.download_selection_one') : tt('cg.download_selection', { n: activeFavoriteKeys.length }))}
          </button>
        )}

        {canEditSelection && doarFavorite && numeSelectie && favCount > 0 && (
          <button type="button" className="cg-other-device" onClick={handleContinueElsewhere}>
            {tt('cg.other_device')}
          </button>
        )}

        {allowPhotoSelection && doarFavorite && normalizedSelectionLists.length > 0 && (
          <div className="cg-favorite-lists-bar" role="tablist" aria-label={tt('cg.liste_favorite')}>
            {normalizedSelectionLists.map((list) => {
              const isActive = activeSelectionList?.id === list.id;
              const isEditing = editingFavoriteListId === list.id;
              return (
                <div key={list.id} className="cg-favorite-list-shell">
                  {isEditing ? (
                    <input
                      autoFocus
                      type="text"
                      value={editingFavoriteListName}
                      className="cg-favorite-list-input"
                      onChange={(event) => setEditingFavoriteListName(event.target.value)}
                      onBlur={() => handleRenameFavoriteList(list.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          handleRenameFavoriteList(list.id);
                        }
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          setEditingFavoriteListId(null);
                          setEditingFavoriteListName('');
                        }
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`cg-favorite-list-tab ${isActive ? 'is-active' : ''}`}
                      onClick={() => setActiveSelectionListId(list.id)}
                      aria-pressed={isActive}
                    >
                      <span>{selectionListLabel(list)}</span>
                      <span className="cg-favorite-list-count">{list.keys?.length || 0}</span>
                    </button>
                  )}
                  {canEditSelection && (
                    <button
                      type="button"
                      className="cg-favorite-list-menu-toggle"
                      aria-label={tt('cg.actiuni_pentru_lista_list_name', { v0: list.name })}
                      onClick={() => {
                        setFavoriteMenuState(null);
                        setCreatingFavoriteList(false);
                        setNewFavoriteListName('');
                        setFavoriteListMenuId((prev) => (prev === list.id ? null : list.id));
                      }}
                    >
                      ⋯
                    </button>
                  )}
                  {canEditSelection && favoriteListMenuId === list.id && (
                    <div className="cg-favorite-list-menu">
                      <button type="button" className="cg-favorite-list-menu-item" onClick={() => handleStartRenameFavoriteList(list.id)}>
                        {tt('cg.redenumeste')}
                      </button>
                      <button type="button" className="cg-favorite-list-menu-item is-danger" onClick={() => handleDeleteFavoriteList(list.id)}>
                        {tt('cg.sterge_lista')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {/* Separate lists (e.g. Album, Canvas) are optional, made here. */}
            {canEditSelection && numeSelectie && (
              creatingFavoriteList && !favoriteMenuState ? (
                <input
                  ref={newFavoriteListInputRef}
                  autoFocus
                  type="text"
                  value={newFavoriteListName}
                  placeholder={tt('cg.nume_lista')}
                  className="cg-favorite-list-input"
                  onChange={(event) => setNewFavoriteListName(event.target.value)}
                  onBlur={() => handleBlurFavoriteListCreation(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleConfirmFavoriteListCreation(null);
                    }
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      handleCancelFavoriteListCreation();
                    }
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="cg-favorite-list-tab cg-favorite-list-new"
                  onClick={() => { setFavoriteMenuState(null); handleStartFavoriteListCreation(); }}
                >
                  {tt('cg.lista_noua')}
                </button>
              )
            )}
          </div>
        )}

        {/* The big send bar sits above the photos only in Favourites (or once sent):
            in the full gallery it appeared with the first heart and pushed every
            photo down (Safari does not correct for it). */}
        {allowPhotoSelection && numeSelectie && favCount > 0 && (doarFavorite || selectionLocked) && (
          <div className={`cg-selection-submit-bar${selectionLocked ? ' is-finalized' : ''}`}>
            <div className="cg-selection-submit-copy">
              {selectionLocked ? <CheckCircle2 size={21} aria-hidden="true" /> : <Send size={20} aria-hidden="true" />}
              <div>
                <strong>{selectionLocked ? tt('cg.selectia_a_fost_trimisa_fotografului') : (favCount === 1 ? tt('cg.n_selected_one') : tt('cg.n_selected', { n: favCount }))}</strong>
                <span>
                  {selectionLocked
                    ? (selectionFinalizedLabel ? tt('cg.locked_since', { date: selectionFinalizedLabel }) : tt('cg.locked'))
                    : tt('cg.verifica_fotografiile_apoi_trimite_selectia')}
                </span>
              </div>
            </div>
            {!selectionLocked && (
              <button type="button" onClick={handleOpenFinalizeSelection}>
                {tt('cg.trimite_selectia')}
                <Send size={15} aria-hidden="true" />
              </button>
            )}
            {selectionLocked && <LockKeyhole size={18} className="cg-selection-lock-icon" aria-hidden="true" />}
          </div>
        )}

        {/* Gallery Grid */}
        <div className="cg-gallery">
          {pozeAfisate.length === 0 ? (
            <div className="cg-empty">
              {photosLoading ? tt('cg.se_incarca_fotografiile') : doarFavorite
                ? (favCount === 0
                    ? tt('cg.favorites_empty_hint')
                    : tt('cg.list_empty', { name: selectionListLabel(activeSelectionList) }))
                : (!clientFolders.length
                    ? tt('cg.galeria_este_goala')
                    : tt('cg.folder_empty', { name: activeClientFolderName || '' }))}
            </div>
          ) : (
            <>
              {/* In Favourites, folders without chosen photos are left out. */}
              {clientGallerySections
                .filter((section) => !doarFavorite || section.photos.length > 0)
                .map((section, sectionIndex) => (
                <section
                  key={section.id}
                  ref={(node) => {
                    if (node) clientFolderSectionRefs.current.set(section.id, node);
                    else clientFolderSectionRefs.current.delete(section.id);
                  }}
                  className="cg-folder-section"
                  data-folder-id={section.id}
                >
                  {/* The first folder's name is right above, in the tabs; the next
                      ones get a slim divider so the client sees where they start. */}
                  {section.id !== 'all' && clientGallerySections.length > 1 && sectionIndex > 0 && (
                    <div className="cg-folder-section-header cg-folder-divider">
                      <h2>{section.name}</h2>
                    </div>
                  )}

                  {section.photos.length > 0 ? (
                    <Masonry
                      breakpointCols={
                        // Every screen width shows a difference between the two:
                        // 4 / 3 / 2 columns (computer / tablet / phone) or 3 / 2 / 1.
                        gridLayout === '4col'
                          ? { default: 4, 1100: 3, 640: 2 }
                          : { default: 3, 1100: 2, 640: 1 }
                      }
                      className="cg-masonry"
                      columnClassName="cg-masonry-col"
                    >
                      {section.photos.map((poza) => (
                        <LazyGalleryImage
                          key={poza.key}
                          pozaKey={poza.key}
                          quality={gridLayout === '4col' ? 'thumb' : 'medium'}
                          keepLoaded={lightboxOpen}
                          isFav={allFavoriteKeySet.has(poza.key)}
                          onFavoriteClick={handleFavoriteClick}
                          accentColor={profile.accentColor}
                          allowPhotoSelection={canEditSelection}
                          allowOriginalDownloads={allowOriginalDownloads}
                          watermarkEnabled={watermarkEnabled}
                          watermarkLabel={watermarkLabel}
                          onDownloaded={recordPhotoDownloads}
                          onRequestDownload={requestPhotoDownload}
                          favoritePicker={favoriteMenuState?.source === 'grid' && favoriteMenuState?.photoKey === poza.key ? {
                            isOpen: true,
                            lists: normalizedSelectionLists,
                            activeListId: activeSelectionList?.id || DEFAULT_SELECTION_LIST_ID,
                            newListName: newFavoriteListName,
                            creatingNewList: creatingFavoriteList,
                            inputRef: newFavoriteListInputRef,
                            onListClick: (listId) => toggleFavoriteWithFeedback(poza.key, numeSelectie, listId),
                            onCreateNewListClick: handleStartFavoriteListCreation,
                            onNewListNameChange: setNewFavoriteListName,
                            onNewListConfirm: () => handleConfirmFavoriteListCreation(poza.key),
                            onNewListBlur: () => handleBlurFavoriteListCreation(poza.key),
                            onNewListCancel: handleCancelFavoriteListCreation,
                          } : null}
                          onClick={() => {
                            const nextIndex = pozeAfisate.findIndex((p) => p.key === poza.key);
                            if (nextIndex < 0) return;
                            revealLightboxControls();
                            setLightboxMemoryWindow(nextIndex);
                            setSelectedImage(nextIndex);
                            setLightboxDownloading(false);
                            seedLightboxSources(nextIndex);
                            void preloadMediumForLightbox(poza.key);
                          }}
                        />
                      ))}
                    </Masonry>
                  ) : section.totalCount === 0 ? (
                    <p className="cg-folder-section-empty">
                      {doarFavorite ? tt('cg.nicio_fotografie_din_acest_folder') : tt('cg.acest_folder_nu_are_fotografii')}
                    </p>
                  ) : null}
                </section>
              ))}
              {visibleCount < pozeAfisate.length && (
                <div ref={loadMoreRef} style={{ height: 1, marginTop: 20 }} aria-hidden="true" />
              )}

              {favoriteMenuState?.source === 'lightbox' && favoriteMenuState?.photoKey && (
                <FavoriteListPicker
                  photoKey={favoriteMenuState.photoKey}
                  className="cg-fav-picker--floating"
                  lists={normalizedSelectionLists}
                  activeListId={activeSelectionList?.id || DEFAULT_SELECTION_LIST_ID}
                  newListName={newFavoriteListName}
                  creatingNewList={creatingFavoriteList}
                  inputRef={newFavoriteListInputRef}
                  onListClick={(listId) => toggleFavoriteWithFeedback(favoriteMenuState.photoKey, numeSelectie, listId)}
                  onCreateNewListClick={handleStartFavoriteListCreation}
                  onNewListNameChange={setNewFavoriteListName}
                  onNewListConfirm={() => handleConfirmFavoriteListCreation(favoriteMenuState.photoKey)}
                  onNewListBlur={() => handleBlurFavoriteListCreation(favoriteMenuState.photoKey)}
                  onNewListCancel={handleCancelFavoriteListCreation}
                />
              )}

              <Lightbox
                open={lightboxOpen}
                className={`mina-lightbox ${allowOriginalDownloads ? 'mina-lightbox--long-press' : ''} ${watermarkEnabled ? 'mina-lightbox--watermark' : ''} ${lightboxControlsVisible ? '' : 'mina-lightbox--controls-hidden'}`}
                close={closeLightbox}
                index={lightboxIndex}
                on={{
                  view: ({ index }) => {
                    setLightboxMemoryWindow(index);
                    seedLightboxSources(index);
                    setSelectedImage(index);
                  },
                  click: toggleLightboxControls,
                }}
                slides={pozeAfisate.map((p) => ({
                  src: resolveLightboxSrc(p.key),
                }))}
                plugins={lightboxPlugins}
                controller={{ closeOnBackdropClick: shouldCloseLightboxOnBackdrop(isMobile), closeOnPullDown: true }}
                styles={{
                  button: { filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.35))' },
                  root: {
                    position: 'fixed',
                    inset: 0,
                    zIndex: 10000,
                    backgroundColor: '#000',
                    '--mina-watermark-text': `"${String(watermarkLabel || 'Mina').replace(/"/g, '\\"')}"`,
                  },
                  container: { position: 'fixed', inset: 0, backgroundColor: '#000' },
                }}
                carousel={{ finite: false, preload: 1 }}
                render={{
                  buttonPrev: isMobile ? () => null : undefined,
                  buttonNext: isMobile ? () => null : undefined,
                }}
                toolbar={{
                  buttons: [
                    ...(allowPhotoSelection
                      ? [
                          <LightboxSelectionCounter
                            key="counter"
                            count={favCount}
                            limit={limit}
                            selectionTitle={selectionTitle}
                            accentColor={profile.accentColor}
                          />,
                        ]
                      : []),
                    ...(canEditSelection
                      ? [
                          <LightboxFavoriteButton
                            key="fav"
                            galerie={galerie}
                            pozeAfisate={pozeAfisate}
                            onFavoriteClick={handleFavoriteClick}
                            onInteract={revealLightboxControls}
                            accentColor={profile.accentColor}
                          />,
                        ]
                      : []),
                    ...(allowOriginalDownloads
                      ? [
                          <LightboxDownloadButton
                            key="dl"
                            pozeAfisate={pozeAfisate}
                            isDownloading={lightboxDownloading}
                            setDownloading={setLightboxDownloading}
                            onInteract={revealLightboxControls}
                            onDownloaded={recordPhotoDownloads}
                            onRequestDownload={requestPhotoDownload}
                          />,
                        ]
                      : []),
                    <LightboxShareButton
                      key="share"
                      pozeAfisate={pozeAfisate}
                      onInteract={revealLightboxControls}
                      onShare={handleSharePhoto}
                    />,
                    'close',
                  ],
                }}
              />
              {lightboxOpen && (
                <div className={`cg-lightbox-position ${lightboxControlsVisible ? '' : 'is-hidden'}`} aria-hidden="true">
                  {lightboxIndex + 1} / {pozeAfisate.length}
                </div>
              )}
              <PhotoSaveSheet
                state={photoSave.state}
                onChoose={photoSave.choose}
                onChange={photoSave.change}
                onSaveReady={photoSave.saveReady}
                onClose={photoSave.close}
              />
              {photoLinkToast && (
                <div className="cg-photo-link-toast" role="status">{tt('cg.photo_link_copied')}</div>
              )}
            </>
          )}
        </div>
        {pozeAfisate.length > 0 && !doarFavorite && (
          <div className="cg-thanks">
            <span className="cg-thanks-word">{tt('cg.thanks')}</span>
            {profile.brandName && <span className="cg-thanks-brand">{profile.brandName}</span>}
          </div>
        )}
        </>

        {allowReviews && (
          <section ref={reviewSectionRef} className={`cg-reviews ${reviewNudge ? 'cg-reviews--nudge' : ''}`}>
            <h3 className="cg-reviews-title">{tt('cg.recenzie')}</h3>
            <p className="cg-reviews-message">{reviewMessage}</p>

            {reviewSubmitted ? (
              <p className="cg-reviews-success">{tt('cg.multumim_pentru_feedback_recenzia_a')}</p>
            ) : (
              <form className="cg-reviews-form" onSubmit={handleSubmitReview}>
                <input
                  type="text"
                  value={reviewName}
                  onChange={(e) => setReviewName(e.target.value)}
                  className="cg-reviews-input"
                  placeholder={tt('cg.numele_tau')}
                />
                <textarea
                  rows="4"
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  className="cg-reviews-textarea"
                  placeholder={tt('cg.scrie_recenzia_ta')}
                />
                <button
                  type="submit"
                  className="cg-reviews-btn"
                  disabled={reviewSubmitting}
                  style={{ background: profile.accentColor || '#2b2a28' }}
                >
                  {reviewSubmitting ? tt('cg.sending') : tt('cg.send_review')}
                </button>
              </form>
            )}
          </section>
        )}

        {/* Footer Brand */}
        <footer className="cg-footer">
          {showBusinessCardWidget && (
            <>
              {/* The name is already signed above ("Mulțumim · name"); only a logo repeats here. */}
              {profile.logoPreviewUrl ? (
                <img src={profile.logoPreviewUrl} alt={profile.brandName} className="cg-footer-logo" />
              ) : (pozeAfisate.length === 0 || doarFavorite) && profile.brandName ? (
                <p className="cg-footer-brand">{profile.brandName}</p>
              ) : null}
              {showNameWebsiteOnCover && profile.websiteUrl && (
                <a href={normalizeUrl(profile.websiteUrl)} className="cg-footer-website" target="_blank" rel="noreferrer">
                  {profile.websiteUrl.replace(/^https?:\/\//, '')}
                </a>
              )}
              {/* Contact buttons; the photographer can turn them off for all galleries (Brand). */}
              {profile.showContacts !== false && (profile.whatsappNumber || profile.instagramUrl || profile.emailContact) && (
                <div className="cg-footer-social">
                  {profile.whatsappNumber && (
                    <a href={`https://wa.me/${whatsappDigits(profile.whatsappNumber)}`} target="_blank" rel="noopener noreferrer" className="cg-footer-social-btn" title="WhatsApp" style={{ background: '#2b2a28' }}>
                      <MessageCircle size={20} strokeWidth={1.5} />
                    </a>
                  )}
                  {profile.instagramUrl && (
                    <a href={profile.instagramUrl.startsWith('http') ? profile.instagramUrl : `https://instagram.com/${profile.instagramUrl.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer" className="cg-footer-social-btn" title="Instagram" style={{ background: '#2b2a28' }}>
                      <Instagram size={20} strokeWidth={1.5} />
                    </a>
                  )}
                  {profile.emailContact && (
                    <a href={`mailto:${profile.emailContact}`} className="cg-footer-social-btn" title="Email" style={{ background: '#2b2a28' }}>
                      <Mail size={20} strokeWidth={1.5} />
                    </a>
                  )}
                </div>
              )}
            </>
          )}
          {/* Every gallery sent is a small showcase for Mina: the line leads to Mina. */}
          <a href="/" className="cg-footer-copy cg-footer-copy-link">
            {tt('cg.galerie_creata_cu_mina')}
          </a>
        </footer>
      </div>

      {/* Full gallery: a small floating pill leads to Favourites, where the
          selection is sent. It takes no room, so nothing moves. */}
      {allowPhotoSelection && numeSelectie && favCount > 0 && !doarFavorite && !selectionLocked
        && !lightboxOpen && !coverVisible && (
        <button
          type="button"
          className="cg-fav-pill"
          onClick={() => {
            setDoarFavorite(true);
            window.requestAnimationFrame(() => {
              contentRef.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
            });
          }}
        >
          <Heart size={15} strokeWidth={1.6} fill="currentColor" aria-hidden="true" />
          <span>{favCount === 1 ? tt('cg.fav_pill_one') : tt('cg.fav_pill', { n: favCount })}</span>
        </button>
      )}

      {/* On the page itself, so it also shows above the large photo view. */}
      {favToast && createPortal(
        <div className={`cg-fav-toast${lightboxOpen ? ' cg-fav-toast--light' : ''}${favToast.long ? ' cg-fav-toast--long' : ''}`} role="status">
          <span>{favToast.text}</span>
          {favToast.undo && (
            <button type="button" onClick={handleUndoFavorite}>{tt('cg.undo')}</button>
          )}
        </div>,
        document.body
      )}

      {showScrollTopButton && (
        <button
          type="button"
          className="cg-scroll-top-btn"
          onClick={handleScrollToTop}
          aria-label={tt('cg.mergi_la_inceputul_paginii')}
        >
          <ChevronUp size={16} strokeWidth={1.8} />
        </button>
      )}

      {downloadManager.visible && downloadManager.status === 'server' && (
        <aside className="cg-download-manager" aria-live="polite" aria-label={tt('cg.starea_descarcarii_galeriei')}>
          <div className="cg-download-manager-head">
            <div>
              <h3>{tt('cg.dl_server_title')}</h3>
              <p>{galerie?.nume || tt('cg.galerie_mina')}</p>
            </div>
          </div>
          <div className="cg-download-manager-body">
            <div className="cg-download-manager-progress-copy">
              <strong>{tt('cg.dl_server_summary', { n: downloadManager.totalCount })}</strong>
              <span>{formatDownloadBytes(downloadManager.totalBytes)}</span>
            </div>
            <p className="cg-download-manager-note">{tt('cg.dl_server_note')}</p>
            <div className="cg-download-manager-actions">
              <button type="button" className="is-primary" onClick={() => setDownloadManager((prev) => ({ ...prev, visible: false }))}>{tt('cg.inchide')}</button>
            </div>
          </div>
        </aside>
      )}

      {downloadManager.visible && downloadManager.status !== 'server' && (
        <aside
          className={`cg-download-manager ${downloadManager.collapsed ? 'is-collapsed' : ''}`}
          aria-live="polite"
          aria-label={tt('cg.starea_descarcarii_galeriei')}
        >
          {downloadManager.collapsed ? (
            <button
              type="button"
              className="cg-download-manager-collapsed"
              onClick={() => setDownloadManager((prev) => ({ ...prev, collapsed: false }))}
            >
              <span className="cg-download-manager-icon"><Download size={15} /></span>
              <span className="cg-download-manager-collapsed-copy">
                <strong>
                  {downloadManager.status === 'complete'
                    ? tt('cg.descarcarea_s_a_incheiat')
                    : downloadManager.status === 'warning'
                      ? tt('cg.descarcare_incompleta')
                      : downloadManager.status === 'stopped'
                        ? tt('cg.descarcare_oprita')
                        : tt('cg.se_descarca_galeria')}
                </strong>
                <small>{tt('cg.dl_progress', { done: downloadManager.completedCount, total: downloadManager.totalCount })}</small>
              </span>
              <ChevronUp size={15} />
            </button>
          ) : (
            <>
              <div className="cg-download-manager-head">
                <div>
                  <h3>
                    {downloadManager.status === 'complete'
                      ? tt('cg.descarcarea_s_a_incheiat')
                      : downloadManager.status === 'warning'
                        ? tt('cg.descarcare_incompleta')
                        : downloadManager.status === 'stopped'
                          ? tt('cg.descarcare_oprita')
                          : tt('cg.se_descarca_galeria')}
                  </h3>
                  <p>{galerie?.nume || tt('cg.galerie_mina')}</p>
                </div>
                <button
                  type="button"
                  className="cg-download-manager-minimize"
                  onClick={() => setDownloadManager((prev) => ({ ...prev, collapsed: true }))}
                  aria-label={tt('cg.restrange_progresul_descarcarii')}
                >
                  −
                </button>
              </div>

              <div className="cg-download-manager-body">
                {(downloadManager.status === 'running' || downloadManager.status === 'stopped') && (
                  <>
                    <div className="cg-download-manager-progress-copy">
                      <strong>{tt('cg.dl_progress', { done: downloadManager.completedCount, total: downloadManager.totalCount })}</strong>
                      <span>
                        {tt('cg.dl_bytes', { done: formatDownloadBytes(downloadManager.completedBytes), total: formatDownloadBytes(downloadManager.totalBytes) })}
                      </span>
                    </div>
                    <div className="cg-download-manager-track" aria-hidden="true">
                      <span
                        style={{
                          width: `${downloadManager.totalCount > 0
                            ? Math.min(100, Math.round((downloadManager.completedCount / downloadManager.totalCount) * 100))
                            : 0}%`,
                        }}
                      />
                    </div>
                    {downloadManager.currentName && (
                      <div className="cg-download-manager-current">
                        <span className="cg-download-manager-icon"><Download size={14} /></span>
                        <span>{downloadManager.currentName}</span>
                      </div>
                    )}
                    <p className="cg-download-manager-note">
                      {downloadManager.status === 'stopped'
                        ? tt('cg.poti_relua_descarcarea_de_la')
                        : tt('cg.poti_continua_sa_rasfoiesti_galeria')}
                    </p>
                    <div className="cg-download-manager-actions">
                      {downloadManager.status === 'running' ? (
                        <button type="button" onClick={handleStopDownload}>{tt('cg.opreste')}</button>
                      ) : (
                        <button type="button" className="is-primary" onClick={handleResumeDownload}>{tt('cg.reia_descarcarea')}</button>
                      )}
                    </div>
                  </>
                )}

                {downloadManager.status === 'complete' && (
                  <>
                    <div className="cg-download-manager-result is-success">
                      <CheckCircle2 size={20} />
                      <span><strong>{tt('cg.dl_sent', { n: downloadManager.completedCount })}</strong><small>{tt('cg.verifica_folderul_descarcari_al_dispozitivului')}</small></span>
                    </div>
                    <div className="cg-download-manager-actions">
                      <button type="button" className="is-primary" onClick={() => setDownloadManager((prev) => ({ ...prev, visible: false }))}>{tt('cg.inchide')}</button>
                    </div>
                  </>
                )}

                {downloadManager.status === 'warning' && (
                  <>
                    <div className="cg-download-manager-result is-warning">
                      <span className="cg-download-manager-warning-mark">!</span>
                      <span>
                        <strong>{tt('cg.dl_partial', { done: downloadManager.completedCount, total: downloadManager.totalCount })}</strong>
                        <small>{downloadManager.failures.length} {downloadManager.failures.length === 1 ? tt('cg.fotografie_nu_s_a_descarcat') : tt('cg.fotografii_nu_s_au_descarcat')}.</small>
                      </span>
                    </div>
                    <div className="cg-download-manager-actions">
                      <button type="button" onClick={() => setDownloadManager((prev) => ({ ...prev, visible: false }))}>{tt('cg.inchide')}</button>
                      <button type="button" className="is-primary" onClick={handleRetryFailedDownloads}>{tt('cg.retry_n', { n: downloadManager.failures.length })}</button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </aside>
      )}

      {/* ── FINALIZARE SELECȚIE ── */}
      {showFinalizeSelectionModal && (
        <div
          className="cg-modal-overlay"
          onClick={(event) => {
            if (event.target !== event.currentTarget || selectionFinalizing) return;
            setShowFinalizeSelectionModal(false);
            setSelectionFinalizeError('');
          }}
        >
          <div className="cg-modal cg-finalize-modal">
            <span className="cg-finalize-modal-icon" aria-hidden="true"><Send size={20} /></span>
            <h3 className="cg-modal-title">{tt('cg.trimite_selectia_fotografului')}</h3>
            <p className="cg-modal-sub">
              {tt('cg.finalize_you_send')} <strong>{favCount === 1 ? tt('cg.n_photos_one') : tt('cg.n_photos', { n: favCount })}</strong>. {tt('cg.finalize_lock_note')}
            </p>
            <div className="cg-finalize-modal-note">
              {tt('cg.fotograful_primeste_imediat_un_email')}
            </div>
            {allowSelectionComments && (
              <div className="cg-modal-field cg-finalize-comment">
                <label className="cg-modal-label" htmlFor="cg-finalize-comment">{tt('cg.comentariu_optional')}</label>
                <textarea
                  id="cg-finalize-comment"
                  rows="3"
                  maxLength={1000}
                  placeholder={tt('cg.mesaj_pentru_fotograf')}
                  value={commentInputValue}
                  onChange={(event) => setCommentInputValue(event.target.value)}
                  className="cg-modal-input"
                />
              </div>
            )}
            {selectionFinalizeError && <p className="cg-finalize-modal-error">{selectionFinalizeError}</p>}
            <div className="cg-modal-actions">
              <button
                type="button"
                disabled={selectionFinalizing}
                onClick={() => { setShowFinalizeSelectionModal(false); setSelectionFinalizeError(''); }}
                className="cg-modal-btn cg-modal-btn--cancel"
              >
                {tt('cg.mai_verific')}
              </button>
              <button
                type="button"
                disabled={selectionFinalizing}
                onClick={handleFinalizeSelection}
                className="cg-modal-btn cg-modal-btn--confirm"
              >
                {selectionFinalizing ? tt('cg.sending') : tt('cg.da_trimite_selectia')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL NUME ── */}
      {/* Opened on the page itself, so it also shows above the large photo view. */}
      {showNameModal && createPortal(
        <div className="cg-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) closeNameModal(); }}>
          <div className="cg-modal">
            <h3 className="cg-modal-title">{tt('cg.salveaza_selectia')}</h3>
            <p className="cg-modal-sub">
              {tt('cg.introdu_numele_tau_pentru_ca')}
            </p>
            <div className="cg-modal-fields">
              <div className="cg-modal-field">
                <label className="cg-modal-label">{tt('cg.numele_tau')}</label>
                <input
                  autoFocus
                  type="text"
                  placeholder={tt('cg.ex_maria_ionescu')}
                  value={nameInputValue}
                  onChange={(e) => setNameInputValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                  className="cg-modal-input"
                />
              </div>
              {(requiresEmail || emailInputValue) && (
                <div className="cg-modal-field">
                  <label className="cg-modal-label">Email {requiresEmail ? tt('cg.required') : tt('cg.optional')}</label>
                  <input
                    type="email"
                    placeholder={tt('cg.ex_client_email_com')}
                    value={emailInputValue}
                    onChange={(e) => setEmailInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                    className="cg-modal-input"
                  />
                </div>
              )}
              {(requiresPhone || phoneInputValue) && (
                <div className="cg-modal-field">
                  <label className="cg-modal-label">{tt('cg.phone')} {requiresPhone ? tt('cg.required') : tt('cg.optional')}</label>
                  <input
                    type="text"
                    placeholder={tt('cg.ex_07xxxxxxxx')}
                    value={phoneInputValue}
                    onChange={(e) => setPhoneInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                    className="cg-modal-input"
                  />
                </div>
              )}
              {(requiresAdditionalInfo || additionalInfoInputValue) && (
                <div className="cg-modal-field">
                  <label className="cg-modal-label">{tt('cg.additional_info')} {requiresAdditionalInfo ? tt('cg.required') : tt('cg.optional')}</label>
                  <textarea
                    rows="3"
                    placeholder={tt('cg.ex_cod_comanda_preferinte_etc')}
                    value={additionalInfoInputValue}
                    onChange={(e) => setAdditionalInfoInputValue(e.target.value)}
                    className="cg-modal-input"
                  />
                </div>
              )}
              {allowSelectionComments && (
                <div className="cg-modal-field">
                  <label className="cg-modal-label">{tt('cg.comentariu_optional')}</label>
                  <textarea
                    rows="3"
                    placeholder={tt('cg.mesaj_pentru_fotograf')}
                    value={commentInputValue}
                    onChange={(e) => setCommentInputValue(e.target.value)}
                    className="cg-modal-input"
                  />
                </div>
              )}
              {!favoritesSettings?.favoritesName && !galerie?.numeSelectieClient && (
                <div className="cg-modal-field">
                  <label className="cg-modal-label">{tt('cg.numele_selectiei_optional')}</label>
                  <input
                    type="text"
                    placeholder={tt('cg.ex_poze_album_favorite')}
                    value={selectionTitleInputValue}
                    onChange={(e) => setSelectionTitleInputValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                    className="cg-modal-input"
                  />
                </div>
              )}
            </div>
            {nameError && <p className="cg-name-error" role="alert">{nameError}</p>}
            <div className="cg-modal-actions">
              <button
                onClick={closeNameModal}
                className="cg-modal-btn cg-modal-btn--cancel"
              >
                {tt('cg.anuleaza')}
              </button>
              <button onClick={handleSaveName} disabled={nameChecking} className="cg-modal-btn cg-modal-btn--confirm">
                {nameChecking ? tt('cg.checking') : tt('cg.continua')}
              </button>
            </div>
          </div>
        </div>
      , document.body)}

      {/* ── Styles ── */}
      <style>{`

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        .cg-root {
          font-family: 'Jost', -apple-system, sans-serif;
          background: #fcfbf9;
          min-height: 100vh;
          color: #2b2a28;
          -webkit-font-smoothing: antialiased;
          overflow-x: hidden;
          animation: cgPageIn 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }

        /* ── Cover ── */
        .cg-cover {
          position: fixed;
          inset: 0;
          z-index: 50;
          overflow: hidden;
          transition: transform 0.85s cubic-bezier(0.76, 0, 0.24, 1), opacity 0.85s ease;
        }
        .cg-cover--hidden {
          transform: translateY(-100%);
          opacity: 0;
          pointer-events: none;
        }
        .cg-cover-img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
          transition: filter 0.6s ease;
        }
        .cg-cover-img--blurred { filter: blur(12px); transform: scale(1.04); }
        .cg-cover-fallback {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, #2b2a28 0%, #1a1a1a 100%);
        }
        .cg-cover-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(to bottom, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.65) 100%);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 32px 32px 40px;
          color: #fff;
        }
        .cg-cover-brand {
          position: absolute;
          top: 32px;
          left: 0;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          text-align: center;
        }
        .cg-cover-logo {
          height: 36px;
          max-width: 160px;
          object-fit: contain;
          filter: brightness(0) invert(1);
          opacity: 0.9;
        }
        .cg-cover-brand-name {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-style: italic;
          font-size: 1rem;
          font-weight: 400;
          opacity: 0.85;
          letter-spacing: 0.04em;
        }
        .cg-cover-center {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          gap: 16px;
          width: min(92vw, 980px);
          margin: 0 auto;
        }
        .cg-cover-title {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: clamp(2.2rem, 7vw, 5rem);
          font-weight: 400;
          line-height: 1.06;
          letter-spacing: -0.02em;
          color: #fff;
          text-shadow: 0 2px 20px rgba(0,0,0,0.3);
          margin: 0;
        }
        .cg-cover-meta {
          font-family: 'Jost', sans-serif;
          font-size: 0.75rem;
          font-weight: 400;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          opacity: 0.65;
          margin: 0;
        }
        .cg-cover-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-top: 8px;
          padding: 13px 28px;
          background: rgba(255,255,255,0.15);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border: 1px solid rgba(255,255,255,0.3);
          color: #fff;
          border-radius: 100px;
          font-family: 'Jost', sans-serif;
          font-size: 15px;
          font-weight: 400;
          cursor: pointer;
          transition: background 0.2s, border-color 0.2s;
          letter-spacing: 0.01em;
        }
        .cg-cover-btn:hover {
          background: rgba(255,255,255,0.22);
          border-color: rgba(255,255,255,0.5);
        }
        .cg-cover-count {
          position: absolute;
          left: 50%;
          bottom: 32px;
          transform: translateX(-50%);
          font-family: 'Jost', sans-serif;
          font-size: 12px;
          font-weight: 300;
          opacity: 0.5;
          letter-spacing: 0.04em;
        }

        /* ── Main ── */
        .cg-main {
          opacity: 1;
          transition: opacity 0.8s ease 0.4s;
        }
        .cg-main--hidden {
          opacity: 0;
        }
        .cg-expired-block {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 48px 24px;
          background: #f7f5f1;
        }
        .cg-expired-message {
          font-family: 'Jost', sans-serif;
          font-size: 1.1rem;
          font-weight: 400;
          color: #4a4641;
          text-align: center;
          margin: 0;
          max-width: 360px;
        }
        .cg-privacy-shell {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          background: #f7f5f1;
        }
        .cg-privacy-card {
          width: 100%;
          max-width: 420px;
          background: #fff;
          border: 1px solid rgba(0,0,0,0.08);
          border-radius: 18px;
          box-shadow: 0 18px 48px rgba(0,0,0,0.08);
          padding: 28px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .cg-privacy-brand {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-style: italic;
          color: #2b2a28;
          font-size: 1.25rem;
          margin: 0;
        }
        .cg-privacy-title {
          margin: 0;
          font-family: 'Jost', sans-serif;
          font-size: 1.15rem;
          font-weight: 600;
          color: #2b2a28;
        }
        .cg-privacy-subtitle {
          margin: 0 0 8px;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          line-height: 1.45;
          color: #60636a;
        }
        .cg-privacy-input {
          width: 100%;
          border: 1px solid #ddd7cd;
          border-radius: 11px;
          height: 44px;
          padding: 0 14px;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          outline: none;
          background: #fff;
        }
        .cg-privacy-input:focus {
          border-color: #a8895a;
          box-shadow: 0 0 0 3px rgba(168, 137, 90,0.15);
        }
        .cg-privacy-error {
          margin: 2px 0 0;
          font-family: 'Jost', sans-serif;
          color: #b91c1c;
          font-size: 13px;
        }
        .cg-privacy-actions {
          margin-top: 6px;
          display: flex;
          gap: 10px;
        }
        .cg-privacy-btn {
          border: none;
          border-radius: 999px;
          height: 42px;
          padding: 0 18px;
          background: #2b2a28;
          color: #fff;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
        }
        .cg-privacy-btn--ghost {
          background: #f1f2f6;
          color: #222;
          font-weight: 500;
        }

        /* ── Toolbar ── */
        .cg-toolbar {
          position: sticky;
          top: 0;
          z-index: 40;
          background: #f9f8f6;
          border-bottom: 1px solid rgba(0,0,0,0.06);
          padding: 0 40px;
          height: 52px;
          min-height: 52px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 18px;
        }
        .cg-toolbar-left {
          display: flex;
          align-items: flex-end;
          gap: 18px;
          height: 100%;
          min-width: 0;
          overflow-x: auto;
          scrollbar-width: none;
        }
        .cg-toolbar-left::-webkit-scrollbar {
          display: none;
        }
        .cg-toolbar-tabs {
          display: flex;
          align-items: flex-end;
          gap: 18px;
          height: 100%;
          min-width: 0;
          flex: 0 0 auto;
        }
        .cg-client-name-indicator {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-family: 'Jost', sans-serif;
          font-size: 12px;
          color: #a8a299;
          white-space: nowrap;
          flex: 0 0 auto;
        }
        .cg-client-name-clear {
          border: none;
          background: transparent;
          padding: 0;
          margin: 0;
          font-family: 'Jost', sans-serif;
          font-size: 12px;
          line-height: 1;
          color: #a8a299;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: color 0.15s ease;
        }
        .cg-client-name-clear:hover {
          color: #2b2a28;
        }
        .cg-tab-all {
          border: none;
          border-bottom: 1.5px solid transparent;
          background: none;
          cursor: pointer;
          font-family: 'Jost', sans-serif;
          font-size: 13px;
          font-weight: 400;
          color: #a8a299;
          padding: 0;
          height: 100%;
          display: inline-flex;
          align-items: center;
          margin: 0;
          position: relative;
          letter-spacing: 0.04em;
          white-space: nowrap;
          transition: color 0.15s ease, border-color 0.15s ease;
        }
        .cg-tab-all:hover {
          color: #2b2a28;
        }
        .cg-tab-all.is-active {
          color: #2b2a28;
          border-bottom-color: #2b2a28;
        }
        .cg-toolbar-right {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          justify-content: flex-end;
        }
        .cg-toolbar-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: #fff;
          border: 1px solid rgba(0,0,0,0.1);
          border-radius: 999px;
          cursor: pointer;
          font-family: 'Jost', sans-serif;
          font-size: 13px;
          font-weight: 500;
          color: #6f6a63;
          padding: 9px 14px;
          transition: background 0.15s, border-color 0.15s, color 0.15s;
          white-space: nowrap;
        }
        .cg-toolbar-btn:hover {
          background: #f8f6f2;
          border-color: rgba(0,0,0,0.2);
          color: #2b2a28;
        }
        .cg-toolbar-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .cg-toolbar-btn--active {
          background: #f3f3f3;
          border-color: rgba(0,0,0,0.28);
        }
        .cg-toolbar-fav-badge {
          font-size: 12px;
          font-weight: 600;
          color: #6a6a70;
        }
        .cg-favorite-lists-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          overflow-x: auto;
          padding: 16px 40px 0;
          scrollbar-width: none;
        }
        .cg-favorite-lists-bar::-webkit-scrollbar {
          display: none;
        }
        .cg-selection-submit-bar {
          max-width: 1120px;
          margin: 18px auto 0;
          padding: 16px 18px;
          border: 1px solid rgba(168, 137, 90,0.3);
          border-radius: 16px;
          background: #fffdf8;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
        }
        .cg-selection-submit-bar.is-finalized {
          border-color: rgba(51,126,83,0.24);
          background: #f7fbf8;
        }
        .cg-selection-submit-copy {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          min-width: 0;
          color: #a8895a;
        }
        .cg-selection-submit-bar.is-finalized .cg-selection-submit-copy { color: #337e53; }
        .cg-selection-submit-copy div { min-width: 0; }
        .cg-selection-submit-copy strong,
        .cg-selection-submit-copy span { display: block; }
        .cg-selection-submit-copy strong {
          color: #2b2a28;
          font-size: 13px;
          font-weight: 600;
          margin-bottom: 3px;
        }
        .cg-selection-submit-copy span {
          color: #77777c;
          font-size: 12px;
          line-height: 1.45;
        }
        .cg-selection-submit-bar > button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          flex: 0 0 auto;
          padding: 11px 16px;
          border: none;
          border-radius: 999px;
          background: #2b2a28;
          color: #fff;
          font-family: 'Jost', sans-serif;
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.15s ease;
        }
        .cg-selection-submit-bar > button:hover { background: #363638; transform: translateY(-1px); }
        .cg-selection-lock-icon { flex: 0 0 auto; color: #337e53; }
        .cg-favorite-list-shell {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          flex: 0 0 auto;
        }
        .cg-favorite-list-tab {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 12px;
          border: 1px solid rgba(0,0,0,0.08);
          border-radius: 999px;
          background: #fff;
          color: #5f5f65;
          font-family: 'Jost', sans-serif;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
          white-space: nowrap;
        }
        .cg-favorite-list-tab:hover {
          color: #2b2a28;
          border-color: rgba(0,0,0,0.15);
        }
        .cg-favorite-list-tab.is-active {
          background: #2b2a28;
          border-color: #2b2a28;
          color: #fff;
        }
        .cg-favorite-list-count {
          font-size: 11px;
          opacity: 0.72;
        }
        .cg-favorite-list-menu-toggle {
          width: 28px;
          height: 28px;
          border: none;
          border-radius: 999px;
          background: transparent;
          color: #8d8d94;
          font-size: 16px;
          line-height: 1;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .cg-favorite-list-menu-toggle:hover {
          background: rgba(0,0,0,0.05);
          color: #2b2a28;
        }
        .cg-favorite-list-menu {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          min-width: 148px;
          padding: 6px;
          border-radius: 12px;
          background: rgba(255,255,255,0.98);
          border: 1px solid rgba(0,0,0,0.08);
          box-shadow: 0 18px 36px rgba(0,0,0,0.12);
          display: flex;
          flex-direction: column;
          gap: 2px;
          z-index: 35;
        }
        .cg-favorite-list-menu-item {
          border: none;
          background: transparent;
          text-align: left;
          padding: 9px 10px;
          border-radius: 8px;
          color: #2b2a28;
          font-family: 'Jost', sans-serif;
          font-size: 12px;
          cursor: pointer;
        }
        .cg-favorite-list-menu-item:hover {
          background: #f4f4f7;
        }
        .cg-favorite-list-menu-item.is-danger {
          color: #b42318;
        }
        .cg-favorite-list-input {
          min-width: 140px;
          border: 1px solid rgba(0,0,0,0.12);
          border-radius: 999px;
          padding: 8px 12px;
          background: #fff;
          color: #2b2a28;
          font-family: 'Jost', sans-serif;
          font-size: 12px;
          outline: none;
        }
        .cg-favorite-list-input:focus {
          border-color: rgba(0,0,0,0.22);
          box-shadow: 0 0 0 3px rgba(0,0,0,0.06);
        }
        .cg-scroll-top-btn {
          position: fixed;
          right: 24px;
          bottom: 24px;
          width: 42px;
          height: 42px;
          border: 1px solid rgba(0,0,0,0.08);
          border-radius: 999px;
          background: rgba(255,255,255,0.96);
          color: #2b2a28;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 10px 24px rgba(0,0,0,0.12);
          cursor: pointer;
          z-index: 60;
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          transition: transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
        }
        .cg-scroll-top-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 14px 28px rgba(0,0,0,0.16);
          background: #fff;
        }
        .cg-download-manager {
          position: fixed;
          right: 24px;
          bottom: 24px;
          z-index: 90;
          width: min(390px, calc(100vw - 48px));
          overflow: hidden;
          border: 1px solid rgba(0,0,0,0.08);
          border-radius: 17px;
          background: #fff;
          color: #2f2d2a;
          box-shadow: 0 22px 65px rgba(24,24,26,0.2);
          font-family: 'Jost', sans-serif;
        }
        .cg-download-manager-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 18px;
          padding: 20px 20px 12px;
        }
        .cg-download-manager-head h3 {
          margin: 0;
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: 22px;
          font-weight: 500;
          line-height: 1.1;
        }
        .cg-download-manager-head p {
          margin: 6px 0 0;
          color: #85858a;
          font-size: 12px;
        }
        .cg-download-manager-minimize {
          width: 30px;
          height: 30px;
          flex: 0 0 auto;
          border: 0;
          border-radius: 50%;
          background: #f3f3f2;
          color: #707075;
          font: inherit;
          font-size: 18px;
          cursor: pointer;
        }
        .cg-download-manager-body { padding: 4px 20px 20px; }
        .cg-download-manager-progress-copy {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 9px;
          font-size: 12px;
        }
        .cg-download-manager-progress-copy strong { color: #38383b; font-weight: 600; }
        .cg-download-manager-progress-copy span { color: #9a948b; white-space: nowrap; }
        .cg-download-manager-track {
          height: 5px;
          overflow: hidden;
          border-radius: 99px;
          background: #ecebe9;
        }
        .cg-download-manager-track span {
          display: block;
          height: 100%;
          border-radius: inherit;
          background: #2f2d2a;
          transition: width 220ms ease;
        }
        .cg-download-manager-current {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
          margin-top: 13px;
          color: #737378;
          font-size: 12px;
        }
        .cg-download-manager-current > span:last-child {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .cg-download-manager-icon {
          width: 25px;
          height: 25px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex: 0 0 auto;
          border-radius: 7px;
          background: #f1efec;
          color: #77716a;
        }
        .cg-download-manager-note {
          margin: 13px 0 0;
          color: #9a948b;
          font-size: 11px;
          line-height: 1.45;
        }
        .cg-download-manager-actions {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          margin-top: 17px;
        }
        .cg-download-manager-actions button {
          border: 1px solid #dededa;
          border-radius: 999px;
          background: #fff;
          color: #454549;
          font: inherit;
          font-size: 12px;
          padding: 9px 14px;
          cursor: pointer;
        }
        .cg-download-manager-actions button.is-primary {
          border-color: #2f2d2a;
          background: #2f2d2a;
          color: #fff;
        }
        .cg-download-manager-result {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 13px 14px;
          border-radius: 11px;
          font-size: 12px;
          line-height: 1.4;
        }
        .cg-download-manager-result > svg,
        .cg-download-manager-warning-mark { flex: 0 0 auto; }
        .cg-download-manager-result span { display: grid; gap: 2px; }
        .cg-download-manager-result small { font-size: 11px; }
        .cg-download-manager-result.is-success { background: #f0f6f1; color: #386a46; }
        .cg-download-manager-result.is-warning { background: #fbf4e8; color: #8a642e; }
        .cg-download-manager-warning-mark {
          width: 25px;
          height: 25px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          background: #f2dfbd;
          font-weight: 700;
        }
        .cg-download-manager-collapsed {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 10px;
          border: 0;
          background: #fff;
          color: #2f2d2a;
          padding: 13px 15px;
          font: inherit;
          text-align: left;
          cursor: pointer;
        }
        .cg-download-manager-collapsed-copy {
          flex: 1;
          min-width: 0;
          display: grid;
          gap: 3px;
        }
        .cg-download-manager-collapsed-copy strong { font-size: 12px; font-weight: 600; }
        .cg-download-manager-collapsed-copy small { color: #9a948b; font-size: 11px; }

        /* ── Gallery ── */
        .cg-gallery { padding: 48px 40px 0; }
        .cg-folder-section {
          scroll-margin-top: 68px;
        }
        .cg-folder-section + .cg-folder-section {
          margin-top: 72px;
        }
        .cg-folder-section-header {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 18px;
          margin: 0 0 20px;
          padding-bottom: 12px;
          border-bottom: 1px solid rgba(0,0,0,0.08);
        }
        .cg-folder-section-header h2 {
          margin: 0;
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: clamp(25px, 2.3vw, 34px);
          line-height: 1;
          font-weight: 500;
          letter-spacing: -0.015em;
          color: #2b2a28;
        }
        .cg-folder-section-header span {
          flex: 0 0 auto;
          font-family: 'Jost', sans-serif;
          font-size: 11px;
          font-weight: 400;
          color: #99989b;
        }
        .cg-folder-section-empty {
          margin: 0;
          padding: 22px 0 8px;
          font-family: 'Jost', sans-serif;
          font-size: 13px;
          color: #a8a299;
        }
        .cg-empty {
          text-align: center;
          padding: 80px 24px;
          font-family: 'Jost', sans-serif;
          font-size: 15px;
          font-weight: 300;
          color: #a8a299;
        }
        .cg-masonry { display: flex; margin-left: -6px; width: auto; }
        .cg-masonry-col { padding-left: 6px; background-clip: padding-box; }
        .cg-masonry-col > div { margin-bottom: 6px; }

        /* ── Item ── */
        .cg-item { cursor: pointer; overflow: hidden; border-radius: 6px; }
        .cg-item--far { background: #ece8e1; }
        .cg-item-inner {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: #ece8e1;
        }
        .cg-item-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          opacity: 0;
          transform: scale(1.012);
          transition:
            opacity 0.42s ease,
            transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .cg-item-img--loaded { opacity: 1; transform: scale(1); }
        .cg-item:hover .cg-item-img--loaded { transform: scale(1.018); }
        .cg-item-placeholder {
          position: absolute;
          inset: 0;
          z-index: 0;
          overflow: hidden;
          background: #ece8e1;
          pointer-events: none;
        }
        .cg-item-placeholder::after {
          content: '';
          position: absolute;
          inset: 0;
          transform: translateX(-100%);
          background: linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.52) 50%, transparent 80%);
          animation: cg-gallery-shimmer 1.35s ease-in-out infinite;
        }
        @keyframes cg-gallery-shimmer { to { transform: translateX(100%); } }
        @media (prefers-reduced-motion: reduce) {
          .cg-item-img { transition: none; }
          .cg-item-placeholder::after { animation: none; }
        }
        .cg-item-overlay {
          position: absolute;
          bottom: 0; left: 0; right: 0;
          padding: 20px 14px 14px;
          background: linear-gradient(to top, rgba(0,0,0,0.45) 0%, transparent 100%);
          display: flex;
          align-items: flex-end;
          justify-content: flex-end;
          opacity: 0;
          transition: opacity 0.25s ease;
          pointer-events: none;
        }
        .cg-watermark {
          position: absolute;
          inset: auto 8px 8px auto;
          pointer-events: none;
          font-family: 'Jost', sans-serif;
          font-size: 11px;
          letter-spacing: 0.03em;
          color: rgba(255,255,255,0.9);
          background: rgba(0,0,0,0.28);
          border: 1px solid rgba(255,255,255,0.15);
          border-radius: 999px;
          padding: 3px 8px;
          z-index: 2;
          backdrop-filter: blur(3px);
          -webkit-backdrop-filter: blur(3px);
          text-shadow: 0 1px 1px rgba(0,0,0,0.35);
        }
        .cg-item:hover .cg-item-overlay,
        .cg-item:focus-within .cg-item-overlay,
        .cg-item-overlay--open { opacity: 1; }
        .cg-item-overlay--selected:not(.cg-item-overlay--open) {
          background: transparent;
        }
        .cg-item-overlay--selected:not(.cg-item-overlay--open) .cg-action-btn:not(.cg-action-btn--favorite) {
          opacity: 0;
          pointer-events: none;
        }
        .cg-item:hover .cg-item-overlay--selected,
        .cg-item:focus-within .cg-item-overlay--selected {
          background: linear-gradient(to top, rgba(0,0,0,0.45) 0%, transparent 100%);
        }
        .cg-item:hover .cg-item-overlay--selected .cg-action-btn,
        .cg-item:focus-within .cg-item-overlay--selected .cg-action-btn {
          opacity: 1;
          pointer-events: auto;
        }
        .cg-item-actions { display: flex; gap: 8px; pointer-events: none; }
        .cg-item:hover .cg-item-actions,
        .cg-item:focus-within .cg-item-actions,
        .cg-item-overlay--open .cg-item-actions { pointer-events: auto; }
        .cg-action-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 40px;
          height: 40px;
          border-radius: 50%;
          background: rgba(10,10,12,0.72);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border: 1px solid rgba(255,255,255,0.55);
          box-shadow: 0 4px 14px rgba(0,0,0,0.28);
          cursor: pointer;
          color: rgba(255,255,255,0.9);
          transition: background 0.15s, transform 0.15s, opacity 0.2s;
          -webkit-tap-highlight-color: transparent;
        }
        .cg-action-btn:hover { background: rgba(5,5,7,0.9); transform: scale(1.06); }
        .cg-action-btn--active { color: #a8895a !important; }
        .cg-fav-picker {
          width: min(210px, calc(100% - 20px));
          border-radius: 14px;
          background: rgba(20,20,22,0.92);
          border: 1px solid rgba(255,255,255,0.16);
          box-shadow: 0 18px 32px rgba(0,0,0,0.24);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          overflow: hidden;
          pointer-events: auto;
        }
        .cg-fav-picker--inline {
          position: absolute;
          right: 14px;
          bottom: 60px;
          z-index: 4;
        }
        .cg-fav-picker--floating {
          position: fixed;
          top: max(76px, calc(env(safe-area-inset-top, 0px) + 20px));
          right: 20px;
          z-index: 10030;
          width: min(240px, calc(100vw - 32px));
        }
        .cg-fav-picker-list {
          display: flex;
          flex-direction: column;
          max-height: 220px;
          overflow-y: auto;
        }
        .cg-fav-picker-item {
          border: none;
          background: transparent;
          padding: 11px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          color: rgba(255,255,255,0.88);
          text-align: left;
          cursor: pointer;
          font-family: 'Jost', sans-serif;
        }
        .cg-fav-picker-item:hover,
        .cg-fav-picker-item.is-current {
          background: rgba(255,255,255,0.08);
        }
        .cg-fav-picker-item.is-active .cg-fav-picker-item-name {
          color: #fff;
        }
        .cg-fav-picker-item-name {
          font-size: 13px;
          font-weight: 500;
        }
        .cg-fav-picker-item-meta {
          font-size: 11px;
          color: rgba(255,255,255,0.55);
          white-space: nowrap;
        }
        .cg-fav-picker-create {
          width: 100%;
          border: none;
          border-top: 1px solid rgba(255,255,255,0.12);
          background: transparent;
          color: #fff;
          font-family: 'Jost', sans-serif;
          font-size: 12.5px;
          font-weight: 500;
          padding: 11px 12px;
          text-align: left;
          cursor: pointer;
        }
        .cg-fav-picker-create:hover {
          background: rgba(255,255,255,0.08);
        }
        .cg-fav-picker-new {
          border-top: 1px solid rgba(255,255,255,0.12);
          padding: 12px;
        }
        .cg-fav-picker-input {
          width: 100%;
          border: 1px solid rgba(255,255,255,0.16);
          border-radius: 10px;
          background: rgba(255,255,255,0.1);
          color: #fff;
          padding: 10px 12px;
          font-family: 'Jost', sans-serif;
          font-size: 12.5px;
          outline: none;
        }
        .cg-fav-picker-input::placeholder {
          color: rgba(255,255,255,0.42);
        }
        /* ── Reviews ── */
        .cg-reviews {
          max-width: 760px;
          margin: 40px auto 0;
          padding: 24px;
          border: 1px solid rgba(0,0,0,0.08);
          border-radius: 16px;
          background: #fff;
          box-shadow: 0 10px 24px rgba(0,0,0,0.03);
          transition: box-shadow 0.25s ease, transform 0.25s ease;
        }
        .cg-reviews--nudge {
          box-shadow: 0 0 0 3px rgba(168, 137, 90,0.2), 0 14px 30px rgba(0,0,0,0.07);
          transform: translateY(-2px);
        }
        .cg-reviews-title {
          margin: 0;
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: 1.6rem;
          font-weight: 400;
          color: #2b2a28;
        }
        .cg-reviews-message {
          margin: 10px 0 18px;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          color: #555a62;
          line-height: 1.5;
        }
        .cg-reviews-form {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .cg-reviews-input,
        .cg-reviews-textarea {
          width: 100%;
          border: 1px solid #ddd7cd;
          border-radius: 11px;
          padding: 11px 13px;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          outline: none;
          background: #fff;
        }
        .cg-reviews-input:focus,
        .cg-reviews-textarea:focus {
          border-color: #a8895a;
          box-shadow: 0 0 0 3px rgba(168, 137, 90,0.15);
        }
        .cg-reviews-textarea {
          min-height: 110px;
          resize: vertical;
        }
        .cg-reviews-btn {
          align-self: flex-start;
          border: none;
          border-radius: 999px;
          height: 42px;
          padding: 0 18px;
          color: #fff;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          font-weight: 600;
          cursor: pointer;
        }
        .cg-reviews-btn:disabled {
          opacity: 0.65;
          cursor: wait;
        }
        .cg-reviews-success {
          margin: 0;
          color: #0b7a3d;
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          font-weight: 500;
        }

        /* ── Footer ── */
        .cg-footer {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          padding: 64px 40px 48px;
          margin-top: 48px;
          border-top: 1px solid rgba(0,0,0,0.06);
          text-align: center;
        }
        .cg-footer-logo {
          height: 32px;
          max-width: 120px;
          object-fit: contain;
          opacity: 0.8;
        }
        .cg-footer-brand {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-style: italic;
          font-size: 1.1rem;
          font-weight: 400;
          color: #2b2a28;
          letter-spacing: 0.01em;
        }
        .cg-footer-website {
          font-family: 'Jost', sans-serif;
          font-size: 12.5px;
          font-weight: 300;
          color: #857f77;
          text-decoration: none;
          transition: color 0.15s;
        }
        .cg-footer-website:hover { color: #2b2a28; }
        .cg-footer-social { display: flex; gap: 10px; }
        .cg-footer-social-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 42px;
          height: 42px;
          border-radius: 50%;
          color: #fff;
          text-decoration: none;
          transition: transform 0.2s, opacity 0.2s;
        }
        .cg-footer-social-btn:hover { transform: scale(1.06); opacity: 0.88; }
        .cg-footer-copy {
          font-family: 'Jost', sans-serif;
          font-size: 11px;
          font-weight: 300;
          color: #c0c0c8;
          letter-spacing: 0.02em;
        }
        .cg-footer-copy-link {
          text-decoration: none;
          transition: color 0.15s ease;
        }
        .cg-footer-copy-link:hover {
          color: #8f8f98;
        }

        /* ── Modal ── */
        .cg-modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
          background: rgba(0,0,0,0.45);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
        }
        .cg-modal {
          background: #fff;
          border-radius: 20px;
          padding: 36px 32px;
          width: 100%;
          max-width: 400px;
          box-shadow: 0 24px 80px rgba(0,0,0,0.2);
        }
        .cg-modal-title {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-size: 1.3rem;
          font-weight: 400;
          color: #2b2a28;
          letter-spacing: -0.02em;
          margin: 0 0 10px;
        }
        .cg-modal-sub {
          font-family: 'Jost', sans-serif;
          font-size: 14px;
          font-weight: 300;
          color: #857f77;
          line-height: 1.6;
          margin: 0 0 24px;
        }
        .cg-modal-fields { display: flex; flex-direction: column; gap: 14px; margin-bottom: 24px; }
        .cg-modal-field { display: flex; flex-direction: column; gap: 7px; }
        .cg-modal-label {
          font-family: 'Jost', sans-serif;
          font-size: 11.5px;
          font-weight: 500;
          color: rgba(0,0,0,0.45);
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }
        .cg-modal-input {
          width: 100%;
          padding: 12px 14px;
          border: 1px solid #ece8e1;
          border-radius: 10px;
          font-family: 'Jost', sans-serif;
          font-size: 15px;
          font-weight: 300;
          color: #2b2a28;
          background: #fbfaf7;
          outline: none;
          transition: border-color 0.15s, box-shadow 0.15s;
          box-sizing: border-box;
        }
        .cg-modal-input:focus {
          border-color: #a8895a;
          box-shadow: 0 0 0 3px rgba(168, 137, 90,0.1);
          background: #fff;
        }
        .cg-modal-input::placeholder { color: #a8a299; }
        .cg-modal-actions { display: flex; gap: 10px; }
        .cg-modal-btn {
          flex: 1;
          padding: 13px;
          border: none;
          border-radius: 100px;
          font-family: 'Jost', sans-serif;
          font-size: 14.5px;
          font-weight: 500;
          cursor: pointer;
          transition: background 0.15s;
          letter-spacing: 0.01em;
        }
        .cg-modal-btn--cancel {
          background: #f4f1ec;
          color: #4a4641;
        }
        .cg-modal-btn--cancel:hover { background: #ece8e1; }
        .cg-modal-btn--confirm {
          background: #2b2a28;
          color: #fff;
        }
        .cg-modal-btn--confirm:hover { background: #4a4641; }
        .cg-modal-btn:disabled { opacity: 0.58; cursor: wait; }
        .cg-finalize-modal { max-width: 440px; }
        .cg-finalize-modal-icon {
          width: 42px;
          height: 42px;
          margin-bottom: 18px;
          border-radius: 13px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #8c6d39;
          background: rgba(168, 137, 90,0.12);
        }
        .cg-finalize-modal .cg-modal-sub strong { color: #2b2a28; font-weight: 600; }
        .cg-finalize-modal-note {
          margin: -6px 0 22px;
          padding: 12px 14px;
          border-radius: 12px;
          background: #f6f5f2;
          color: #6f6a63;
          font-size: 12.5px;
          line-height: 1.5;
        }
        .cg-finalize-modal-error {
          margin: -8px 0 18px;
          color: #b42318;
          font-size: 12.5px;
          line-height: 1.45;
        }

        /* ── Animation ── */
        @keyframes cg-spin {
          to { transform: rotate(360deg); }
        }
        @keyframes cgPageIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes selectionCounterPop {
          0% { transform: scale(1); }
          50% { transform: scale(1.18); }
          100% { transform: scale(1); }
        }
        .cg-count-pop { animation: selectionCounterPop 0.4s ease-out; }

        /* ── Tablet ── */
        @media (max-width: 900px) {
          .cg-toolbar { padding: 0 16px; min-height: 52px; height: 52px; }
          .cg-favorite-lists-bar { padding: 14px 16px 0; }
          .cg-selection-submit-bar { margin: 14px 16px 0; }
          .cg-gallery { padding: 28px 16px 0; }
          .cg-footer { padding: 48px 20px 40px; }
          .cg-masonry { margin-left: -6px; }
          .cg-masonry-col { padding-left: 6px; }
          .cg-masonry-col > div { margin-bottom: 6px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .cg-root {
            animation: none;
          }
        }

        /* ── Mobile ── */
        @media (max-width: 600px) {
          .cg-cover-title { font-size: 2rem; }
          .cg-cover-btn { font-size: 14px; padding: 11px 22px; }
          .cg-cover-overlay { padding: 24px 20px 32px; }
          .cg-cover-brand { top: 24px; }
          .cg-cover-count { bottom: 24px; }
          .cg-toolbar { padding: 0 12px; min-height: 52px; height: 52px; }
          .cg-toolbar-left { gap: 14px; flex: 1; }
          .cg-toolbar-tabs { gap: 14px; }
          .cg-tab-all { font-size: 13px; padding: 0; height: 100%; }
          .cg-client-name-indicator { font-size: 12px; }
          .cg-toolbar-btn { padding: 8px 10px; }
          .cg-toolbar-btn > span:not(.cg-toolbar-fav-badge) { display: none; }
          .cg-toolbar-fav-badge { display: inline; }
          .cg-favorite-lists-bar { padding: 12px 12px 0; gap: 8px; }
          .cg-selection-submit-bar {
            margin: 12px 12px 0;
            padding: 14px;
            align-items: stretch;
            flex-direction: column;
            gap: 12px;
          }
          .cg-selection-submit-bar > button { width: 100%; }
          .cg-selection-lock-icon { display: none; }
          .cg-favorite-list-tab { padding: 7px 10px; }
          .cg-favorite-list-menu-toggle { width: 26px; height: 26px; }
          .cg-gallery { padding: 20px 8px 0; }
          .cg-folder-section { scroll-margin-top: 62px; }
          .cg-folder-section + .cg-folder-section { margin-top: 48px; }
          .cg-folder-section-header {
            margin: 0 4px 12px;
            padding-bottom: 9px;
          }
          .cg-folder-section-header h2 { font-size: 24px; }
          .cg-folder-section-header span { font-size: 10px; }
          .cg-masonry { margin-left: -6px; }
          .cg-masonry-col { padding-left: 6px; }
          .cg-masonry-col > div { margin-bottom: 6px; }
          .cg-item { border-radius: 4px; }
          .cg-item-overlay,
          .cg-item-overlay--selected:not(.cg-item-overlay--open) {
            opacity: 0;
            padding: 8px;
            background: transparent;
          }
          .cg-item-overlay--open {
            opacity: 1;
          }
          .cg-item-overlay--selected:not(.cg-item-overlay--open) .cg-action-btn:not(.cg-action-btn--favorite) {
            opacity: 0.42;
            pointer-events: auto;
          }
          .cg-action-btn {
            width: 32px;
            height: 32px;
            opacity: 0.88;
            background: rgba(10,10,12,0.68);
            border-color: rgba(255,255,255,0.48);
            box-shadow: 0 3px 12px rgba(0,0,0,0.24);
          }
          .cg-action-btn svg { width: 16px; height: 16px; }
          .cg-action-btn--active { opacity: 1; background: rgba(20,20,22,0.58); }
          .cg-footer { padding: 40px 16px 32px; margin-top: 32px; }
          .cg-scroll-top-btn {
            right: 16px;
            bottom: 16px;
            width: 40px;
            height: 40px;
          }
          .cg-download-manager {
            right: 10px;
            bottom: 10px;
            width: calc(100vw - 20px);
            border-radius: 15px;
          }
          .cg-download-manager-head { padding: 18px 17px 11px; }
          .cg-download-manager-body { padding: 4px 17px 17px; }
          .cg-download-manager-progress-copy { align-items: flex-start; flex-direction: column; gap: 3px; }
        }

        /* ── Lightbox mobile overrides ── */
        .mina-lightbox.yarl__portal {
          position: fixed !important;
          inset: 0 !important;
          z-index: 10000 !important;
          width: 100vw !important;
          height: 100dvh !important;
          background: #000 !important;
        }
        .mina-lightbox .yarl__container {
          position: fixed !important;
          inset: 0 !important;
          width: 100vw !important;
          height: 100dvh !important;
          background: #000 !important;
          padding-bottom: env(safe-area-inset-bottom, 0px) !important;
        }
        .mina-lightbox .yarl__toolbar {
          padding-top: max(4px, env(safe-area-inset-top, 0px)) !important;
        }
        .mina-lightbox .yarl__toolbar,
        .mina-lightbox .yarl__navigation_prev,
        .mina-lightbox .yarl__navigation_next,
        .mina-lightbox .yarl__thumbnails_container {
          opacity: 1;
          transition: opacity 220ms ease, transform 220ms ease;
        }
        .mina-lightbox--controls-hidden .yarl__toolbar,
        .mina-lightbox--controls-hidden .yarl__navigation_prev,
        .mina-lightbox--controls-hidden .yarl__navigation_next,
        .mina-lightbox--controls-hidden .yarl__thumbnails_container {
          opacity: 0;
          pointer-events: none;
        }
        .mina-lightbox--controls-hidden .yarl__toolbar { transform: translateY(-8px); }
        .cg-lightbox-position {
          position: fixed;
          left: 50%;
          bottom: 22px;
          z-index: 10002;
          transform: translateX(-50%);
          padding: 6px 10px;
          border: 1px solid rgba(255,255,255,0.14);
          border-radius: 999px;
          background: rgba(12,12,14,0.42);
          color: rgba(255,255,255,0.78);
          font-family: 'Jost', sans-serif;
          font-size: 11px;
          letter-spacing: 0.04em;
          pointer-events: none;
          opacity: 1;
          transition: opacity 220ms ease, transform 220ms ease;
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
        }
        .cg-lightbox-position.is-hidden {
          opacity: 0;
          transform: translate(-50%, 5px);
        }
        .mina-lightbox--watermark .yarl__slide {
          position: relative;
        }
        .mina-lightbox--watermark .yarl__slide::after {
          content: var(--mina-watermark-text, "Mina");
          position: absolute;
          right: 16px;
          bottom: 16px;
          z-index: 4;
          color: rgba(255,255,255,0.92);
          background: rgba(0,0,0,0.32);
          border: 1px solid rgba(255,255,255,0.2);
          border-radius: 999px;
          padding: 6px 12px;
          font-size: 12px;
          font-family: 'Jost', sans-serif;
          letter-spacing: 0.04em;
          text-shadow: 0 1px 1px rgba(0,0,0,0.4);
          pointer-events: none;
        }
        .mina-lightbox--long-press .yarl__slide_image {
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
        }
        @media (max-width: 768px) {
          .yarl__slide_image {
            object-fit: contain !important;
            max-height: 85vh !important;
          }
          .yarl__toolbar {
            padding: 4px 8px !important;
          }
          .cg-lightbox-position {
            bottom: max(14px, env(safe-area-inset-bottom, 0px));
          }
          .mina-lightbox--watermark .yarl__slide::after {
            right: 10px;
            bottom: 10px;
            padding: 5px 10px;
            font-size: 11px;
          }
          .cg-reviews {
            margin-top: 24px;
            padding: 18px;
            border-radius: 12px;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .mina-lightbox .yarl__toolbar,
          .mina-lightbox .yarl__navigation_prev,
          .mina-lightbox .yarl__navigation_next,
          .mina-lightbox .yarl__thumbnails_container,
          .cg-lightbox-position {
            transition: none;
          }
        }
      `}</style>
    </div>
  );
};

export default ClientGallery;
