// The areas the tracker covers. Shared by the viewer and the pipeline.
import type { Jurisdiction } from './schema.ts';

export interface Area {
  label: string;
  /** Where the camera starts when this area is chosen. */
  home: { lon: number; lat: number; range: number };
  /** Credit for the existing-building layer on the simplified map. */
  buildingsCredit: string;
}

export const AREAS: Record<Jurisdiction, Area> = {
  arlington: {
    label: 'Arlington',
    home: { lon: -77.1025, lat: 38.881, range: 9500 },
    buildingsCredit: 'Arlington County GIS',
  },
  alexandria: {
    label: 'Alexandria',
    home: { lon: -77.07, lat: 38.81, range: 9000 },
    buildingsCredit: 'City of Alexandria GIS',
  },
  'fairfax-city': {
    label: 'Fairfax City',
    home: { lon: -77.3, lat: 38.852, range: 7000 },
    buildingsCredit: 'City of Fairfax GIS',
  },
  'falls-church': {
    label: 'Falls Church',
    home: { lon: -77.175, lat: 38.886, range: 5000 },
    buildingsCredit: 'City of Falls Church GIS',
  },
  dc: {
    label: 'Washington, DC',
    home: { lon: -77.015, lat: 38.9, range: 12000 },
    buildingsCredit: 'DC Office of the Chief Technology Officer',
  },
};
