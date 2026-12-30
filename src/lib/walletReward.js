// An omitted amount uses the normal earning rule. A literal zero overrides it.
export function parseWalletReward(money, points) {
  const dollars = money.trim()
  const starsText = points.trim()
  let cents = null
  let stars = null
  if (dollars) {
    if (!/^(?:\d{1,5}(?:\.\d{1,2})?|\.\d{1,2})$/.test(dollars)) throw new Error('Enter a dollar amount, like 2.50.')
    const [whole, fraction = ''] = dollars.split('.')
    cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
    if (cents > 1000000) throw new Error('Enter up to $10,000.')
  }
  if (starsText) {
    if (!/^\d{1,2}$/.test(starsText) || Number(starsText) > 50) throw new Error('Enter 0 to 50 whole stars.')
    stars = Number(starsText)
  }
  if (cents === null && stars === null) throw new Error('Enter money, stars, or both.')
  return { cents, stars }
}
