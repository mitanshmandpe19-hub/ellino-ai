import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Layers, Map as MapIcon, RotateCcw, Volume2, ZoomIn, ZoomOut } from 'lucide-react';
import type { MapLayerKey, RegionMetrics, SectionId } from '../types/climate';
import { MAP_LAYER_META } from '../utils/i18n';
import {
  getLayerColor,
  getLayerProbText,
  getLayerValue,
  MAP_RISK_LEGEND,
  projectIndiaStates,
  projectMaharashtraDistricts,
} from '../utils/indiaGeoMaps';
import { ProbabilityBadge } from './ProbabilityBadge';

interface AgriMapSectionProps {
  states: RegionMetrics[];
  districts: RegionMetrics[];
  selectedStateId: string;
  selectedDistrictId: string;
  activeRegion: RegionMetrics;
  isHighlighted: boolean;
  initialScope?: 'india' | 'maharashtra';
  controlledLayer?: MapLayerKey;
  onLayerChange?: (layer: MapLayerKey) => void;
  onSelectState: (stateId: string) => void;
  onSelectDistrict: (districtId: string) => void;
  onExplainSection: (section: SectionId) => void;
  onBackHome: () => void;
}

const SVG_W = 620;
const SVG_H = 470;

export const AgriMapSection: React.FC<AgriMapSectionProps> = ({
  states,
  districts,
  selectedStateId,
  selectedDistrictId,
  activeRegion,
  isHighlighted,
  initialScope = 'india',
  controlledLayer,
  onLayerChange,
  onSelectState,
  onSelectDistrict,
  onExplainSection,
  onBackHome,
}) => {
  const [scope, setScope] = useState<'maharashtra' | 'india'>(initialScope);
  const [localLayer, setLocalLayer] = useState<MapLayerKey>('combinedRisk');
  const [zoom, setZoom] = useState<number>(1);
  const [hovered, setHovered] = useState<{
    region: RegionMetrics;
    x: number;
    y: number;
  } | null>(null);

  const activeLayer = controlledLayer ?? localLayer;
  const setActiveLayer = (layer: MapLayerKey) => {
    setLocalLayer(layer);
    onLayerChange?.(layer);
  };

  useEffect(() => {
    setScope(initialScope);
    setZoom(1);
    setHovered(null);
  }, [initialScope]);

  const indiaPaths = useMemo(() => projectIndiaStates(SVG_W, SVG_H, 16), []);
  const mhPaths = useMemo(() => projectMaharashtraDistricts(SVG_W, SVG_H, 24), []);

  const regionLookup = useMemo(() => {
    const map = new Map<string, RegionMetrics>();
    (scope === 'india' ? states : districts).forEach((r) => map.set(r.id, r));
    return map;
  }, [districts, scope, states]);

  const activePaths = scope === 'india' ? indiaPaths : mhPaths;
  const nagpurPath = useMemo(() => mhPaths.find((p) => p.regionId === 'NAGPUR'), [mhPaths]);
  const mhIndiaPath = useMemo(() => indiaPaths.find((p) => p.regionId === 'MH'), [indiaPaths]);

  const layerKeys: MapLayerKey[] = [
    'rainfall',
    'soilMoisture',
    'groundwater',
    'reservoir',
    'heat',
    'combinedRisk',
  ];

  const handleMouseMove = (
    e: React.MouseEvent<SVGPathElement>,
    region: RegionMetrics
  ) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    setHovered({
      region,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  return (
    <section
      id="section-map"
      data-jarvis-section="map"
      aria-labelledby="map-heading"
      className={`glass-panel overflow-hidden ${isHighlighted ? 'jarvis-section-active' : ''}`}
    >
      <div className="glass-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 rounded-[8px] border border-[#C9BFEA] bg-white/80 px-2.5 py-1 text-xs font-semibold text-[#141e46] hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Overview
          </button>
          <h2 id="map-heading" className="flex items-center gap-2 text-sm font-bold text-[#141e46] sm:text-base">
            <MapIcon className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>India States &amp; Maharashtra Districts Map (Real D3-Geo Boundaries)</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onExplainSection('map')}
          className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#141e46] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1e2d66]"
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Explain Map Aloud</span>
        </button>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Map data layers">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
              <Layers className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Layer:
            </span>
            {layerKeys.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveLayer(key)}
                aria-pressed={activeLayer === key}
                className={`rounded-[8px] border px-3 py-1 text-xs font-semibold transition ${
                  activeLayer === key
                    ? 'border-[#141e46] bg-[#141e46] text-white'
                    : 'border-[#C9BFEA] bg-white/85 text-[#141e46] hover:bg-white'
                }`}
              >
                {MAP_LAYER_META[key].label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex rounded-[10px] border border-[#C9BFEA] bg-white/80 p-1"
            role="group"
            aria-label="Map scope"
          >
            <button
              type="button"
              onClick={() => {
                setScope('india');
                setZoom(1);
              }}
              aria-pressed={scope === 'india'}
              className={`rounded-[8px] px-3 py-1 text-xs font-semibold ${
                scope === 'india' ? 'bg-[#141e46] text-white' : 'text-[#141e46]'
              }`}
            >
              All India States (36)
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('maharashtra');
                setZoom(1);
              }}
              aria-pressed={scope === 'maharashtra'}
              className={`rounded-[8px] px-3 py-1 text-xs font-semibold ${
                scope === 'maharashtra' ? 'bg-[#141e46] text-white' : 'text-[#141e46]'
              }`}
            >
              Maharashtra Districts (35+)
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-600">{MAP_LAYER_META[activeLayer].description}</p>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="relative h-[440px] w-full overflow-hidden rounded-[14px] border border-[#C9BFEA] bg-gradient-to-br from-[#DCEBFA]/75 to-[#E6E0F8]/55">
              {/* Zoom controls */}
              <div className="absolute top-3 left-3 z-10 flex flex-col gap-1 rounded-[10px] border border-[#C9BFEA] bg-white/90 p-1 shadow-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.3).toFixed(1)))}
                  aria-label="Zoom in map"
                  className="rounded-md p-1.5 text-[#141e46] hover:bg-[#DCEBFA]/60"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, +(z - 0.3).toFixed(1)))}
                  aria-label="Zoom out map"
                  className="rounded-md p-1.5 text-[#141e46] hover:bg-[#DCEBFA]/60"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Reset map zoom"
                  className="rounded-md p-1.5 text-[#141e46] hover:bg-[#DCEBFA]/60"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>

              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                className="h-full w-full select-none"
                role="img"
                aria-label={
                  scope === 'india'
                    ? 'Interactive India states risk map'
                    : 'Interactive Maharashtra districts risk map'
                }
                onMouseLeave={() => setHovered(null)}
              >
                <g
                  transform={`translate(${SVG_W / 2}, ${SVG_H / 2}) scale(${zoom}) translate(${-SVG_W / 2}, ${-SVG_H / 2})`}
                >
                  {activePaths.map((item) => {
                    const region = regionLookup.get(item.regionId);
                    if (!region) return null;
                    const isSelected =
                      scope === 'india'
                        ? region.id === selectedStateId
                        : region.id === selectedDistrictId;
                    const isNagpur = scope === 'maharashtra' && region.id === 'NAGPUR';
                    const isHovered = hovered?.region.id === region.id;
                    const fill = getLayerColor(region, activeLayer);

                    return (
                      <path
                        key={`${item.regionId}-${item.geoName}`}
                        d={item.d}
                        fill={fill}
                        fillOpacity={isHovered ? 1 : 0.88}
                        stroke={
                          isSelected
                            ? '#141e46'
                            : isNagpur
                              ? '#fef08a'
                              : '#ffffff'
                        }
                        strokeWidth={
                          (isSelected ? 2.4 : isNagpur ? 2.1 : 1.0) / zoom
                        }
                        className="cursor-pointer transition-opacity duration-150"
                        onMouseMove={(e) => handleMouseMove(e, region)}
                        onClick={() => {
                          if (scope === 'india') {
                            onSelectState(region.id);
                          } else {
                            onSelectState('MH');
                            onSelectDistrict(region.id);
                          }
                        }}
                      />
                    );
                  })}

                  {/* Nagpur Highlight Callout Pin */}
                  {scope === 'maharashtra' && nagpurPath && (
                    <g pointerEvents="none">
                      <circle
                        cx={nagpurPath.centroid[0]}
                        cy={nagpurPath.centroid[1]}
                        r={7 / zoom}
                        fill="#ffffff"
                        stroke="#dc2626"
                        strokeWidth={2.4 / zoom}
                      />
                      <rect
                        x={nagpurPath.centroid[0] - 32 / zoom}
                        y={nagpurPath.centroid[1] - 27 / zoom}
                        width={64 / zoom}
                        height={18 / zoom}
                        rx={5 / zoom}
                        fill="#141e46"
                      />
                      <text
                        x={nagpurPath.centroid[0]}
                        y={nagpurPath.centroid[1] - 14.5 / zoom}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={10 / zoom}
                        fontWeight="700"
                      >
                        Nagpur
                      </text>
                    </g>
                  )}

                  {/* Maharashtra & Nagpur indicator on All-India view */}
                  {scope === 'india' && mhIndiaPath && (
                    <g pointerEvents="none">
                      <circle
                        cx={mhIndiaPath.centroid[0] + 24 / zoom}
                        cy={mhIndiaPath.centroid[1] - 6 / zoom}
                        r={5 / zoom}
                        fill="#ffffff"
                        stroke="#dc2626"
                        strokeWidth={2 / zoom}
                      />
                      <rect
                        x={mhIndiaPath.centroid[0] + 32 / zoom}
                        y={mhIndiaPath.centroid[1] - 15 / zoom}
                        width={54 / zoom}
                        height={17 / zoom}
                        rx={5 / zoom}
                        fill="#141e46"
                      />
                      <text
                        x={mhIndiaPath.centroid[0] + 59 / zoom}
                        y={mhIndiaPath.centroid[1] - 3 / zoom}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={9.5 / zoom}
                        fontWeight="700"
                      >
                        Nagpur
                      </text>
                    </g>
                  )}
                </g>
              </svg>

              {/* Floating Hover Tooltip */}
              {hovered && (
                <div
                  role="status"
                  style={{
                    left: Math.min(Math.max(12, hovered.x + 14), 390),
                    top: Math.max(12, hovered.y - 68),
                  }}
                  className="pointer-events-none absolute z-20 max-w-[230px] rounded-[12px] border border-[#C9BFEA] bg-white/95 p-2.5 text-xs shadow-lg"
                >
                  <p className="font-bold text-[#141e46]">{hovered.region.name}</p>
                  <p className="mt-0.5 font-semibold text-[#4C5EA8]">
                    {MAP_LAYER_META[activeLayer].label}:{' '}
                    {getLayerValue(hovered.region, activeLayer)}
                    {MAP_LAYER_META[activeLayer].unit}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    {getLayerProbText(hovered.region, activeLayer)}
                  </p>
                </div>
              )}
            </div>

            {/* Clean Legend */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#141e46]">
              <div className="flex flex-wrap items-center gap-3">
                {MAP_RISK_LEGEND.map((item) => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-[3px] border border-white shadow-2xs"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                ))}
              </div>
              <span className="text-[11px] text-slate-600">
                Hover for probabilities · Click any {scope === 'india' ? 'state' : 'district'} to inspect
              </span>
            </div>
          </div>

          {/* Selected Region Metrics Side Panel */}
          <div className="flex flex-col justify-between rounded-[14px] border border-[#C9BFEA] bg-white/85 p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#141e46]">{activeRegion.name}</h3>
                <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                  {activeRegion.combinedRiskLevel} Risk
                </span>
              </div>
              <p className="text-xs text-slate-500">{activeRegion.subLabel}</p>

              <dl className="mt-3 space-y-2 text-xs">
                <div className="rounded-[10px] border border-[#C9BFEA]/70 bg-white p-2.5">
                  <dt className="font-semibold text-[#141e46]">
                    Rainfall ({activeRegion.rainfallDeparturePct}% vs normal)
                  </dt>
                  <dd className="mt-1">
                    <ProbabilityBadge text={activeRegion.rainfallProbText} tone="amber" compact />
                  </dd>
                </div>
                <div className="rounded-[10px] border border-[#C9BFEA]/70 bg-white p-2.5">
                  <dt className="font-semibold text-[#141e46]">
                    Soil Moisture ({activeRegion.soilMoisturePct}%)
                  </dt>
                  <dd className="mt-1">
                    <ProbabilityBadge text={activeRegion.soilProbText} tone="amber" compact />
                  </dd>
                </div>
                <div className="rounded-[10px] border border-[#C9BFEA]/70 bg-white p-2.5">
                  <dt className="font-semibold text-[#141e46]">
                    Groundwater Stress ({activeRegion.groundwaterStressIdx}/100)
                  </dt>
                  <dd className="mt-1">
                    <ProbabilityBadge text={activeRegion.groundwaterProbText} tone="rose" compact />
                  </dd>
                </div>
                <div className="rounded-[10px] border border-[#C9BFEA]/70 bg-white p-2.5">
                  <dt className="font-semibold text-[#141e46]">
                    Reservoir Storage ({activeRegion.reservoirStoragePct}%)
                  </dt>
                  <dd className="mt-1">
                    <ProbabilityBadge text={activeRegion.reservoirProbText} tone="sky" compact />
                  </dd>
                </div>
                <div className="rounded-[10px] border border-[#C9BFEA]/70 bg-white p-2.5">
                  <dt className="font-semibold text-[#141e46]">
                    Heat Stress (+{activeRegion.tempAnomalyC}°C)
                  </dt>
                  <dd className="mt-1">
                    <ProbabilityBadge text={activeRegion.heatProbText} tone="rose" compact />
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-3 rounded-[10px] border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-950">
              <strong>Primary Crops:</strong> {activeRegion.primaryCrops.join(', ')}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
