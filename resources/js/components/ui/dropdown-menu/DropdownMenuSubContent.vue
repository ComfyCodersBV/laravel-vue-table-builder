<script setup lang="ts">
import { DropdownMenuSubContent, type DropdownMenuSubContentEmits, type DropdownMenuSubContentProps, useForwardPropsEmits } from 'reka-ui'
import { cn } from '../../../lib/utils'
import type { HTMLAttributes } from 'vue'

const props = defineProps<DropdownMenuSubContentProps & { class?: HTMLAttributes['class'] }>()
const emits = defineEmits<DropdownMenuSubContentEmits>()
const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
    <DropdownMenuSubContent
        v-bind="forwarded"
        :class="cn('z-50 min-w-32 max-h-80 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md', props.class)"
    >
        <slot />
    </DropdownMenuSubContent>
</template>
