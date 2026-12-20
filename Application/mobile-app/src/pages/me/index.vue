<script setup>
import { tr, language, setLanguage } from '../../services/i18n.js'
import { ref, computed } from 'vue'
import AppShell from '../../components/AppShell.vue'
import AppIcon from '../../components/AppIcon.vue'
import Sheet from '../../components/Sheet.vue'
import { state, device, go, usePairedPage, confirm, toast } from '../../services/device.js'
import { catalog } from '../../services/catalog.js'
usePairedPage()
const displayName = computed(() => state.settings.nickname || tr('Explorer'))
const panel = ref(''),
  nickname = ref('')
const saved = computed(() => catalog.filter((item) => state.savedApps.includes(item.id)))
function editProfile() {
  nickname.value = displayName.value
  panel.value = 'profile'
}
function saveProfile() {
  if (!nickname.value.trim() || nickname.value.trim().length > 16) {
    toast(tr('Enter a nickname of 1–16 characters.'))
    return
  }
  device.settings({ nickname: nickname.value.trim() })
  panel.value = ''
  toast(tr('Nickname saved'))
}
</script>
<template>
  <AppShell :title="tr('Me')" :subtitle="tr('Customize your glasses companion.')" active="me">
    <button class="profile-card" @click="editProfile">
      <view class="profile-avatar">{{ displayName.slice(0, 1) }}</view>
      <view class="grow">
        <text class="profile-name">{{ displayName }}</text>
        <text class="profile-description">{{ tr('Local profile · No login') }}</text>
      </view>
      <AppIcon name="edit" color="#fff" :size="18" />
    </button>
    <view class="profile-stats">
      <button @click="panel = 'saved'">
        <text>{{ saved.length }}</text>
        <text>{{ tr('Favorites') }}</text>
      </button>
      <button @click="go('files', 'location=phone')">
        <text>{{ state.files.filter((f) => f.location === 'phone').length }}</text>
        <text>{{ tr('Phone files') }}</text>
      </button>
      <button @click="go('transfers')">
        <text>{{ state.transfers.filter((t) => t.status === 'done').length }}</text>
        <text>{{ tr('Transfers completed') }}</text>
      </button>
    </view>
    <view class="section-heading">
      <text class="section-title">{{ tr('Device and connection') }}</text>
    </view>
    <view class="card settings-list">
      <button class="list-row" @click="go('device')">
        <AppIcon name="glasses" color="#8591aa" />
        <view class="grow">
          <text class="row-title">{{ tr('Manage device') }}</text>
          <text class="row-subtitle">
            {{ tr(state.device?.name) }} · {{ state.connected ? tr('Connected') : tr('Offline') }}
          </text>
        </view>
        <AppIcon name="chevron" :size="16" color="#a1abc0" />
      </button>
    </view>
    <view class="section-heading">
      <text class="section-title">{{ tr('Preferences') }}</text>
    </view>
    <view class="card settings-list">
      <view class="list-row">
        <AppIcon name="translate" color="#8591aa" />
        <text class="row-title grow">{{ tr('Language') }}</text>
        <view class="theme-selector">
          <button
            :aria-pressed="language === 'en'"
            :class="{ active: language === 'en' }"
            @click="setLanguage('en')"
          >
            English
          </button>
          <button
            :aria-pressed="language === 'zh'"
            :class="{ active: language === 'zh' }"
            @click="setLanguage('zh')"
          >
            中文
          </button>
        </view>
      </view>
      <view class="list-row">
        <AppIcon name="moon" color="#8591aa" />
        <view class="grow">
          <text class="row-title">{{ tr('Appearance') }}</text>
        </view>
        <view class="theme-selector">
          <button
            :class="{ active: state.settings.theme === 'light' }"
            @click="device.settings({ theme: 'light' })"
          >
            {{ tr('Light') }}
          </button>
          <button
            :class="{ active: state.settings.theme === 'dark' }"
            @click="device.settings({ theme: 'dark' })"
          >
            {{ tr('Dark') }}
          </button>
        </view>
      </view>
      <view
        v-for="item in [
          {
            key: 'notifications',
            label: tr('Transfer alerts'),
            sub: tr('Show a message when a transfer finishes'),
            icon: 'bell',
          },
          {
            key: 'compact',
            label: tr('Compact list'),
            sub: tr('Fit more files on screen'),
            icon: 'grid',
          },
        ]"
        :key="item.key"
        class="list-row"
      >
        <AppIcon :name="item.icon" color="#8591aa" />
        <view class="grow">
          <text class="row-title">{{ item.label }}</text>
          <text class="row-subtitle">{{ item.sub }}</text>
        </view>
        <button
          class="switch"
          :class="{ on: state.settings[item.key] }"
          role="switch"
          :aria-checked="state.settings[item.key]"
          :aria-label="item.label"
          @click="device.settings({ [item.key]: !state.settings[item.key] })"
        >
          <view class="switch-knob" />
        </button>
      </view>
    </view>
    <view class="section-heading">
      <text class="section-title">{{ tr('More') }}</text>
    </view>
    <view class="card settings-list">
      <button
        class="list-row"
        @click="
          confirm(
            tr('Clear transfer history'),
            tr('Remove completed and cancelled tasks. All files will be kept.'),
            () => {
              device.clearHistory()
              toast(tr('History cleared'))
            },
          )
        "
      >
        <AppIcon name="trash" color="#8591aa" />
        <text class="row-title grow">{{ tr('Clear transfer history') }}</text>
        <AppIcon name="chevron" :size="16" color="#a1abc0" />
      </button>
      <button class="list-row" @click="panel = 'about'">
        <AppIcon name="info" color="#8591aa" />
        <text class="row-title grow">{{ tr('About and privacy') }}</text>
        <text class="small muted">v0.1.0</text>
        <AppIcon name="chevron" :size="16" color="#a1abc0" />
      </button>
    </view>
    <text class="me-footer">
      {{ tr('V821 · Vision') }}
      <br />
      <text>{{ tr('KEEP YOUR WORLD IN SIGHT') }}</text>
    </text>
    <Sheet
      :open="!!panel"
      :title="
        { profile: tr('Profile'), saved: tr('Favorites'), about: tr('About V821 Vision') }[panel]
      "
      @close="panel = ''"
    >
      <template v-if="panel === 'profile'">
        <text class="field-label">{{ tr('Nickname') }}</text>
        <view class="field">
          <input
            v-model="nickname"
            @blur="nickname = $event.detail.value"
            maxlength="16"
            :placeholder="tr('Enter nickname')"
            :aria-label="tr('Nickname')"
          />
        </view>
        <text class="row-subtitle">{{ tr('Your profile stays in this browser.') }}</text>
        <button class="primary wide" style="margin-top: 24px" @click="saveProfile">
          {{ tr('Save') }}
        </button>
      </template>
      <template v-if="panel === 'saved'">
        <button
          v-for="item in saved"
          :key="item.id"
          class="list-row"
          @click="item.theme ? device.settings({ theme: item.theme }) : go(item.action, item.query)"
        >
          <view class="tile-icon"><AppIcon :name="item.icon" :color="item.color" /></view>
          <view class="grow">
            <text class="row-title">{{ item.name }}</text>
            <text class="row-subtitle">{{ tr(item.category) }} · {{ item.label }}</text>
          </view>
          <AppIcon name="chevron" :size="16" color="#a1abc0" />
        </button>
        <view v-if="!saved.length" class="empty">
          <text class="row-title">{{ tr('No favorites yet') }}</text>
          <text class="row-subtitle">{{ tr('Discover tools and themes in the store.') }}</text>
        </view>
      </template>
      <template v-if="panel === 'about'">
        <view class="about-mark"><AppIcon name="glasses" color="#667eea" :size="42" /></view>
        <text class="about-title">{{ tr('V821 · Vision') }}</text>
        <text class="about-text">
          {{ tr('Glasses companion · 0.1.0') }}
          <br />
          <br />
          {{
            tr(
              'This version connects to a local LVGL process and writes files and text to its working directory. Camera and microphone controls are unavailable.',
            )
          }}
          <br />
          <br />
          {{
            tr(
              'This browser stores your pairing, profile and settings. Phone files use IndexedDB. After unpairing, enter a new code on your phone. AI and translation drafts require confirmation on the glasses before submission.',
            )
          }}
        </text>
      </template>
    </Sheet>
  </AppShell>
</template>
<style scoped>
.profile-card {
  display: flex;
  width: 100%;
  padding: 24px 20px;
  gap: 14px;
  text-align: left;
  background: linear-gradient(120deg, #667eea, #8071b0);
  border-radius: 23px;
  color: #fff;
}
.profile-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 54px;
  height: 54px;
  border-radius: 19px;
  background: #ffffff24;
  border: 1px solid #ffffff40;
  font-size: 23px;
  flex-shrink: 0;
}
.profile-name {
  display: block;
  font-size: 19px;
  font-weight: 600;
  word-break: break-all;
}
.profile-description {
  display: block;
  margin-top: 7px;
  color: #e4e7fb;
  font-size: 10px;
}
.profile-stats {
  display: flex;
  margin: 23px 0 6px;
}
.profile-stats button {
  width: 33.333%;
  flex-direction: column;
  gap: 6px;
  font-size: 21px;
  font-weight: 600;
  border-right: 1px solid var(--border);
}
.profile-stats button:last-child {
  border-right: none;
}
.profile-stats button text:last-child {
  font-size: 10px;
  color: var(--muted);
  font-weight: normal;
}
.settings-list {
  padding: 0 18px;
}
.settings-list .row-title {
  font-size: 13px;
}
.settings-list .row-subtitle {
  font-size: 10px;
}
.theme-selector {
  display: flex;
  background: var(--input);
  padding: 3px;
  border-radius: 9px;
}
.theme-selector button {
  font-size: 10px;
  padding: 5px 9px;
  border-radius: 7px;
  color: var(--muted);
}
.theme-selector button.active {
  color: #667eea;
  background: var(--surface);
  box-shadow: 0 1px 4px #2432470c;
}
.me-footer {
  text-align: center;
  color: #9aa5b8;
  display: block;
  margin-top: 30px;
  font-size: 13px;
  line-height: 2;
}
.me-footer text {
  font-size: 8px;
  letter-spacing: 2px;
}
.about-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 80px;
  height: 80px;
  border-radius: 25px;
  background: var(--soft);
  margin: 20px auto 15px;
}
.about-title {
  display: block;
  text-align: center;
  font-size: 21px;
  font-weight: 600;
}
.about-text {
  display: block;
  margin-top: 20px;
  line-height: 1.9;
  font-size: 12px;
  color: var(--muted);
}
</style>
