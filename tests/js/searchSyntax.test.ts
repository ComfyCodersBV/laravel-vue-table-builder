import {describe, expect, it} from 'vitest'
import {activeToken, applySuggestion, syntaxExamples, syntaxSuggestions} from '../../resources/js/lib/search-syntax'
import type {SearchSyntaxKey} from '../../resources/js/types/table-builder'

const keys: SearchSyntaxKey[] = [
    {key: 'status', label: 'Status', type: 'select', options: [{value: 'active', label: 'Active'}, {value: 'blocked', label: 'Blocked'}, {value: 'on_hold', label: 'On hold'}]},
    {key: 'admin', label: 'Admin', type: 'toggle', options: [{value: 'all', label: 'All'}, {value: 'yes', label: 'Yes'}]},
    {key: 'logins', label: 'Logins', type: 'number', options: []},
    {key: 'joined', label: 'Joined', type: 'date', options: []},
    {key: 'company', label: 'Company', type: 'text', options: []},
]

function inserts(fragment: string): string[] {
    return syntaxSuggestions(fragment, keys).map((suggestion) => suggestion.insert)
}

describe('search syntax suggestions', () => {
    it('finds the token around the caret, quotes included', () => {
        const value = 'john status:"on h tail'

        expect(activeToken(value, 4)).toEqual({start: 0, end: 4, text: 'john'})
        expect(activeToken(value, 17)).toEqual({start: 5, end: 22, text: 'status:"on h'})
    })

    it('suggests keys by key or label, keeping a minus', () => {
        expect(inserts('sta')).toEqual(['status:'])
        expect(inserts('-Adm')).toEqual(['-admin:'])
        expect(inserts('')).toEqual([])
        expect(inserts('xyz')).toEqual([])
    })

    it('suggests the options of a key after its colon, skipping chosen values', () => {
        expect(inserts('status:')).toEqual(['status:active', 'status:blocked', 'status:on_hold'])
        expect(inserts('status:b')).toEqual(['status:blocked'])
        expect(inserts('status:active,')).toEqual(['status:active,blocked', 'status:active,on_hold'])
        expect(inserts('-status:on')).toEqual(['-status:on_hold'])
        expect(inserts('joined:y')).toEqual(['joined:yesterday'])
        expect(inserts('logins:')).toEqual([])
        expect(inserts('unknown:a')).toEqual([])
    })

    it('replaces the token and moves the caret behind the inserted value', () => {
        const value = 'john sta doe'
        const token = activeToken(value, 8)
        const [key] = syntaxSuggestions(token.text, keys)

        expect(applySuggestion(value, token, key)).toEqual({value: 'john status: doe', caret: 12})

        const valueToken = activeToken('status:bl', 9)
        const [option] = syntaxSuggestions(valueToken.text, keys)

        expect(applySuggestion('status:bl', valueToken, option)).toEqual({value: 'status:blocked ', caret: 15})
    })

    it('builds example tokens per type', () => {
        expect(syntaxExamples(keys[0], 'value', 2026)).toEqual(['status:active', 'status:active,blocked'])
        expect(syntaxExamples(keys[1], 'value', 2026)).toEqual(['admin:all'])
        expect(syntaxExamples(keys[2], 'value', 2026)).toEqual(['logins:>10', 'logins:10..50'])
        expect(syntaxExamples(keys[3], 'value', 2026)).toEqual(['joined:today', 'joined:>=2026-01-01'])
        expect(syntaxExamples(keys[4], 'two words', 2026)).toEqual(['company:"two words"'])
    })
})
