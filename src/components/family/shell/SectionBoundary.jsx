import { Component } from 'react'

// A section that fails to load or render says so and leaves the rest of the
// parent page (nav, lock) working. Reloading also fetches a new app version.
export default class SectionBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="pd-card pd-empty" role="alert">
      <h2>This section could not open</h2><p>Nothing is lost. Check the connection, then try again.</p>
      <button type="button" className="pd-button" onClick={() => window.location.reload()}>Try again</button>
    </section>
  }
}
