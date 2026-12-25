import type { ReactNode } from 'react';
import { ArrowRight, MapPin, Star } from 'lucide-react';
import type { ContentItem, ContentSection } from '@/lib/adminApi';
import { categoryIcon } from '@/lib/categoryIcons';

const money = (value: number) => `₹${value.toLocaleString('en-IN')}`;

type EditItem = (item: ContentItem) => void;

function Card({ item, onEdit, className, children }: { item: ContentItem; onEdit: EditItem; className: string; children: ReactNode }) {
  return <button type="button" title="Edit" onClick={() => onEdit(item)} className={`block shrink-0 overflow-hidden text-left transition hover:ring-2 hover:ring-[#ff7714] ${className}`}>{children}</button>;
}

function Arrow() {
  return <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff5e36] text-white"><ArrowRight className="h-3 w-3" /></span>;
}

const NO_HEADING = ['category', 'hero_banner'];

const RENDER: Record<string, (items: ContentItem[], onEdit: EditItem) => ReactNode> = {
  category: (items, onEdit) => <div className="flex min-w-full justify-between gap-1.5">{items.map((item) => {
    const Icon = categoryIcon(item.icon);
    return (
      <Card key={item.id} item={item} onEdit={onEdit} className="rounded-xl p-0.5">
        <span className="flex flex-col items-center">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[#eedcca] bg-[#fff7ef]">{item.image_url ? <img src={item.image_url} alt="" className="h-full w-full object-cover" /> : <Icon className="h-[18px] w-[18px]" style={{ color: item.color ?? undefined }} />}</span>
          <span className="mt-1 whitespace-nowrap text-[8px] font-semibold text-[#6b7280]">{item.title}</span>
        </span>
      </Card>
    );
  })}</div>,
  hero_banner: (items, onEdit) => items.map((item) => (
    <Card key={item.id} item={item} onEdit={onEdit} className="relative h-[176px] w-[268px] snap-center rounded-[20px]">
      <img src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <span className="absolute inset-0 bg-gradient-to-r from-[#fff0e4] via-[#fff0e4]/80 to-transparent" />
      {item.slogan && <span className="absolute bottom-3 right-3 whitespace-pre-line rounded-lg bg-black/40 px-2 py-0.5 text-right font-display text-[9px] italic text-white">{item.slogan}</span>}
      <span className="relative flex h-full flex-col items-start justify-between p-3">
        <span className="block w-full">
          {item.badge_text && <span className="inline-block rounded border border-[#ffcca8] bg-[#ffece0] px-1.5 py-0.5 text-[7px] font-bold tracking-wide text-[#ff5e36]">{item.badge_text}</span>}
          <span className="mt-1 line-clamp-2 whitespace-pre-line font-display text-[17px] font-bold leading-[1.15] text-[#162544]">{item.title}</span>
          <span className="mt-0.5 block truncate text-[9px] text-[#6e5d52]">{item.subtitle}</span>
          <span className="mt-1 flex gap-2 text-[9px] font-semibold text-[#162544]">
            {item.distance_label && <span className="flex items-center gap-0.5"><MapPin className="h-2.5 w-2.5 text-[#ff5e36]" />{item.distance_label}</span>}
            {item.rating_label && <span className="flex items-center gap-0.5"><Star className="h-2.5 w-2.5 fill-[#f59e0b] text-[#f59e0b]" />{item.rating_label}</span>}
          </span>
        </span>
        <span className="rounded-full bg-[#ff5e36] px-3 py-1 text-[9px] font-bold text-white">Explore Now</span>
      </span>
    </Card>
  )),
  featured_experience: (items, onEdit) => items.map((item) => (
    <Card key={item.id} item={item} onEdit={onEdit} className="w-[129px] rounded-2xl border border-[#eedcca] bg-[#faf2ea]">
      <img src={item.image_url} alt="" className="h-[78px] w-full object-cover" />
      <span className="block p-2">
        <span className="block truncate font-display text-[11px] font-bold text-[#162544]">{item.title}</span>
        <span className="block truncate text-[9px] text-[#6b7280]">{item.subtitle}</span>
        <span className="mt-1.5 flex items-center justify-between text-[9px] text-[#6b7280]"><span>{item.adult_price !== null && <>From <b className="text-[11px] text-[#ff5e36]">{money(item.adult_price)}</b></>}</span><Arrow /></span>
      </span>
    </Card>
  )),
  destination: (items, onEdit) => items.map((item) => (
    <Card key={item.id} item={item} onEdit={onEdit} className={`${items.length > 4 ? 'w-[57px]' : 'w-[62px]'} rounded-xl border border-[#eedcca] bg-[#faf2ea]`}>
      <img src={item.image_url} alt="" className="h-[48px] w-full object-cover" />
      <span className="block p-1"><span className="block truncate font-display text-[9px] font-bold text-[#162544]">{item.title}</span><span className="block truncate text-[7px] text-[#6b7280]">{item.subtitle}</span></span>
    </Card>
  )),
  recommendation: (items, onEdit) => <div className="w-full space-y-2">{items.map((item) => (
    <Card key={item.id} item={item} onEdit={onEdit} className="w-full rounded-2xl border border-[#eedcca] bg-[#faf2ea] p-2">
      <span className="flex items-center gap-2">
        <img src={item.image_url} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-display text-[12px] font-bold leading-tight text-[#162544]">{item.title}</span>
          <span className="my-1 flex flex-wrap gap-1">{item.tags.map((tag) => <span key={tag} className="rounded bg-[#f3ece4] px-1 text-[8px] font-semibold text-[#6b7280]">{tag}</span>)}</span>
          <span className="block truncate text-[9px] text-[#6b7280]">{item.subtitle}</span>
        </span>
        <Arrow />
      </span>
    </Card>
  ))}</div>,
  plan_trip_banner: ([item], onEdit) => (
    <Card item={item} onEdit={onEdit} className="relative h-[140px] w-full rounded-[20px]">
      <img src={item.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <span className="absolute inset-0 bg-gradient-to-br from-[#0f1b33]/90 via-[#162544]/70 to-[#b45309]/40" />
      <span className="relative flex h-full flex-col items-start justify-between p-3 text-white">
        {item.badge_text ? <span className="rounded-full border border-white/30 bg-white/20 px-2 py-0.5 text-[8px] font-bold tracking-wide">{item.badge_text}</span> : <span />}
        <span className="w-full"><span className="block truncate font-display text-[15px] font-bold">{item.title}</span><span className="block truncate text-[9px] opacity-85">{item.subtitle}</span><span className="mt-2 inline-block rounded-full bg-[#ff5e36] px-3 py-1 text-[9px] font-bold">Plan Now</span></span>
      </span>
    </Card>
  ),
};

/** A close likeness of the app's Home screen with what travellers can see now. */
export function HomePreview({ sections, live, onEdit }: { sections: ContentSection[]; live: Record<string, ContentItem[]>; onEdit: EditItem }) {
  const shown = sections.filter((section) => live[section.key]?.length);
  return (
    <aside className="mx-auto w-full max-w-[320px] xl:sticky xl:top-24">
      <h2 className="font-display text-xl font-bold text-[#211a15]">Preview</h2>
      <p className="mb-3 mt-0.5 text-xs text-[#8b7f76]">What travellers can see now. Click anything to edit it.</p>
      <div className="rounded-[34px] border-[7px] border-[#2a211c] bg-[#faeee2] shadow-[0_24px_60px_rgba(64,41,21,0.18)]">
        <div className="h-[600px] max-h-[calc(100vh-220px)] space-y-4 overflow-y-auto rounded-[27px] py-5">
          {shown.length === 0 && <p className="px-6 py-20 text-center text-xs text-[#8b7f76]">Nothing is live. Travellers see only the search bar.</p>}
          {shown.map((section) => (
            <div key={section.key}>
              {!NO_HEADING.includes(section.key) && <p className="mb-2 px-4 font-display text-[14px] font-bold text-[#162544]">{section.title}</p>}
              <div className="flex snap-x gap-2 overflow-x-auto px-4 py-0.5">{RENDER[section.key](live[section.key], onEdit)}</div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
