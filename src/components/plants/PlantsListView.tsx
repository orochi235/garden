import type { ReactNode } from 'react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { showPlants } from '../../actions/view/showPlants';
import { CATEGORY_LABELS_SINGULAR } from '../../model/cultivars';
import { plantRefs, type Stage } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { type Segment, Segmented } from '../controls/Segmented';
import { useEscapeLayer } from '../modal/Modal';
import { whenText } from '../plan/jobText';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { ScheduleNotes } from '../schedule/ScheduleNotes';
import { formatDate } from '../schedule/scheduleViewModel';
import { usePlacedSchedule } from '../schedule/usePlacedSchedule';
import styles from './PlantsListView.module.css';
import { buildPlantRows, type PlantRow } from './plantsViewModel';

interface ColumnDef {
  id: string;
  label: string;
  /** `planYear` is the plan's. A date in another year says which. */
  render: (row: PlantRow, planYear: number) => ReactNode;
  numeric?: boolean;
  defaultVisible: boolean;
}

const fixed2 = (n: number | null | undefined) => (n == null ? '—' : n.toFixed(2));

const STAGE_LABELS: Record<Stage, string> = {
  planned: 'Planned',
  planted: 'Planted',
  finished: 'Finished',
  seedling: 'Seedling',
};
const stageText = ({ stage, hardening }: PlantRow) =>
  hardening ? `${STAGE_LABELS[stage]}, hardening off` : STAGE_LABELS[stage];
const STAGE_FILTERS: Segment<'all' | Stage>[] = [
  { value: 'all', label: 'All' },
  ...(['planned', 'planted', 'finished', 'seedling'] as const).map((value) => ({
    value,
    label: STAGE_LABELS[value],
  })),
];

const COLUMNS: ColumnDef[] = [
  {
    id: 'icon',
    label: '●',
    defaultVisible: true,
    render: (r) => (r.iconImage ? <img src={r.iconImage} alt="" /> : null),
  },
  { id: 'name', label: 'Name', defaultVisible: true, render: (r) => r.name },
  { id: 'variety', label: 'Variety', defaultVisible: true, render: (r) => r.variety ?? '—' },
  {
    id: 'category',
    label: 'Category',
    defaultVisible: true,
    render: (r) => (r.category ? CATEGORY_LABELS_SINGULAR[r.category] : '—'),
  },
  { id: 'location', label: 'Location', defaultVisible: true, render: (r) => r.location },
  { id: 'stage', label: 'Stage', defaultVisible: true, render: (r) => stageText(r) },
  {
    id: 'spacing',
    label: 'Spacing (ft)',
    defaultVisible: true,
    numeric: true,
    render: (r) => fixed2(r.spacingFt),
  },
  {
    id: 'height',
    label: 'Height (ft)',
    defaultVisible: true,
    numeric: true,
    render: (r) => fixed2(r.heightFt),
  },
  {
    id: 'footprint',
    label: 'Footprint (ft)',
    defaultVisible: true,
    numeric: true,
    render: (r) => fixed2(r.footprintFt),
  },
  {
    id: 'nextAction',
    label: 'Next action',
    defaultVisible: true,
    render: ({ nextAction }, planYear) =>
      nextAction
        ? `${nextAction.label} (${whenText(nextAction.when, (iso) => formatDate(iso, planYear))})`
        : '—',
  },
  { id: 'rowId', label: 'ID', defaultVisible: false, render: (r) => r.id },
  { id: 'cultivarId', label: 'Variety ID', defaultVisible: false, render: (r) => r.cultivarId },
  { id: 'speciesId', label: 'Species ID', defaultVisible: false, render: (r) => r.speciesId },
  { id: 'parentId', label: 'Parent ID', defaultVisible: false, render: (r) => r.parentId ?? '—' },
  {
    id: 'position',
    label: 'Position',
    defaultVisible: false,
    render: (r) => (r.x == null || r.y == null ? '—' : `(${r.x.toFixed(2)}, ${r.y.toFixed(2)})`),
  },
  {
    id: 'climber',
    label: 'Climber',
    defaultVisible: false,
    render: (r) => (r.climber ? 'yes' : 'no'),
  },
  { id: 'iconPath', label: 'Icon path', defaultVisible: false, render: (r) => r.iconImage ?? '—' },
  {
    id: 'allActions',
    label: 'All actions',
    defaultVisible: false,
    render: (r, planYear) =>
      r.allActions.map((a) => `${a.label} ${formatDate(a.date, planYear)}`).join('; ') || '—',
  },
];

const DEFAULT_VISIBLE = COLUMNS.filter((c) => c.defaultVisible).map((c) => c.id);

const LS_KEY = 'plantsListView.visibleColumns';

function readVisibleColumns(): string[] {
  if (typeof window === 'undefined') return DEFAULT_VISIBLE;
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULT_VISIBLE;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((s) => typeof s === 'string')) {
      return DEFAULT_VISIBLE;
    }
    return parsed;
  } catch {
    return DEFAULT_VISIBLE;
  }
}

function compareRows(a: PlantRow, b: PlantRow, columnId: string): number {
  const valueFor = (r: PlantRow): string | number | undefined => {
    switch (columnId) {
      case 'name':
        return r.name;
      case 'variety':
        return r.variety ?? '';
      case 'category':
        return r.category ?? '';
      case 'location':
        return r.location;
      case 'stage':
        return stageText(r);
      case 'spacing':
        return r.spacingFt;
      case 'height':
        return r.heightFt;
      case 'footprint':
        return r.footprintFt;
      case 'nextAction':
        return r.nextAction?.date ?? '';
      case 'rowId':
        return r.id;
      case 'cultivarId':
        return r.cultivarId;
      case 'speciesId':
        return r.speciesId;
      case 'parentId':
        return r.parentId ?? '';
      case 'position':
        return r.x == null || r.y == null ? Number.POSITIVE_INFINITY : r.x * 10000 + r.y;
      case 'climber':
        return r.climber ? 1 : 0;
      case 'iconPath':
        return r.iconImage ?? '';
      case 'allActions':
        return r.allActions.length;
      default:
        return r.name;
    }
  };
  const av = valueFor(a);
  const bv = valueFor(b);
  if (av === undefined && bv === undefined) return 0;
  if (av === undefined) return 1;
  if (bv === undefined) return -1;
  if (typeof av === 'number' && typeof bv === 'number') return av - bv;
  return String(av).localeCompare(String(bv));
}

const FIRST_ROWS = 60;

export function PlantsListView() {
  const garden = useGardenStore((s) => s.garden);
  const selectedIds = useUiStore((s) => s.selectedIds);

  const plants = useMemo(() => plantRefs(garden, todayIso()), [garden]);
  const { schedule, notes, plan, today } = usePlacedSchedule(plants);

  const rows: PlantRow[] = useMemo(
    () => buildPlantRows(garden, schedule, plan, today),
    [garden, schedule, plan, today],
  );

  // Only an old file has them, and nothing can date a seedling without its tray.
  const inNoTray = [
    ...new Set(rows.filter((r) => r.kind === 'seedling' && !r.parentId).map((r) => r.name)),
  ];

  const [sortColumn, setSortColumn] = useState<string>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [searchText, setSearchText] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | Stage>('all');
  const [visibleIds, setVisibleIds] = useState<string[]>(() => readVisibleColumns());
  const [columnEditorOpen, setColumnEditorOpen] = useState(false);
  const colEditorRef = useRef<HTMLDivElement | null>(null);
  const visibleColumns = COLUMNS.filter((c) => visibleIds.includes(c.id));

  useEffect(() => {
    if (!columnEditorOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (!colEditorRef.current?.contains(e.target as Node)) setColumnEditorOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [columnEditorOpen]);
  useEscapeLayer(() => setColumnEditorOpen(false), columnEditorOpen);

  function toggleColumn(id: string) {
    setVisibleIds((prev) => {
      const next = prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id];
      try {
        window.localStorage.setItem(LS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (stageFilter !== 'all' && r.stage !== stageFilter) return false;
      if (!q) return true;
      const haystack = [r.name, r.variety ?? '', r.location, r.cultivarId, r.id]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, searchText, stageFilter]);

  const sortedRows = useMemo(() => {
    const arr = [...filteredRows];
    arr.sort((a, b) => compareRows(a, b, sortColumn));
    return sortDir === 'asc' ? arr : arr.reverse();
  }, [filteredRows, sortColumn, sortDir]);

  // The table opens on as many rows as fit a tall window, and the rest follow without holding it up.
  const shownRows = useDeferredValue(sortedRows, sortedRows.slice(0, FIRST_ROWS));

  function onHeaderClick(colId: string) {
    if (colId === sortColumn) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(colId);
      setSortDir('asc');
    }
  }

  if (rows.length === 0) {
    return <div className={styles.empty}>No plants in this garden.</div>;
  }

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <input
          className={styles.search}
          type="text"
          placeholder="Search name, variety, location…"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <Segmented
          label="Stage"
          segments={STAGE_FILTERS}
          value={stageFilter}
          onChange={setStageFilter}
        />
        <div ref={colEditorRef} className={styles.colEditor}>
          <button
            type="button"
            aria-expanded={columnEditorOpen}
            onClick={() => setColumnEditorOpen((v) => !v)}
          >
            Columns ▾
          </button>
          {columnEditorOpen && (
            <div className={styles.colEditorPopover}>
              {COLUMNS.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={visibleIds.includes(c.id)}
                    onChange={() => toggleColumn(c.id)}
                  />
                  {c.label}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
      {(notes.needsFrostDates ||
        notes.flagged.length > 0 ||
        notes.skipped.length > 0 ||
        inNoTray.length > 0) && (
        <div className={styles.notes}>
          <ScheduleNotes {...notes} />
          {inNoTray.length > 0 && (
            <div>
              Seedlings in no tray have no dates: {inNoTray.join('; ')}. To remove one, select it,
              close this list, and press Delete.
            </div>
          )}
        </div>
      )}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              {visibleColumns.map((col) => (
                <th key={col.id} className={col.numeric ? styles.numeric : undefined}>
                  <button
                    type="button"
                    className={styles.sortButton}
                    onClick={() => onHeaderClick(col.id)}
                  >
                    {col.label}
                    {sortColumn === col.id ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownRows.map((row) => (
              <tr
                key={row.id}
                aria-label={row.name}
                className={selectedIds.includes(row.id) ? styles.rowActive : undefined}
                onClick={() => showPlants([row.id], { refit: false })}
              >
                {visibleColumns.map((col) => (
                  <td
                    key={col.id}
                    className={
                      col.numeric ? styles.numeric : col.id === 'icon' ? styles.iconCell : undefined
                    }
                  >
                    {col.render(row, plan.year)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {shownRows.length === 0 && (
          <div className={styles.empty}>
            No plants match these filters.{' '}
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setStageFilter('all');
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
