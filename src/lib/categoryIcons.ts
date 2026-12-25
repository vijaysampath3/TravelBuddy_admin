import {
  BedDouble, Bike, Building2, Bus, CalendarDays, Camera, Car, Coffee, Compass, Heart, Key, Landmark, LayoutGrid, Leaf,
  type LucideIcon, Map, Mountain, PartyPopper, Plane, Ship, ShoppingBag, Star, Ticket, TrainFront, Umbrella, Users, Utensils,
} from 'lucide-react';

/** Keep the names in step with lib/widgets/category_icons.dart in the mobile app. */
export const CATEGORY_ICONS: Record<string, { label: string; icon: LucideIcon }> = {
  explore: { label: 'Compass', icon: Compass },
  hotel: { label: 'Hotel', icon: Building2 },
  bed: { label: 'Bed', icon: BedDouble },
  bus: { label: 'Bus', icon: Bus },
  train: { label: 'Train', icon: TrainFront },
  flight: { label: 'Flight', icon: Plane },
  boat: { label: 'Boat', icon: Ship },
  car: { label: 'Car', icon: Car },
  bike: { label: 'Bicycle', icon: Bike },
  key: { label: 'Key', icon: Key },
  food: { label: 'Food', icon: Utensils },
  coffee: { label: 'Cafe', icon: Coffee },
  beach: { label: 'Beach', icon: Umbrella },
  mountain: { label: 'Mountain', icon: Mountain },
  nature: { label: 'Nature', icon: Leaf },
  heritage: { label: 'Heritage', icon: Landmark },
  camera: { label: 'Camera', icon: Camera },
  shopping: { label: 'Shopping', icon: ShoppingBag },
  ticket: { label: 'Ticket', icon: Ticket },
  event: { label: 'Event', icon: PartyPopper },
  map: { label: 'Map', icon: Map },
  calendar: { label: 'Calendar', icon: CalendarDays },
  people: { label: 'People', icon: Users },
  star: { label: 'Star', icon: Star },
  heart: { label: 'Heart', icon: Heart },
  grid: { label: 'Grid', icon: LayoutGrid },
};

export const categoryIcon = (name: string | null) => (CATEGORY_ICONS[name ?? ''] ?? CATEGORY_ICONS.grid).icon;
