import { type ReactNode, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api, errorMessage, type Page } from '@/lib/adminApi';
import { useAsync, useDebounced, useToast } from '@/lib/hooks';
import { sectionIntro } from '@/lib/sections';
import { cardClass, ErrorNote, inputClass, Loading, Pagination, SectionHeader, SectionStat } from '@/components/ui';

const PAGE_SIZE = 10;
// What the admin API answers when the deployed version does not have a path yet.
const NOT_DEPLOYED = 'Unknown endpoint.';

export interface ListFilter {
  name: string;
  label: string;
  options: { value: string; label: string }[];
}

interface ListSectionProps<T> {
  title: keyof typeof sectionIntro;
  path: string;
  stats: { value: number | undefined; label: string; note: string }[];
  searchPlaceholder: string;
  initialSearch?: string;
  filters?: ListFilter[];
  /** Change this to reload the list after a record is saved. */
  version?: number;
  onRefresh: () => void;
  /** Extra work for the Refresh button to finish before the list reloads. */
  beforeRefresh?: () => Promise<unknown>;
  onAdd?: () => void;
  addLabel?: string;
  note?: string;
  emptyText: string;
  /** Shown in place of the error while the admin API does not have this list yet. */
  notReadyText?: string;
  rowKey: (row: T) => string;
  renderRow: (row: T) => ReactNode;
}

export function ListSection<T>(props: ListSectionProps<T>) {
  const { path, filters = [], version = 0, renderRow, rowKey } = props;
  const [search, setSearch] = useState(props.initialSearch ?? '');
  const [values, setValues] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const term = useDebounced(search.trim());
  const params = { ...values, search: term, page, pageSize: PAGE_SIZE };
  const { data, loading, error, reload } = useAsync(
    JSON.stringify([path, params, version]),
    () => api.get<Page<T>>(path, params),
  );

  // Deleting the last row of the last page leaves that page empty.
  const pastEnd = !loading && !error && data !== null && data.rows.length === 0 && page > 1;
  useEffect(() => {
    if (pastEnd) setPage((current) => current - 1);
  }, [pastEnd]);

  const filtered = Boolean(term) || Object.values(values).some(Boolean);
  const toast = useToast();
  const [preparing, setPreparing] = useState(false);
  const refresh = async () => {
    setPreparing(true);
    try {
      await props.beforeRefresh?.();
    } catch (caught) {
      toast(errorMessage(caught));
    }
    setPreparing(false);
    void reload();
    props.onRefresh();
  };

  return (
    <div>
      <SectionHeader title={props.title} {...sectionIntro[props.title]} loading={loading || preparing} onRefresh={() => void refresh()} onAdd={props.onAdd} addLabel={props.addLabel} />
      {props.stats.length > 0 && <div className="grid gap-4 md:grid-cols-3">{props.stats.map((stat) => <SectionStat key={stat.label} {...stat} />)}</div>}
      {props.note && <p className="mt-5 rounded-xl border border-[#f2dec6] bg-[#fff7ec] px-4 py-3 text-xs font-medium leading-5 text-[#8a5d29]">{props.note}</p>}
      <div className={`mt-5 p-5 sm:p-6 ${cardClass}`}>
        <div className="mb-4 flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8e8177]" />
            <input aria-label="Search" maxLength={100} className={`${inputClass} pl-10`} placeholder={props.searchPlaceholder} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          {filters.map((filter) => (
            <select key={filter.name} aria-label={filter.label} className={`${inputClass} md:w-auto`} value={values[filter.name] ?? ''} onChange={(event) => { setValues({ ...values, [filter.name]: event.target.value }); setPage(1); }}>
              <option value="">{filter.label}</option>
              {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          ))}
        </div>
        {error === NOT_DEPLOYED && props.notReadyText ? (
          <p className="py-10 text-center text-sm text-[#8b7f76]">{props.notReadyText}</p>
        ) : error ? <ErrorNote message={error} onRetry={() => void reload()} /> : !data ? <Loading /> : data.rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-[#8b7f76]">{filtered ? 'Nothing matches this search or filter.' : props.emptyText}</p>
        ) : (
          <div aria-busy={loading} className={loading ? 'opacity-60 transition-opacity' : ''}>
            {data.rows.map((row) => <div key={rowKey(row)} className="flex flex-col gap-3 border-t border-[#f3ece6] py-4 first:border-t-0 md:flex-row md:items-center">{renderRow(row)}</div>)}
          </div>
        )}
        {data && !error && <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} />}
      </div>
    </div>
  );
}

/** The clickable left side of a row; badges and actions go next to it. */
export function RowMain({ media, title, lines, onClick }: { media: ReactNode; title: string; lines: string[]; onClick?: () => void }) {
  const content = <>{media}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-[#40372f] group-hover:text-[#c75d08]">{title}</span>{lines.map((line) => <span key={line} className="mt-1 block truncate text-xs text-[#94877d]">{line}</span>)}</span></>;
  return onClick
    ? <button type="button" onClick={onClick} className="group flex min-w-0 flex-1 items-center gap-4 rounded-xl text-left">{content}</button>
    : <div className="flex min-w-0 flex-1 items-center gap-4">{content}</div>;
}

export function RowSide({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-1.5 pl-14 md:justify-end md:pl-0">{children}</div>;
}
