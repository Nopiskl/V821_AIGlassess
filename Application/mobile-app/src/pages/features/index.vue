<script setup>
import { tr } from '../../services/i18n.js'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import { state, go, usePairedPage } from '../../services/device.js'
usePairedPage()
const groups = [
  {
    get label() {
      return tr('Capture')
    },
    number: '01',
    items: [
      {
        get name() {
          return tr('Camera remote')
        },
        get description() {
          return tr('Take photos and record video')
        },
        icon: 'camera',
        page: 'control',
        query: 'mode=photo',
      },
      {
        get name() {
          return tr('Recorder')
        },
        get description() {
          return tr('Record and review audio')
        },
        icon: 'mic',
        page: 'control',
        query: 'mode=audio',
      },
    ],
  },
  {
    get label() {
      return tr('Share')
    },
    number: '02',
    items: [
      {
        get name() {
          return tr('Sync notes')
        },
        get description() {
          return tr('Write a note on your phone')
        },
        icon: 'note',
        page: 'compose',
        query: 'kind=note',
      },
      {
        get name() {
          return tr('Send message')
        },
        get description() {
          return tr('Show a short reminder')
        },
        icon: 'message',
        page: 'compose',
        query: 'kind=notify',
      },
      {
        get name() {
          return tr('AI chat draft')
        },
        get description() {
          return tr('Prepare a question on your phone')
        },
        icon: 'spark',
        page: 'compose',
        query: 'kind=chat',
      },
      {
        get name() {
          return tr('Translation draft')
        },
        get description() {
          return tr('Send text to Translate')
        },
        icon: 'translate',
        page: 'compose',
        query: 'kind=translate',
      },
      {
        get name() {
          return tr('Directions')
        },
        get description() {
          return tr('Preview a set of directions')
        },
        icon: 'compass',
        page: 'compose',
        query: 'kind=navigate',
      },
    ],
  },
]
</script>
<template>
  <AppShell
    :title="tr('Features')"
    :subtitle="tr('Manage files and send content to your glasses.')"
    active="features"
  >
    <template #action>
      <button class="icon-button" :aria-label="tr('Manage device')" @click="go('device')">
        <AppIcon name="settings" />
      </button>
    </template>
    <view class="feature-connection">
      <AppIcon name="glasses" color="#667eea" :size="25" />
      <text class="grow truncate">{{ tr(state.device?.name) }}</text>
      <text class="pill" :class="{ green: state.connected }">
        {{ state.connected ? tr('Connected') : tr('Offline') }}
      </text>
    </view>
    <view class="feature-primary">
      <button class="file-feature" @click="go('files')">
        <view class="feature-art">
          <AppIcon name="folder" color="#667eea" :size="32" />
          <view class="art-line" />
        </view>
        <text class="feature-title">{{ tr('File manager') }}</text>
        <text class="feature-desc">{{ tr('Photos, audio and notes') }}</text>
        <view class="feature-bottom">
          <text>{{ tr('Manage files') }}</text>
          <AppIcon name="arrow" color="#667eea" :size="17" />
        </view>
      </button>
      <button class="transfer-feature" @click="go('transfers')">
        <view class="feature-art">
          <AppIcon name="transfer" color="#987758" :size="32" />
          <view class="art-line" />
        </view>
        <text class="feature-title">{{ tr('Transfers') }}</text>
        <text class="feature-desc">{{ tr('Send or receive files') }}</text>
        <view class="feature-bottom">
          <text>{{ tr('View tasks') }}</text>
          <AppIcon name="arrow" color="#987758" :size="17" />
        </view>
      </button>
    </view>
    <template v-for="group in groups" :key="group.number">
      <view class="section-heading">
        <text class="section-title">{{ group.label }}</text>
        <text class="group-number">{{ group.number }}</text>
      </view>
      <view class="card feature-list">
        <button
          v-for="item in group.items"
          :key="item.name"
          class="list-row"
          @click="go(item.page, item.query)"
        >
          <view class="tile-icon"><AppIcon :name="item.icon" color="#7885ac" /></view>
          <view class="grow">
            <text class="row-title">{{ item.name }}</text>
            <text class="row-subtitle">
              {{ item.page === 'control' ? tr('Requires device hardware') : item.description }}
            </text>
          </view>
          <AppIcon name="chevron" :size="16" color="#a1abc0" />
        </button>
      </view>
    </template>
    <text class="feature-footer">
      {{
        tr(
          'Files and messages connect to LVGL. Camera and recording controls require device hardware.',
        )
      }}
    </text>
  </AppShell>
</template>
<style scoped>
.feature-connection {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 20px;
  font-size: 12px;
}
.feature-primary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.feature-primary > button {
  display: block;
  text-align: left;
  padding: 21px 18px 16px;
  border-radius: 21px;
  background: var(--surface);
}
.feature-art {
  height: 55px;
  display: flex;
  gap: 12px;
  align-items: center;
}
.art-line {
  height: 32px;
  width: 42px;
  border-top: 1px solid #a9b8dc40;
  border-bottom: 1px solid #a9b8dc40;
  transform: skewY(-12deg);
}
.feature-title {
  display: block;
  margin-top: 9px;
  font-size: 17px;
  font-weight: 600;
}
.feature-desc {
  display: block;
  font-size: 10px;
  color: var(--muted);
  margin-top: 6px;
}
.feature-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 23px;
  font-size: 10px;
  color: #667eea;
}
.transfer-feature .feature-bottom {
  color: #987758;
}
.group-number {
  font-size: 12px;
  color: #a2aec2;
  letter-spacing: 2px;
}
.feature-list {
  padding: 0 18px;
}
.feature-footer {
  display: block;
  font-size: 10px;
  text-align: center;
  margin-top: 26px;
  color: var(--muted);
}
</style>
