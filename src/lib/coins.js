// Game coins are added and spent by the database (scripts/setup_coin_awards.sql).

// Adds coins at most once per key: send the same key when retrying the same
// finished lesson or round. Resolves the balance.
export async function awardCoins(client, profileId, coins, key) {
  const { data, error } = await client.rpc('award_coins', { p_profile_id: profileId, p_coins: coins, p_key: key })
  if (error || !Number.isInteger(data)) throw new Error('Could not save coins. Please try again.')
  return data
}

// Resolves the new balance, or null when there are not enough coins.
export async function spendCoins(client, profileId, coins) {
  const { data, error } = await client.rpc('spend_coins', { p_profile_id: profileId, p_coins: coins })
  if (error) throw new Error('Could not save coins. Please try again.')
  return data
}
