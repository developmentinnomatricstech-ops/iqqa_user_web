import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, Mic, MicOff, Search, Trash2, X } from 'lucide-react';
import { POPULAR_SEARCHES } from '../data/catalog';
import { useApp } from '../context/AppContext';
import { ProductSortOption } from '../types';
import { ProductCard } from '../components/ProductCard';
import { getDiscountPercentage } from '../utils/formatters';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export const SearchPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    isBackendAuth,
    catalogRequiresAuth,
    openAuthModal,
    categories,
    products,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
  } = useApp();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProductSortOption>('popularity');
  const [inStockOnly, setInStockOnly] = useState(false);

  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const autoVoiceHandledRef = useRef(false);

  const stopVoiceSearch = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setListening(false);
  }, []);

  const startVoiceSearch = useCallback(() => {
    setVoiceError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        'Voice search is not supported in this browser. Try Chrome, Edge, or Safari.',
      );
      return;
    }

    stopVoiceSearch();
    const recognition = new Ctor();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setListening(true);
      setVoiceError(null);
    };

    recognition.onresult = (event) => {
      let transcript = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        transcript += res[0]?.transcript ?? '';
        if (res.isFinal) isFinal = true;
      }
      const cleaned = transcript.trim().replace(/[.?!]+$/, '');
      if (cleaned) {
        setQuery(cleaned);
        if (isFinal) {
          addRecentSearch(cleaned);
        }
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceError(
          'Microphone permission denied. Allow microphone access in your browser and try again.',
        );
      } else if (event.error === 'no-speech') {
        setVoiceError('No speech detected. Tap the mic and speak clearly.');
      } else if (event.error === 'audio-capture') {
        setVoiceError('No microphone found on this device.');
      } else if (event.error !== 'aborted') {
        setVoiceError('Voice search failed. Please try again.');
      }
      setListening(false);
      recognitionRef.current = null;
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setVoiceError('Could not start microphone. Please try again.');
    }
  }, [addRecentSearch, stopVoiceSearch]);

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        try {
          rec.abort();
        } catch {
          // Ignore abort errors
        }
      }
    };
  }, []);

  // Auto-trigger voice search when navigating here via the header mic button
  useEffect(() => {
    if (searchParams.get('voice') !== '1' || autoVoiceHandledRef.current) return;
    autoVoiceHandledRef.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete('voice');
    setSearchParams(next, { replace: true });
    startVoiceSearch();
  }, [searchParams, setSearchParams, startVoiceSearch]);

  const handleMicClick = () => {
    if (listening) {
      stopVoiceSearch();
    } else {
      startVoiceSearch();
    }
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    let list = products.filter((p) => {
      const cat = categories.find((c) => c.id === p.categoryId);
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q) ||
        (cat?.name.toLowerCase().includes(q) ?? false)
      );
    });
    if (inStockOnly) list = list.filter((p) => p.inStock);
    const sorted = [...list];
    switch (sortBy) {
      case 'priceLowToHigh':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'priceHighToLow':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'discount':
        sorted.sort(
          (a, b) =>
            getDiscountPercentage(b.price, b.mrp) -
            getDiscountPercentage(a.price, a.mrp),
        );
        break;
      default:
        sorted.sort((a, b) => b.popularity - a.popularity);
    }
    return sorted;
  }, [query, sortBy, inStockOnly, products, categories]);

  const applyTerm = (term: string) => {
    setQuery(term);
    addRecentSearch(term);
  };

  return (
    <div className="container" style={{ paddingTop: 18 }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) addRecentSearch(query.trim());
        }}
        style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: listening || voiceError ? 10 : 20 }}
      >
        <button
          type="button"
          className="icon-circle-btn"
          onClick={() => navigate(-1)}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div className={`search-box ${listening ? 'listening' : ''}`} style={{ flex: 1 }}>
          <Search size={18} color="var(--secondary-text)" />
          <input
            autoFocus
            placeholder={
              listening
                ? 'Listening... speak a product name'
                : 'Search milk, apples, paneer, chips, bread...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                color: 'var(--secondary-text)',
                padding: 4,
              }}
            >
              <X size={17} />
            </button>
          )}
          <span className="search-bar-divider" aria-hidden="true" />
          <button
            type="button"
            className={`search-mic-btn ${listening ? 'listening' : ''}`}
            onClick={handleMicClick}
            aria-label={listening ? 'Stop voice search' : 'Start voice search'}
            title={listening ? 'Stop listening' : 'Search by voice'}
          >
            {listening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
        </div>
      </form>

      {listening && (
        <div className="voice-status-bar" role="status" aria-live="polite">
          <span className="voice-dot" aria-hidden="true" />
          <span>Listening... try saying &quot;milk&quot;, &quot;apples&quot;, or &quot;paneer&quot;</span>
          <button
            type="button"
            className="voice-stop-btn"
            onClick={stopVoiceSearch}
          >
            Stop
          </button>
        </div>
      )}

      {voiceError && !listening && (
        <div className="voice-error-bar" role="alert">
          <span>{voiceError}</span>
          <button
            type="button"
            className="voice-dismiss-btn"
            onClick={() => setVoiceError(null)}
            aria-label="Dismiss voice search message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {!isBackendAuth && catalogRequiresAuth ? (
        <div className="empty-state card">
          <h3 style={{ margin: 0 }}>Login to search live products</h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)' }}>
            Sign in to search items, prices, and stock available at your location.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => openAuthModal('login')}>
            Login / Register
          </button>
        </div>
      ) : !query.trim() ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          {recentSearches.length > 0 && (
            <section>
              <div className="section-header">
                <h2 className="section-title" style={{ fontSize: 16 }}>
                  Recent Searches
                </h2>
                <button
                  type="button"
                  className="section-action"
                  onClick={clearRecentSearches}
                  style={{ color: 'var(--secondary-text)', fontSize: 13 }}
                >
                  <Trash2 size={14} /> Clear
                </button>
              </div>
              <div className="chips-row">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    className="chip"
                    onClick={() => applyTerm(term)}
                  >
                    <Clock size={13} /> {term}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="section-title" style={{ fontSize: 16, marginBottom: 12 }}>
              Popular Searches
            </h2>
            <div className="chips-row">
              {POPULAR_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="chip"
                  onClick={() => applyTerm(term)}
                >
                  {term}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h2 className="section-title" style={{ fontSize: 16, marginBottom: 12 }}>
              Browse by Category
            </h2>
            <div className="category-grid">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="category-card"
                  onClick={() => navigate(`/categories/${cat.id}`)}
                >
                  <div className="category-tile">
                    <img src={cat.imageUrl} alt={cat.name} />
                  </div>
                  <span className="category-name">{cat.name}</span>
                </button>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>
                {results.length} result{results.length === 1 ? '' : 's'} for &quot;{query.trim()}&quot;
              </span>
              <button
                type="button"
                className={`chip ${inStockOnly ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => setInStockOnly((v) => !v)}
              >
                In stock
              </button>
            </div>

            <select
              className="form-select"
              style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
            >
              <option value="popularity">Sort: Popular</option>
              <option value="priceLowToHigh">Price: Low to High</option>
              <option value="priceHighToLow">Price: High to Low</option>
              <option value="discount">Highest Discount</option>
            </select>
          </div>

          {results.length === 0 ? (
            <div className="empty-state card">
              <div className="empty-state-icon">
                <Search size={26} />
              </div>
              <h3 style={{ margin: 0 }}>No products found</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)' }}>
                Try searching for &quot;milk&quot;, &quot;apples&quot;, &quot;paneer&quot;, or &quot;chips&quot;.
              </p>
            </div>
          ) : (
            <div className="product-grid">
              {results.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
