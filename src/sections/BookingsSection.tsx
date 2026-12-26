import { useState } from 'react';
import { Luggage } from 'lucide-react';
import type { TripBooking } from '@/lib/adminApi';
import { formatDateTime } from '@/lib/adminData';
import { ListSection, RowMain, RowSide } from '@/components/ListSection';
import { Avatar, Badge, DetailCard, DetailRow, Drawer } from '@/components/ui';
import { TravelPlansSection } from './OtherSections';
import type { SectionProps } from './shared';

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;
const guests = (booking: TripBooking) => [
  booking.adults && `${booking.adults} adult${booking.adults > 1 ? 's' : ''}`,
  booking.children && `${booking.children} child${booking.children > 1 ? 'ren' : ''}`,
  booking.infants && `${booking.infants} infant${booking.infants > 1 ? 's' : ''}`,
].filter(Boolean).join(', ');
const when = (booking: TripBooking) => [booking.date_label, booking.timeslot].filter(Boolean).join(' · ');
const TIMING: Record<TripBooking['timing'], { label: string; tone: string }> = {
  upcoming: { label: 'Upcoming', tone: 'active' },
  past: { label: 'Past', tone: 'inactive' },
  undated: { label: 'No fixed date', tone: 'inactive' },
};

function PaymentBadge({ booking }: { booking: TripBooking }) {
  return booking.payment_status === 'paid' ? <Badge value="Paid" tone="active" /> : <Badge value="Payment not collected" tone="pending" />;
}

function BookingDrawer({ booking, onClose }: { booking: TripBooking; onClose: () => void }) {
  return (
    <Drawer eyebrow="Trip booking" title={booking.title} subtitle={booking.booking_code} onClose={onClose}>
      <DetailCard title="Trip">
        <DetailRow label="Place" value={[booking.title, booking.subtitle].filter(Boolean).join(' · ')} />
        <DetailRow label="Date and time" value={when(booking)} />
        <DetailRow label="Guests" value={guests(booking)} />
        <DetailRow label="Add-ons" value={booking.addons.join(', ') || 'None'} />
        <DetailRow label="Booked" value={formatDateTime(booking.created_at)} />
      </DetailCard>
      <DetailCard title="Contact">
        <DetailRow label="Name" value={booking.contact_name} />
        <DetailRow label="Email" value={booking.contact_email} />
        <DetailRow label="Phone" value={booking.contact_phone} />
      </DetailCard>
      <DetailCard title="Travellers">
        {booking.travellers.map((traveller, index) => <DetailRow key={index} label={traveller.type} value={traveller.name} />)}
      </DetailCard>
      <DetailCard title="Payment">
        <DetailRow label="Price" value={rupees(booking.amount)} />
        {booking.discount > 0 && <DetailRow label={booking.promo_code ? `Discount (${booking.promo_code})` : 'Discount'} value={`-${rupees(booking.discount)}`} />}
        <DetailRow label="Total" value={rupees(booking.total)} />
        <DetailRow label="Method chosen" value={booking.payment_method} />
        <DetailRow label="Status" value={<PaymentBadge booking={booking} />} />
      </DetailCard>
    </Drawer>
  );
}

function BookingList({ stats, initialSearch, onChanged }: SectionProps) {
  const [viewing, setViewing] = useState<TripBooking | null>(null);
  return (
    <>
      <ListSection<TripBooking>
        title="Bookings & Trips" path="/bookings" initialSearch={initialSearch} onRefresh={onChanged}
        stats={[
          { value: stats?.bookings, label: 'Trips booked', note: 'All time' },
          { value: stats?.upcomingBookings, label: 'Upcoming trips', note: 'Today or later' },
          { value: stats?.bookingTravellers, label: 'Travellers with a booking', note: 'Unique travellers' },
        ]}
        note="The app is not connected to a payment gateway yet, so no money has been received for trips marked “Payment not collected”."
        searchPlaceholder="Search by booking ID, place, name, email or phone"
        filters={[{ name: 'timing', label: 'All dates', options: [{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }, { value: 'undated', label: 'No fixed date' }] }]}
        emptyText="No trips booked yet." notReadyText="Payment gateway is not connected yet. Booked trips will show here once the bookings service is live." rowKey={(row) => row.id}
        renderRow={(row) => (
          <>
            <RowMain media={<Avatar url={row.image?.startsWith('https://') ? row.image : null} icon={Luggage} />} title={`${row.booking_code} · ${row.title}`} onClick={() => setViewing(row)} lines={[`${row.contact_name} · ${guests(row)}`, `${when(row)} · ${rupees(row.total)}`]} />
            <RowSide><Badge value={TIMING[row.timing].label} tone={TIMING[row.timing].tone} /><PaymentBadge booking={row} /></RowSide>
          </>
        )}
      />
      {viewing && <BookingDrawer booking={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

export default function BookingsSection(props: SectionProps) {
  const [tab, setTab] = useState<'bookings' | 'plans'>('bookings');
  return (
    <>
      <nav aria-label="Bookings & Trips" className="mb-5 flex w-fit max-w-full gap-1 rounded-2xl border border-[#eee5dc] bg-white p-1">
        {([['bookings', 'Booked trips'], ['plans', 'Travel plans']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)} className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${tab === key ? 'bg-[#f47712] text-white' : 'text-[#625b55] hover:bg-[#fff4e9] hover:text-[#dc6509]'}`}>{label}</button>
        ))}
      </nav>
      {tab === 'bookings' ? <BookingList {...props} /> : <TravelPlansSection {...props} />}
    </>
  );
}
