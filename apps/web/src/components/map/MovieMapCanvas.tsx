import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid, Orbit, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { FeaturedMovie } from '../hero/SpotlightHero';
import { SafeImage } from '../common/SafeImage';
import { resolvePosterUrl } from '../../utils/mediaImage';

interface MovieMapCanvasProps {
  centerMovie: FeaturedMovie;
  nodes: FeaturedMovie[];
  loading?: boolean;
  onSelectNode: (node: FeaturedMovie) => void;
  onHoverNode?: (node: FeaturedMovie | null) => void;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const MAX_DESKTOP_NODES = 12;
const MAX_MOBILE_NODES = 8;

function toLitePosterUrl(url?: string): string {
  const resolved = resolvePosterUrl(url, 'w342');
  if (!resolved) return '';
  return resolved.replace(
    /(image\.tmdb\.org\/t\/p\/)(original|w1280|w780|w500)(\/)/i,
    '$1w342$3'
  );
}

function getTypeShortLabel(movie: FeaturedMovie): string {
  if (movie.mediaSubtype === 'donghua' || movie.originCountry === 'CN') return 'DONGHUA';
  if (movie.mediaType === 'anime') return 'ANIME';
  if (movie.mediaType === 'tv' || movie.mediaType === 'series') return 'TV';
  return 'MOVIE';
}

export function MovieMapCanvas({
  centerMovie,
  nodes,
  loading = false,
  onSelectNode,
  onHoverNode,
}: MovieMapCanvasProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [viewMode, setViewMode] = useState<'orbit' | 'grid'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'orbit'
  );
  const [motionPaused, setMotionPaused] = useState(false);
  const [isCollapsing, setIsCollapsing] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<FeaturedMovie | null>(null);

  // Mutable 3D transform state kept strictly out of React state -> zero re-renders per frame
  const rotYRef = useRef(0.28);
  const rotXRef = useRef(0.16);
  const zoomRef = useRef(1);
  const hoveredIdRef = useRef<string | null>(null);
  const motionPausedRef = useRef(false);
  const isCollapsingRef = useRef(false);
  const dragStateRef = useRef<{ dragging: boolean; lastX: number; lastY: number; moved: boolean }>({
    dragging: false,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const nodeElRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const edgeElRefs = useRef<Array<SVGLineElement | null>>([]);
  const ringSmallRef = useRef<SVGCircleElement | null>(null);
  const ringLargeRef = useRef<SVGCircleElement | null>(null);

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobileViewport(mobile);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const visibleNodes = useMemo(
    () => nodes.slice(0, isMobileViewport ? MAX_MOBILE_NODES : MAX_DESKTOP_NODES),
    [nodes, isMobileViewport]
  );

  // Sync discrete React flags into refs for rAF reader
  useEffect(() => {
    motionPausedRef.current = motionPaused;
  }, [motionPaused]);

  useEffect(() => {
    isCollapsingRef.current = isCollapsing;
  }, [isCollapsing]);

  useEffect(() => {
    hoveredIdRef.current = hoveredNode?.id || null;
  }, [hoveredNode]);

  useEffect(() => {
    setIsCollapsing(false);
  }, [centerMovie.id]);

  // Direct DOM projection updater (GPU translate3d + SVG line x2/y2 without React diffing)
  const applyOrbitTransforms = useCallback(() => {
    if (viewMode !== 'orbit') return;
    const count = Math.max(visibleNodes.length, 1);
    const cosY = Math.cos(rotYRef.current);
    const sinY = Math.sin(rotYRef.current);
    const cosX = Math.cos(rotXRef.current);
    const sinX = Math.sin(rotXRef.current);
    const zoom = zoomRef.current;
    const radiusScale = isCollapsingRef.current ? 0.14 : 1;

    if (ringSmallRef.current) {
      ringSmallRef.current.setAttribute('r', (160 * zoom).toFixed(1));
    }
    if (ringLargeRef.current) {
      ringLargeRef.current.setAttribute('r', (240 * zoom).toFixed(1));
    }

    for (let idx = 0; idx < visibleNodes.length; idx++) {
      const movie = visibleNodes[idx];
      const frac = count > 1 ? idx / (count - 1) : 0.5;
      const elev = (frac - 0.5) * 1.45;
      const theta = GOLDEN_ANGLE * idx;
      const radius = idx % 2 === 0 ? 188 : 246;

      const radialCos = Math.sqrt(Math.max(0.28, 1 - elev * elev * 0.48));
      const sx = radialCos * Math.cos(theta) * radius;
      const sy = elev * radius * 0.62;
      const sz = radialCos * Math.sin(theta) * radius;

      const x1 = sx * cosY - sz * sinY;
      const z1 = sx * sinY + sz * cosY;
      const y2 = sy * cosX - z1 * sinX;
      const z2 = sy * sinX + z1 * cosX;

      const perspective = 680 / (680 - z2);
      let projX = x1 * perspective * zoom;
      let projY = y2 * perspective * zoom;

      // Center Exclusion Bubble (115px) keeps neighbors clear of the center anchor card
      const dist = Math.hypot(projX, projY);
      const minGap = 115 * zoom;
      if (dist < minGap && dist > 0.001) {
        const push = minGap / dist;
        projX *= push;
        projY *= push;
      }

      const x = projX * radiusScale;
      const y = projY * radiusScale;
      const depthNorm = Math.max(0, Math.min(1, (z2 + radius) / (radius * 2)));
      const scale = isCollapsingRef.current ? 0.45 : 0.72 + depthNorm * 0.42;
      const opacity = isCollapsingRef.current ? 0.25 : 0.55 + depthNorm * 0.45;
      const isHovered = hoveredIdRef.current === movie.id;
      const finalScale = isHovered ? scale * 1.14 : scale;

      const btnEl = nodeElRefs.current[idx];
      if (btnEl) {
        btnEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${finalScale.toFixed(3)})`;
        btnEl.style.opacity = isHovered ? '1' : opacity.toFixed(3);
        btnEl.style.zIndex = String(isHovered ? 40 : Math.max(2, Math.round(18 + z2 / 25)));
      }

      const lineEl = edgeElRefs.current[idx];
      if (lineEl) {
        lineEl.setAttribute('x2', (x * 1.08).toFixed(1));
        lineEl.setAttribute('y2', (y * 1.02).toFixed(1));
        lineEl.setAttribute(
          'stroke',
          isHovered
            ? 'rgba(245, 158, 11, 0.85)'
            : `rgba(255, 255, 255, ${Math.max(0.08, opacity * 0.22).toFixed(2)})`
        );
        lineEl.setAttribute('stroke-width', isHovered ? '2' : '0.9');
      }
    }
  }, [visibleNodes, viewMode]);

  // Initial projection whenever node list, viewMode, or collapse state settles
  useEffect(() => {
    applyOrbitTransforms();
  }, [applyOrbitTransforms, isCollapsing, hoveredNode]);

  // 60 FPS GPU-composited requestAnimationFrame loop (zero React setState calls inside tick)
  useEffect(() => {
    if (viewMode !== 'orbit' || prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (ts: number) => {
      const dt = Math.min(48, ts - lastTs);
      lastTs = ts;
      if (
        !document.hidden &&
        !motionPausedRef.current &&
        !dragStateRef.current.dragging &&
        !hoveredIdRef.current &&
        !isCollapsingRef.current
      ) {
        rotYRef.current += dt * 0.00018;
        applyOrbitTransforms();
      }
      rafId = requestAnimationFrame(step);
    };

    const handleVisibility = () => {
      lastTs = performance.now();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(step);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      cancelAnimationFrame(rafId);
    };
  }, [viewMode, prefersReducedMotion, applyOrbitTransforms]);

  const handleDragStart = (clientX: number, clientY: number) => {
    dragStateRef.current = { dragging: true, lastX: clientX, lastY: clientY, moved: false };
  };

  const handleDragMove = (clientX: number, clientY: number) => {
    if (!dragStateRef.current.dragging) return;
    const dx = clientX - dragStateRef.current.lastX;
    const dy = clientY - dragStateRef.current.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      dragStateRef.current.moved = true;
    }
    dragStateRef.current.lastX = clientX;
    dragStateRef.current.lastY = clientY;
    rotYRef.current += dx * 0.0065;
    rotXRef.current = Math.max(-0.85, Math.min(0.85, rotXRef.current + dy * 0.0055));
    applyOrbitTransforms();
  };

  const handleDragEnd = () => {
    dragStateRef.current.dragging = false;
  };

  const handleNodeClick = (movie: FeaturedMovie) => {
    if (dragStateRef.current.moved) return;
    if (viewMode === 'grid') {
      onSelectNode(movie);
      return;
    }
    setIsCollapsing(true);
    isCollapsingRef.current = true;
    applyOrbitTransforms();
    setTimeout(() => {
      onSelectNode(movie);
    }, 180);
  };

  const statusText = hoveredNode
    ? `${hoveredNode.title} • ${hoveredNode.releaseYear} (${hoveredNode.matchScore}% similarity)`
    : loading
      ? 'Resolving similarity vectors...'
      : viewMode === 'grid'
        ? `Showing ${visibleNodes.length} nearest titles to ${centerMovie.title}`
        : `Click any connected node to recenter • Drag canvas to orbit (${visibleNodes.length} neighbors)`;

  return (
    <div
      data-testid="movie-map-canvas"
      onMouseDown={viewMode === 'orbit' ? (e) => handleDragStart(e.clientX, e.clientY) : undefined}
      onMouseMove={viewMode === 'orbit' ? (e) => handleDragMove(e.clientX, e.clientY) : undefined}
      onMouseUp={viewMode === 'orbit' ? handleDragEnd : undefined}
      onMouseLeave={viewMode === 'orbit' ? handleDragEnd : undefined}
      onTouchStart={
        viewMode === 'orbit'
          ? (e) => e.touches[0] && handleDragStart(e.touches[0].clientX, e.touches[0].clientY)
          : undefined
      }
      onTouchMove={
        viewMode === 'orbit'
          ? (e) => e.touches[0] && handleDragMove(e.touches[0].clientX, e.touches[0].clientY)
          : undefined
      }
      onTouchEnd={viewMode === 'orbit' ? handleDragEnd : undefined}
      className={`relative w-full min-h-[540px] sm:min-h-[600px] rounded-3xl bg-[#0B0D13] bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.12)_0%,rgba(225,29,72,0.06)_40%,transparent_72%)] border border-white/10 overflow-hidden select-none shadow-2xl ${viewMode === 'orbit' ? 'cursor-grab active:cursor-grabbing' : 'p-4 sm:p-6 pb-16'
        }`}
    >
      {viewMode === 'grid' ? (
        <div className="space-y-4 pb-12">
          {/* Compact Center Title Strip */}
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#12151C] border border-[#F59E0B]/40">
            <div className="w-11 h-16 rounded-lg overflow-hidden shrink-0 border border-[#F59E0B]/50">
              <SafeImage
                src={toLitePosterUrl(centerMovie.posterUrl)}
                alt={centerMovie.title}
                fallbackTitle={centerMovie.title}
                loading="lazy"
                decoding="async"
                aspectRatioClass="w-full h-full"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#F59E0B]">
                Focus Anchor
              </span>
              <h3 className="text-sm font-bold text-[#F4F1EA] truncate">{centerMovie.title}</h3>
              <p className="text-[11px] text-[#8E95A5] truncate">
                {centerMovie.releaseYear} • {(centerMovie.genres || []).slice(0, 3).join(', ')}
              </p>
            </div>
          </div>

          {/* 2D Fast Neighbor Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {visibleNodes.map((movie) => (
              <button
                key={movie.id}
                type="button"
                data-testid="movie-map-node"
                data-node-title={movie.title}
                onClick={() => handleNodeClick(movie)}
                onMouseEnter={() => {
                  setHoveredNode(movie);
                  onHoverNode?.(movie);
                }}
                onMouseLeave={() => {
                  setHoveredNode((prev) => (prev?.id === movie.id ? null : prev));
                  onHoverNode?.(null);
                }}
                className="group relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#12151C] border border-white/10 hover:border-[#F59E0B] transition-colors cursor-pointer text-left"
              >
                <SafeImage
                  src={toLitePosterUrl(movie.posterUrl)}
                  alt={movie.title}
                  fallbackTitle={movie.title}
                  loading="lazy"
                  decoding="async"
                  aspectRatioClass="w-full h-full"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-mono text-[#F4F1EA]">
                  {getTypeShortLabel(movie)}
                </span>
                <div className="absolute bottom-2 inset-x-2">
                  <p className="text-xs font-semibold text-[#F4F1EA] truncate">{movie.title}</p>
                  <p className="text-[10px] font-mono text-[#F59E0B]">{movie.matchScore}% match</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Constellation Hairlines Connecting Center to 3D Orbit Nodes */}
          <svg
            viewBox="-400 -320 800 640"
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="xMidYMid meet"
          >
            <circle
              ref={ringSmallRef}
              cx={0}
              cy={0}
              r={160}
              fill="none"
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="4 6"
            />
            <circle ref={ringLargeRef} cx={0} cy={0} r={240} fill="none" stroke="rgba(255,255,255,0.035)" />
            {visibleNodes.map((movie, idx) => (
              <line
                key={`edge-${movie.id}`}
                ref={(el) => {
                  edgeElRefs.current[idx] = el;
                }}
                x1={0}
                y1={0}
                x2={0}
                y2={0}
                stroke="rgba(255, 255, 255, 0.14)"
                strokeWidth={0.9}
              />
            ))}
          </svg>

          {/* Center Anchor Hub */}
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none flex flex-col items-center"
            title={centerMovie.title}
          >
            <div className="w-16 h-24 sm:w-20 sm:h-28 rounded-xl overflow-hidden border-2 border-[#F59E0B] shadow-lg bg-[#12151C]">
              <SafeImage
                src={toLitePosterUrl(centerMovie.posterUrl)}
                alt={centerMovie.title}
                fallbackTitle={centerMovie.title}
                loading="eager"
                decoding="async"
                aspectRatioClass="w-full h-full"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-[#08090C]/95 border border-[#F59E0B]/40 text-[10px] font-mono text-[#F59E0B] whitespace-nowrap shadow">
              {centerMovie.title}
            </span>
          </div>

          {/* Connected 3D Orbit Poster Nodes (GPU translate3d, zero per-frame React diff) */}
          {visibleNodes.map((movie, idx) => {
            const isHovered = hoveredNode?.id === movie.id;
            return (
              <button
                key={movie.id}
                ref={(el) => {
                  nodeElRefs.current[idx] = el;
                }}
                type="button"
                data-testid="movie-map-node"
                data-node-title={movie.title}
                onClick={() => handleNodeClick(movie)}
                onMouseEnter={() => {
                  hoveredIdRef.current = movie.id;
                  setHoveredNode(movie);
                  onHoverNode?.(movie);
                  applyOrbitTransforms();
                }}
                onMouseLeave={() => {
                  hoveredIdRef.current = null;
                  setHoveredNode((prev) => (prev?.id === movie.id ? null : prev));
                  onHoverNode?.(null);
                  applyOrbitTransforms();
                }}
                style={{
                  left: '50%',
                  top: '50%',
                  willChange: 'transform, opacity',
                  transform: 'translate3d(0px, 0px, 0) translate(-50%, -50%) scale(0.9)',
                }}
                className={`group absolute w-14 sm:w-16 aspect-[2/3] rounded-xl overflow-hidden bg-[#12151C] border cursor-pointer shadow-lg focus:outline-none ${isHovered
                  ? 'border-[#F59E0B] ring-2 ring-[#F59E0B]/60'
                  : 'border-white/20 hover:border-[#F59E0B]'
                  }`}
              >
                <SafeImage
                  src={toLitePosterUrl(movie.posterUrl)}
                  alt={movie.title}
                  fallbackTitle={movie.title}
                  loading="lazy"
                  decoding="async"
                  aspectRatioClass="w-full h-full"
                  className="w-full h-full object-cover pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-1 inset-x-1 text-left pointer-events-none">
                  <p className="text-[9px] font-semibold text-[#F4F1EA] truncate leading-tight">
                    {movie.title}
                  </p>
                  <span className="text-[8px] font-mono-numbers text-[#F59E0B]">
                    {movie.matchScore}%
                  </span>
                </div>
              </button>
            );
          })}
        </>
      )}

      {/* Canvas HUD Controls */}
      <div className="absolute bottom-4 inset-x-4 flex flex-wrap items-center justify-between gap-2 z-30 pointer-events-none">
        <span
          data-testid="map-hover-status"
          className="px-3 py-1.5 rounded-full bg-black/75 border border-white/10 text-[11px] font-mono text-[#F4F1EA]/90 max-w-[60%] truncate"
        >
          {statusText}
        </span>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            data-testid="map-toggle-view-btn"
            onClick={() => setViewMode((v) => (v === 'orbit' ? 'grid' : 'orbit'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 hover:bg-white/15 border border-white/15 text-[11px] font-mono text-[#F4F1EA] cursor-pointer"
          >
            {viewMode === 'orbit' ? <Grid size={11} /> : <Orbit size={11} />}
            <span>{viewMode === 'orbit' ? '2D Grid' : '3D Orbit'}</span>
          </button>

          {viewMode === 'orbit' && (
            <>
              <button
                type="button"
                data-testid="map-toggle-motion-btn"
                onClick={() => setMotionPaused((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/75 hover:bg-white/15 border border-white/15 text-[11px] font-mono text-[#F4F1EA] cursor-pointer"
              >
                {motionPaused ? <Play size={11} fill="currentColor" /> : <Pause size={11} />}
                <span>{motionPaused ? 'Resume Motion' : 'Pause Motion'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomRef.current = Math.max(0.7, Number((zoomRef.current - 0.12).toFixed(2)));
                  applyOrbitTransforms();
                }}
                aria-label="Zoom out map"
                className="p-2 rounded-full bg-black/75 hover:bg-white/15 border border-white/10 text-[#F4F1EA] cursor-pointer"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  zoomRef.current = Math.min(1.35, Number((zoomRef.current + 0.12).toFixed(2)));
                  applyOrbitTransforms();
                }}
                aria-label="Zoom in map"
                className="p-2 rounded-full bg-black/75 hover:bg-white/15 border border-white/10 text-[#F4F1EA] cursor-pointer"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  rotYRef.current = 0.28;
                  rotXRef.current = 0.16;
                  zoomRef.current = 1;
                  applyOrbitTransforms();
                }}
                aria-label="Recenter map"
                className="p-2 rounded-full bg-black/75 hover:bg-white/15 border border-white/10 text-[#F59E0B] cursor-pointer"
              >
                <RotateCcw size={14} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
