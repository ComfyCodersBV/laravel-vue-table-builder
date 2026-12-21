<script setup lang="ts">
import {computed, nextTick, ref, useId} from 'vue'
import {PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger} from 'reka-ui'
import {CircleHelp, Search} from '@lucide/vue'
import {Input} from './ui/input'
import {useTranslations} from '../composables/useTranslations'
import {cn} from '../lib/utils'
import {activeToken, applySuggestion, syntaxExamples, syntaxSuggestions, type ActiveToken, type SyntaxSuggestion} from '../lib/search-syntax'
import type {SearchSyntax} from '../types/table-builder'

const props = defineProps<{
    placeholder?: string
    syntax?: SearchSyntax | null
}>()

const model = defineModel<string>({required: true})

const {t} = useTranslations('vue_table_builder_table_translations')

const baseId = useId()
const listboxId = `${baseId}-suggestions`
const noticesId = `${baseId}-notices`

const inputComponent = ref<{$el: HTMLInputElement} | null>(null)
const token = ref<ActiveToken | null>(null)
const open = ref(false)
const activeIndex = ref(-1)

const keys = computed(() => props.syntax?.keys ?? [])
const notices = computed(() => props.syntax?.notices ?? [])

const suggestions = computed<SyntaxSuggestion[]>(() => {
    if (!props.syntax || !token.value) {
        return []
    }

    return syntaxSuggestions(token.value.text, keys.value)
})

const expanded = computed(() => open.value && suggestions.value.length > 0)

const activeDescendant = computed(() => {
    const suggestion = expanded.value ? suggestions.value[activeIndex.value] : undefined

    return suggestion ? optionId(suggestion) : undefined
})

const examples = computed(() => {
    const year = new Date().getFullYear()

    return keys.value.map((key) => ({
        key,
        tokens: syntaxExamples(key, t('vue-table-builder::table.search_syntax.value'), year),
    }))
})

const tipKey = computed(() => keys.value.find((key) => key.options.length > 0) ?? keys.value[0])

const excludeExample = computed(() => {
    const key = tipKey.value

    return key ? `-${syntaxExamples(key, t('vue-table-builder::table.search_syntax.value'), new Date().getFullYear())[0]}` : ''
})

function optionId(suggestion: SyntaxSuggestion): string {
    return `${baseId}-${suggestion.id.replace(/[^\w-]/g, '_')}`
}

function element(): HTMLInputElement | null {
    return inputComponent.value?.$el ?? null
}

function refreshToken(): void {
    const input = element()

    if (!props.syntax || !input) {
        return
    }

    token.value = activeToken(input.value, input.selectionStart ?? input.value.length)
    activeIndex.value = -1
    open.value = true
}

function close(): void {
    open.value = false
    activeIndex.value = -1
}

async function choose(suggestion: SyntaxSuggestion): Promise<void> {
    if (!token.value) {
        return
    }

    const next = applySuggestion(model.value, token.value, suggestion)

    model.value = next.value

    await nextTick()

    const input = element()

    input?.focus()
    input?.setSelectionRange(next.caret, next.caret)

    if (suggestion.completesValue) {
        close()

        return
    }

    refreshToken()
}

function move(step: number): void {
    const count = suggestions.value.length

    activeIndex.value = (activeIndex.value + step + count) % count
}

function handleKeydown(event: KeyboardEvent): void {
    if (!expanded.value) {
        return
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        move(event.key === 'ArrowDown' ? 1 : -1)

        return
    }

    if (event.key === 'Escape') {
        event.preventDefault()
        close()

        return
    }

    if (event.key === 'Tab' && !event.shiftKey) {
        event.preventDefault()
        void choose(suggestions.value[Math.max(activeIndex.value, 0)])

        return
    }

    if (event.key === 'Enter' && activeIndex.value >= 0) {
        event.preventDefault()
        void choose(suggestions.value[activeIndex.value])
    }
}

function handleKeyup(event: KeyboardEvent): void {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        refreshToken()
    }
}

defineExpose({focus: () => element()?.focus()})
</script>

<template>
    <div class="relative" data-table-search>
        <Search class="absolute top-[1.125rem] left-2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-coarse:top-5" aria-hidden="true"/>
        <Input
            ref="inputComponent"
            v-model="model"
            data-testid="table-search"
            :placeholder="placeholder"
            :aria-label="placeholder"
            :class="cn('pl-8 pointer-coarse:h-10', syntax ? 'pr-9' : '')"
            :role="syntax ? 'combobox' : undefined"
            :aria-autocomplete="syntax ? 'list' : undefined"
            :aria-expanded="syntax ? String(expanded) : undefined"
            :aria-controls="syntax ? listboxId : undefined"
            :aria-activedescendant="activeDescendant"
            :aria-describedby="notices.length ? noticesId : undefined"
            autocomplete="off"
            @input="refreshToken"
            @click="refreshToken"
            @keydown="handleKeydown"
            @keyup="handleKeyup"
            @blur="close"
        />

        <PopoverRoot v-if="syntax">
            <PopoverTrigger as-child>
                <button
                    type="button"
                    class="absolute top-[1.125rem] right-1 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:top-5"
                    :aria-label="t('vue-table-builder::table.search_syntax.open_help')"
                    :title="t('vue-table-builder::table.search_syntax.help')"
                    data-search-syntax-help
                >
                    <CircleHelp class="h-4 w-4" aria-hidden="true"/>
                </button>
            </PopoverTrigger>
            <PopoverPortal>
                <PopoverContent
                    align="end"
                    :side-offset="6"
                    class="z-50 max-h-[var(--reka-popover-content-available-height)] w-80 overflow-auto rounded-md border bg-popover p-4 text-sm text-popover-foreground shadow-md"
                    data-search-syntax
                >
                    <h2 class="mb-1 font-medium">{{ t('vue-table-builder::table.search_syntax.help') }}</h2>
                    <p class="mb-3 text-muted-foreground">{{ t('vue-table-builder::table.search_syntax.intro') }}</p>
                    <dl class="space-y-2">
                        <div v-for="example in examples" :key="example.key.key" :data-search-syntax-key="example.key.key">
                            <dt class="font-medium">{{ example.key.label }}</dt>
                            <dd class="flex flex-wrap gap-1">
                                <code v-for="exampleToken in example.tokens" :key="exampleToken" class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{{ exampleToken }}</code>
                            </dd>
                        </div>
                    </dl>
                    <ul class="mt-3 space-y-1 border-t pt-3 text-muted-foreground" data-search-syntax-tips>
                        <li v-if="excludeExample">
                            {{ t('vue-table-builder::table.search_syntax.exclude') }}:
                            <code class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{{ excludeExample }}</code>
                        </li>
                        <li v-if="tipKey">
                            {{ t('vue-table-builder::table.search_syntax.quote') }}:
                            <code class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{{ tipKey.key }}:"{{ t('vue-table-builder::table.search_syntax.value') }} {{ t('vue-table-builder::table.search_syntax.value') }}"</code>
                        </li>
                        <li v-if="tipKey">
                            {{ t('vue-table-builder::table.search_syntax.either') }}:
                            <code class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">{{ tipKey.key }}:a,b</code>
                        </li>
                    </ul>
                </PopoverContent>
            </PopoverPortal>
        </PopoverRoot>

        <ul
            v-if="syntax"
            v-show="expanded"
            :id="listboxId"
            role="listbox"
            :aria-label="t('vue-table-builder::table.search_syntax.suggestions')"
            class="absolute top-10 right-0 left-0 z-50 max-h-64 overflow-auto rounded-md border bg-popover p-1 text-sm text-popover-foreground shadow-md pointer-coarse:top-11"
            data-search-suggestions
        >
            <li
                v-for="(suggestion, index) in suggestions"
                :id="optionId(suggestion)"
                :key="suggestion.id"
                role="option"
                :aria-selected="index === activeIndex ? 'true' : 'false'"
                :class="cn('flex cursor-default items-center justify-between gap-3 rounded-sm px-2 py-1.5', index === activeIndex ? 'bg-accent text-accent-foreground' : '')"
                :data-suggestion="suggestion.insert"
                @mousedown.prevent
                @mouseenter="activeIndex = index"
                @click="choose(suggestion)"
            >
                <span class="font-mono">{{ suggestion.label }}</span>
                <span class="truncate text-xs text-muted-foreground">{{ suggestion.description }}</span>
            </li>
        </ul>

        <ul v-if="syntax" :id="noticesId" :class="cn('space-y-0.5 text-sm text-destructive', notices.length ? 'mt-1' : '')" aria-live="polite" data-search-notices>
            <li v-for="(notice, index) in notices" :key="`${index}-${notice.token}`">{{ notice.message }}</li>
        </ul>
    </div>
</template>
