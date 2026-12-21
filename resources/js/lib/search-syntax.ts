import type {SearchSyntaxKey} from '../types/table-builder'

export interface ActiveToken {
    start: number
    end: number
    text: string
}

export interface SyntaxSuggestion {
    id: string
    label: string
    description: string
    insert: string
    completesValue: boolean
}

const TOKEN_PATTERN = /^(-?)([a-z_][\w.]*):(.*)$/is

const MAX_SUGGESTIONS = 10

export function activeToken(value: string, caret: number): ActiveToken {
    let start = 0
    let quoted = false

    for (let index = 0; index < caret; index++) {
        const character = value[index]

        if (character === '"') {
            quoted = !quoted
        }

        if (!quoted && /\s/.test(character)) {
            start = index + 1
        }
    }

    let end = caret

    while (end < value.length && (quoted || !/\s/.test(value[end]))) {
        if (value[end] === '"') {
            quoted = !quoted
        }

        end++
    }

    return {start, end, text: value.slice(start, caret)}
}

export function quoteValue(value: string): string {
    return /[\s,"]/.test(value) ? `"${value.replace(/"/g, '')}"` : value
}

function splitValues(raw: string): {done: string[]; current: string} {
    const values: string[] = []
    let current = ''
    let quoted = false

    for (const character of raw) {
        if (character === '"') {
            quoted = !quoted
            current += character

            continue
        }

        if (!quoted && character === ',') {
            values.push(current)
            current = ''

            continue
        }

        current += character
    }

    return {done: values, current}
}

function startsWith(text: string, fragment: string): boolean {
    return text.toLowerCase().startsWith(fragment.toLowerCase())
}

function keySuggestions(negation: string, fragment: string, keys: SearchSyntaxKey[]): SyntaxSuggestion[] {
    if (fragment === '') {
        return []
    }

    return keys
        .filter((key) => startsWith(key.key, fragment) || startsWith(key.label, fragment))
        .map((key) => ({
            id: `key-${key.key}`,
            label: `${negation}${key.key}:`,
            description: key.label,
            insert: `${negation}${key.key}:`,
            completesValue: false,
        }))
}

function valueCandidates(key: SearchSyntaxKey): {value: string; label: string}[] {
    if (key.type === 'select' || key.type === 'toggle') {
        return key.options
    }

    if (key.type === 'date') {
        return [{value: 'today', label: 'today'}, {value: 'yesterday', label: 'yesterday'}]
    }

    return []
}

function valueSuggestions(negation: string, key: SearchSyntaxKey, rawValues: string): SyntaxSuggestion[] {
    const {done, current} = splitValues(rawValues)
    const fragment = current.replace(/"/g, '').trim()
    const chosen = done.map((value) => value.replace(/"/g, '').trim().toLowerCase())
    const prefix = done.length ? `${done.join(',')},` : ''

    return valueCandidates(key)
        .filter((option) => !chosen.includes(option.value.toLowerCase()) && !chosen.includes(option.label.toLowerCase()))
        .filter((option) => startsWith(option.value, fragment) || startsWith(option.label, fragment))
        .map((option) => ({
            id: `value-${key.key}-${option.value}`,
            label: option.label,
            description: `${key.key}:${quoteValue(option.value)}`,
            insert: `${negation}${key.key}:${prefix}${quoteValue(option.value)}`,
            completesValue: true,
        }))
}

export function syntaxSuggestions(fragment: string, keys: SearchSyntaxKey[]): SyntaxSuggestion[] {
    const match = TOKEN_PATTERN.exec(fragment)

    if (!match) {
        const negation = fragment.startsWith('-') ? '-' : ''

        if (fragment.includes('"') || fragment.includes(':')) {
            return []
        }

        return keySuggestions(negation, fragment.slice(negation.length), keys).slice(0, MAX_SUGGESTIONS)
    }

    const [, negation, name, rawValues] = match
    const key = keys.find((candidate) => candidate.key.toLowerCase() === name.toLowerCase())

    if (!key) {
        return []
    }

    return valueSuggestions(negation, key, rawValues).slice(0, MAX_SUGGESTIONS)
}

export function applySuggestion(value: string, token: ActiveToken, suggestion: SyntaxSuggestion): {value: string; caret: number} {
    const before = value.slice(0, token.start)
    const after = value.slice(token.end)
    const separator = suggestion.completesValue && !/^\s/.test(after) ? ' ' : ''
    const inserted = `${suggestion.insert}${separator}`

    return {
        value: `${before}${inserted}${after}`,
        caret: before.length + inserted.length + (suggestion.completesValue && separator === '' ? 1 : 0),
    }
}

export function syntaxExamples(key: SearchSyntaxKey, placeholder: string, year: number): string[] {
    const options = key.options.map((option) => quoteValue(option.value))

    if (key.type === 'number') {
        return [`${key.key}:>10`, `${key.key}:10..50`]
    }

    if (key.type === 'date') {
        return [`${key.key}:today`, `${key.key}:>=${year}-01-01`]
    }

    if (options.length >= 2 && key.type === 'select') {
        return [`${key.key}:${options[0]}`, `${key.key}:${options[0]},${options[1]}`]
    }

    if (options.length) {
        return [`${key.key}:${options[0]}`]
    }

    return [`${key.key}:${quoteValue(placeholder)}`]
}
