import { geoMercator, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import indiaStatesGeoRaw from '../data/indiaStatesGeo.json';
import maharashtraDistrictsGeoRaw from '../data/maharashtraDistrictsGeo.json';
import type { MapLayerKey, RegionMetrics } from '../types/climate';

interface GeoRegionProps {
  regionId: string;
  st_nm?: string;
  district?: string;
}

export interface ProjectedRegionPath {
  regionId: string;
  geoName: string;
  d: string;
  centroid: [number, number];
}

const INDIA_FC = indiaStatesGeoRaw as unknown as FeatureCollection<Geometry, GeoRegionProps>;
const MH_FC = maharashtraDistrictsGeoRaw as unknown as FeatureCollection<Geometry, GeoRegionProps>;

export function projectIndiaStates(width: number, height: number, pad = 10): ProjectedRegionPath[] {
  const projection = geoMercator().fitExtent(
    [
      [pad, pad],
      [width - pad, height - pad],
    ],
    INDIA_FC
  );
  const pathGen = geoPath(projection);
  return INDIA_FC.features.map((feat: Feature<Geometry, GeoRegionProps>) => {
    const d = pathGen(feat) ?? '';
    const c = pathGen.centroid(feat);
    return {
      regionId: feat.properties.regionId,
      geoName: feat.properties.st_nm ?? feat.properties.regionId,
      d,
      centroid: [Number.isFinite(c[0]) ? c[0] : width / 2, Number.isFinite(c[1]) ? c[1] : height / 2],
    };
  });
}

export function projectMaharashtraDistricts(width: number, height: number, pad = 10): ProjectedRegionPath[] {
  const projection = geoMercator().fitExtent(
    [
      [pad, pad],
      [width - pad, height - pad],
    ],
    MH_FC
  );
  const pathGen = geoPath(projection);
  return MH_FC.features.map((feat: Feature<Geometry, GeoRegionProps>) => {
    const d = pathGen(feat) ?? '';
    const c = pathGen.centroid(feat);
    return {
      regionId: feat.properties.regionId,
      geoName: feat.properties.district ?? feat.properties.regionId,
      d,
      centroid: [Number.isFinite(c[0]) ? c[0] : width / 2, Number.isFinite(c[1]) ? c[1] : height / 2],
    };
  });
}

export function getLayerValue(region: RegionMetrics, layer: MapLayerKey): number {
  switch (layer) {
    case 'rainfall':
      return region.rainfallDeparturePct;
    case 'soilMoisture':
      return region.soilMoisturePct;
    case 'groundwater':
      return region.groundwaterStressIdx;
    case 'reservoir':
      return region.reservoirStoragePct;
    case 'heat':
      return region.heatStressIdx;
    case 'combinedRisk':
      return region.combinedRiskScore;
  }
}

export function getLayerProbText(region: RegionMetrics, layer: MapLayerKey): string {
  switch (layer) {
    case 'rainfall':
      return region.rainfallProbText;
    case 'soilMoisture':
      return region.soilProbText;
    case 'groundwater':
      return region.groundwaterProbText;
    case 'reservoir':
      return region.reservoirProbText;
    case 'heat':
      return region.heatProbText;
    case 'combinedRisk':
      return region.combinedProbText;
  }
}

export function getLayerColor(region: RegionMetrics, layer: MapLayerKey): string {
  const val = getLayerValue(region, layer);
  if (layer === 'rainfall') {
    if (val <= -18) return '#ef4444';
    if (val <= -12) return '#f97316';
    if (val <= -7) return '#f59e0b';
    return '#10b981';
  }
  if (layer === 'soilMoisture' || layer === 'reservoir') {
    if (val <= 30) return '#ef4444';
    if (val <= 45) return '#f97316';
    if (val <= 60) return '#f59e0b';
    return '#10b981';
  }
  if (val >= 80) return '#ef4444';
  if (val >= 65) return '#f97316';
  if (val >= 45) return '#f59e0b';
  return '#10b981';
}

export const MAP_RISK_LEGEND = [
  { label: 'Low / Normal', color: '#10b981' },
  { label: 'Moderate', color: '#f59e0b' },
  { label: 'High', color: '#f97316' },
  { label: 'Severe / Extreme', color: '#ef4444' },
];
