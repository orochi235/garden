export interface Plan {
  id: string;
  version: 1;
  name: string;
  year: number; // the year of the spring being planned
  yearChosen?: true; // the gardener's own choice, so a change of hemisphere leaves it
  climate: Climate;
  orderLeadWeeks: number; // default 3: seeds in hand this long before they are needed
  entries: PlanEntry[];
}

export interface PlanEntry {
  id: string; // what a bed or tray will point at later
  cultivarId: string;
  cropId: string; // eric's speciesId
  method?: Method; // only when it differs from the crop's default
  outdoorDate?: string; // ISO override
  orderedOn?: string; // ISO; the day its seeds, or what is planted instead, were ordered
}

export interface Climate {
  source: 'location' | 'zone' | 'typed';
  hemisphere: 'north' | 'south';
  zone: string | null; // '6b'
  lastFrost: string | null; // 'MM-DD'
  firstFrost: string | null; // 'MM-DD'
  frostPattern: 'seasonal' | 'frost-free' | 'any-month'; // the last two have no frost dates
  placeLabel?: string; // station name; never coordinates
}

export type Method = 'indoors' | 'direct' | 'plant';

export interface CropTiming {
  cropId: string;
  defaultMethod: Method;
  methods: Partial<Record<Method, MethodTiming>>;
  minZone?: number; // perennials: coldest zone it survives winter in
  sources: string[]; // URLs
}

export interface MethodTiming {
  outdoor: { anchor: 'last-frost' | 'first-frost'; weeks: Range }; // negative = before
  weeksIndoors?: Range; // 'indoors' only: sowing to transplant, hardening included
  hardenOffDays?: number; // 'indoors' only, default 7
  material?: string; // 'plant' only: 'crowns', 'cloves', 'seed potatoes', 'slips'
}

export interface Range {
  min: number;
  ideal: number;
  max: number;
  idealIsMidpoint?: true; // no source names an ideal, so it is halfway between min and max
}
