import { z } from 'zod';

const lonLat = z.tuple([z.number().min(-77.55).max(-76.9), z.number().min(38.6).max(39.07)]);

export const Polygon = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(lonLat).min(4)).min(1),
});

/** `expired`: the approval lapsed or was discontinued, so nothing is expected to be built as shown. */
export const Status = z.enum(['proposed', 'approved', 'under_construction', 'complete', 'expired']);

export const Jurisdiction = z.enum(['arlington', 'alexandria', 'dc', 'fairfax-city', 'falls-church', 'fairfax-county', 'montgomery']);

/** `conversion`: an existing building is reused (adaptive reuse); its masses start from the existing outlines, at the existing height or, where the project adds floors (e.g. 2051 Jamieson Ave), the new height. */
export const Kind = z.enum(['new', 'conversion']);

export const Mass = z.object({
  name: z.string(),
  footprint: Polygon,
  baseM: z.number().min(0),
  topM: z.number().positive().max(200),
  use: z.enum(['residential', 'office', 'retail', 'hotel', 'mixed', 'parking', 'civic']).optional(),
  roof: z.enum(['flat', 'mechanical_penthouse']).optional(),
  /** Set false for thin slices that together form a curved surface, so the outline doesn't stripe it. */
  outline: z.boolean().optional(),
});

/** A separate building or wing in a multi-structure project. Heights come from its masses; stories are optional. */
export const Structure = z.object({
  name: z.string(),
  heightFt: z.number().positive(),
  stories: z.number().int().positive().optional(),
});

export const Project = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  jurisdiction: Jurisdiction,
  /** The source system's own IDs, used to match updates (Arlington: tracker project IDs; Alexandria: Legistar matter IDs). */
  sourceIds: z.array(z.string()).optional(),
  /** Fields the owner has set by hand; automated updates must not change them. */
  ownerSet: z.array(z.string()).optional(),
  /** Which batch of projects added this one, counting up across all areas (1 is the first tagged batch). The viewer's "Latest batch only" filter shows the highest number. Untagged projects were added before batches were numbered. */
  batch: z.number().int().positive().optional(),
  /** Written by the automated process and not reviewed yet; the viewer labels it. */
  draft: z.boolean().optional(),
  name: z.string(),
  caseNumbers: z.array(z.string()),
  address: z.string(),
  neighborhood: z.string(),
  kind: Kind.default('new'),
  status: Status,
  statusHistory: z.array(z.object({ status: Status, date: z.string(), note: z.string().optional() })),
  dates: z.object({
    filed: z.string().optional(),
    approved: z.string().optional(),
    constructionStart: z.string().optional(),
    expectedCompletion: z.string().optional(),
  }),
  program: z.object({
    residentialUnits: z.number().int().optional(),
    officeSqFt: z.number().optional(),
    retailSqFt: z.number().optional(),
    hotelRooms: z.number().int().optional(),
    parkingSpaces: z.number().int().optional(),
  }),
  heightFt: z.number().positive(),
  stories: z.number().int().positive(),
  /** Set when the project has buildings of different heights; the card then shows a range and a per-building list. */
  structures: z.array(Structure).optional(),
  masses: z.array(Mass).min(1),
  demolition: z.array(Polygon).min(1),
  /** WGS84 ellipsoidal height of grade; only used on the Google tiles. */
  groundElevationM: z.number(),
  sources: z.array(
    z.object({
      kind: z.enum(['staff_report', 'rendering', 'news', 'gis', 'other']),
      title: z.string(),
      url: z.url(),
      retrieved: z.string(),
    }),
  ),
  credits: z.object({ architect: z.string().optional(), developer: z.string().optional() }),
  extraction: z.object({
    model: z.string(),
    extractedAt: z.string(),
    reviewedAt: z.string().optional(),
    reviewer: z.string().optional(),
    lowConfidenceFields: z.array(z.string()),
  }),
  notes: z.string().optional(),
});

export type Project = z.infer<typeof Project>;
export type Jurisdiction = z.infer<typeof Jurisdiction>;
export type Kind = z.infer<typeof Kind>;
export type Status = z.infer<typeof Status>;
export type Polygon = z.infer<typeof Polygon>;
