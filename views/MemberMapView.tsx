import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { NicheType, NICHES, User } from '../types';
import {
  REGIONAL_HIGHWAYS,
  REGIONAL_TOWNS,
  resolveRegionCoordinates,
  SAMPLE_MAP_MEMBERS,
} from '../utils/locationUtils';

interface MemberMapViewProps {
  currentUser: User | null;
  allUsers: User[];
  onUpdateUser: (user: User) => void;
  onNavigate: (view: any) => void;
  onSelectMember?: (member: User, offerContext?: string) => void;
}

interface MapMember extends User {
  resolvedLocation: {
    lat: number;
    lng: number;
    label: string;
  };
  isSample?: boolean;
  isCurrentUser?: boolean;
}

const NICHE_COLORS: Record<string, string> = {
  [NicheType.MECHANICAL]: '#3b82f6',
  [NicheType.LABOR]: '#10b981',
  [NicheType.RENOVATION]: '#f59e0b',
  [NicheType.BAKERY]: '#f97316',
  [NicheType.PETS]: '#ec4899',
  [NicheType.HEALTH]: '#06b6d4',
  [NicheType.BEAUTY]: '#a855f7',
  [NicheType.FOOD]: '#ef4444',
  [NicheType.FLORIST]: '#84cc16',
  [NicheType.ART]: '#eab308',
  [NicheType.BOUTIQUE]: '#f43f5e',
  [NicheType.EDUCATION]: '#6366f1',
  [NicheType.LIFESTYLE]: '#14b8a6',
  [NicheType.PROFESSIONAL]: '#64748b',
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const MemberMapView: React.FC<MemberMapViewProps> = ({
  currentUser,
  allUsers,
  onUpdateUser,
  onNavigate,
  onSelectMember,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const inhouseSurfaceRef = useRef<HTMLDivElement | null>(null);

  // Default to our 100% in-house interactive map (zero third-party paid/trial services)
  const [mapEngine, setMapEngine] = useState<'inhouse' | 'osm'>('inhouse');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNiche, setSelectedNiche] = useState<NicheType | 'all'>('all');
  const [includeSampleNeighbors, setIncludeSampleNeighbors] = useState(true);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isPickingPin, setIsPickingPin] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tileError, setTileError] = useState(false);

  // In-house map pan & zoom state (0.4x regional overview .. 120x street/block zoom)
  const MAX_INHOUSE_ZOOM = 120;
  const [inhouseZoom, setInhouseZoom] = useState(1.0); // 0.4 .. 120.0
  const [viewCenter, setViewCenter] = useState<{ lat: number; lng: number }>(() => {
    if (currentUser?.location) {
      return { lat: currentUser.location.lat, lng: currentUser.location.lng };
    }
    return resolveRegionCoordinates(currentUser?.region || 'Boissevain', 'hub');
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; lat: number; lng: number; moved: boolean } | null>(null);

  // Merge opted-in registered users with optional community showcase members
  const mapMembers = useMemo<MapMember[]>(() => {
    const merged: MapMember[] = [];
    const seenIds = new Set<string>();

    const registeredPool = [...allUsers];
    if (currentUser && !registeredPool.some((u) => u.id === currentUser.id)) {
      registeredPool.push(currentUser);
    }

    for (const u of registeredPool) {
      if (!u.showOnMap) continue;
      if (seenIds.has(u.id)) continue;
      seenIds.add(u.id);

      const coords =
        u.location && typeof u.location.lat === 'number' && typeof u.location.lng === 'number'
          ? { lat: u.location.lat, lng: u.location.lng }
          : resolveRegionCoordinates(u.region || 'Boissevain', u.id);

      merged.push({
        ...u,
        resolvedLocation: {
          lat: coords.lat,
          lng: coords.lng,
          label: u.location?.label || u.region || 'Local Area',
        },
        isCurrentUser: currentUser?.id === u.id,
      });
    }

    if (includeSampleNeighbors) {
      for (const sample of SAMPLE_MAP_MEMBERS) {
        if (seenIds.has(sample.id)) continue;
        seenIds.add(sample.id);
        merged.push({
          ...sample,
          resolvedLocation: {
            lat: sample.location!.lat,
            lng: sample.location!.lng,
            label: sample.location?.label || sample.region || 'Local Area',
          },
          isSample: true,
        });
      }
    }

    return merged;
  }, [allUsers, currentUser, includeSampleNeighbors]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mapMembers.filter((m) => {
      if (selectedNiche !== 'all' && m.niche !== selectedNiche) return false;
      if (!q) return true;
      const nicheLabel = m.niche ? NICHES[m.niche]?.label.toLowerCase() : '';
      return (
        (m.businessName || '').toLowerCase().includes(q) ||
        (m.name || '').toLowerCase().includes(q) ||
        (m.serviceOffering || '').toLowerCase().includes(q) ||
        (m.bio || '').toLowerCase().includes(q) ||
        (m.region || '').toLowerCase().includes(q) ||
        (m.resolvedLocation.label || '').toLowerCase().includes(q) ||
        nicheLabel.includes(q)
      );
    });
  }, [mapMembers, searchQuery, selectedNiche]);

  const selectedMember = useMemo(
    () => filteredMembers.find((m) => m.id === selectedMemberId) || filteredMembers[0] || null,
    [filteredMembers, selectedMemberId]
  );

  // Toggle current user's visibility on the map
  const handleToggleMyVisibility = () => {
    if (!currentUser) {
      onNavigate('login');
      return;
    }
    const nextVisible = !currentUser.showOnMap;
    const coords =
      currentUser.location ||
      (() => {
        const c = resolveRegionCoordinates(currentUser.region || 'Boissevain', currentUser.id);
        return { lat: c.lat, lng: c.lng, label: currentUser.region || 'Local Area' };
      })();

    onUpdateUser({
      ...currentUser,
      showOnMap: nextVisible,
      location: coords,
      serviceOffering:
        currentUser.serviceOffering ||
        (currentUser.bio ? currentUser.bio.slice(0, 90) : `${currentUser.niche ? NICHES[currentUser.niche].label : 'Local'} services`),
    });
  };

  const handlePlacePin = (lat: number, lng: number) => {
    if (!currentUser) return;
    onUpdateUser({
      ...currentUser,
      showOnMap: true,
      location: {
        lat: Number(lat.toFixed(5)),
        lng: Number(lng.toFixed(5)),
        label: currentUser.location?.label || currentUser.region || 'Neighborhood Area',
      },
    });
    setIsPickingPin(false);
    setSelectedMemberId(currentUser.id);
  };

  // Projection helpers for In-House Map (km per half-height = 85 / inhouseZoom)
  const spanKm = 85 / inhouseZoom;
  const projectPoint = (lat: number, lng: number) => {
    const cosLat = Math.cos((viewCenter.lat * Math.PI) / 180) || 0.65;
    const dLatKm = (lat - viewCenter.lat) * 111;
    const dLngKm = (lng - viewCenter.lng) * 111 * cosLat;
    return {
      xPct: 50 + (dLngKm / (spanKm * 1.45)) * 50,
      yPct: 50 - (dLatKm / spanKm) * 50,
    };
  };

  const unprojectPercent = (xPct: number, yPct: number) => {
    const cosLat = Math.cos((viewCenter.lat * Math.PI) / 180) || 0.65;
    const dLngKm = ((xPct - 50) / 50) * (spanKm * 1.45);
    const dLatKm = ((50 - yPct) / 50) * spanKm;
    return {
      lat: viewCenter.lat + dLatKm / 111,
      lng: viewCenter.lng + dLngKm / (111 * cosLat),
    };
  };

  const handleResetView = () => {
    setInhouseZoom(1.0);
    if (currentUser?.location) {
      setViewCenter({ lat: currentUser.location.lat, lng: currentUser.location.lng });
    } else {
      setViewCenter(resolveRegionCoordinates(currentUser?.region || 'Boissevain', 'hub'));
    }
  };

  // Initialize optional OpenStreetMap Leaflet layer (pure free non-profit OSM, no CARTO/commercial SaaS)
  useEffect(() => {
    if (mapEngine !== 'osm' || !mapContainerRef.current) return;

    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [viewCenter.lat, viewCenter.lng],
      zoom: 9,
      maxZoom: 22,
      zoomControl: true,
    });

    const osmTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors (Free Open Data)',
      maxNativeZoom: 19,
      maxZoom: 22,
      className: 'osm-dark-tiles',
    });

    osmTiles.on('tileerror', () => {
      setTileError(true);
    });

    osmTiles.addTo(map);
    const layerGroup = L.layerGroup().addTo(map);

    leafletMapRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      markersLayerRef.current = null;
    };
  }, [mapEngine]);

  // Handle click-to-place pin on OSM Leaflet map
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || mapEngine !== 'osm') return;

    const onClick = (e: L.LeafletMouseEvent) => {
      if (isPickingPin) {
        handlePlacePin(e.latlng.lat, e.latlng.lng);
      }
    };

    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [isPickingPin, mapEngine, currentUser]);

  // Sync filtered members onto OSM Leaflet marker layer
  useEffect(() => {
    const map = leafletMapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer || mapEngine !== 'osm') return;

    layer.clearLayers();

    const coordCounts = new Map<string, number>();

    filteredMembers.forEach((member) => {
      const color = NICHE_COLORS[member.niche || NicheType.MECHANICAL] || '#3b82f6';
      const isSelected = selectedMember?.id === member.id;

      // Spread markers that share identical or nearly-identical coordinates
      const bucketKey = `${member.resolvedLocation.lat.toFixed(4)}_${member.resolvedLocation.lng.toFixed(4)}`;
      const idxInBucket = coordCounts.get(bucketKey) || 0;
      coordCounts.set(bucketKey, idxInBucket + 1);
      const spiralRadius = idxInBucket === 0 ? 0 : 0.00018 * Math.ceil(idxInBucket / 6);
      const spiralAngle = idxInBucket * ((2 * Math.PI) / 6);
      const renderLat = member.resolvedLocation.lat + Math.sin(spiralAngle) * spiralRadius;
      const renderLng = member.resolvedLocation.lng + Math.cos(spiralAngle) * spiralRadius * 1.4;

      const iconHtml = `
        <div style="
          width: ${isSelected ? '38px' : '30px'};
          height: ${isSelected ? '38px' : '30px'};
          border-radius: 9999px;
          background: ${color};
          border: 2.5px solid ${member.isCurrentUser ? '#34d399' : '#ffffff'};
          box-shadow: 0 0 ${isSelected ? '20px' : '12px'} ${color};
          display: flex;
          align-items: center;
          justify-content: center;
          color: #fff;
          font-size: ${isSelected ? '14px' : '11px'};
          font-weight: 900;
          transition: all 0.2s ease;
        ">
          <i class="${member.niche ? NICHES[member.niche].icon : 'fas fa-store'}"></i>
        </div>
      `;

      const markerIcon = L.divIcon({
        html: iconHtml,
        className: 'custom-member-pin',
        iconSize: [isSelected ? 38 : 30, isSelected ? 38 : 30],
        iconAnchor: [isSelected ? 19 : 15, isSelected ? 19 : 15],
      });

      const marker = L.marker([renderLat, renderLng], {
        icon: markerIcon,
        zIndexOffset: isSelected ? 1000 : 0,
      });

      marker.on('click', () => {
        if (!isPickingPin) {
          setSelectedMemberId(member.id);
        }
      });

      marker.bindTooltip(
        `<div style="font-family: Inter, sans-serif; font-size: 12px;">
          <strong>${member.businessName || member.name}</strong><br/>
          <span style="color: #94a3b8;">${member.serviceOffering || (member.niche ? NICHES[member.niche].label : 'Local Member')}</span>
        </div>`,
        { direction: 'top', offset: [0, -14], className: 'hub-map-tooltip' }
      );

      marker.addTo(layer);
    });
  }, [filteredMembers, selectedMember, mapEngine, isPickingPin]);

  const focusMember = (member: MapMember) => {
    setSelectedMemberId(member.id);
    setViewCenter({ lat: member.resolvedLocation.lat, lng: member.resolvedLocation.lng });
    setInhouseZoom((z) => (z < 12 ? 12 : z));
    if (mapEngine === 'osm' && leafletMapRef.current) {
      leafletMapRef.current.flyTo([member.resolvedLocation.lat, member.resolvedLocation.lng], 15, {
        duration: 0.7,
      });
    }
  };

  const handleCopySubdomain = (subdomain?: string, id?: string) => {
    if (!subdomain) return;
    navigator.clipboard.writeText(subdomain);
    setCopiedId(id || null);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // In-house projected pins with anti-overlap screen-space separation for crowded clusters
  const projectedMembers = useMemo(() => {
    const raw = filteredMembers.map((m) => {
      const { xPct, yPct } = projectPoint(m.resolvedLocation.lat, m.resolvedLocation.lng);
      const distKm = haversineKm(viewCenter.lat, viewCenter.lng, m.resolvedLocation.lat, m.resolvedLocation.lng);
      return { member: m, xPct, yPct, distKm };
    });

    const placed: Array<{
      member: MapMember;
      xPct: number;
      yPct: number;
      distKm: number;
      isCrowded: boolean;
    }> = [];

    for (const item of raw) {
      let x = item.xPct;
      let y = item.yPct;
      let overlapCount = 0;

      // Check proximity to previously placed pins in viewport percentages
      for (const prev of placed) {
        if (Math.abs(prev.xPct - x) < 5.5 && Math.abs(prev.yPct - y) < 8) {
          overlapCount++;
        }
      }

      const isCrowded = overlapCount > 0;
      if (isCrowded) {
        // Fan overlapping pins cleanly in a small deterministic ring (~3-5% apart)
        const angle = overlapCount * ((2 * Math.PI) / 6);
        const step = 3.2 + Math.floor((overlapCount - 1) / 6) * 2.4;
        x += Math.cos(angle) * step;
        y += Math.sin(angle) * (step * 1.15);
      }

      placed.push({ ...item, xPct: x, yPct: y, isCrowded });
    }

    return placed;
  }, [filteredMembers, viewCenter, inhouseZoom]);

  const projectedTowns = useMemo(() => {
    return REGIONAL_TOWNS.map((t) => {
      const { xPct, yPct } = projectPoint(t.lat, t.lng);
      return { ...t, xPct, yPct };
    }).filter((t) => t.xPct >= -10 && t.xPct <= 110 && t.yPct >= -10 && t.yPct <= 110);
  }, [viewCenter, inhouseZoom]);

  const projectedHighways = useMemo(() => {
    return REGIONAL_HIGHWAYS.map((hw) => {
      const pts = hw.points.map((p) => {
        const { xPct, yPct } = projectPoint(p.lat, p.lng);
        return `${xPct.toFixed(2)},${yPct.toFixed(2)}`;
      });
      return { name: hw.name, pointsAttr: pts.join(' ') };
    });
  }, [viewCenter, inhouseZoom]);

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 pb-24 animate-in fade-in duration-500">
      {/* Header & Quick Visibility Control */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 bg-slate-900/60 border border-white/10 rounded-[32px] p-6 md:p-8">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[9px] font-orbitron font-black uppercase tracking-widest">
              100% Free & In-House • No Paid Services or Trials
            </span>
            <span className="text-[10px] font-orbitron text-slate-500 uppercase tracking-widest">
              {filteredMembers.length} {filteredMembers.length === 1 ? 'Business' : 'Businesses'} Visible
            </span>
          </div>
          <h2 className="text-3xl md:text-5xl font-orbitron font-black text-white uppercase tracking-tighter">
            MEMBER <span className="text-blue-500">BUSINESS MAP</span>
          </h2>
          <p className="text-slate-400 text-xs md:text-sm max-w-2xl">
            Glance around to discover neighbors' home businesses—from pool maintenance and diesel repair to fresh bread. Showing your pin is completely optional.
          </p>
        </div>

        {/* Logged-in User Opt-In Status */}
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {currentUser ? (
            <>
              <button
                onClick={handleToggleMyVisibility}
                className={`px-5 py-3 rounded-2xl border font-orbitron text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
                  currentUser.showOnMap
                    ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30'
                    : 'bg-slate-800 border-white/10 text-slate-300 hover:border-blue-500'
                }`}
              >
                <i className={`fas ${currentUser.showOnMap ? 'fa-eye' : 'fa-eye-slash'}`}></i>
                {currentUser.showOnMap ? 'Your Business: Visible' : 'Your Business: Hidden'}
              </button>

              {currentUser.showOnMap && (
                <button
                  onClick={() => setIsPickingPin(!isPickingPin)}
                  className={`px-5 py-3 rounded-2xl border font-orbitron text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
                    isPickingPin
                      ? 'bg-amber-500 text-black border-amber-400 animate-pulse'
                      : 'bg-blue-600/20 border-blue-500/40 text-blue-300 hover:bg-blue-600/30'
                  }`}
                >
                  <i className="fas fa-location-crosshairs"></i>
                  {isPickingPin ? 'Click Map to Set Pin...' : 'Move My Pin'}
                </button>
              )}

              <button
                onClick={() => onNavigate('profile')}
                className="px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-orbitron text-[10px] uppercase tracking-widest transition-all"
              >
                Edit Service
              </button>
            </>
          ) : (
            <button
              onClick={() => onNavigate('onboarding')}
              className="px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-orbitron text-[10px] font-black uppercase tracking-widest transition-all"
            >
              Add Your Home Business
            </button>
          )}
        </div>
      </div>

      {/* Controls: Search, Niche Filter, Map Engine Switcher */}
      <div className="bg-slate-900/50 border border-white/10 rounded-[28px] p-4 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
          <div className="relative flex-grow">
            <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm"></i>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search services or skills (e.g. pool, diesel, bread, welding, Boissevain)..."
              className="w-full bg-black/50 border border-white/10 rounded-2xl py-3.5 pl-11 pr-4 text-sm text-white placeholder:text-slate-600 outline-none focus:border-blue-500 transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Switch between 100% In-House Map (Default) and Free OpenStreetMap Layer */}
            <div className="flex bg-black/60 p-1 rounded-xl border border-white/10">
              <button
                onClick={() => setMapEngine('inhouse')}
                className={`px-4 py-2 rounded-lg text-[10px] font-orbitron font-bold uppercase tracking-wider transition-all ${
                  mapEngine === 'inhouse' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <i className="fas fa-compass mr-1.5"></i> In-House Map
              </button>
              <button
                onClick={() => setMapEngine('osm')}
                className={`px-4 py-2 rounded-lg text-[10px] font-orbitron font-bold uppercase tracking-wider transition-all ${
                  mapEngine === 'osm' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <i className="fas fa-road mr-1.5"></i> OpenStreetMap
              </button>
            </div>

            <button
              onClick={() => setIncludeSampleNeighbors(!includeSampleNeighbors)}
              className={`px-4 py-2.5 rounded-xl border text-[10px] font-orbitron uppercase tracking-wider transition-all ${
                includeSampleNeighbors
                  ? 'bg-indigo-600/20 border-indigo-500/40 text-indigo-300'
                  : 'bg-black/40 border-white/10 text-slate-500'
              }`}
              title="Toggle sample regional member businesses"
            >
              {includeSampleNeighbors ? 'Showing Community Samples' : 'My Accounts Only'}
            </button>
          </div>
        </div>

        {/* Niche Filter Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedNiche('all')}
            className={`px-4 py-1.5 rounded-full text-[10px] font-orbitron uppercase tracking-widest border whitespace-nowrap transition-all ${
              selectedNiche === 'all'
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            All Niches
          </button>
          {Object.values(NICHES).map((n) => (
            <button
              key={n.id}
              onClick={() => setSelectedNiche(n.id)}
              className={`px-4 py-1.5 rounded-full text-[10px] font-orbitron uppercase tracking-widest border whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedNiche === n.id
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <i className={`${n.icon} text-[9px]`}></i>
              {n.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Map + Directory Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Map Surface */}
        <div className="lg:col-span-2 bg-slate-950 border border-white/10 rounded-[32px] overflow-hidden relative shadow-2xl">
          {isPickingPin && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[500] bg-amber-500 text-black px-5 py-2 rounded-full text-xs font-orbitron font-black uppercase tracking-wider shadow-xl whitespace-nowrap">
              Click anywhere on the map to place your approximate business pin
            </div>
          )}

          {tileError && mapEngine === 'osm' && (
            <div className="absolute bottom-4 left-4 z-[500] bg-slate-900/95 border border-amber-500/40 text-amber-300 px-4 py-2 rounded-xl text-xs flex items-center gap-3">
              <span>OpenStreetMap tiles unreachable offline.</span>
              <button
                onClick={() => setMapEngine('inhouse')}
                className="underline font-bold text-white"
              >
                Switch to In-House Map
              </button>
            </div>
          )}

          {mapEngine === 'inhouse' ? (
            /* 100% In-House Pan-and-Zoom Regional Vector Map (Zero External Services, Zero Trials) */
            <div
              ref={inhouseSurfaceRef}
              onMouseDown={(e) => {
                setIsDragging(true);
                dragStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  lat: viewCenter.lat,
                  lng: viewCenter.lng,
                  moved: false,
                };
              }}
              onMouseMove={(e) => {
                if (!isDragging || !dragStartRef.current || !inhouseSurfaceRef.current) return;
                const dx = e.clientX - dragStartRef.current.x;
                const dy = e.clientY - dragStartRef.current.y;
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                  dragStartRef.current.moved = true;
                }
                const rect = inhouseSurfaceRef.current.getBoundingClientRect();
                const cosLat = Math.cos((dragStartRef.current.lat * Math.PI) / 180) || 0.65;
                const dLng = -(dx / rect.width) * ((spanKm * 2 * 1.45) / (111 * cosLat));
                const dLat = (dy / rect.height) * ((spanKm * 2) / 111);
                setViewCenter({
                  lat: dragStartRef.current.lat + dLat,
                  lng: dragStartRef.current.lng + dLng,
                });
              }}
              onMouseUp={(e) => {
                const wasDrag = dragStartRef.current?.moved;
                setIsDragging(false);
                dragStartRef.current = null;
                if (isPickingPin && !wasDrag && inhouseSurfaceRef.current) {
                  const rect = inhouseSurfaceRef.current.getBoundingClientRect();
                  const xPct = ((e.clientX - rect.left) / rect.width) * 100;
                  const yPct = ((e.clientY - rect.top) / rect.height) * 100;
                  const { lat, lng } = unprojectPercent(xPct, yPct);
                  handlePlacePin(lat, lng);
                }
              }}
              onMouseLeave={() => {
                setIsDragging(false);
                dragStartRef.current = null;
              }}
              onWheel={(e) => {
                e.preventDefault();
                setInhouseZoom((z) =>
                  Math.max(0.4, Math.min(MAX_INHOUSE_ZOOM, Number((z * (e.deltaY < 0 ? 1.2 : 0.83)).toFixed(2))))
                );
              }}
              className={`w-full h-[500px] md:h-[600px] relative overflow-hidden bg-[#060913] select-none ${
                isPickingPin ? 'cursor-crosshair' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                backgroundImage:
                  'linear-gradient(rgba(59,130,246,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,0.06) 1px, transparent 1px)',
                backgroundSize: `${Math.max(24, Math.min(72, 42 * (inhouseZoom >= 8 ? 1.35 : 1)))}px ${Math.max(24, Math.min(72, 42 * (inhouseZoom >= 8 ? 1.35 : 1)))}px`,
              }}
            >
              {/* In-House Regional Highways SVG Overlay */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {projectedHighways.map((hw) => (
                  <polyline
                    key={hw.name}
                    points={hw.pointsAttr}
                    fill="none"
                    stroke="rgba(59, 130, 246, 0.25)"
                    strokeWidth="0.45"
                    strokeDasharray="1.2 0.8"
                  />
                ))}
              </svg>

              {/* Concentric Range Rings */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[32%] aspect-square rounded-full border border-cyan-500/20 pointer-events-none">
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[9px] font-mono text-cyan-400/70 bg-[#060913] px-1.5 whitespace-nowrap">
                  {spanKm * 0.32 < 1
                    ? `~${Math.max(50, Math.round(spanKm * 320))} m`
                    : `~${(spanKm * 0.32).toFixed(spanKm * 0.32 < 5 ? 1 : 0)} km`}
                </span>
              </div>
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[66%] aspect-square rounded-full border border-cyan-500/15 pointer-events-none">
                <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[9px] font-mono text-cyan-400/60 bg-[#060913] px-1.5 whitespace-nowrap">
                  {spanKm * 0.66 < 1
                    ? `~${Math.max(100, Math.round(spanKm * 660))} m`
                    : `~${(spanKm * 0.66).toFixed(spanKm * 0.66 < 5 ? 1 : 0)} km`}
                </span>
              </div>

              {/* Town Labels */}
              {projectedTowns.map((town) => (
                <div
                  key={town.name}
                  style={{ left: `${town.xPct}%`, top: `${town.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center gap-1.5"
                >
                  <div
                    className={`rounded-full ${
                      town.major ? 'w-2 h-2 bg-slate-400/70' : 'w-1.5 h-1.5 bg-slate-500/50'
                    }`}
                  />
                  <span
                    className={`font-orbitron uppercase tracking-wider whitespace-nowrap ${
                      town.major ? 'text-[10px] text-slate-400/80 font-bold' : 'text-[8px] text-slate-500/80'
                    }`}
                  >
                    {town.name}
                  </span>
                </div>
              ))}

              {/* Member Business Pins */}
              {projectedMembers.map(({ member, xPct, yPct, distKm, isCrowded }) => {
                if (xPct < -5 || xPct > 105 || yPct < -5 || yPct > 105) return null;
                const color = NICHE_COLORS[member.niche || NicheType.MECHANICAL] || '#3b82f6';
                const isSelected = selectedMember?.id === member.id;
                const showPermanentLabel = isSelected || !isCrowded || inhouseZoom >= 8;
                const distLabel = distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${Math.round(distKm)} km`;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isPickingPin) setSelectedMemberId(member.id);
                    }}
                    style={{ left: `${xPct}%`, top: `${yPct}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 group flex flex-col items-center ${
                      isSelected ? 'z-30' : 'z-10 hover:z-20'
                    }`}
                  >
                    <div
                      style={{
                        backgroundColor: color,
                        boxShadow: isSelected ? `0 0 24px ${color}` : `0 0 12px ${color}80`,
                      }}
                      className={`w-9 h-9 rounded-full border-2 flex items-center justify-center text-white transition-transform ${
                        isSelected
                          ? 'scale-125 border-white'
                          : member.isCurrentUser
                            ? 'border-emerald-300 group-hover:scale-110'
                            : 'border-white/80 group-hover:scale-110'
                      }`}
                    >
                      <i className={`${member.niche ? NICHES[member.niche].icon : 'fas fa-store'} text-xs`}></i>
                    </div>
                    <div
                      className={`mt-1.5 px-2.5 py-1 rounded-lg border text-left whitespace-nowrap shadow-xl transition-all ${
                        showPermanentLabel ? 'block' : 'hidden group-hover:block'
                      } ${
                        isSelected
                          ? 'bg-slate-900 border-blue-400/60'
                          : 'bg-slate-950/95 border-white/15'
                      }`}
                    >
                      <div className="text-[10px] font-bold text-white leading-tight">
                        {member.businessName || member.name}
                      </div>
                      <div className="text-[9px] text-slate-400 leading-tight">
                        {member.serviceOffering
                          ? member.serviceOffering.split(',')[0].slice(0, 28)
                          : member.resolvedLocation.label}{' '}
                        • {distLabel}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Top-left Status Badge */}
              <div className="absolute top-4 left-4 bg-black/75 border border-white/10 px-3.5 py-1.5 rounded-xl text-[10px] font-orbitron text-emerald-400 uppercase tracking-widest pointer-events-none flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                In-House Sovereign Map • Drag to Pan • Scroll to Zoom ({inhouseZoom.toFixed(1)}x)
              </div>

              {/* Zoom & Reset Controls */}
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute top-4 right-4 z-20 flex flex-col gap-1.5 bg-slate-900/90 border border-white/10 p-1.5 rounded-2xl shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => setInhouseZoom((z) => Math.min(MAX_INHOUSE_ZOOM, Number((z * 1.45).toFixed(2))))}
                  disabled={inhouseZoom >= MAX_INHOUSE_ZOOM}
                  className="w-8 h-8 rounded-xl bg-white/5 hover:bg-blue-600 disabled:opacity-35 text-white text-sm font-bold flex items-center justify-center transition-colors"
                  title="Zoom In Closer"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setInhouseZoom((z) => Math.max(0.4, Number((z * 0.7).toFixed(2))))}
                  disabled={inhouseZoom <= 0.4}
                  className="w-8 h-8 rounded-xl bg-white/5 hover:bg-blue-600 disabled:opacity-35 text-white text-sm font-bold flex items-center justify-center transition-colors"
                  title="Zoom Out"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="w-8 h-8 rounded-xl bg-white/5 hover:bg-emerald-600 text-slate-300 hover:text-white text-[10px] flex items-center justify-center transition-colors"
                  title="Recenter Map"
                >
                  <i className="fas fa-crosshairs"></i>
                </button>
              </div>

              {/* Center Coordinates Readout */}
              <div className="absolute bottom-3 right-4 bg-black/70 border border-white/10 px-3 py-1 rounded-lg text-[10px] font-mono text-slate-400 pointer-events-none">
                Center: {viewCenter.lat.toFixed(4)}, {viewCenter.lng.toFixed(4)} • {inhouseZoom.toFixed(1)}x / {MAX_INHOUSE_ZOOM}x
              </div>
            </div>
          ) : (
            <div
              ref={mapContainerRef}
              className={`w-full h-[500px] md:h-[600px] ${isPickingPin ? 'cursor-crosshair' : ''}`}
            />
          )}

          {/* Selected Business Overlay Card */}
          {selectedMember && (
            <div className="p-6 bg-slate-900/95 border-t border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div
                onClick={() =>
                  onSelectMember?.(
                    selectedMember,
                    selectedMember.serviceOffering || selectedMember.businessName || selectedMember.name
                  )
                }
                className="space-y-1.5 cursor-pointer group flex-grow"
                title="Click to open member profile and contact info"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-blue-600/20 border border-blue-500/30 text-blue-300 text-[9px] font-orbitron uppercase tracking-wider">
                    {selectedMember.niche ? NICHES[selectedMember.niche].label : 'Member'}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    <i className="fas fa-location-dot mr-1 text-emerald-400"></i>
                    {selectedMember.resolvedLocation.label}
                  </span>
                  {selectedMember.isCurrentUser && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[9px] font-orbitron uppercase">
                      Your Node
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-orbitron font-bold text-white group-hover:text-blue-400 transition-colors">
                  {selectedMember.businessName || selectedMember.name}
                  <span className="text-xs font-sans font-normal text-slate-400 ml-2">
                    ({selectedMember.name})
                  </span>
                </h3>
                <p className="text-sm text-emerald-300 font-medium group-hover:underline">
                  {selectedMember.serviceOffering || selectedMember.bio || 'Local member services available.'}
                </p>
                {selectedMember.bio && selectedMember.serviceOffering && (
                  <p className="text-xs text-slate-400 italic">"{selectedMember.bio}"</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                {selectedMember.subdomain && (
                  <button
                    onClick={() => handleCopySubdomain(selectedMember.subdomain, selectedMember.id)}
                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-orbitron text-slate-200 transition-all"
                  >
                    <i className="fas fa-link mr-1.5 text-blue-400"></i>
                    {copiedId === selectedMember.id ? 'Copied!' : 'Copy Hub Link'}
                  </button>
                )}
                <button
                  onClick={() =>
                    onSelectMember?.(
                      selectedMember,
                      selectedMember.serviceOffering || selectedMember.businessName || selectedMember.name
                    )
                  }
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-orbitron font-bold uppercase tracking-wider transition-all flex items-center gap-2"
                >
                  <i className="fas fa-user-circle"></i>
                  View Profile & Contact
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Member Directory Sidebar */}
        <div className="bg-slate-900/50 border border-white/10 rounded-[32px] p-5 flex flex-col h-[580px] md:h-[700px]">
          <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
            <h3 className="text-xs font-orbitron font-black text-white uppercase tracking-widest">
              Nearby Member Services
            </h3>
            <span className="text-[10px] font-mono text-slate-400">{filteredMembers.length} shown</span>
          </div>

          <div className="flex-grow overflow-y-auto space-y-3 pr-1">
            {filteredMembers.length === 0 ? (
              <div className="text-center py-16 text-slate-500 space-y-3">
                <i className="fas fa-map-signs text-3xl opacity-40"></i>
                <p className="text-xs">No matching member businesses visible for that filter.</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedNiche('all');
                  }}
                  className="text-xs text-blue-400 underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              filteredMembers.map((member) => {
                const isSelected = selectedMember?.id === member.id;
                const nicheInfo = member.niche ? NICHES[member.niche] : null;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => focusMember(member)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all space-y-2 ${
                      isSelected
                        ? 'bg-blue-600/15 border-blue-500/60 shadow-lg'
                        : 'bg-black/40 border-white/5 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0 text-xs"
                          style={{ backgroundColor: NICHE_COLORS[member.niche || NicheType.MECHANICAL] || '#3b82f6' }}
                        >
                          <i className={nicheInfo?.icon || 'fas fa-store'}></i>
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">
                            {member.businessName || member.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {member.resolvedLocation.label}
                          </div>
                        </div>
                      </div>
                      {member.isCurrentUser && (
                        <span className="text-[9px] font-orbitron px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">
                          YOU
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-300 line-clamp-2">
                      {member.serviceOffering || member.bio || nicheInfo?.description}
                    </p>
                    <div className="pt-1 flex justify-end">
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMember?.(
                            member,
                            member.serviceOffering || member.businessName || member.name
                          );
                        }}
                        className="text-[10px] font-orbitron font-bold text-blue-400 hover:text-blue-300 uppercase tracking-wider inline-flex items-center gap-1"
                      >
                        Contact Profile <i className="fas fa-arrow-right text-[9px]"></i>
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <style>{`
        .custom-member-pin {
          background: transparent;
          border: none;
        }
        .osm-dark-tiles {
          filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(90%);
        }
        .hub-map-tooltip {
          background: rgba(10, 10, 14, 0.95);
          border: 1px solid rgba(59, 130, 246, 0.4);
          color: #ffffff;
          border-radius: 10px;
          padding: 6px 10px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.5);
        }
        .hub-map-tooltip::before {
          border-top-color: rgba(59, 130, 246, 0.4) !important;
        }
      `}</style>
    </div>
  );
};

export default MemberMapView;
