// True only when Supabase lists the account's sign-ins and none is email and
// password (a Google sign-up). Unknown counts as having a password.
export function noPassword(user) {
  const providers = user.identities?.map(identity => identity.provider) || user.app_metadata?.providers || []
  return providers.length > 0 && !providers.includes('email')
}

// The authenticated parent session persists until a child is selected.
// Parent controls opened from a child require fresh authentication and stay temporary.
export function createFamilyStore(client, user, storage) {
  const key = `home-scholar:profile:${user.id}`
  const childKey = `home-scholar:child:${user.id}`
  let state = { profiles: [], assignments: {}, active: null, unlocked: false, loading: true, error: null }
  let generation = 0
  const listeners = new Set()
  const publish = changes => { state = { ...state, ...changes }; listeners.forEach(fn => fn()) }
  const remembered = () => {
    try { return state.profiles.find(p => p.id === storage.getItem(childKey) && p.role === 'child') || null }
    catch { return null }
  }
  const lock = () => {
    generation++
    const active = state.active?.role === 'child' ? state.active : remembered()
    storage.setItem(key, active?.id || 'locked')
    publish({ unlocked: false, active })
  }
  return {
    noPassword: Boolean(user.noPassword),
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn) },
    getSnapshot: () => state,
    lock,
    background() {
      generation++
      // A child's screen re-locks, and so does an account with a child and no profile
      // chosen. Screen lock and app switching must not stop a parent's listening
      // session, or lock out a new parent who has not added a child yet.
      const childAround = state.active ? state.active.role === 'child' : state.profiles.some(p => p.role === 'child')
      if (childAround) publish({ unlocked: false })
    },
    async load() {
      publish({ loading: true, error: null })
      try {
        const [{ data, error }, assigned, family] = await Promise.all([
          client.from('profiles').select('id,user_id,name,role,avatar_color,free_choice_profiles(profile_id)').eq('user_id', user.id).order('created_at'),
          client.from('course_assignments').select('profile_id,course_id'),
          client.rpc('is_family_account'),
        ])
        if (error || assigned.error || family.error || typeof family.data !== 'boolean') throw error || assigned.error || family.error || new Error('No family answer')
        const profiles = data || []
        const assignments = {}
        for (const row of assigned.data || []) (assignments[row.profile_id] ||= []).push(row.course_id)
        const saved = storage.getItem(key)
        const legacyChild = storage.getItem(childKey)
        const active = saved != null
          ? profiles.find(p => p.id === saved) || null
          : legacyChild != null
            ? profiles.find(p => p.id === legacyChild && p.role === 'child') || null
            : profiles.find(p => p.role === 'parent') || null
        const unlocked = active?.role === 'parent' || (saved == null && legacyChild == null)
        publish({ profiles, assignments, isFamily: family.data, active, unlocked, loading: false })
      } catch { publish({ loading: false, error: 'Could not load your family. Please try again.' }) }
    },
    // Never call load() on resume. It would reselect the profile remembered
    // by a different tab and could restore parent privileges.
    async refreshAssignments() {
      const { active, assignments } = state
      if (active?.role !== 'child') return
      const attempt = generation
      try {
        const { data, error } = await client.from('course_assignments')
          .select('profile_id,course_id').eq('profile_id', active.id)
        if (error || !data || attempt !== generation || active !== state.active || assignments !== state.assignments) return
        const ids = data.filter(row => row.profile_id === active.id).map(row => row.course_id)
        const previous = assignments[active.id] || []
        if (previous.length !== ids.length || ids.some(id => !previous.includes(id))) {
          publish({ assignments: { ...assignments, [active.id]: ids } })
        }
      } catch { /* A later foreground refresh retries after a network failure. */ }
    },
    async unlock(password) {
      const attempt = ++generation
      const { data, error } = await client.auth.signInWithPassword({ email: user.email, password })
      if (attempt !== generation || error || data?.user?.id !== user.id) throw new Error('Parent sign-in failed. Check your password and try again.')
      publish({ unlocked: true })
    },
    select(profileId) {
      const active = state.profiles.find(p => p.id === profileId)
      const switchingKids = state.active?.role === 'child' && active?.role === 'child'
      if (!state.unlocked && !switchingKids) throw new Error('Parent sign-in required.')
      if (!active) throw new Error('Choose a family member.')
      // Persist before switching; a storage failure must not claim success.
      if (active.role === 'child') {
        storage.setItem(childKey, active.id)
        generation++
      }
      storage.setItem(key, active.id)
      publish({ active, unlocked: active.role === 'parent' })
    },
    async create(name, role = 'child', courseIds = []) {
      if (!state.unlocked) throw new Error('Parent sign-in required.')
      if (!name.trim() || !['parent', 'child'].includes(role)) throw new Error('Enter a name.')
      const attempt = generation
      const { data, error } = await client.from('profiles').insert({ user_id: user.id, name: name.trim(), role }).select('id,user_id,name,role,avatar_color').single()
      if (error || !data) throw new Error('Could not add this profile. Please try again.')
      if (attempt === generation) publish({ profiles: [...state.profiles, data] })
      else await this.load()
      try { for (const courseId of courseIds) await this.assign(data.id, courseId, true) }
      catch { throw Object.assign(new Error('Added, but we could not add the courses. Tick them below.'), { childAdded: true }) }
    },
    // Public accounts only (the database refuses a family account). `entered` is
    // the password, or the account's own email when it has no password.
    async deleteAccount(entered) {
      if (!state.unlocked) throw new Error('Parent sign-in required.')
      if (user.noPassword) {
        if (!user.email || entered.trim().toLowerCase() !== user.email.toLowerCase()) throw new Error('That is not the email for this account. Check it and try again.')
      } else {
        const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: entered })
        if (error || data?.user?.id !== user.id) throw new Error('Check your password and try again.')
      }
      const deleted = await client.rpc('delete_my_account')
      if (deleted.error) throw new Error('We couldn’t delete your account. Please try again.')
      storage.removeItem(key)
      storage.removeItem(childKey)
      // The sessions went with the account, so only this device signs out.
      await client.auth.signOut({ scope: 'local' })
    },
    async assign(profileId, courseId, assigned) {
      if (!state.unlocked) throw new Error('Parent sign-in required.')
      if (!state.profiles.some(p => p.id === profileId)) throw new Error('Choose a family member.')
      const { error } = assigned
        ? await client.from('course_assignments').insert({ profile_id: profileId, course_id: courseId })
        : await client.from('course_assignments').delete().eq('profile_id', profileId).eq('course_id', courseId)
      if (error) throw new Error('Could not update this course. Please try again.')
      const current = (state.assignments[profileId] || []).filter(id => id !== courseId)
      publish({ assignments: { ...state.assignments, [profileId]: assigned ? [...current, courseId] : current } })
    },
  }
}
