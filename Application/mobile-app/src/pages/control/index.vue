<script setup>
import { tr } from '../../services/i18n.js'
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import { go, usePairedPage } from '../../services/device.js'
usePairedPage()
const mode = ref('photo')
const modes = [
  {
    id: 'photo',
    get name() {
      return tr('Photo')
    },
    icon: 'camera',
  },
  {
    id: 'video',
    get name() {
      return tr('Video')
    },
    icon: 'video',
  },
  {
    id: 'audio',
    get name() {
      return tr('Audio')
    },
    icon: 'mic',
  },
]
onLoad((query) => {
  if (modes.some((item) => item.id === query.mode)) mode.value = query.mode
})
</script>
<template>
  <AppShell
    :title="tr('Remote control')"
    :subtitle="tr('Camera and microphone controls.')"
    previous
  >
    <view class="notice error">
      {{
        tr('Host mode has no camera or microphone. Photo, video and audio capture are unavailable.')
      }}
    </view>
    <view class="control-preview">
      <AppIcon :name="modes.find((item) => item.id === mode).icon" :size="48" color="#9daaca" />
      <text>{{ tr('Requires device media support') }}</text>
    </view>
    <view class="mode-tabs">
      <button
        v-for="item in modes"
        :key="item.id"
        :class="{ active: mode === item.id }"
        @click="mode = item.id"
      >
        {{ item.name }}
      </button>
    </view>
    <view class="shutter-row">
      <button class="shutter-side" @click="go('files')">
        <AppIcon name="folder" color="#8a94a7" :size="22" />
        <text>{{ tr('Files') }}</text>
      </button>
      <button class="shutter" disabled :aria-label="tr('Media controls unavailable')">
        <AppIcon :name="modes.find((item) => item.id === mode).icon" color="#fff" :size="29" />
      </button>
      <button class="shutter-side" @click="go('device')">
        <AppIcon name="settings" color="#8a94a7" :size="22" />
        <text>{{ tr('Device') }}</text>
      </button>
    </view>
  </AppShell>
</template>
<style scoped>
.control-preview {
  height: 300px;
  border-radius: 24px;
  background: #232d46;
  margin: 20px 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 20px;
  color: #9daaca;
  font-size: 12px;
}
.mode-tabs {
  display: flex;
  justify-content: center;
  gap: 24px;
}
.mode-tabs button {
  color: var(--muted);
  padding: 8px;
  font-size: 14px;
}
.mode-tabs .active {
  color: #667eea;
  border-bottom: 2px solid #667eea;
}
.shutter-row {
  display: flex;
  align-items: center;
  justify-content: space-around;
  margin-top: 30px;
}
.shutter {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: #667eea;
}
.shutter-side {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 11px;
  color: var(--muted);
}
</style>
