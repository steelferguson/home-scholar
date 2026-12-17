// Fact family logic: three numbers, the facts that link them.
import { int, checkInt, checkOneOf } from './util.js'

export function family({ numbers = [], op = 'add' } = {}) {
  const a = int(numbers[0]), b = int(numbers[1])
  const whole = op === 'multiply' ? a * b : a + b
  const [plus, minus] = op === 'multiply' ? ['×', '÷'] : ['+', '-']
  const facts = [`${a} ${plus} ${b} = ${whole}`, `${b} ${plus} ${a} = ${whole}`]
  if (op !== 'multiply' || a !== 0) facts.push(`${whole} ${minus} ${a} = ${b}`)
  if (op !== 'multiply' || b !== 0) facts.push(`${whole} ${minus} ${b} = ${a}`)
  return { a, b, whole, facts: [...new Set(facts)] }
}

export const initFacts = count => ({ revealed: Array(count).fill(false) })

export function reveal(state, i) {
  if (i < 0 || i >= state.revealed.length || state.revealed[i]) return state
  const revealed = state.revealed.slice()
  revealed[i] = true
  return { ...state, revealed }
}

export const goalTypes = ['all-revealed']
export const goalMet = (goal, state) => goal?.type === 'all-revealed' && state.revealed.length > 0 && state.revealed.every(Boolean)

export function validate(props = {}) {
  const errors = []
  checkOneOf(errors, props, 'op', ['add', 'multiply'])
  if (!Array.isArray(props.numbers) || props.numbers.length < 2) errors.push('numbers must be [part, part] or [part, part, whole]')
  else {
    checkInt(errors, { a: props.numbers[0] }, 'a', 0, 100)
    checkInt(errors, { b: props.numbers[1] }, 'b', 0, 100)
    if (props.numbers.length === 3 && family(props).whole !== props.numbers[2]) errors.push('the third number must be the whole')
  }
  return errors
}
