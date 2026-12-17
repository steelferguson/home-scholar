import { useEngagement } from '../../hooks/useEngagement'
import StreakBar from './StreakBar'
import QuestCard from './QuestCard'

// Streak and weekly quest for a child's page, from one child_engagement() call.
// Renders nothing when the RPC is missing or fails (scripts/setup_engagement.sql
// not run yet). `refresh` reloads it, for example after a plan step is done.
// compact: only the small streak pill (page headers).
export default function EngagementStrip({ client, profile, refresh = 0, compact = false }) {
  const data = useEngagement(client, profile, refresh)
  if (!data) return null
  if (compact) return <StreakBar streak={data.streak} compact />
  return <div className="grid gap-2.5 mb-4" data-testid="engagement">
    <StreakBar streak={data.streak} />
    <QuestCard quest={data.quest} badges={data.badges} />
  </div>
}
