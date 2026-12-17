import SortBoard from './SortBoard'

// Sort cards into two or three labeled bins (rules or laws, then or now,
// land or water). One card at a time; tap the right bin.
export default function SocialSort({ bins = [], items = [], onState }) {
  if (bins.length < 2 || items.length < 1) return null
  return <SortBoard bins={bins} items={items} onState={onState} />
}
