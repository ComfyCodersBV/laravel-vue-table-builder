<script setup lang="ts">
import { DropdownMenuSubTrigger, type DropdownMenuSubTriggerProps, useForwardProps } from 'reka-ui'
import { cn } from '../../../lib/utils'
import { ChevronRight } from '@lucide/vue'
import type { HTMLAttributes } from 'vue'

const props = defineProps<DropdownMenuSubTriggerProps & { class?: HTMLAttributes['class'] }>()
const forwarded = useForwardProps(props)
</script>

<template>
    <DropdownMenuSubTrigger
        v-bind="forwarded"
        :class="cn('flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 pointer-coarse:py-2.5 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50', props.class)"
    >
        <slot />
        <ChevronRight class="ml-auto h-4 w-4 shrink-0" aria-hidden="true" />
    </DropdownMenuSubTrigger>
</template>
