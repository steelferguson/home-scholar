// The time model of the walkthroughs: words on the screen he has not read yet.
// A screen that repeats words he just read costs nothing; new words cost reading time.
export async function newWords(page) {
  return page.evaluate(() => {
    const seen = window.__readLines ||= new Set()
    let words = 0
    for (const line of document.body.innerText.split('\n').map(l => l.trim()).filter(Boolean)) {
      if (seen.has(line)) continue
      seen.add(line)
      words += (line.match(/[A-Za-z']{2,}|\d+/g) || []).length
    }
    return words
  })
}
