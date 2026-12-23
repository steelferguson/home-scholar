import { useLocation, useNavigate } from 'react-router-dom'
import CheckpointResults from '../CheckpointResults'
import FluencyCheck from '../FluencyCheck'

// Two ways to see where a child is: the check-ups done in the app and the one
// minute reading check a parent runs. /parent/checkups#fluency opens the
// second, on the child in ?child= or else the first child on a daily plan.
export default function CheckupsSection({ client, profiles, planned, first }) {
  const { hash, pathname, search } = useLocation()
  const navigate = useNavigate()
  const fluency = hash === '#fluency'
  const show = next => navigate({ pathname, search, hash: next }, { replace: true })
  const rank = child => (child.id === first ? 0 : planned.includes(child) ? 1 : 2)
  const readers = [...profiles].sort((a, b) => rank(a) - rank(b))
  return <>
    <div className="pd-switch" role="group" aria-label="Kind of check">
      <button type="button" aria-pressed={!fluency} onClick={() => show('')}>Check-up results</button>
      <button type="button" aria-pressed={fluency} onClick={() => show('#fluency')}>Fluency check</button>
    </div>
    {fluency ? <FluencyCheck client={client} profiles={readers} /> : <CheckpointResults client={client} profiles={profiles} />}
  </>
}
