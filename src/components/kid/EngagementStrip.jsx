import { useEffect } from 'react'
import { useEngagement } from '../../hooks/useEngagement'
import StreakBar from './StreakBar'
import QuestCard from './QuestCard'
import { feelOnce } from '../../lib/feedback'

// Streak and weekly quest for a child's page, from one child_engagement() call.
// Renders nothing when the RPC is missing or fails (scripts/setup_engagement.sql
// not run yet). `refresh` reloads it, for example after a plan step is done.
// compact: only the small streak pill (page headers).
export default function EngagementStrip({ client, profile, refresh = 0, compact = false }) {
  const data = useEngagement(client, profile, refresh)
  // A lit streak and a finished quest are heard once, on the plan page.
  useEffect(() => {
    if (compact || !data) return
    if (data.streak.today_done) feelOnce(`streak/${profile.id}/${data.today}`, 'unlock')
    if (data.quest.complete) feelOnce(`quest/${profile.id}/${data.streak.week[0]?.day}`, 'unlock')
  }, [compact, data, profile?.id])
  if (!data) return null
  if (compact) return <StreakBar streak={data.streak} compact />
  return <div className="grid gap-2.5 mb-4" data-testid="engagement">
    <StreakBar streak={data.streak} />
    <QuestCard quest={data.quest} badges={data.badges} />
  </div>
}
