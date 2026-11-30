<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { fetchRepositories } from '@/api/client'

const PINNED_KEY = 'diffgate:pinned-repos'
const ALL_REPOS_VALUE = '__all_repos__'

export type RepoGateStat = { full_name: string; block_count: number; pending_count: number }

type MenuRow =
  | { kind: 'subheader'; title: string; disabled: true }
  | { kind: 'divider'; disabled: true }
  | {
      kind: 'option'
      title: string
      value: string | null
      block_count?: number
      pending_count?: number
      pinned?: boolean
    }

const props = withDefaults(
  defineProps<{
    modelValue: string | null
    gateStats?: RepoGateStat[]
    fieldClass?: string
    triggerWidth?: number
    /** 聚焦时展开宽度（便于输入长仓库名） */
    focusExpandWidth?: number
  }>(),
  {
    gateStats: () => [],
    fieldClass: 'filter-select-float',
    triggerWidth: 280,
    focusExpandWidth: 240,
  },
)

const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const autocompleteRef = ref<{ blur: () => void } | null>(null)
const menuOpen = ref(false)
const fieldFocused = ref(false)
const search = ref('')
const repoRecords = ref<{ full_name: string; default_branch?: string }[]>([])
const pinnedSet = ref<Set<string>>(new Set())

const showClear = computed(() => Boolean(search.value.trim() || props.modelValue))

const boxWidth = computed(() => {
  if (fieldFocused.value) return Math.max(props.triggerWidth, props.focusExpandWidth)
  return props.triggerWidth
})

const menuProps = computed(() => {
  const w = props.triggerWidth
  const menuW = fieldFocused.value ? Math.max(w, props.focusExpandWidth) : w
  return {
    rounded: 'lg',
    elevation: 0,
    contentClass: 'repo-autocomplete-menu',
    minWidth: menuW,
    maxWidth: menuW,
    maxHeight: 320,
    location: 'bottom start' as const,
    offset: 6,
    scrollStrategy: 'reposition' as const,
  }
})

const statMap = computed(() => {
  const m = new Map<string, { block_count: number; pending_count: number }>()
  for (const s of props.gateStats) {
    m.set(s.full_name, { block_count: s.block_count, pending_count: s.pending_count })
  }
  return m
})

function loadPinned() {
  try {
    const raw = localStorage.getItem(PINNED_KEY)
    const list = raw ? (JSON.parse(raw) as string[]) : []
    pinnedSet.value = new Set(list.filter(Boolean))
  } catch {
    pinnedSet.value = new Set()
  }
}

function savePinned() {
  localStorage.setItem(PINNED_KEY, JSON.stringify([...pinnedSet.value]))
}

function togglePinned(fullName: string) {
  const next = new Set(pinnedSet.value)
  if (next.has(fullName)) next.delete(fullName)
  else next.add(fullName)
  pinnedSet.value = next
  savePinned()
  menuOpen.value = true
}

function isPinned(fullName: string) {
  return pinnedSet.value.has(fullName)
}

function repoRow(fullName: string): MenuRow {
  const st = statMap.value.get(fullName)
  return {
    kind: 'option',
    title: fullName,
    value: fullName,
    block_count: st?.block_count ?? 0,
    pending_count: st?.pending_count ?? 0,
    pinned: isPinned(fullName),
  }
}

const menuItems = computed<MenuRow[]>(() => {
  const names = repoRecords.value.map((r) => r.full_name).sort((a, b) => a.localeCompare(b))
  const pinned = names.filter((n) => pinnedSet.value.has(n))
  const rest = names.filter((n) => !pinnedSet.value.has(n))
  const rows: MenuRow[] = [{ kind: 'option', title: '全部仓库', value: null }]

  if (pinned.length) {
    rows.push({ kind: 'subheader', title: '★ 常用仓库', disabled: true })
    pinned.forEach((n) => rows.push(repoRow(n)))
    if (rest.length) rows.push({ kind: 'divider', disabled: true })
  }
  if (rest.length) {
    rows.push({ kind: 'subheader', title: pinned.length ? '全部仓库' : '已接入仓库', disabled: true })
    rest.forEach((n) => rows.push(repoRow(n)))
  }
  return rows
})

const displayValue = computed(() => {
  if (props.modelValue == null) return '全部仓库'
  return props.modelValue
})

const autocompleteModel = computed(() =>
  props.modelValue == null ? ALL_REPOS_VALUE : props.modelValue,
)

function emitRepoValue(raw: string | null | undefined) {
  if (raw === undefined || raw === ALL_REPOS_VALUE) {
    emit('update:modelValue', null)
    return
  }
  emit('update:modelValue', raw)
}

function customFilter(_value: string, query: string, item?: { raw: MenuRow }) {
  const raw = item?.raw
  if (!raw || raw.kind !== 'option') return true
  if (!query.trim()) return true
  const q = query.toLowerCase().trim()
  const title = (raw.title ?? '').toLowerCase()
  if (title.includes(q)) return true
  const parts = title.split(/[/\-_\s.]+/).filter(Boolean)
  return parts.some((p) => p.includes(q))
}

function filterItemProps(itemProps: Record<string, unknown>) {
  const next = { ...itemProps }
  delete next.title
  delete next.subtitle
  return next
}

function pickOption(row: MenuRow) {
  if (row.kind !== 'option') return
  emitRepoValue(row.value === null ? ALL_REPOS_VALUE : row.value)
  menuOpen.value = false
  search.value = ''
  autocompleteRef.value?.blur()
}

function onPick(value: string | null | undefined) {
  if (value === undefined) return
  emitRepoValue(value)
  menuOpen.value = false
}

function onFieldFocused(focused: boolean) {
  fieldFocused.value = focused
  if (focused) {
    menuOpen.value = true
    search.value = ''
    return
  }
  search.value = ''
}

function repoItemValue(item: MenuRow) {
  if (item.kind !== 'option') return `__${item.kind}__`
  return item.value === null ? ALL_REPOS_VALUE : item.value
}

function repoItemTitle(item: MenuRow) {
  return item.title
}

watch(search, (q) => {
  if (q.trim()) menuOpen.value = true
})

function menuItemProps(item: MenuRow) {
  if (item.kind === 'option') {
    return { title: item.title, value: item.value }
  }
  return { title: item.kind === 'subheader' ? item.title : '', disabled: true as const }
}

onMounted(async () => {
  loadPinned()
  const repos = await fetchRepositories()
  repoRecords.value = repos.map((r) => ({ full_name: r.full_name, default_branch: r.default_branch }))
})
</script>

<template>
  <v-autocomplete
    ref="autocompleteRef"
    :model-value="autocompleteModel"
    v-model:search="search"
    class="repo-autocomplete"
    :class="[fieldClass, { 'repo-autocomplete--focused': fieldFocused }]"
    :style="{
      width: `${boxWidth}px`,
      minWidth: `${boxWidth}px`,
      maxWidth: `${boxWidth}px`,
    }"
    :items="menuItems"
    :item-props="menuItemProps"
    :item-value="repoItemValue"
    :item-title="repoItemTitle"
    :custom-filter="customFilter"
    :menu-props="menuProps"
    v-model:menu="menuOpen"
    single-line
    hide-details
    variant="solo"
    flat
    density="comfortable"
    rounded="lg"
    prepend-inner-icon="mdi-source-repository"
    :placeholder="fieldFocused ? '搜索仓库…' : ''"
    :clearable="showClear"
    @update:model-value="onPick"
    @update:focused="onFieldFocused"
  >
    <template #selection>
      <span
        v-if="!fieldFocused"
        class="repo-autocomplete__selection"
        :class="{ 'repo-autocomplete__selection--truncate': modelValue != null }"
        :title="displayValue"
      >
        {{ displayValue }}
      </span>
    </template>
    <template #no-data>
      <v-list-item v-if="search.trim()" class="repo-menu-empty" density="compact">
        <v-list-item-title class="text-body-2">
          未找到包含「{{ search.trim() }}」的仓库
        </v-list-item-title>
      </v-list-item>
    </template>
    <template #item="{ props: itemProps, item }">
      <template v-if="item.raw.kind === 'subheader'">
        <v-list-subheader class="repo-menu-subheader text-caption font-weight-medium">
          {{ item.raw.title }}
        </v-list-subheader>
      </template>
      <v-divider v-else-if="item.raw.kind === 'divider'" class="repo-menu-divider my-1" />
      <v-list-item
        v-else
        v-bind="filterItemProps(itemProps)"
        :title="item.raw.title"
        class="repo-menu-item"
        :class="{ 'repo-menu-item--selected': modelValue === item.raw.value }"
        rounded="lg"
        density="comfortable"
        @click="pickOption(item.raw)"
      >
        <template v-if="item.raw.value" #append>
          <v-btn
            icon
            variant="text"
            size="x-small"
            density="compact"
            class="repo-pin-btn"
            :class="{ 'repo-pin-btn--pinned': item.raw.pinned }"
            :aria-label="item.raw.pinned ? '取消常用' : '设为常用'"
            @click.stop="togglePinned(item.raw.value)"
          >
            <v-icon
              :icon="item.raw.pinned ? 'mdi-star' : 'mdi-star-outline'"
              size="16"
              :color="item.raw.pinned ? '#FBBF24' : 'rgba(241, 243, 245, 0.45)'"
            />
          </v-btn>
          <span
            v-if="(item.raw.block_count ?? 0) > 0"
            class="repo-block-badge"
            :title="`${item.raw.block_count} 次门禁拦截`"
          >
            {{ item.raw.block_count }}
          </span>
          <v-icon
            v-if="modelValue === item.raw.value"
            icon="mdi-check"
            size="18"
            color="#e8eaed"
            class="repo-menu-check"
          />
        </template>
        <template v-else #append>
          <v-icon
            v-if="modelValue == null"
            icon="mdi-check"
            size="18"
            color="#e8eaed"
            class="repo-menu-check"
          />
        </template>
      </v-list-item>
    </template>
  </v-autocomplete>
</template>

<style scoped>
.repo-autocomplete {
  flex: 0 0 auto;
}
.repo-autocomplete :deep(.v-field) {
  min-height: 40px;
  height: 40px;
  border-radius: 12px;
  background-color: #1e2129 !important;
  font-size: 13px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: none;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.repo-autocomplete :deep(.v-field:hover:not(.v-field--focused)) {
  background-color: #252830 !important;
  border-color: rgba(255, 255, 255, 0.12);
}
.repo-autocomplete :deep(.v-field--focused) {
  background-color: #23262e !important;
  border: 1.5px solid #a8c7fa !important;
}
.repo-autocomplete :deep(.v-field__field) {
  flex-wrap: nowrap;
  align-items: center;
  min-width: 0;
}
.repo-autocomplete :deep(.v-field__outline),
.repo-autocomplete :deep(.v-field__overlay) {
  opacity: 0 !important;
}
.repo-autocomplete :deep(.v-field__input) {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 40px;
  padding-top: 0;
  padding-bottom: 0;
  padding-inline: 2px 4px;
  font-size: 13px;
  flex-wrap: nowrap;
  display: flex;
  align-items: center;
}
.repo-autocomplete :deep(.v-field__input input) {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  max-width: 100%;
  background: transparent;
  border: none;
  outline: none;
  box-shadow: none;
  color: #e2e2e9;
  font-size: 13px;
  line-height: 1.35;
  padding: 0;
  margin: 0;
}
.repo-autocomplete :deep(.v-field--focused .v-autocomplete__selection) {
  display: none !important;
  max-width: 0 !important;
  width: 0 !important;
  overflow: hidden;
  opacity: 0;
}
.repo-autocomplete:not(.repo-autocomplete--focused) :deep(.v-field__input input) {
  flex: 0 0 0 !important;
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  padding: 0 !important;
  margin: 0 !important;
  opacity: 0;
  pointer-events: none;
}
.repo-autocomplete__selection,
.repo-autocomplete :deep(.v-autocomplete__selection) {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 100%;
  white-space: nowrap;
}
.repo-autocomplete__selection--truncate,
.repo-autocomplete :deep(.v-autocomplete__selection.repo-autocomplete__selection--truncate) {
  overflow: hidden;
  text-overflow: ellipsis;
}
.repo-autocomplete {
  transition: width 0.18s ease, min-width 0.18s ease, max-width 0.18s ease;
}
.repo-autocomplete :deep(.v-field__prepend-inner) {
  padding-inline-start: 10px;
  padding-inline-end: 4px;
}
.repo-autocomplete :deep(.v-field__append-inner) {
  padding-inline-end: 4px;
  flex: 0 0 auto;
  gap: 0;
}
.repo-autocomplete :deep(.v-field__clearable) {
  margin-inline: 0 2px;
}
.repo-menu-empty .v-list-item-title {
  color: rgba(226, 226, 233, 0.72);
  font-size: 13px;
  white-space: normal;
}
</style>

<style>
.repo-autocomplete-menu {
  max-height: 320px !important;
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 12px !important;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65) !important;
  background: #252830 !important;
  color-scheme: dark;
  overflow: hidden;
}
.repo-autocomplete-menu .v-list {
  max-height: 320px;
  overflow-y: auto;
  background: #252830 !important;
  color: rgba(255, 255, 255, 0.9);
  padding: 6px 4px;
}
.repo-autocomplete-menu .v-sheet {
  background: #252830 !important;
}
.repo-menu-subheader {
  min-height: 32px;
  padding-top: 8px;
  color: rgba(241, 243, 245, 0.55) !important;
  letter-spacing: 0.02em;
}
.repo-menu-divider {
  border-color: rgba(255, 255, 255, 0.08);
}
.repo-menu-item {
  min-height: 40px !important;
  padding: 10px 16px !important;
  color: rgba(255, 255, 255, 0.9) !important;
  background: transparent !important;
}
.repo-menu-item .v-list-item__overlay,
.repo-menu-item .v-list-item__underlay {
  opacity: 0 !important;
}
.repo-menu-item:hover:not(.repo-menu-item--selected) {
  background: rgba(255, 255, 255, 0.08) !important;
}
.repo-menu-item .v-list-item-title {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: rgba(255, 255, 255, 0.9);
}
.repo-menu-item--selected,
.repo-menu-item--selected:hover {
  background: rgba(168, 199, 250, 0.14) !important;
}
.repo-menu-item .v-list-item__append {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  min-width: 56px;
}
.repo-menu-check {
  opacity: 0.75;
  flex-shrink: 0;
}
.repo-block-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: #f28b82;
  color: #1a1d21;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.repo-pin-btn {
  opacity: 0.55;
}
.repo-pin-btn--pinned {
  opacity: 1;
}
.repo-menu-item:hover .repo-pin-btn {
  opacity: 1;
}
</style>