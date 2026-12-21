const D = {
  plus: 'M12 5v14M5 12h14', panel: 'M4 5h16v14H4zM9.500 5v14', history: 'M3 12a9 9 0 1 0 3-6.700L3 8M3 3v5h5M12 7v5l3 2', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.800-3.800', tray: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5', send: 'M12 19V5M5 12l7-7 7 7', stop: 'M7 7h10v10H7z', page: 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h4', close: 'M6 6l12 12M18 6L6 18', down: 'M6 9l6 6 6-6', theme: 'M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18', check: 'M5 12.500l4.500 4.500L19 7', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', back: 'M15 6l-6 6 6 6', mic: 'M12 3.500a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21', brief: 'M12 8a4 4 0 0 0-4 4M3 16h18M6 20h12M12 2.500V5M4.500 6.500L6 8M19.500 6.500L18 8M16 12a4 4 0 0 0-4-4', help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.700 2.200c-.8.4-1.200.9-1.200 1.800M12 16.500h.01'
}
export type IconName = keyof typeof D
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={D[name]} /></svg>
)
export const IconButton = ({ name, label, onClick, count, on, tour }: { tour?: string; name: IconName; label: string; onClick: () => void; count?: number; on?: boolean }) => (
  <button data-tour={tour} className={on ? 'icon on' : 'icon'} aria-label={count ? `${label}: ${count}` : label} title={label} onClick={onClick}><Icon name={name} />{!!count && <span className="count">{count}</span>}</button>
)
