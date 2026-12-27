import { normalizeUserUrl } from '../utils/safeUrl';
import { cleanPastedUrl } from '../utils/pastedUrl';
import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Plus, 
  Calendar as CalendarIcon, 
  Building2, 
  Check, 
  Edit3, 
  Trash2, 
  ChevronLeft, 
  ChevronRight,
  Ticket,
  DollarSign,
  Globe,
  Upload,
  Image as ImageIcon,
  MapPin,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Share2,
  Download,
  Copy
} from 'lucide-react';
import { Show } from '../types';
import { AVAILABLE_CITIES, AVAILABLE_GENRES, PRESET_VENUES } from '../data/constants';
import { getImageFrameStyle, getImageZoom, MIN_IMAGE_ZOOM, MAX_IMAGE_ZOOM } from '../utils/imageFocus';
import { formatSingleDate } from '../utils/dateHelpers';
import { normalizePriceInput } from '../utils/priceHelpers';
import { detectTicketPortalFromUrl } from '../utils/ticketDetectors';
import { formatProperCase } from '../utils/textFormatting';
import { compressImage } from '../utils/imageCompressor';
import { generateStoryImage, shareStory, downloadStory, canShareFiles, storyFileName } from '../utils/instagramStory';
import { SpotifyIcon } from './SpotifyIcon';

interface ShowModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveShow: (show: Show) => void;
  onDeleteShow?: (showId: string) => void;
  initialShow?: Show | null;
  defaultCity: string;
}

const PRESET_TICKET_PORTALS = [
  { name: 'AllAccess', url: 'https://www.allaccess.com.ar' },
  { name: 'Arte Infernal', url: 'https://www.arteinfernal.com.ar' },
  { name: 'Articket', url: 'https://articket.com.ar' },
  { name: 'Boletería del lugar', url: '' },
  { name: 'EntradaUno', url: 'https://www.entradauno.com' },
  { name: 'OJA Tickets', url: 'https://www.ojatickets.com' },
  { name: 'Passline', url: 'https://www.passline.com' },
  { name: 'PlateaNet', url: 'https://www.plateanet.com' },
  { name: 'Ticketek', url: 'https://www.ticketek.com.ar' },
  { name: 'TuEntrada', url: 'https://www.tuentrada.com' },
  { name: 'Venti', url: 'https://venti.com.ar' },
];

export const ShowModal: React.FC<ShowModalProps> = ({
  isOpen,
  onClose,
  onSaveShow,
  onDeleteShow,
  initialShow,
  defaultCity,
}) => {
  const isEditing = Boolean(initialShow);

  // Cerrar con Esc pide confirmación, para no perder por error lo que se está cargando
  const requestClose = () => {
    if (window.confirm('¿Cerrar sin guardar? Se va a perder lo que cargaste.')) {
      onClose();
    }
  };
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  const [band, setBand] = useState('');
  const [tourName, setTourName] = useState('');
  const [genre, setGenre] = useState('Rock Nacional');
  const [city, setCity] = useState('Mar del Plata');
  const [venue, setVenue] = useState('');
  const [venueAddress, setVenueAddress] = useState('');
  
  // Date management: Interactive array of YYYY-MM-DD strings
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [quickDateInput, setQuickDateInput] = useState('');

  const [time, setTime] = useState('21:00 hs');
  
  // Ticket portal selection
  const [ticketPortalName, setTicketPortalName] = useState('Articket');
  const [isCustomPortal, setIsCustomPortal] = useState(false);
  const [ticketUrl, setTicketUrl] = useState('https://articket.com.ar');
  const [ticketPriceRange, setTicketPriceRange] = useState('');
  const [spotifyUrl, setSpotifyUrl] = useState('');

  const [image, setImage] = useState('');
  // Encuadre de la foto: qué parte de la imagen se muestra en la tarjeta (porcentajes de 0 a 100)
  const [imageFocusX, setImageFocusX] = useState(50);
  const [imageFocusY, setImageFocusY] = useState(0);
  const [imageZoom, setImageZoom] = useState(MIN_IMAGE_ZOOM);
  const focusFrameRef = useRef<HTMLDivElement | null>(null);
  const [imageNatural, setImageNatural] = useState<{ w: number; h: number } | null>(null);
  const focusDragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number; boxW: number; boxH: number; zoom: number } | null>(null);
  const [isNewBadge, setIsNewBadge] = useState(false);
  const [showInPopup, setShowInPopup] = useState(false);
  const [error, setError] = useState('');
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);

  // Historia de Instagram: imagen vertical armada con los datos del formulario
  const [storyBusy, setStoryBusy] = useState(false);
  const [storyError, setStoryError] = useState('');
  const [storyPreview, setStoryPreview] = useState<{ url: string; blob: Blob; usedPhoto: boolean } | null>(null);
  const storyUrlRef = useRef<string | null>(null);
  const [storyLinkCopied, setStoryLinkCopied] = useState(false);

  const clearStoryPreview = () => {
    if (storyUrlRef.current) {
      URL.revokeObjectURL(storyUrlRef.current);
      storyUrlRef.current = null;
    }
    setStoryPreview(null);
  };

  // Al abrir, cerrar o cambiar de show se descarta la vista previa anterior
  useEffect(() => {
    clearStoryPreview();
    setStoryError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialShow, isOpen]);

  useEffect(() => {
    return () => {
      if (storyUrlRef.current) URL.revokeObjectURL(storyUrlRef.current);
    };
  }, []);

  // Synchronize when modal opens or initialShow changes
  useEffect(() => {
    if (initialShow) {
      setBand(initialShow.band || '');
      setTourName(initialShow.tourName || '');
      setGenre(initialShow.genre || 'Rock Nacional');
      setCity(initialShow.city || 'Mar del Plata');
      setVenue(initialShow.venue || '');
      setVenueAddress(initialShow.venueAddress || '');
      
      const dates = Array.isArray(initialShow.dates) ? [...initialShow.dates] : [];
      setSelectedDates(dates);
      if (dates.length > 0 && dates[0].includes('-')) {
        const [y, m] = dates[0].split('-').map(Number);
        setCalendarMonth(new Date(y, m - 1, 1));
      }

      setTime(initialShow.time || '21:00 hs');
      setTicketUrl(cleanPastedUrl(initialShow.ticketUrl || ''));
      
      const isPreset = PRESET_TICKET_PORTALS.some(p => p.name.toLowerCase() === (initialShow.ticketPortalName || '').toLowerCase());
      if (isPreset) {
        const found = PRESET_TICKET_PORTALS.find(p => p.name.toLowerCase() === (initialShow.ticketPortalName || '').toLowerCase());
        setTicketPortalName(found ? found.name : initialShow.ticketPortalName);
        setIsCustomPortal(false);
      } else {
        setTicketPortalName(initialShow.ticketPortalName || 'Otra');
        setIsCustomPortal(true);
      }

      setTicketPriceRange(initialShow.ticketPriceRange || '');
      setSpotifyUrl(initialShow.spotifyUrl || '');
      setImage(initialShow.image || '');
      const legacyY = initialShow.imagePosition === 'bottom' ? 100 : initialShow.imagePosition === 'center' ? 50 : 0;
      setImageFocusX(typeof initialShow.imageFocusX === 'number' ? initialShow.imageFocusX : 50);
      setImageFocusY(typeof initialShow.imageFocusY === 'number' ? initialShow.imageFocusY : legacyY);
      setImageZoom(getImageZoom({ imageZoom: initialShow.imageZoom }));
      setIsNewBadge(Boolean(initialShow.isNewBadge));
      setShowInPopup(Boolean(initialShow.showInPopup));
      setError('');
      setShowConfirmDelete(false);
    } else {
      setBand('');
      setTourName('');
      setGenre('Rock Nacional');
      setCity(defaultCity === 'Todas las ciudades' ? 'Mar del Plata' : defaultCity);
      setVenue('');
      setVenueAddress('');
      
      // Default to 30 days ahead
      const nextMonth = new Date();
      nextMonth.setDate(nextMonth.getDate() + 30);
      const defaultDateStr = nextMonth.toISOString().split('T')[0];
      setSelectedDates([defaultDateStr]);
      setCalendarMonth(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), 1));

      setTime('21:00 hs');
      setTicketPortalName('Articket');
      setIsCustomPortal(false);
      setTicketUrl('https://articket.com.ar');
      setTicketPriceRange('');
      setSpotifyUrl('');
      setImage('');
      setImageFocusX(50);
      setImageFocusY(0);
      setImageZoom(MIN_IMAGE_ZOOM);
      setIsNewBadge(false); // Los shows nuevos arrancan sin el tilde MDQ LINE UP
      setShowInPopup(false); // ...ni el tilde POP UP
      setError('');
      setShowConfirmDelete(false);
    }
  }, [initialShow, isOpen, defaultCity]);

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestCloseRef.current();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  // ----- Encuadre de la foto: arrastrar para elegir qué parte se muestra -----
  const clampFocus = (value: number) => Math.min(100, Math.max(0, value));
  const imageRatio = imageNatural ? imageNatural.w / imageNatural.h : null;
  const CARD_RATIO = 1.6; // proporción de la foto en la tarjeta de la web (16:10), siempre la misma
  const isZoomed = imageZoom > 1.01;
  const canMoveHorizontally = imageRatio !== null && (imageRatio > CARD_RATIO + 0.02 || isZoomed);
  const canMoveVertically = imageRatio !== null && (imageRatio < CARD_RATIO - 0.02 || isZoomed);

  const clampZoom = (value: number) =>
    Math.round(Math.min(MAX_IMAGE_ZOOM, Math.max(MIN_IMAGE_ZOOM, value)) * 100) / 100;

  // Rueda del mouse sobre el encuadre = zoom (listener propio para poder frenar el scroll de la página)
  useEffect(() => {
    const el = focusFrameRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setImageZoom((z) => clampZoom(z - e.deltaY * 0.002));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [image, isOpen]);

  const handleFocusPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageNatural) return;
    const rect = e.currentTarget.getBoundingClientRect();
    focusDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: imageFocusX,
      baseY: imageFocusY,
      boxW: rect.width,
      boxH: rect.height,
      zoom: imageZoom,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleFocusPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = focusDragRef.current;
    if (!drag || !imageNatural) return;
    const scale = Math.max(drag.boxW / imageNatural.w, drag.boxH / imageNatural.h);
    const overflowX = imageNatural.w * scale * drag.zoom - drag.boxW;
    const overflowY = imageNatural.h * scale * drag.zoom - drag.boxH;
    if (overflowX > 1) setImageFocusX(clampFocus(drag.baseX - ((e.clientX - drag.startX) / overflowX) * 100));
    if (overflowY > 1) setImageFocusY(clampFocus(drag.baseY - ((e.clientY - drag.startY) / overflowY) * 100));
  };

  const handleFocusPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    focusDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  // Venue helper
  const handleSelectPresetVenue = (presetName: string) => {
    const found = PRESET_VENUES.find((p) => p.name === presetName);
    if (!found) {
      // Lugar sin dirección guardada en la lista: se carga el nombre y la dirección se completa a mano
      setVenue(presetName);
      setVenueAddress('');
      return;
    }
    if (found) {
      setVenue(found.name);
      setVenueAddress(found.address);
      if (found.defaultTicketPortal) {
        setTicketPortalName(found.defaultTicketPortal);
        setIsCustomPortal(false);
      }
      if (found.ticketUrl && (!ticketUrl || ticketUrl.includes('articket') || ticketUrl.includes('ticketek') || ticketUrl.includes('ojatickets'))) {
        setTicketUrl(found.ticketUrl);
      }
    }
  };

  // Portal selection helper
  const handleSelectPortal = (portal: typeof PRESET_TICKET_PORTALS[0]) => {
    setTicketPortalName(portal.name);
    setIsCustomPortal(false);
    if (portal.url && (!ticketUrl || PRESET_TICKET_PORTALS.some(p => p.url === ticketUrl))) {
      setTicketUrl(portal.url);
    }
  };

  // URL change with auto-detection of ticketera
  const handleTicketUrlChange = (rawUrl: string) => {
    const newUrl = cleanPastedUrl(rawUrl);
    setTicketUrl(newUrl);
    const detectedName = detectTicketPortalFromUrl(newUrl);
    if (detectedName) {
      const matchedPreset = PRESET_TICKET_PORTALS.find(
        (p) => p.name.toLowerCase() === detectedName.toLowerCase()
      );
      if (matchedPreset) {
        setTicketPortalName(matchedPreset.name);
        setIsCustomPortal(false);
      } else {
        setTicketPortalName(detectedName);
        setIsCustomPortal(true);
      }
    }
  };

  // Image file upload helper (supports WebP, JPG, PNG, AVIF with automatic smart compression)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setError('El archivo seleccionado debe ser una imagen válida (WebP, JPG, PNG o AVIF)');
        return;
      }
      try {
        setError('');
        // Comprime automáticamente para garantizar que guarde en Firestore de inmediato sin exceder cuota
        const compressedDataUrl = await compressImage(file, 1200, 900, 0.82);
        setImage(compressedDataUrl);
      } catch (err) {
        console.error('Error al procesar imagen:', err);
        setError('No se pudo procesar la imagen seleccionada. Probá con otra imagen o formato JPG/PNG.');
      }
    }
  };

  // Calendar toggle helpers
  const toggleDate = (dateStr: string) => {
    setSelectedDates(prev => {
      if (prev.includes(dateStr)) {
        return prev.filter(d => d !== dateStr);
      } else {
        return [...prev, dateStr].sort();
      }
    });
  };

  const removeDate = (dateStr: string) => {
    setSelectedDates(prev => prev.filter(d => d !== dateStr));
  };

  const handleAddQuickDate = () => {
    if (quickDateInput && !selectedDates.includes(quickDateInput)) {
      setSelectedDates(prev => [...prev, quickDateInput].sort());
      setQuickDateInput('');
    }
  };

  const handlePrevMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // Calendar grid calculations
  const calYear = calendarMonth.getFullYear();
  const calMonth = calendarMonth.getMonth();
  const monthNameStr = calendarMonth.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  const firstDayOfWeek = new Date(calYear, calMonth, 1).getDay(); // 0 is Sunday
  // Align Monday as 0, Sunday as 6
  const startOffset = (firstDayOfWeek + 6) % 7;
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!band.trim() || !venue.trim()) {
      setError('Por favor completá el nombre de la banda y el lugar/sede.');
      return;
    }

    if (selectedDates.length === 0) {
      setError('Por favor seleccioná al menos una fecha para el show en el calendario.');
      return;
    }

    const ticketCheck = normalizeUserUrl(cleanPastedUrl(ticketUrl) || 'https://articket.com.ar');
    if (!ticketCheck.valid) {
      setError('El link de entradas tiene que ser una dirección web válida (por ejemplo https://www.ticketek.com.ar/...).');
      return;
    }
    const spotifyCheck = normalizeUserUrl(spotifyUrl);
    if (!spotifyCheck.valid) {
      setError('El link de Spotify tiene que ser una dirección web válida (por ejemplo https://open.spotify.com/...).');
      return;
    }

    const defaultImg = 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?q=80&w=800&auto=format&fit=crop';

    const savedShow: Show = {
      id: initialShow ? initialShow.id : `custom-${Date.now()}`,
      band: band.trim(), // el nombre de la banda se guarda tal cual se escribe (AC/DC, LBC, etc.)
      tourName: tourName.trim() || 'Gira 2026',
      genre,
      city,
      venue: formatProperCase(venue.trim()),
      venueAddress: formatProperCase(venueAddress.trim()) || 'Sede principal',
      dates: selectedDates,
      time: time.trim() || '21:00 hs',
      ticketUrl: ticketCheck.url || 'https://articket.com.ar',
      ticketPortalName: formatProperCase(ticketPortalName.trim()) || 'Boletería Oficial',
      ticketPriceRange: normalizePriceInput(ticketPriceRange),
      ticketStatus: initialShow?.ticketStatus || 'disponibles',
      image: image.trim() || defaultImg,
      imagePosition: imageFocusY <= 25 ? 'top' : imageFocusY >= 75 ? 'bottom' : 'center',
      imageFocusX: Math.round(imageFocusX),
      imageFocusY: Math.round(imageFocusY),
      imageZoom: clampZoom(imageZoom),
      description: initialShow?.description || `${band} en vivo en ${venue}.`,
      isNewBadge,
      showInPopup,
      spotifyUrl: spotifyCheck.url,
      createdAt: initialShow?.createdAt || new Date().toISOString(),
      isUserAdded: true,
      openingActs: initialShow?.openingActs || [],
    };

    onSaveShow(savedShow);
    onClose();
  };

  const handleDelete = () => {
    if (initialShow && onDeleteShow) {
      onDeleteShow(initialShow.id);
      onClose();
    }
  };

  // ----- Historia de Instagram -----
  const handleGenerateStory = async () => {
    setStoryError('');
    if (!band.trim()) {
      setStoryError('Cargá primero el nombre de la banda o artista.');
      return;
    }
    if (selectedDates.length === 0) {
      setStoryError('Elegí al menos una fecha para armar la historia.');
      return;
    }
    setStoryBusy(true);
    try {
      const result = await generateStoryImage({
        band: formatProperCase(band.trim()),
        tourName: tourName.trim(),
        genre,
        venue: formatProperCase(venue.trim()),
        venueAddress: formatProperCase(venueAddress.trim()),
        dates: selectedDates,
        time: time.trim(),
        image: image.trim(),
        imageFocusX,
        imageFocusY,
        imageZoom,
      });
      clearStoryPreview();
      const url = URL.createObjectURL(result.blob);
      storyUrlRef.current = url;
      setStoryPreview({ url, blob: result.blob, usedPhoto: result.usedPhoto });
    } catch (err) {
      console.error('No se pudo armar la historia de Instagram', err);
      setStoryError('No se pudo armar la imagen. Probá de nuevo.');
    } finally {
      setStoryBusy(false);
    }
  };

  const handleShareStory = async () => {
    if (!storyPreview) return;
    const fileName = storyFileName(band);
    const outcome = await shareStory(storyPreview.blob, fileName);
    if (outcome === 'error') downloadStory(storyPreview.blob, fileName);
  };

  const handleDownloadStory = () => {
    if (!storyPreview) return;
    downloadStory(storyPreview.blob, storyFileName(band));
  };

  // Copia el link de la web para pegarlo en el sticker de enlace de Instagram
  const handleCopySiteLink = async () => {
    try {
      await navigator.clipboard.writeText('https://mdqshow.com.ar');
      setStoryLinkCopied(true);
      setTimeout(() => setStoryLinkCopied(false), 2500);
    } catch {
      setStoryError('No se pudo copiar el link. Escribilo a mano: mdqshow.com.ar');
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto animate-in fade-in"
    >
      <div 
        className="relative w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl my-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950">
          <div className="flex items-center space-x-2.5">
            <div className={`p-2 rounded-xl ${isEditing ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'}`}>
              {isEditing ? <Edit3 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">
                {isEditing ? `Editar: ${initialShow?.band}` : 'Agregar Show a MDQSHOW'}
              </h3>
              <p className="text-xs text-slate-400">
                {isEditing ? 'Modificá las fechas, ticketera o datos del recital' : 'Cargá los datos básicos del recital de forma ágil'}
              </p>
            </div>
          </div>
          <button
            id="close-show-modal-btn"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs sm:text-sm">
          {error && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/30 rounded-xl text-rose-300 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Band and Tour */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Nombre de la Banda / Artista *</label>
              <input
                type="text"
                required
                value={band}
                onChange={(e) => setBand(e.target.value)}
                placeholder="Ej: Divididos, Babasónicos..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Nombre de la Gira / Show</label>
              <input
                type="text"
                value={tourName}
                onChange={(e) => setTourName(e.target.value)}
                placeholder="Ej: Gira Despedida 2026..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {/* City (Fixed to Mar del Plata) and Genre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Ciudad</label>
              <div className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl px-3.5 py-2.5 flex items-center text-white">
                <span className="flex items-center text-sm font-semibold text-rose-300">
                  <MapPin className="w-4 h-4 mr-2 text-rose-400 shrink-0" />
                  Mar del Plata
                </span>
              </div>
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Género Musical</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                {AVAILABLE_GENRES.filter((g) => g !== 'Todos los géneros').map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Venue preset selection helper */}
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-rose-400 flex items-center space-x-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>Elegir Lugar Predeterminado (Auto-carga dirección y ticketera)</span>
              </label>
              {PRESET_VENUES.some((p) => p.name === venue) && (
                <span className="text-[11px] text-emerald-400 font-semibold flex items-center">
                  <Check className="w-3 h-3 mr-1" /> Lugar seleccionado
                </span>
              )}
            </div>

            {/* Quick buttons for venues sorted alphabetically (A-Z) */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '🍻 Abbey Road', name: 'Abbey Road Concert Bar' },
                { label: '🏟️ Arena MDQ', name: 'Arena Mar del Plata' },
                { label: '🔥 Bendu Arena', name: 'Bendu Arena' },
                { label: '⭐ Once Unidos', name: 'Once Unidos' },
                { label: '⚽ Estadio Minella', name: 'Estadio José María Minella' },
                { label: '🎸 GAP', name: 'GAP' },
                { label: '🏀 Polideportivo', name: 'Polideportivo Islas Malvinas' },
                { label: '🏛️ Auditorium', name: 'Auditorium (Centro Provincial de las Artes)' },
                { label: '🎭 Teatro Colón', name: 'Teatro Colón Mar del Plata' },
                { label: '🎭 Radio City', name: 'Teatro Radio City + Roxy + Melany' },
                { label: '🎪 Teatro Tronador', name: 'Teatro Tronador' },
                { label: '🌲 Villa Victoria', name: 'Villa Victoria Ocampo' },
                { label: '🎙️ Vorterix', name: 'Vorterix Club Mar del Plata' }
              ].map((item) => {
                const isSelected = venue === item.name;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => handleSelectPresetVenue(item.name)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-950/50'
                        : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700/80'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Alphabetical dropdown selector */}
            <div className="pt-1">
              <select
                aria-label="Seleccionar lugar de la lista alfabética"
                value={PRESET_VENUES.some((p) => p.name === venue) ? venue : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    handleSelectPresetVenue(e.target.value);
                  }
                }}
                className="w-full bg-slate-900 border border-slate-700/90 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-rose-500 cursor-pointer"
              >
                <option value="">O seleccionar de la lista alfabética completa (A-Z)...</option>
                {PRESET_VENUES.map((p) => (
                  <option key={p.name} value={p.name} className="bg-slate-900 text-white">
                    {p.name} ({p.address})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Venue and Address editable fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Lugar / Estadio / Sala *
              </label>
              <input
                type="text"
                required
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="Ej: Arena Mar del Plata, GAP, Polideportivo..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Dirección del lugar
              </label>
              <input
                type="text"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Ej: Av. Luro y San Juan..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {/* INTERACTIVE CALENDAR: SELECCIÓN DE FECHAS */}
          <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-rose-400 flex items-center space-x-1.5">
                <CalendarIcon className="w-4 h-4" />
                <span>Fechas del Recital (Tildá los días en el calendario) *</span>
              </label>
              <span className="text-[11px] text-slate-400 font-medium">
                {selectedDates.length === 0 
                  ? 'Ninguna fecha elegida' 
                  : `${selectedDates.length} fecha${selectedDates.length > 1 ? 's' : ''} marcada${selectedDates.length > 1 ? 's' : ''}`}
              </span>
            </div>

            {/* Selected dates chips */}
            {selectedDates.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedDates.map(dateStr => (
                  <span
                    key={dateStr}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-600/20 border border-rose-500/50 text-rose-200 text-xs font-semibold shadow-xs"
                  >
                    <span>{formatSingleDate(dateStr)}</span>
                    <button
                      type="button"
                      onClick={() => removeDate(dateStr)}
                      className="text-rose-400 hover:text-white p-0.5 rounded transition-colors cursor-pointer"
                      title="Quitar fecha"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Interactive Month Picker */}
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
              <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-800">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Mes anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-white capitalize">
                  {monthNameStr}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Mes siguiente"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Day headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                <span>Lu</span>
                <span>Ma</span>
                <span>Mi</span>
                <span>Ju</span>
                <span>Vi</span>
                <span>Sá</span>
                <span>Do</span>
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1">
                {/* Empty offset days */}
                {Array.from({ length: startOffset }).map((_, i) => (
                  <div key={`offset-${i}`} className="h-8" />
                ))}

                {/* Days of current month */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const dayNum = i + 1;
                  const monthFormatted = String(calMonth + 1).padStart(2, '0');
                  const dayFormatted = String(dayNum).padStart(2, '0');
                  const dateStr = `${calYear}-${monthFormatted}-${dayFormatted}`;
                  const isSelected = selectedDates.includes(dateStr);

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => toggleDate(dateStr)}
                      className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-rose-600 text-white font-bold shadow-md shadow-rose-950/60 ring-2 ring-rose-400'
                          : 'bg-slate-950/60 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800/80'
                      }`}
                      title={isSelected ? `Deseleccionar ${dateStr}` : `Seleccionar ${dateStr}`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick date selector alternative */}
            <div className="flex items-center gap-2 pt-1">
              <span className="text-[11px] text-slate-400 whitespace-nowrap">O elegí una fecha puntual:</span>
              <input
                type="date"
                value={quickDateInput}
                onChange={(e) => setQuickDateInput(e.target.value)}
                className="bg-slate-900 border border-slate-700/80 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-rose-500 cursor-pointer"
              />
              <button
                type="button"
                onClick={handleAddQuickDate}
                disabled={!quickDateInput}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                + Tildar fecha
              </button>
            </div>
          </div>

          {/* Horario del recital */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Horario del recital</label>
            <input
              type="text"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="21:00 hs"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
            />
          </div>

          {/* TICKETERA PRECARGADA / PORTAL OFICIAL */}
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-rose-400 flex items-center space-x-1.5">
                <Ticket className="w-3.5 h-3.5" />
                <span>Ticketera Oficial</span>
              </label>
              <span className="text-[11px] text-slate-400">
                Se selecciona sola si pegás el link
              </span>
            </div>

            {/* Known Portals Chips */}
            <div className="flex flex-wrap gap-1.5">
              {PRESET_TICKET_PORTALS.map((portal) => {
                const isSelected = !isCustomPortal && ticketPortalName.toLowerCase() === portal.name.toLowerCase();
                return (
                  <button
                    key={portal.name}
                    type="button"
                    onClick={() => handleSelectPortal(portal)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-950/50'
                        : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700/80'
                    }`}
                  >
                    {portal.name}
                  </button>
                );
              })}

              {/* Custom Portal Option */}
              <button
                type="button"
                onClick={() => {
                  setIsCustomPortal(true);
                  if (PRESET_TICKET_PORTALS.some(p => p.name.toLowerCase() === ticketPortalName.toLowerCase())) {
                    setTicketPortalName('');
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  isCustomPortal
                    ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-950/50'
                    : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 border-slate-700/80'
                }`}
              >
                + Otra ticketera...
              </button>
            </div>

            {/* Input if custom portal selected */}
            {isCustomPortal && (
              <div className="pt-2 animate-in fade-in">
                <label className="block text-slate-300 text-xs font-semibold mb-1">
                  Escribí el nombre de la ticketera personalizada:
                </label>
                <input
                  type="text"
                  required={isCustomPortal}
                  value={ticketPortalName}
                  onChange={(e) => setTicketPortalName(e.target.value)}
                  placeholder="Ej: Boletería del teatro, Eventbrite, etc."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
                />
              </div>
            )}
          </div>

          {/* Ticket Link & Price (Entradas desde) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                <span>Link directo de compra (URL)</span>
                <Globe className="w-3.5 h-3.5 text-slate-400" />
              </label>
              <input
                type="url"
                value={ticketUrl}
                onChange={(e) => handleTicketUrlChange(e.target.value)}
                onPaste={(e) => {
                  const pastedText = e.clipboardData.getData('text');
                  if (pastedText) {
                    // Se evita el pegado normal del navegador: si no, el texto se insertaba dos veces
                    e.preventDefault();
                    handleTicketUrlChange(pastedText.trim());
                  }
                }}
                placeholder="Pegá el link (ej: https://www.allaccess.com.ar/...)"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 transition-colors"
              />
              {ticketUrl && (
                <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                  {detectTicketPortalFromUrl(ticketUrl) ? (
                    <span className="text-emerald-400 font-medium inline-flex items-center gap-1 animate-in fade-in">
                      <Sparkles className="w-3 h-3 text-emerald-400" />
                      Detectado automáticamente: <strong>{detectTicketPortalFromUrl(ticketUrl)}</strong>
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Podés pegar cualquier link de ticketera y la reconoceremos al instante.
                    </span>
                  )}
                </div>
              )}
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1 flex items-center justify-between">
                <span>Entradas desde ($)</span>
                <DollarSign className="w-3.5 h-3.5 text-amber-400" />
              </label>
              <input
                type="text"
                value={ticketPriceRange}
                onChange={(e) => setTicketPriceRange(e.target.value)}
                onBlur={() => {
                  if (ticketPriceRange) {
                    setTicketPriceRange(normalizePriceInput(ticketPriceRange));
                  }
                }}
                placeholder="Ej: 80000 o $ 80.000 (o Gratuito)"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
              />
              {ticketPriceRange && (
                <p className="text-[11px] text-amber-300/90 mt-1 font-medium">
                  Se mostrará: {normalizePriceInput(ticketPriceRange) ? `Entradas desde ${normalizePriceInput(ticketPriceRange)}` : 'Entradas a confirmar'}
                </p>
              )}
            </div>
          </div>

          {/* Perfil de Spotify de la banda / artista */}
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-2">
            <label className="block text-slate-300 font-semibold text-xs flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-green-400 font-bold">
                <SpotifyIcon className="w-4 h-4 text-[#1DB954]" />
                Link de Spotify del artista o banda (opcional)
              </span>
              <span className="text-[11px] text-slate-400 font-normal">Para escuchar su música</span>
            </label>
            <input
              type="url"
              value={spotifyUrl}
              onChange={(e) => setSpotifyUrl(cleanPastedUrl(e.target.value))}
              placeholder="https://open.spotify.com/artist/... o https://open.spotify.com/album/..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-green-500 transition-colors text-xs"
            />
            <p className="text-[11px] text-slate-400">
              Si lo completás, aparecerá el botón de <strong className="text-green-400">Spotify</strong> entre WhatsApp y Agendar para que el público reproduzca las canciones del artista con 1 clic.
            </p>
          </div>

          {/* Band image & Featured */}
          <div className="p-3.5 bg-slate-950/80 border border-slate-800 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-rose-400 flex items-center space-x-1.5">
                <ImageIcon className="w-4 h-4" />
                <span>Foto de la banda o afiche del recital</span>
              </label>
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 font-semibold bg-emerald-950/40 border border-emerald-800/40 px-2 py-0.5 rounded-md">
                <span>WebP, JPG, PNG soportados</span>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <label className="block text-slate-300 text-xs font-semibold mb-1">
                  Opción 1: Pegar link / URL de la imagen (.webp, .jpg, .png, etc.)
                </label>
                <input
                  type="url"
                  value={image.startsWith('data:') ? '' : image}
                  onChange={(e) => setImage(cleanPastedUrl(e.target.value))}
                  placeholder="https://ejemplo.com/foto-banda.webp (o .jpg)"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-rose-500 text-xs"
                />
              </div>

              <div className="flex items-center gap-3">
                <div className="h-px bg-slate-800 flex-1" />
                <span className="text-[10px] font-bold text-slate-400 uppercase">O también podés</span>
                <div className="h-px bg-slate-800 flex-1" />
              </div>

              <div>
                <label className="block text-slate-300 text-xs font-semibold mb-1">
                  Opción 2: Subir archivo directamente desde tu PC o celular
                </label>
                <label className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-dashed border-slate-700 hover:border-rose-500/60 bg-slate-900/80 hover:bg-slate-900 text-slate-300 hover:text-white cursor-pointer transition-colors text-xs font-semibold">
                  <Upload className="w-4 h-4 text-rose-400" />
                  <span>Seleccionar imagen (WebP, JPG o PNG)</span>
                  <input
                    type="file"
                    accept="image/webp,image/jpeg,image/jpg,image/png,image/avif"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Vista previa y encuadre de la foto */}
              {image && (
                <div className="mt-2 p-3 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-16 rounded-lg overflow-hidden border border-slate-700 shrink-0 bg-slate-950">
                      <img
                        src={image}
                        alt="Vista previa"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        style={getImageFrameStyle({ imageFocusX, imageFocusY, imageZoom })}
                        onError={() => setError('No se pudo cargar la imagen desde ese enlace o archivo.')}
                      />
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-semibold text-white truncate">Vista previa del afiche/foto</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {image.startsWith('data:image/webp') || image.toLowerCase().includes('.webp')
                          ? '🟢 Formato WebP (óptimo y liviano)'
                          : image.startsWith('data:image/jpeg') || image.toLowerCase().includes('.jpg') || image.toLowerCase().includes('.jpeg')
                          ? '🟢 Formato JPG / JPEG'
                          : image.startsWith('data:image/png') || image.toLowerCase().includes('.png')
                          ? '🟢 Formato PNG'
                          : '🟢 Imagen cargada'}
                      </p>
                      <p className="text-[10px] text-amber-400 mt-0.5">
                        Este cuadrado es cómo se ve en la agenda.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setImage('');
                        setImageNatural(null);
                        setImageZoom(MIN_IMAGE_ZOOM);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      title="Quitar imagen"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Encuadre en la tarjeta: se arrastra la imagen para elegir qué parte se ve */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300 font-medium">Encuadre en la tarjeta</span>
                      <span className="text-[10px] text-slate-500 text-right">
                        {canMoveHorizontally || canMoveVertically
                          ? 'Arrastrá para mover · rueda del mouse o barra para zoom'
                          : 'Usá el zoom para acercar y elegir el encuadre'}
                      </span>
                    </div>

                    <div
                      ref={focusFrameRef}
                      className={`relative w-full max-w-sm mx-auto aspect-[16/10] rounded-xl overflow-hidden border border-slate-700 bg-slate-950 select-none touch-none ${
                        canMoveHorizontally || canMoveVertically ? 'cursor-grab active:cursor-grabbing' : ''
                      }`}
                      onPointerDown={handleFocusPointerDown}
                      onPointerMove={handleFocusPointerMove}
                      onPointerUp={handleFocusPointerUp}
                      onPointerCancel={handleFocusPointerUp}
                    >
                      <img
                        src={image}
                        alt="Encuadre de la tarjeta"
                        draggable={false}
                        referrerPolicy="no-referrer"
                        onLoad={(e) =>
                          setImageNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
                        }
                        className="w-full h-full object-cover pointer-events-none"
                        style={getImageFrameStyle({ imageFocusX, imageFocusY, imageZoom })}
                      />
                      {/* Mismo degradado oscuro que tiene la tarjeta de la web sobre la foto */}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent pointer-events-none" />
                      <div className="absolute inset-0 ring-1 ring-inset ring-white/10 pointer-events-none" />
                    </div>
                    {/* Zoom: barra + botones (también funciona la rueda del mouse sobre la imagen) */}
                    <div className="flex items-center justify-center gap-2 max-w-sm mx-auto">
                      <button
                        type="button"
                        onClick={() => setImageZoom((z) => clampZoom(z - 0.1))}
                        disabled={imageZoom <= MIN_IMAGE_ZOOM}
                        className="p-1.5 rounded-md border border-slate-800 bg-slate-950 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        title="Alejar"
                        aria-label="Alejar"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <input
                        type="range"
                        min={MIN_IMAGE_ZOOM}
                        max={MAX_IMAGE_ZOOM}
                        step={0.05}
                        value={imageZoom}
                        onChange={(e) => setImageZoom(clampZoom(Number(e.target.value)))}
                        className="flex-1 accent-rose-500 cursor-pointer"
                        aria-label="Zoom de la foto"
                      />
                      <button
                        type="button"
                        onClick={() => setImageZoom((z) => clampZoom(z + 0.1))}
                        disabled={imageZoom >= MAX_IMAGE_ZOOM}
                        className="p-1.5 rounded-md border border-slate-800 bg-slate-950 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                        title="Acercar"
                        aria-label="Acercar"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-right text-[11px] font-semibold text-slate-300 tabular-nums">
                        {Math.round(imageZoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setImageZoom(MIN_IMAGE_ZOOM)}
                        disabled={!isZoomed}
                        className="px-2 py-1 text-[11px] font-semibold rounded-md border border-slate-800 bg-slate-950 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Restablecer
                      </button>
                    </div>

                    <p className="text-[10px] text-slate-500 text-center">
                      Así se ve la foto en la tarjeta (la parte de abajo se oscurece para que se lea el texto).
                    </p>

                    {canMoveHorizontally && (
                      <div className="flex items-center justify-center gap-1.5 text-[11px]">
                        <span className="text-slate-400 mr-1">Horizontal:</span>
                        {[
                          { label: '⬅ Izquierda', value: 0 },
                          { label: 'Centro', value: 50 },
                          { label: 'Derecha ➡', value: 100 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setImageFocusX(opt.value)}
                            className={`px-2.5 py-1 font-semibold rounded-md border transition-all cursor-pointer ${
                              Math.round(imageFocusX) === opt.value
                                ? 'bg-rose-600 border-rose-500 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {canMoveVertically && (
                      <div className="flex items-center justify-center gap-1.5 text-[11px]">
                        <span className="text-slate-400 mr-1">Vertical:</span>
                        {[
                          { label: '⬆ Arriba', value: 0 },
                          { label: 'Centro', value: 50 },
                          { label: 'Abajo ⬇', value: 100 },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setImageFocusY(opt.value)}
                            className={`px-2.5 py-1 font-semibold rounded-md border transition-all cursor-pointer ${
                              Math.round(imageFocusY) === opt.value
                                ? 'bg-rose-600 border-rose-500 text-white'
                                : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer hover:bg-slate-950">
                <input
                  type="checkbox"
                  checked={isNewBadge}
                  onChange={(e) => setIsNewBadge(e.target.checked)}
                  className="w-4 h-4 text-amber-500 rounded bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                />
                <div>
                  <span className="text-xs font-bold text-slate-200 block uppercase tracking-wide">
                    MDQ LINE UP
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Aparece en el cartel del aeropuerto (MDQ LINE UP - DESTACADOS)
                  </span>
                </div>
              </label>

              <label className="flex items-center space-x-2.5 p-3 rounded-xl bg-slate-950/70 border border-slate-800 cursor-pointer hover:bg-slate-950">
                <input
                  type="checkbox"
                  checked={showInPopup}
                  onChange={(e) => setShowInPopup(e.target.checked)}
                  className="w-4 h-4 text-rose-500 rounded bg-slate-900 border-slate-700 focus:ring-rose-500 cursor-pointer"
                />
                <div>
                  <span className="text-xs font-bold text-slate-200 block uppercase tracking-wide">
                    POP UP
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    Aparece en el aviso de 5 segundos al entrar a la web (se alterna con los sponsors)
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Delete confirmation section */}
          {isEditing && onDeleteShow && (
            <div className="pt-2 border-t border-slate-800/80">
              {showConfirmDelete ? (
                <div className="p-3 bg-red-950/40 border border-red-800/50 rounded-xl flex items-center justify-between">
                  <div className="text-xs text-red-300">
                    <p className="font-bold">¿Seguro que querés eliminar este show?</p>
                    <p className="text-[11px] text-red-400">Esta acción no se puede deshacer.</p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setShowConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white shadow-md cursor-pointer"
                    >
                      Sí, eliminar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmDelete(true)}
                  className="flex items-center text-xs text-red-400 hover:text-red-300 hover:underline pt-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Eliminar este recital de la cartelera
                </button>
              )}
            </div>
          )}

          {/* Historia de Instagram */}
          <div className="pt-3 border-t border-slate-800/80 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Historia de Instagram</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Arma una imagen vertical con la foto, la fecha, el lugar y la web de este show. Después le agregás el sticker de enlace desde Instagram.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateStory}
                disabled={storyBusy}
                className="shrink-0 px-3.5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 hover:from-fuchsia-500 hover:to-rose-400 disabled:opacity-60 text-white text-xs font-bold shadow-lg shadow-rose-900/30 transition-all flex items-center space-x-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{storyBusy ? 'Armando...' : storyPreview ? 'Armar de nuevo' : 'Armar historia'}</span>
              </button>
            </div>

            {storyError && (
              <p className="text-xs text-red-400 font-medium">{storyError}</p>
            )}

            {storyPreview && (
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <img
                  src={storyPreview.url}
                  alt="Vista previa de la historia de Instagram"
                  className="mx-auto max-h-80 w-auto rounded-xl border border-slate-700"
                />
                {!storyPreview.usedPhoto && (
                  <p className="text-[11px] text-amber-300 text-center">
                    La foto no se pudo usar (falta, o la web de origen no deja copiarla): la historia salió sin foto. Si querés que aparezca, subila desde la compu en el campo de la foto.
                  </p>
                )}
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {canShareFiles() && (
                    <button
                      type="button"
                      onClick={handleShareStory}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Compartir</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDownloadStory}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar imagen</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySiteLink}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center space-x-1.5 cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                    <span>{storyLinkCopied ? '¡Link copiado!' : 'Copiar link de la web'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 text-center">
                  En Instagram: subí la imagen a tu historia, tocá el sticker de enlace y pegá el link.
                </p>
              </div>
            )}
          </div>

          {/* Submit Buttons */}
          <div className="pt-3 flex justify-end space-x-3 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-medium transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold shadow-lg shadow-rose-900/30 transition-all flex items-center space-x-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{isEditing ? 'Guardar Cambios' : 'Guardar y Publicar Show'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
