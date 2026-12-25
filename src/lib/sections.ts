export type SectionKey =
  | 'Dashboard'
  | 'New Users'
  | 'Travellers'
  | 'Local Buddies'
  | 'Buddy Requests'
  | 'Destinations'
  | 'Hotels'
  | 'Reels'
  | 'App Content'
  | 'Itinerary Management'
  | 'Bookings & Trips'
  | 'Live Trip Monitoring'
  | 'SOS & Emergency'
  | 'Reviews & Feedback'
  | 'Support Team'
  | 'Reports & Analytics'
  | 'Settings';

export const sectionIntro: Record<Exclude<SectionKey, 'Dashboard' | 'Live Trip Monitoring'>, { eyebrow: string; description: string }> = {
  'New Users': { eyebrow: 'App sign-ups', description: 'People who signed up in the mobile app. Mark each one as a traveller or a local buddy.' },
  Travellers: { eyebrow: 'People & profiles', description: 'Find traveller profiles, keep details up to date and manage account access.' },
  'Local Buddies': { eyebrow: 'Community partners', description: 'Review your trusted local network and keep every buddy profile up to date.' },
  'Buddy Requests': { eyebrow: 'Matching inbox', description: 'Route traveller requests to the right local expert and track every response.' },
  Destinations: { eyebrow: 'Places people love', description: 'Add and edit the places on the Explore map in the app, and the tags that group them.' },
  Hotels: { eyebrow: 'Places to stay', description: 'Add hotels to the map in the app, with photos, prices and contact details.' },
  Reels: { eyebrow: 'Mobile app', description: 'Add and edit the short videos travellers swipe through in the app.' },
  'App Content': { eyebrow: 'Mobile app', description: 'Change the banners, cards, images and headings travellers see in the app. The app picks up changes by itself.' },
  'Itinerary Management': { eyebrow: 'Trip planning', description: 'Build thoughtful itineraries and make sure every trip detail is ready to go.' },
  'Bookings & Trips': { eyebrow: 'Travel operations', description: 'See the travel plans travellers have saved in the app.' },
  'SOS & Emergency': { eyebrow: 'Safety center', description: 'Resolve safety alerts with clarity and keep a calm record of every response.' },
  'Reviews & Feedback': { eyebrow: 'Voice of the community', description: 'Spot patterns in traveller feedback and celebrate the experiences people remember.' },
  'Support Team': { eyebrow: 'People behind the help', description: 'Balance the support queue and help your team respond quickly.' },
  'Reports & Analytics': { eyebrow: 'Signals & insights', description: 'Turn platform activity into a clear view of what is working and what comes next.' },
  Settings: { eyebrow: 'Workspace controls', description: 'Check your admin account and the backend connection.' },
};
