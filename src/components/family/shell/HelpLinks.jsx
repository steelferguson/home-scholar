// The only links out of the app: parent side, unlocked (Guide for the family,
// Privacy and help for a public account).
export default function HelpLinks() {
  return <nav className="parent-links" aria-label="Privacy and help"><a className="quiet-button" href="/privacy.html">Privacy</a><a className="quiet-button" href="/support.html">Help</a></nav>
}
