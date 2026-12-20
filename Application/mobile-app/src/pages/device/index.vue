<script setup>
import { tr } from '../../services/i18n.js'
import { computed } from 'vue'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import { state, device, usePairedPage, confirm, toast, formatSize } from '../../services/device.js'
usePairedPage()
const used = computed(() =>
  state.files.filter((f) => f.location === 'glasses').reduce((sum, file) => sum + file.size, 0),
)
async function connect() {
  if (state.connected)
    confirm(
      tr('Disconnect device'),
      tr('This pauses unfinished transfers. Your pairing and files will be kept.'),
      () => device.connect(false),
    )
  else {
    try {
      await device.connect(true)
      toast(tr('Device reconnected'))
    } catch (error) {
      toast(error.message)
    }
  }
}
</script>
<template>
  <AppShell
    :title="tr('My glasses')"
    :subtitle="tr('Check your device and manage the connection.')"
    previous
  >
    <view class="card device-card">
      <view class="row">
        <text class="pill" :class="{ green: state.connected }">
          {{ state.connected ? tr('Connected') : tr('Not connected') }}
        </text>
      </view>
      <image src="/static/glasses-product.png" mode="aspectFit" />
      <text class="device-name">{{ tr(state.device?.name) }}</text>
      <text class="device-model">{{ tr('Device ID') }} {{ state.device?.id }}</text>
    </view>
    <view class="card device-details">
      <view class="list-row">
        <AppIcon name="battery" color="#8c9abc" />
        <text class="grow small">{{ tr('Battery') }}</text>
        <text>{{ state.device?.battery >= 0 ? state.device.battery + '%' : tr('N/A') }}</text>
      </view>
      <view class="list-row">
        <AppIcon name="wifi" color="#8c9abc" />
        <text class="grow small">{{ tr('Connection') }}</text>
        <text class="small">
          {{ state.connected ? tr('Paired and connected') : tr('Pairing saved') }}
        </text>
      </view>
      <view class="list-row">
        <AppIcon name="folder" color="#8c9abc" />
        <text class="grow small">{{ tr('Storage used') }}</text>
        <text class="small">{{ formatSize(used) }}</text>
      </view>
      <view class="list-row">
        <AppIcon name="info" color="#8c9abc" />
        <text class="grow small">{{ tr('Software') }}</text>
        <text class="small muted">
          {{ tr('LVGL · Protocol v{version}', { version: state.device?.protocolVersion || 2 }) }}
        </text>
      </view>
    </view>
    <button class="primary wide" style="margin-top: 20px" @click="connect">
      {{ state.connected ? tr('Disconnect') : tr('Reconnect') }}
    </button>
    <button
      class="text-button wide"
      style="margin-top: 22px; color: #bc7070"
      @click="
        confirm(
          tr('Unpair'),
          tr(
            'This removes the pairing and cancels unfinished transfers. Files are kept. You will need a new pairing code to reconnect.',
          ),
          () => device.unpair(),
        )
      "
    >
      {{ tr('Unpair device') }}
    </button>
  </AppShell>
</template>
<style scoped>
.device-card {
  text-align: center;
}
.device-card image {
  width: 100%;
  height: 200px;
}
.device-name {
  font-size: 23px;
  font-weight: 650;
  display: block;
  word-break: break-all;
}
.device-model {
  display: block;
  font-size: 10px;
  color: var(--muted);
  margin-top: 9px;
  overflow-wrap: anywhere;
}
.device-details {
  padding: 0 18px;
  margin-top: 20px;
}
</style>
