import { TentTree } from 'lucide-react';

export function BrandMark({ dark = false }: { dark?: boolean }) {
  return <div className="flex items-center gap-3"><div className="relative flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#f47712] text-white shadow-[0_8px_18px_rgba(244,119,18,0.22)]"><TentTree className="h-6 w-6" strokeWidth={2.5} /></div><div><p className={`font-display text-[20px] font-bold leading-none tracking-[-0.035em] ${dark ? 'text-[#2a211b]' : 'text-white'}`}>Travel Buddy</p><p className={`mt-1 text-[10px] font-semibold tracking-[0.03em] ${dark ? 'text-[#8c7360]' : 'text-white/75'}`}>Explore India. Travel Safely.</p></div></div>;
}
