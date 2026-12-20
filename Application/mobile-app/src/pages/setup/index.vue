<script setup>
import { tr } from '../../services/i18n.js'
import { ref } from 'vue'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import { device, state, tab } from '../../services/device.js'

const stage = ref(0)
const candidate = ref(null)
const code = ref('')
const busy = ref(false)
const problem = ref('')
function previousStep() {
  stage.value = 0
  problem.value = ''
  code.value = ''
}
async function perform(action) {
  busy.value = true
  problem.value = ''
  try {
    await action()
  } catch (error) {
    problem.value = error.message
  } finally {
    busy.value = false
  }
}
const discover = () =>
  perform(async () => {
    candidate.value = await device.discover()
    stage.value = 1
  })
const pair = () =>
  perform(async () => {
    await device.pair({ deviceId: candidate.value.id, code: code.value.trim() })
    code.value = ''
    stage.value = 2
  })
const reconnect = () =>
  perform(async () => {
    await device.connect(true)
    tab('home')
  })
</script>
<template>
  <AppShell
    :title="tr('Pair your glasses')"
    :subtitle="tr('Check the device ID to connect your phone.')"
  >
    <view class="setup-steps">
      <view
        v-for="(label, i) in [tr('Find'), tr('Enter code'), tr('Paired')]"
        :key="label"
        class="setup-step"
        :class="{ current: stage === i, complete: stage > i }"
      >
        <text class="step-number">{{ stage > i ? '✓' : '0' + (i + 1) }}</text>
        <text>{{ label }}</text>
      </view>
    </view>
    <view class="setup-art">
      <image
        src="/static/glasses-product.png"
        mode="aspectFit"
        :alt="tr('Front view of the glasses')"
      />
      <text class="art-caption">{{ tr('V821 AI GLASSES') }}</text>
    </view>
    <template v-if="stage === 0">
      <text class="setup-title">{{ tr('Open Pair device on your glasses') }}</text>
      <text class="setup-description">
        {{ tr('LVGL shows a code on first use.') }}
        <br />
        {{ tr('Find the device and enter that code here.') }}
      </text>
      <button class="primary wide" :disabled="busy" @click="discover">
        <AppIcon name="search" color="#fff" :size="19" />
        {{ busy ? tr('Searching…') : tr('Find device') }}
      </button>
      <button
        v-if="device.hasBinding()"
        class="secondary wide"
        style="margin-top: 12px"
        :disabled="busy"
        @click="reconnect"
      >
        {{ tr('Restore connection') }}
      </button>
      <text class="setup-help">
        {{ tr('Connects to LVGL on the Linux host. Wi-Fi setup is unavailable.') }}
      </text>
    </template>
    <template v-else-if="stage === 1">
      <view class="card">
        <view class="row">
          <view class="tile-icon"><AppIcon name="glasses" color="#667eea" /></view>
          <view class="grow">
            <text class="row-title">{{ tr(candidate.name) }}</text>
            <text class="row-subtitle">{{ tr('Device ID') }} {{ candidate.id.slice(0, 8) }}</text>
          </view>
        </view>
        <text v-if="candidate.paired" class="connection-hint">
          {{
            tr(
              'Already paired. Reconnect in the original browser or unpair from Pair device in LVGL first.',
            )
          }}
        </text>
        <text class="field-label">{{ tr('Code on the glasses display') }}</text>
        <view class="field">
          <input
            v-model="code"
            @blur="code = $event.detail.value"
            type="text"
            inputmode="numeric"
            maxlength="6"
            :placeholder="tr('Enter 6 digits')"
            :aria-label="tr('Pairing code')"
            :disabled="busy"
          />
        </view>
        <text class="connection-hint">
          {{
            tr('Match the device ID on your glasses. This browser will reconnect automatically.')
          }}
        </text>
      </view>
      <view class="button-row">
        <button class="secondary" :disabled="busy" @click="previousStep">
          {{ tr('Previous') }}
        </button>
        <button class="primary" :disabled="busy" @click="pair">
          {{ busy ? tr('Pairing…') : tr('Confirm pairing') }}
        </button>
      </view>
      <button
        v-if="device.hasBinding()"
        class="text-button wide"
        style="margin-top: 12px"
        :disabled="busy"
        @click="reconnect"
      >
        {{ tr('Restore connection') }}
      </button>
    </template>
    <template v-else>
      <view class="card paired-card">
        <AppIcon name="check" color="#667eea" :size="32" />
        <text class="setup-title">{{ tr('Pairing complete') }}</text>
        <text class="setup-description">
          {{ tr(state.device?.name) }}
          <br />
          {{ tr('You can now manage files, sync notes and send messages.') }}
        </text>
      </view>
      <button class="primary wide" style="margin-top: 24px" @click="tab('home')">
        {{ tr('Go to home') }}
        <AppIcon name="arrow" color="#fff" :size="18" />
      </button>
    </template>
    <text v-if="problem" class="form-error" role="alert">{{ tr(problem) }}</text>
  </AppShell>
</template>
<style scoped>
.setup-steps {
  display: flex;
  gap: 10px;
  margin: 28px 0 10px;
}
.setup-step {
  flex: 1;
  border-top: 2px solid var(--border);
  padding-top: 10px;
  font-size: 11px;
  color: var(--muted);
  display: flex;
  gap: 7px;
}
.setup-step.current {
  color: #667eea;
  border-color: #667eea;
  font-weight: 600;
}
.setup-step.complete {
  border-color: #a5b5f3;
}
.step-number {
  font-size: 10px;
  letter-spacing: 1px;
}
.setup-art {
  height: 205px;
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
}
.setup-art image {
  width: 100%;
  height: 195px;
}
.art-caption {
  position: absolute;
  bottom: 3px;
  font-size: 9px;
  letter-spacing: 2px;
  color: var(--muted);
}
.setup-title {
  display: block;
  text-align: center;
  font-size: 19px;
  font-weight: 650;
  margin-top: 20px;
}
.setup-description {
  display: block;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.9;
  margin: 12px 0 24px;
}
.setup-help {
  text-align: center;
  display: block;
  font-size: 11px;
  line-height: 1.8;
  color: var(--muted);
  margin-top: 17px;
}
.connection-hint {
  display: block;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.8;
  margin-top: 16px;
}
.paired-card {
  text-align: center;
}
</style>
