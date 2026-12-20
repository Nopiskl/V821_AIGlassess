<script setup>
import { watch, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { tr, language, setLanguage } from '../services/i18n.js'
import AppIcon from './AppIcon.vue'
import { state, tab, back, go } from '../services/device.js'
const props = defineProps({
  title: String,
  eyebrow: String,
  subtitle: String,
  active: String,
  previous: Boolean,
})
const items = [
  {
    id: 'home',
    get title() {
      return tr('Home')
    },
    icon: 'home',
  },
  {
    id: 'features',
    get title() {
      return tr('Features')
    },
    icon: 'grid',
  },
  {
    id: 'store',
    get title() {
      return tr('Store')
    },
    icon: 'store',
  },
  {
    id: 'me',
    get title() {
      return tr('Me')
    },
    icon: 'user',
  },
]
const updateTitle = () => {
  if (typeof document !== 'undefined') document.title = props.title + ' · V821'
}
onMounted(updateTitle)
onShow(updateTitle)
watch(() => props.title, updateTitle)
</script>
<template>
  <view
    class="app-shell"
    :class="[
      { 'with-tabs': active, compact: state.settings.compact },
      `theme-${state.settings.theme}`,
    ]"
  >
    <view class="top-line">
      <text>{{ tr('V821 / COMPANION') }}</text>
      <button
        v-if="!active && !previous"
        class="language-toggle"
        @click="setLanguage(language === 'en' ? 'zh' : 'en')"
      >
        {{ language === 'en' ? '中文' : 'English' }}
      </button>
      <view class="demo-badge">
        <view v-if="state.connected" class="status-dot" />
        {{ state.device ? tr('Host mode') : tr('Not paired') }}
      </view>
    </view>
    <view class="page-header">
      <view class="header-main">
        <button
          v-if="previous"
          class="icon-button back-button"
          :aria-label="tr('Back')"
          @click="back"
        >
          <AppIcon name="back" />
        </button>
        <view>
          <text v-if="eyebrow" class="eyebrow">{{ eyebrow }}</text>
          <text class="page-title">{{ title }}</text>
          <text v-if="subtitle" class="page-subtitle">{{ subtitle }}</text>
        </view>
      </view>
      <slot name="action" />
    </view>
    <view v-if="state.storageWarning" class="notice error">{{ tr(state.storageWarning) }}</view>
    <view v-if="state.device && !state.connected" class="offline-bar">
      <text>{{ tr('Offline. Device actions are unavailable.') }}</text>
      <button class="text-button" @click="go('device')">{{ tr('Connect') }}</button>
    </view>
    <view class="page-content"><slot /></view>
    <view v-if="active" class="tab-bar">
      <button
        v-for="item in items"
        :key="item.id"
        class="tab-item"
        :class="{ selected: active === item.id }"
        :aria-label="item.title"
        :aria-current="active === item.id ? 'page' : undefined"
        @click="active !== item.id && tab(item.id)"
      >
        <view class="tab-icon">
          <AppIcon
            :name="item.icon"
            :color="active === item.id ? '#315ce8' : '#8a94a7'"
            :size="23"
          />
        </view>
        <text>{{ item.title }}</text>
      </button>
    </view>
  </view>
</template>
